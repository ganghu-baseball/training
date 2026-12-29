// 動畫主程式：renderAt(t) 決定性地畫出任一時間點的畫面（可平行、跳著渲染）
import * as THREE from 'three';
import { createWorld, PALETTE, loadField } from './world.js';
import { Actor } from './actor.js';
import { loadHero } from './hero.js';
import { makeWall, loadBall } from './props.js';
import { Player, SPOTS } from './cast.js';
import { setOccluders } from './shade.js';
import { setMarks } from './stadium.js';
import * as MO from './motions.js';
import { pchip, smooth, clamp, easeInOut, easeOut, easeIn, lerp } from './interp.js';
import { MOUND, FLAT } from './terrain.js';
import { solveSkeleton } from './rig.js';
import * as DR from './drills.js';
import * as HD from './hipdrills.js';
import * as KIT from './kit.js';

const W = 1920, H = 1080;
const qs = new URLSearchParams(location.search);
await Promise.all(["900 40px 'Noto Sans TC'", "700 40px 'Noto Sans TC'", "700 40px 'Barlow Condensed'"].map(f => document.fonts.load(f, '投球7')));
await Promise.all([loadHero(), loadBall(), loadField()]);
const world = createWorld(W, H);
document.getElementById('gl').appendChild(world.renderer.domElement);
const ovRoot = document.getElementById('ov');
const subsEl = document.getElementById('subs');
const curtain = document.getElementById('curtain');
const brandEl = document.getElementById('brand');
const ovEl = document.getElementById('ov');

const timeline = await (await fetch('../build/timeline.json', { cache: 'no-store' })).json();
// 左上角的標誌旁：這一集的等級與集數
try {
  const fin = await (await fetch('../content/finalize.json', { cache: 'no-store' })).json(), b = document.getElementById('brand');
  b.querySelector('.lv').textContent = (fin.group || '').replace(/^\d+_/, '') || '教學';
  b.querySelector('.tt').textContent = (/EP\d+/.exec(fin.file || fin.title || '') || [''])[0];
} catch (e) { /* 沒有設定檔就只顯示標誌 */ }
// 線條圖示（lucide-static，ISC 授權）：先全部預載
const ICON_NAMES = ['anchor', 'bow-arrow', 'footprints', 'hand', 'activity', 'zap', 'gauge', 'timer', 'car', 'car-front', 'bus', 'bike', 'target', 'eye', 'brain', 'moon',
  'utensils', 'heart-pulse', 'thermometer', 'shield-check', 'triangle-alert', 'check', 'x', 'repeat', 'shuffle', 'rewind', 'undo-2', 'dumbbell',
  'battery-low', 'battery-full', 'battery-medium', 'wind', 'waves', 'droplets', 'trophy', 'smile', 'users', 'person-standing', 'circle-help',
  'message-circle-question', 'megaphone', 'ear', 'music', 'clock', 'hourglass', 'flame', 'sprout', 'cog', 'wrench', 'fuel', 'octagon-x', 'siren', 'bed',
  'rotate-cw', 'rotate-ccw', 'move-right', 'trending-up', 'trending-down', 'chart-line', 'chart-bar', 'lightbulb', 'sparkles', 'play', 'pause', 'sun',
  'crosshair', 'scan-eye', 'hand-heart', 'layers', 'refresh-cw', 'camera', 'video', 'ruler', 'weight', 'biceps-flexed', 'stethoscope', 'hospital',
  'glass-water', 'shirt', 'circle-dot', 'mountain', 'workflow', 'dices', 'signal', 'anvil', 'bone', 'coffee', 'apple', 'volume-2', 'traffic-cone', 'construction',
  'door-open', 'plane', 'graduation-cap', 'book-open', 'flag', 'list-checks', 'bed-single', 'undo', 'redo', 'scale', 'brick-wall', 'hand-grab', 'stretch-horizontal', 'accessibility',
  'arrow-up-right', 'binoculars', 'brain-circuit', 'chevrons-up', 'circle-gauge', 'clipboard-list', 'cpu', 'crown', 'eye-off', 'focus', 'gamepad-2', 'goal', 'grid-3x3',
  'hammer', 'joystick', 'map', 'medal', 'move-up-right', 'notebook-pen', 'puzzle', 'rabbit', 'radar', 'rocket', 'scan', 'search', 'shield', 'snail', 'split', 'star',
  'sword', 'swords', 'telescope', 'timer-reset', 'turtle', 'zap-off'];
const ICONS = {};
await Promise.all(ICON_NAMES.map(async n => { try { ICONS[n] = await (await fetch(`../node_modules/lucide-static/icons/${n}.svg`)).text(); } catch (e) { ICONS[n] = ''; } }));
function icon(name, size = 48, color = 'currentColor', sw = 2) {
  const raw = ICONS[name] || '';
  return raw.replace(/<!--[\s\S]*?-->/g, '').replace(/width="24"/, `width="${size}"`).replace(/height="24"/, `height="${size}"`)
    .replace(/stroke="currentColor"/, `stroke="${color}"`).replace(/stroke-width="2"/, `stroke-width="${sw}"`).replace('<svg', '<svg style="display:block"');
}
const { SCENES } = await import('../../content/scenes.js?v=' + Date.now());
const LAYOUT = await fetch('../content/layout.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
function retheme() {}

// ─────────────── 相機路徑 ───────────────
class CamPath {
  constructor(keys) {
    this.keys = keys;
    const comp = (f) => pchip(keys.map(k => [k.t, f(k)]));
    this.px = comp(k => k.pos[0]); this.py = comp(k => k.pos[1]); this.pz = comp(k => k.pos[2]);
    this.lx = comp(k => k.look[0]); this.ly = comp(k => k.look[1]); this.lz = comp(k => k.look[2]);
    this.f = comp(k => k.fov ?? 30);
  }
  at(t) { return { pos: [this.px(t), this.py(t), this.pz(t)], look: [this.lx(t), this.ly(t), this.lz(t)], fov: this.f(t) }; }
}

// ─────────────── 場景共用工具 ───────────────
const actors = [], players = new Map();
const slots = {};
const viewCams = [];
const tracked = [];
const wall = makeWall(); wall.visible = false; world.scene.add(wall);
KIT.init({ W, H, world, stage: document.getElementById('stage') });
const motionCache = new Map();
const ctx = {
  layout: LAYOUT,
  THREE, world, scene: world.scene, camera: world.camera, PALETTE, MO, DR, HD, K: KIT, MOUND, FLAT, W, H,
  solve(m, t) { return solveSkeleton(MO.poseAt(m, t)); },
  smooth, clamp, easeInOut, easeOut, easeIn, lerp, pchip,
  wall,
  CamPath,
  icon,
  views: null,
  // 場景自己加的 3D 物件：換場景時自動隱藏
  track(obj) { tracked.push(obj); world.scene.add(obj); obj.visible = false; return obj; },
  // 分割畫面：[{rect:[x,y,w,h], cam:{pos,look,fov}, show:[actor index...]}]
  setViews(vs) {
    ctx.views = vs;
    if (!vs) return;
    vs.forEach((v, i) => {
      const c = viewCams[i] || (viewCams[i] = new THREE.PerspectiveCamera(30, 1, 0.05, 400));
      c.aspect = v.rect[2] / v.rect[3]; c.fov = v.cam.fov ?? 30; c.updateProjectionMatrix();
      c.position.set(...v.cam.pos); c.up.set(...(v.cam.up || [0, 1, 0])); c.lookAt(...v.cam.look); c.updateMatrixWorld();
    });
  },
  projectView(i, v) {
    const c = viewCams[i], r = ctx.views[i].rect;
    const p = (v.isVector3 ? v.clone() : new THREE.Vector3(...v)).project(c);
    return { x: r[0] + (p.x * 0.5 + 0.5) * r[2], y: r[1] + (-p.y * 0.5 + 0.5) * r[3], z: p.z };
  },
  // 演員以「槽位」管理：投手 a0, a1…（分割畫面 show 可用數字或 'a0'）；打者 b0, b1…（show 用 'b0'）
  actor(i, opts) {
    for (let k = 0; k <= i; k++) if (!slots['a' + k]) { const n = new Actor(world.scene, opts); n.slot = 'a' + k; n.slotNum = k; slots[n.slot] = n; actors.push(n); }
    const a = slots['a' + i];
    a.root.visible = true; a.used = true;
    return a;
  },
  // 其他守備位置與打者：play('p0', 'swing', 'batter', { 選項 })；站在球場的真實位置上
  play(slot, move, spot, opts = {}) {
    const key = [slot, move, JSON.stringify(opts)].join('|'); let p = players.get(key);
    if (!p) { p = new Player(world.scene, move, SPOTS[spot] || spot, opts); p.slot = slot; p.slotNum = /^p\d+$/.test(slot) ? +slot.slice(1) : undefined; p.motion = p.m; players.set(key, p); actors.push(p); }
    const s = SPOTS[spot] || spot; if (p.spot !== s) p.place(s);
    p.root.visible = true; p.used = true; return p;
  },
  motion(name, factory) {
    if (!motionCache.has(name)) { const m = factory(); m.key = name; motionCache.set(name, m); }
    return motionCache.get(name);
  },
  pitch(variant = {}) {
    const key = 'pitch:' + JSON.stringify(variant);
    return ctx.motion(key, () => MO.makePitch(variant));
  },
  setCam(c) {
    const cam = world.camera;
    cam.fov = c.fov ?? 30; cam.updateProjectionMatrix();
    cam.position.set(...c.pos);
    cam.up.set(...(c.up || [0, 1, 0]));
    cam.lookAt(...c.look);
    cam.updateMatrixWorld();
  },
  project(v) {
    const p = (v.isVector3 ? v.clone() : new THREE.Vector3(...v)).project(world.camera);
    return { x: (p.x * 0.5 + 0.5) * W, y: (-p.y * 0.5 + 0.5) * H, z: p.z, vis: p.z < 1 };
  },
  // 淡入淡出：a→b 淡入、c→d 淡出
  fade(t, a, b, c = 1e9, d = 1e9) { return Math.min(smooth(a, b, t), 1 - smooth(c, d, t)); },
  pop(el, t, t0, dur = 0.35, t1 = 1e9) {
    if (el.dataset.base === undefined) { const tf = getComputedStyle(el).transform; el.dataset.base = tf && tf !== 'none' ? tf : ''; }
    const s = easeOut(clamp((t - t0) / dur, 0, 1)) * (1 - smooth(t1, t1 + 0.3, t));
    el.style.opacity = s;
    el.style.transform = (el.dataset.base || '') + ` scale(${0.9 + 0.1 * s})`;
    return s;
  },
  show(el, v) { el.style.opacity = v; el.style.visibility = v > 0.001 ? 'visible' : 'hidden'; },
  place(el, x, y) { el.style.left = x + 'px'; el.style.top = y + 'px'; },
  lineAt(info, i) { return info.lines[i] || { t0: 1e9, t1: 1e9 }; },
  env(opts = {}) {
    world._mound = opts.mound !== false;
    world.setStage(opts.stage || 'field');
    world.plate.visible = world.plate.visible && opts.plate !== false;
    world.target.visible = world.target.visible && opts.target !== false;
    wall.visible = !!opts.wall;
    if (opts.wallX !== undefined) wall.position.x = opts.wallX;
  },
  loop(t, period, hold = 0) { const p = period + hold; return ((t % p) + p) % p; },
};

function resetForScene() {
  ctx.views = null;
  for (const o of tracked) o.visible = false;
  for (const a of actors) {
    a.root.visible = false; a.used = false; a.ball.visible = false;
    if (a.medball) a.medball.visible = false;
    if (a.waterbag) a.waterbag.visible = false;
    a.hero.highlight({}); a.hero.setOpacity(1); a.hero.tint('#ffffff', 0); a.hero.setFace('focus');
    a.offset.set(0, 0, 0);
  }
  ctx.env({});
  }

// ─────────────── 場景切換 ───────────────
const sceneEls = {};
let current = null;
function sceneInfo(id) { return timeline.scenes.find(s => s.id === id); }

function enter(sc) {
  const def = SCENES[sc.id] || SCENES._default;
  if (!sceneEls[sc.id]) {
    const el = document.createElement('div');
    el.className = 'scene';
    ovRoot.appendChild(el);
    sceneEls[sc.id] = el;
    const info = { ...sc, dur: sc.t1 - sc.t0, lines: sc.lines.map(l => ({ ...l, t0: l.t0 - sc.t0, t1: l.t1 - sc.t0 })) };
    sc._info = info;
    if (def.build) def.build(el, ctx, info);
    retheme(el);
  }
  sceneEls[sc.id].classList.add('on');
}
function leave(sc) { if (sceneEls[sc.id]) sceneEls[sc.id].classList.remove('on'); }

// ─────────────── 字幕 ───────────────
let lastSub = null;
function updateSubs(t) {
  const s = timeline.subtitles.find(x => t >= x.t0 && t < x.t1);
  const text = s ? s.text : '';
  if (text !== lastSub) {
    subsEl.innerHTML = text ? `<div class="sub">${text.replace(/「([^」]+)」/g, '<em>「$1」</em>')}</div>` : '';
    lastSub = text;
  }
  if (s) {
    const a = clamp((t - s.t0) / 0.12, 0, 1) * clamp((s.t1 - t) / 0.08, 0, 1);
    subsEl.style.opacity = Math.max(0.0, a);
  }
}

// ─────────────── 效果層（擬聲字、星星、汗滴）：場景在 update 裡登記，相機都設定好之後才投影 ───────────────
const fxRoot = document.createElement('div');
fxRoot.style.cssText = 'position:absolute;inset:0;pointer-events:none';
document.getElementById('stage').insertBefore(fxRoot, subsEl);
const fxPool = [];
let fxReq = [];
ctx.fx = (r) => { fxReq.push(r); };
const OUT = (c, w) => [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1.3], [0, 1.3], [-1.3, 0], [1.3, 0]].map(([x, y]) => `${x * w}px ${y * w}px 0 ${c}`).join(',');
const STAR = (x, y, r) => `<path transform="translate(${x},${y})" d="M0,${-r} Q${r * 0.18},${-r * 0.18} ${r},0 Q${r * 0.18},${r * 0.18} 0,${r} Q${-r * 0.18},${r * 0.18} ${-r},0 Q${-r * 0.18},${-r * 0.18} 0,${-r}Z" fill="#FFE27A" stroke="#7a5520" stroke-width="3" stroke-linejoin="round"/>`;
function fxHTML(r) {
  if (r.kind === 'word') return `<div style="font-family:'Noto Sans TC',sans-serif;font-style:italic;font-weight:900;font-size:104px;line-height:1;white-space:nowrap;letter-spacing:2px;color:${r.color || '#FF8A3D'};text-shadow:${OUT('#3a2c22', 4)},0 8px 12px rgba(0,0,0,0.3)">${r.text}</div>`;
  if (r.kind === 'sparkle') return `<svg width="150" height="150" viewBox="-75 -75 150 150" style="display:block;overflow:visible">${STAR(-8, -12, 30)}${STAR(36, 18, 18)}${STAR(-40, 30, 13)}</svg>`;
  if (r.kind === 'sweat') return `<svg width="70" height="90" viewBox="-35 -45 70 90" style="display:block;overflow:visible"><path d="M0,-34 C12,-12 24,4 24,16 A24,24 0 0 1 -24,16 C-24,4 -12,-12 0,-34Z" fill="#A9DBFF" stroke="#2f5a7a" stroke-width="4"/><ellipse cx="-8" cy="12" rx="5" ry="9" fill="#fff" opacity="0.85"/></svg>`;
  return '';
}
function fxAnim(r) {
  const a = r.age;
  if (r.kind === 'word') return { s: a < 0.08 ? easeOut(a / 0.08) * 1.2 : a < 0.16 ? 1.2 - 0.2 * (a - 0.08) / 0.08 : 1, o: 1 - smooth(0.32, 0.5, a), dy: -30 * easeOut(clamp(a / 0.5, 0, 1)) };
  if (r.kind === 'sparkle') return { s: easeOut(clamp(a / 0.22, 0, 1)) * (0.88 + 0.12 * Math.sin(a * 14)), o: 1 - smooth(0.95, 1.35, a), dy: -12 * a };
  return { s: easeOut(clamp(a / 0.2, 0, 1)), o: 1 - smooth(1.15, 1.55, a), dy: 22 * smooth(0.2, 1.3, a) };
}
function drawFx() {
  let n = 0;
  for (const r of fxReq) {
    const pos = r.pos.isVector3 ? r.pos : new THREE.Vector3(...r.pos);
    let p, sc = 1;
    if (ctx.views && ctx.views.length) {
      const vi = ctx.views.findIndex(v => v.show.includes(r.slot));
      if (vi < 0) continue;
      const rc = ctx.views[vi].rect;
      p = ctx.projectView(vi, pos); sc = Math.min(1, Math.sqrt(rc[2] / 1920) * 1.3);
      if (p.z > 1 || p.x < rc[0] + 20 || p.x > rc[0] + rc[2] - 20 || p.y < rc[1] + 20 || p.y > rc[1] + rc[3] - 20) continue;
      p = { ...p };
    } else { p = ctx.project(pos); if (!p.vis) continue; p = { ...p }; }
    // 擬聲字：從頭往擊球點的方向再推出去一點，避免壓在角色身上；也不要掉到字幕區
    let rc = [0, 0, 1920, 1080];
    if (ctx.views && ctx.views.length) rc = ctx.views[ctx.views.findIndex(v => v.show.includes(r.slot))].rect;
    if (r.from) {
      const f = r.from.isVector3 ? r.from : new THREE.Vector3(...r.from);
      const q = ctx.views && ctx.views.length ? ctx.projectView(ctx.views.findIndex(v => v.show.includes(r.slot)), f) : ctx.project(f);
      const side = Math.sign(p.x - q.x) || 1;      // 往遠離頭（身體）的那一側水平推開，並稍微往上
      p = { ...p, x: p.x + side * 160 * sc, y: Math.min(p.y, q.y + 80 * sc) - 40 * sc };
      p.x = Math.min(Math.max(p.x, rc[0] + 90 * sc), rc[0] + rc[2] - 90 * sc);
      p.y = Math.min(Math.max(p.y, rc[1] + 120 * sc), rc[1] + rc[3] - 200 * sc);
    }
    const el = fxPool[n] || (fxPool[n] = fxRoot.appendChild(document.createElement('div')));
    n++;
    const key = r.kind + (r.text || '') + (r.color || '');
    if (el.dataset.key !== key) { el.dataset.key = key; el.innerHTML = fxHTML(r); }
    const A = fxAnim(r), k = sc * (r.size || 1);
    el.style.cssText = `position:absolute;display:block;left:${p.x + (r.ox || 0) * sc}px;top:${p.y + (r.oy || 0) * sc + A.dy * sc}px;transform:translate(-50%,-50%) scale(${A.s * k}) rotate(${r.rot || 0}deg);opacity:${A.o}`;
  }
  for (let i = n; i < fxPool.length; i++) fxPool[i].style.display = 'none';
  fxReq = [];
}

// ─────────────── 分割畫面算圖 ───────────────
const RS = +(qs.get('rs') || 1);
function clearViews() { const r = world.renderer; r.setRenderTarget(null); r.setScissorTest(false); const cc = r.getClearColor(new THREE.Color()).clone(); r.setClearColor(ctx.viewBg || '#141d36'); r.clear(); r.setClearColor(cc); }
function renderViews() {
  const r = world.renderer;
  const vis = actors.map(a => a.root.visible);
  const ballVis = actors.map(a => a.ball.visible);
  const medVis = actors.map(a => a.medball ? a.medball.visible : false);
  const wbVis = actors.map(a => a.waterbag ? a.waterbag.visible : false);
  // 先清掉整個畫面（分割格子沒有蓋滿時，空白處才不會留著上一格的殘影）
  clearViews();
  r.setScissorTest(true);
  world.prepare();
  ctx.views.forEach((v, i) => {
    const [x, y, w, h] = v.rect;
    actors.forEach((a, k) => {
      const on = v.show.includes(a.slot) || (a.slotNum !== undefined && v.show.includes(a.slotNum));
      a.root.visible = vis[k] && on; a.ball.visible = ballVis[k] && on;
      if (a.medball) a.medball.visible = medVis[k] && on;
      if (a.waterbag) a.waterbag.visible = wbVis[k] && on;
    });
    r.setViewport(x * RS, (1080 - y - h) * RS, w * RS, h * RS);
    r.setScissor(x * RS, (1080 - y - h) * RS, w * RS, h * RS);
    r.info.render.frame++;    // 同 world.render：避免軀幹幾何沿用上一格
    setOccluders(actors.filter(a => a.root.visible && a.S).map(a => a.S));
    { const f = actors.find(a => a.root.visible && a.S), c = viewCams[i]; if (f) world.setFocus(f.S.P0); world.renderRect(c, f ? c.position.distanceTo(f.S.P0) : 6, [x * RS, (1080 - y - h) * RS, w * RS, h * RS]); }
  });
  r.setScissorTest(false);
  r.setViewport(0, 0, 1920 * RS, 1080 * RS);
  actors.forEach((a, k) => { a.root.visible = vis[k]; a.ball.visible = ballVis[k]; if (a.medball) a.medball.visible = medVis[k]; if (a.waterbag) a.waterbag.visible = wbVis[k]; });
}

// ─────────────── 投球時，本壘後面有捕手把球接住 ───────────────
const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), CATCH_W = new THREE.Vector3(), _sp = new THREE.Sphere();
function autoCatcher() {
  if (ctx.noCatcher || world.stage !== 'field' || world._mound === false || (ctx.views && ctx.views.length)) return;
  if (actors.some(a => a.used && a.spot === SPOTS.catcher)) return;
  const pit = actors.filter(a => a.used && a.motion && a.motion.props.kind === 'pitch' && a.S); if (pit.length !== 1) return;
  const a = pit[0], m = a.motion, rel = m.props.release, mt = a.mt ?? 0; if (Math.abs(a.offset.x) + Math.abs(a.offset.z) > 0.01) return;
  const p = ctx._auto = ctx.play('catcher', 'catch', 'catcher'); CATCH_W.copy(p.world(p.m.props.at)); const ft = (m.props.flightTime || 0.46) * (CATCH_W.x - 1.6) / 16.7, dt = mt - rel, live = a.ball.visible;
  if (dt > 0 && a.ball.visible) { if (dt < ft) { const rp = a.relPos.get(m); if (rp) a.ball.position.copy(MO.ballFlight(rp.p, dt, ft, CATCH_W)); } else a.ball.visible = false; }
  const c = world.camera; c.updateMatrixWorld(); _fr.setFromProjectionMatrix(_pm.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); _sp.center.set(19.6, 0.7, 0); _sp.radius = 0.9;
  if (!_fr.intersectsSphere(_sp)) { p.used = false; p.root.visible = false; p.ball.visible = false; return; }
  p.showBall = dt >= ft && live; p.update(clamp(dt - ft, -2.0, 1.6), { clock: ctx.t });
}

// ─────────────── 動態模糊 ───────────────
// 真的攝影機快門會打開一小段時間：手臂甩得很快的那幾格，把快門期間的動作多畫幾次再平均。慢動作（動作速度慢）自然就不糊
const SHUTTER = 1 / 110, _q0 = new THREE.Vector3();
const FAST = S => [S.rArm.hand, S.rArm.elbow, S.lArm.hand, S.lArm.elbow, S.rLeg.toe, S.lLeg.toe, S.head].concat(S.bat ? [S.bat.knob.clone().addScaledVector(S.bat.d, 0.84)] : []);
function blurCount() {
  if (ctx.noBlur) return 1;
  const vs = ctx.views && ctx.views.length ? ctx.views : null; let mx = 0;
  const px = (p, q, a) => { const f = (c, w, h) => { _q0.copy(p).project(c); if (_q0.z > 1) return; const x = _q0.x, y = _q0.y; _q0.copy(q).project(c); if (Math.abs(x) > 1.3 && Math.abs(_q0.x) > 1.3 || Math.abs(y) > 1.3 && Math.abs(_q0.y) > 1.3) return; mx = Math.max(mx, Math.hypot((_q0.x - x) * w / 2, (_q0.y - y) * h / 2)); };
    if (vs) vs.forEach((v, i) => { if (v.show.includes(a.slot) || a.slotNum !== undefined && v.show.includes(a.slotNum)) f(viewCams[i], v.rect[2], v.rect[3]); }); else f(world.camera, W, H); };
  for (const a of actors) {
    if (!a.used || !a._o || !a.S || !(a.rate > 0.12)) continue;
    const d = a.rate * SHUTTER / 2, s0 = FAST(a.solveAt(a.mt - d, a._o)), s1 = FAST(a.solveAt(a.mt + d, a._o)); s0.forEach((p, i) => px(p, s1[i], a));
    if (a.ball.visible && a.motion.props.kind === 'pitch' && a.mt > a.motion.props.release) { const v = V3(1, 0, 0).multiplyScalar(37 * d); px(a.ball.position.clone().sub(v), a.ball.position.clone().add(v), a); }
  }
  return mx < 10 ? 1 : Math.min(26, Math.max(3, Math.ceil(mx / (mx > 45 ? 5 : 8))));
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
function draw3D() {
  setMarks(actors.map(a => a.used && a.S && a.marks ? a.marks() : null).find(Boolean));
  world.dust(actors.filter(a => a.used && a.S).flatMap(a => a.fx ? a.fx() : []).concat(ctx.dust || []));
  if (ctx.views && ctx.views.length) renderViews(); else { setOccluders(actors.filter(a => a.used && a.S && a.root.visible).map(a => a.S)); world.render(); }
}
function drawBlurred(n) {
  const live = actors.filter(a => a.used && a._o && a.S), mt0 = live.map(a => a.mt), S0 = live.map(a => a.S), focus = ctx.focus;
  world.blurBegin(n);
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) / n - 0.5) * SHUTTER;
    live.forEach((a, k) => { a.mt = mt0[k] + u * a.rate; a.update(a.mt, a._o); const w = a._ballWin; if (w && (a.mt < w[0] || a.mt >= w[1])) a.ball.visible = false; });
    if (ctx._auto) { ctx._auto.used = false; ctx._auto.root.visible = false; } autoCatcher(); draw3D(); world.sync();                    // 等這一次真的畫完，工作才不會越排越長
  }
  world.blurEnd(); live.forEach((a, k) => { a.mt = mt0[k]; a.S = S0[k]; }); ctx.focus = focus;
  // 加總的結果畫回螢幕
  const r = world.renderer;
  if (ctx.views && ctx.views.length) { clearViews(); r.setScissorTest(true); for (const v of ctx.views) { const [x, y, w, h] = v.rect; r.setViewport(x * RS, (1080 - y - h) * RS, w * RS, h * RS); r.setScissor(x * RS, (1080 - y - h) * RS, w * RS, h * RS); world.blurResolve(); } r.setScissorTest(false); r.setViewport(0, 0, 1920 * RS, 1080 * RS); }
  else world.blurResolve();
}

// ─────────────── 主渲染 ───────────────
window.renderAt = (t) => {
  const sc = timeline.scenes.find(s => t >= s.t0 && t < s.t1) || timeline.scenes[timeline.scenes.length - 1];
  if (current !== sc) {
    if (current) leave(current);
    resetForScene();
    enter(sc);
    current = sc;
  } else {
    for (const a of actors) { a.root.visible = false; a.used = false; a.ball.visible = false; if (a.medball) a.medball.visible = false; if (a.waterbag) a.waterbag.visible = false; }
    // 染色每格重設：場景只在某一段染紅（錯誤示範）時，不會殘留到後面，分段渲染的結果也一致
    for (const a of actors) { a.hero.tint('#ffffff', 0); a.hero.highlight({}); a.hero.setFace('focus'); }
  }
  fxReq = [];
  const def = SCENES[sc.id] || SCENES._default;
  const lt = t - sc.t0;
  ctx.views = null;           // 分割畫面每一格都要由場景重新設定
  ctx.viewBg = null;
  const pq0 = performance.now();
  ctx.focus = null; ctx.dust = null; ctx._auto = null; world.focusDist = 0; world.fstop = 2.4; ctx.t = t; world.sunU.uTm.value = t; ctx.lt = lt;
  def.update && def.update(lt, ctx, sc._info);
  autoCatcher();
  window.__tUpdate = performance.now() - pq0;
  for (const a of actors) if (!a.used) { a.root.visible = false; a.ball.visible = false; if (a.medball) a.medball.visible = false; if (a.waterbag) a.waterbag.visible = false; }
  // 轉場：場景交界短暫變暗
  let cv = 0;
  const idx = timeline.scenes.indexOf(sc);
  const prev = timeline.scenes[idx - 1];
  if (sc.transition !== 'cut' && prev) cv = Math.max(cv, 1 - clamp((t - sc.t0) / 0.2, 0, 1));
  const next = timeline.scenes[idx + 1];
  if (next && next.transition !== 'cut') cv = Math.max(cv, 1 - clamp((sc.t1 - t) / 0.2, 0, 1));
  if (idx === 0) cv = Math.max(cv, 1 - clamp(t / 0.8, 0, 1));
  if (idx === timeline.scenes.length - 1) cv = Math.max(cv, clamp((t - (sc.t1 - 1.2)) / 1.2, 0, 1));
  curtain.style.opacity = cv;
  updateSubs(t);
  const pq1 = performance.now();
  // 音效收集模式：只跑場景邏輯、記下擬聲字（擊球事件），不算圖
  if (window.__collect) {
    for (const r of fxReq) if (r.kind === 'word') window.__collect.push({ t, scene: sc.id, slot: r.slot, text: r.text, age: r.age });
    fxReq = [];
    return true;
  }
  { const a0 = ctx.lead && ctx.lead.used ? ctx.lead : actors.find(a => a.used && a.S); if (a0) world.setFocus(ctx.focus || a0.S.P0); }
  drawFx();
  KIT.frame(ctx, t, lt);
  // 左上角的標誌：分割畫面時收起來；被字卡或步驟列蓋到時，跟著對方的透明度淡出
  { let bo = ctx.views && ctx.views.length ? 0 : 1;
    if (bo) { const br = brandEl.getBoundingClientRect();
      for (const e of ovEl.querySelectorAll('.card, .chip, .big, .phase')) {
        const r = e.getBoundingClientRect(); if (r.width < 2 || r.right <= br.left || br.right <= r.left || r.bottom <= br.top || br.bottom <= r.top) continue;
        let a = 1; for (let q = e; q && q !== ovEl; q = q.parentElement) a *= parseFloat(getComputedStyle(q).opacity);
        bo = Math.min(bo, 1 - a);
      } }
    brandEl.style.opacity = Math.max(0, bo); if (bo < 1 && !(ctx.views && ctx.views.length)) window.__moved = (window.__moved || 0) + 1; }
  // 揚塵：守備動作自己登記；投手是前腳落地與後腳離開的那兩下
  for (const x of actors) if (x.motion) x.dirt = world.stage === 'field' && world._mound !== false && !(ctx.views && ctx.views.length);
  { const n = window.__noBlur ? 1 : blurCount(); window.__blurN = n; if (n > 1) drawBlurred(n); else draw3D(); }
  window.__tRender = performance.now() - pq1;
  return true;
};
window.timeline = timeline;
window.__missing = timeline.scenes.map(s => s.id).filter(id => !SCENES[id]);
window.__blurCount = blurCount; window.__world = world; window.__actors = actors; window.__ctx = ctx;
await Promise.all([...document.fonts].filter(f => /Noto Sans TC|Barlow/.test(f.family)).map(f => f.load().catch(() => {})));
await document.fonts.ready;
// 預熱：讓字型、貼圖、shader 都先載入
window.renderAt(0.5);
window.renderAt(0);
window.ready = true;

// 預覽模式：即時播放（含旁白音訊）
if (qs.get('play') !== null) {
  const audio = new Audio('../build/mix.mp3');
  let t0 = performance.now() - (+qs.get('play') || 0) * 1000;
  audio.currentTime = +qs.get('play') || 0;
  audio.play().catch(() => {});
  const loop = () => { const t = audio.paused ? (performance.now() - t0) / 1000 : audio.currentTime; window.renderAt(t); requestAnimationFrame(loop); };
  loop();
}
