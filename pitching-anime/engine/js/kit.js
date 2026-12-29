// 場景元件庫：用設定檔組出一個場景（演員、動作時間、鏡頭、畫面上的標示）
// 時間寫法：數字＝秒；'L2'＝第 3 句旁白開始；'L2e'＝該句結束；'L2+0.5'；'end'、'end-1'
import { makeSkip, makeMassage, makeBandER } from './warmups.js';
import * as THREE from 'three';
import { pchip, smooth, clamp, easeOut, easeInOut, lerp } from './interp.js';

let G = null;
const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
const div = (cls, html, parent, css) => { const e = document.createElement('div'); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; if (css) e.style.cssText = css; if (parent) parent.appendChild(e); return e; };
const V3 = (a) => a && a.isVector3 ? a : new THREE.Vector3(...a);
const INK = '#1b2540', OR = '#f47a22', YEL = '#ffd23f';

export function init(g) {
  G = g;
  // 全畫面效果層：速度線、衝擊閃光
  const fx = div('', '', null, 'position:absolute;inset:0;pointer-events:none');
  g.stage.insertBefore(fx, document.getElementById('ov'));
  G.speed = svgEl('svg', { width: g.W, height: g.H, viewBox: `0 0 ${g.W} ${g.H}`, style: 'position:absolute;inset:0;opacity:0' }, fx);
  G.flash = div('', '', fx, 'position:absolute;inset:0;background:#fff;opacity:0');
  G.vig = div('', '', fx, 'position:absolute;inset:0;opacity:0;background:radial-gradient(ellipse at 50% 46%, rgba(31,42,60,0) 46%, rgba(31,42,60,0.55) 100%)');
  G.req = {};
}
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function drawSpeed(kind, cx, cy, phase) {
  // 集中線（radial）或橫向流線（side）；每 2 格換一組，像手繪動畫的抖動
  seed = 1000 + Math.floor(phase) * 37 + (kind === 'side' ? 5 : 0);
  let d = '';
  if (kind === 'side') { for (let i = 0; i < 46; i++) { const y = rnd() * G.H, x = rnd() * G.W * 1.2 - 200, len = 200 + rnd() * 700, w = 2 + rnd() * 7; d += `M${x},${y} L${x + len},${y - w} L${x + len},${y + w} Z `; } }
  else { for (let i = 0; i < 70; i++) { const a = rnd() * Math.PI * 2, r0 = 330 + rnd() * 260, r1 = 1300, w = 0.006 + rnd() * 0.02; d += `M${cx + Math.cos(a) * r0},${cy + Math.sin(a) * r0 * 0.8} L${cx + Math.cos(a - w) * r1},${cy + Math.sin(a - w) * r1} L${cx + Math.cos(a + w) * r1},${cy + Math.sin(a + w) * r1} Z `; } }
  G.speed.innerHTML = `<path d="${d}" fill="#ffffff" opacity="0.42"/>`;
}
export function frame(ctx, t) {
  const r = G.req; G.req = {};
  if (r.speed) { G.speed.style.opacity = r.speed.a; drawSpeed(r.speed.kind, r.speed.cx ?? G.W / 2, r.speed.cy ?? G.H / 2, t * 15); } else G.speed.style.opacity = 0;
  G.flash.style.opacity = r.flash || 0;
  { const k = r.shake || 0, gl = document.getElementById('gl'); seed = 77 + Math.floor(t * 30); gl.style.transform = k > 0.01 ? `translate(${((rnd() - 0.5) * 22 * k).toFixed(1)}px, ${((rnd() - 0.5) * 16 * k).toFixed(1)}px) scale(${(1 + 0.012 * k).toFixed(4)})` : ''; }
  G.vig.style.opacity = r.vig || 0;
}

// ── 時間 ──
export function T(info, spec) {
  if (typeof spec === 'number') return spec;
  if (spec === undefined || spec === null) return 0;
  const m = /^(L(\d+)(e?)|end)\s*([+-]\s*[\d.]+)?$/.exec(spec);
  if (!m) throw new Error('bad time ' + spec);
  let base;
  if (m[1] === 'end') base = info.dur; else { const ln = info.lines[+m[2]] || info.lines[info.lines.length - 1] || { t0: 0, t1: info.dur }; base = m[3] ? ln.t1 : ln.t0; }
  return base + (m[4] ? parseFloat(m[4].replace(/\s/g, '')) : 0);
}
const win = (lt, a, b, fi = 0.25, fo = 0.25) => Math.min(smooth(a, a + fi, lt), 1 - smooth(b - fo, b, lt));

// ── 關節位置 ──
export function joint(actor, name) {
  const S = actor.S; if (!S) return new THREE.Vector3();
  if (typeof name === 'function') return name(S, actor);
  if (Array.isArray(name)) return new THREE.Vector3(...name);
  const mid = (a, b) => a.clone().add(b).multiplyScalar(0.5);
  switch (name) {
    case 'head': return S.head; case 'chest': return mid(S.P3, S.P2); case 'neck': return S.N1; case 'pelvis': return S.P0; case 'belly': return S.P1;
    case 'hipR': return S.rLeg.hip; case 'hipL': return S.lLeg.hip; case 'kneeR': return S.rLeg.knee; case 'kneeL': return S.lLeg.knee;
    case 'ankleR': return S.rLeg.ankle; case 'ankleL': return S.lLeg.ankle; case 'footR': return S.rLeg.ball; case 'footL': return S.lLeg.ball; case 'toeR': return S.rLeg.toe; case 'toeL': return S.lLeg.toe;
    case 'shR': return S.rArm.sh; case 'shL': return S.lArm.sh; case 'elbowR': return S.rArm.elbow; case 'elbowL': return S.lArm.elbow;
    case 'wristR': return S.rArm.wrist; case 'wristL': return S.lArm.wrist; case 'handR': return S.rArm.hand; case 'glove': { const g = actor.hero && actor.hero.gloveOn && actor.hero.glove; if (g && g.updateWorldMatrix) { g.updateWorldMatrix(true, false); return new THREE.Vector3(0.075, 0.015, 0).applyMatrix4(g.matrixWorld); } return S.lArm.hand.clone().addScaledVector(S.lArm.hd, 0.08); }
    // 出手點：離手前跟著球，離手後停在出手的位置（不跟著球飛走）
    case 'release': { const m = actor.motion, rel = m && m.props.release; return rel != null && actor.mt >= rel ? actor.releasePos(m) : actor.ball.position; }
    // 握球的手心前方：拍手指特寫用，跟著手走
    case 'grip': return S.rArm.wrist.clone().addScaledVector(S.rArm.hd, 0.105).addScaledVector(S.rArm.n, 0.045);
    case 'ball': return actor.ball.position; case 'feet': return mid(S.rLeg.ball, S.lLeg.ball); case 'med': return actor.medball ? actor.medball.position : S.P3; case 'bag': return actor.waterbag ? actor.waterbag.position : S.P3;
  }
  throw new Error('joint ' + name);
}

// ── 鏡頭 ──：相對於錨點（預設骨盆）的位置；+X 朝本壘、+Z 是三壘側（右投準備姿勢時身體正面朝這邊）
export const SHOTS = {
  wide: { anchor: 'pelvis', pos: [1.0, 0.75, 10.5], look: [0.9, 0.0, 0], fov: 26 },
  side: { anchor: 'pelvis', pos: [0.35, 0.3, 7.0], look: [0.35, 0.05, 0], fov: 24 },
  back: { anchor: 'pelvis', pos: [0.35, 0.3, -7.0], look: [0.35, 0.05, 0], fov: 24 },
  front: { anchor: 'pelvis', pos: [9.5, 0.35, 0.5], look: [0, 0.12, 0], fov: 19 },
  front34: { anchor: 'pelvis', pos: [6.0, 0.45, 4.6], look: [0.25, 0.08, 0], fov: 23 },
  back34: { anchor: 'pelvis', pos: [-5.4, 0.9, 4.4], look: [0.6, 0.0, 0], fov: 25 },
  behind: { anchor: 'pelvis', pos: [-9.0, 1.5, -0.5], look: [3.0, -0.25, 0], fov: 21 },
  top: { anchor: 'pelvis', pos: [0.5, 9.5, 0.0], look: [0.5, 0, 0], fov: 24, up: [1, 0, 0] },
  low: { anchor: 'pelvis', pos: [3.4, -0.72, 3.8], look: [0.1, 0.28, 0], fov: 30 },
  upper: { anchor: 'chest', pos: [1.3, 0.12, 4.3], look: [0.15, -0.08, 0], fov: 21 },
  arm: { anchor: 'shR', pos: [1.7, 0.3, 2.6], look: [0.05, 0.08, 0], fov: 23 },
  face: { anchor: 'head', pos: [2.0, 0.02, 1.25], look: [0, -0.02, 0], fov: 17 },
  hips: { anchor: 'pelvis', pos: [1.0, 0.12, 3.6], look: [0.12, -0.06, 0], fov: 22 },
  feet: { anchor: 'feet', pos: [0.6, 0.35, 3.6], look: [0.1, 0.16, 0], fov: 23 },
  hand: { anchor: 'wristR', pos: [1.0, 0.12, 1.15], look: [0, 0.02, 0], fov: 18 },
  // 手指特寫：側面、捕手方向、背後
  fingers: { anchor: 'grip', pos: [0.10, 0.06, 1.02], look: [0.02, 0.01, 0], fov: 20 }, fingersFront: { anchor: 'grip', pos: [0.86, 0.10, 0.62], look: [0.02, 0.01, 0], fov: 20 }, fingersBack: { anchor: 'grip', pos: [-0.92, 0.34, 0.42], look: [0.04, 0, 0], fov: 20 },
  legs: { anchor: 'pelvis', pos: [0.5, -0.2, 5.0], look: [0.4, -0.45, 0], fov: 23 },
};
const _a = new THREE.Vector3();
function anchorPos(ctx, actor, name, trackY = 0.55) {
  if (!actor || !actor.S) return new THREE.Vector3(0.3, 1.2, 0);
  const p = joint(actor, name).clone();
  if (name === 'pelvis') { const gy = actor.S.rLeg.ball.y; p.y = lerp(gy + 0.93, p.y, trackY); }
  return p;
}
// 對焦：預設對在主角骨盆；focus 指定關節、fd 指定距離（公尺）、f 是光圈（數字越大景深越深）
function setLens(ctx, key, actor, pos) { const p = Array.isArray(pos) ? new THREE.Vector3(...pos) : pos; if (key.fd) ctx.world.focusDist = key.fd; else if (key.focus && actor) ctx.world.focusDist = joint(actor, key.focus).distanceTo(p); else ctx.world.focusDist = 0; ctx.world.fstop = key.f || 2.4; }
// 一個鏡頭設定 → {pos, look, fov, up}
function camState(ctx, key, lt, actors) {
  const base = typeof key.shot === 'string' ? SHOTS[key.shot] : (key.shot || (key.abs ? key : SHOTS.side));
  if (!base) throw new Error('shot ' + key.shot);
  // 參數可以隨時間變化：to:{orbit, zoom, d, look, fov}，在 [at, until] 之間緩慢移動（推軌、環繞）
  let k = 0; if (key.to && key._until > key._at) k = easeInOut(clamp((lt - key._at) / (key._until - key._at), 0, 1));
  const P = n => key.to && key.to[n] !== undefined ? lerp(key[n] ?? (n === 'zoom' ? 1 : 0), key.to[n], k) : (key[n] ?? (n === 'zoom' ? 1 : 0));
  const vec = (n, def) => { const a = key[n] || def, b = key.to && key.to[n]; return b ? a.map((v, i) => lerp(v, b[i], k)) : a; };
  if (base.abs || key.abs) { setLens(ctx, key, null, vec('pos', base.pos)); const pos = vec('pos', base.pos), look = vec('look', base.look); return { pos, look, fov: key.to && key.to.fov ? lerp(key.fov ?? base.fov, key.to.fov, k) : key.fov ?? base.fov ?? 26, up: key.up || base.up }; }
  const actor = actors[key.a || 0];
  // loc：用球員自己的座標擺鏡頭（+X 他面對的方向、+Z 他的右手邊）
  if (key.loc && actor && actor.world) { const pos = actor.world(vec('pos')).toArray(), look = actor.world(vec('look')).toArray(); setLens(ctx, key, actor, pos); return { pos, look, fov: key.to && key.to.fov ? lerp(key.fov ?? 30, key.to.fov, k) : key.fov ?? 30, up: key.up }; }
  const A = anchorPos(ctx, actor, key.anchor || base.anchor, key.trackY ?? 0.55);
  if (key.fix) { A.set(key.fix[0], key.fix[1], key.fix[2]); }
  const orbit = (P('orbit') + (actor && actor.yaw !== undefined && !key.world ? actor.yaw : 0)) * Math.PI / 180, zoom = P('zoom'), d = vec('d', [0, 0, 0]), dl = vec('dl', [0, 0, 0]);
  const off = new THREE.Vector3(...base.pos).sub(_a.set(...base.look)).multiplyScalar(zoom).applyAxisAngle(THREE.Object3D.DEFAULT_UP, orbit);
  _a.set(...dl); if (key.rot) _a.applyAxisAngle(THREE.Object3D.DEFAULT_UP, orbit);      // rot：偏移跟著環繞角度轉，人物留在畫面同一側
  const look = new THREE.Vector3(...base.look).applyAxisAngle(THREE.Object3D.DEFAULT_UP, actor && actor.yaw !== undefined && !key.world ? orbit : 0).add(A).add(_a);
  const pos = look.clone().add(off).add(_a.set(...d));
  if (pos.y < 0.12) pos.y = 0.12;
  setLens(ctx, key, actor, pos);
  const fov = key.to && key.to.fov ? lerp(key.fov ?? base.fov, key.to.fov, k) : key.fov ?? base.fov;
  return { pos: pos.toArray(), look: look.toArray(), fov, up: key.up || base.up };
}
function prepCam(list, info) {
  const keys = (list && list.length ? list : [{ at: 0, shot: 'side' }]).map(k => ({ ...k }));
  keys.forEach((k, i) => { k._at = T(info, k.at ?? 0); k._dur = k.dur ?? (i === 0 ? 0 : 1.2); });
  keys.sort((a, b) => a._at - b._at);
  keys.forEach((k, i) => { k._until = k.until !== undefined ? T(info, k.until) : (keys[i + 1] ? keys[i + 1]._at : info.dur); });
  // 沒有指定移動的鏡頭：很慢、很慢地推近一點點，畫面不會像照片一樣停住（從正上方量角度的鏡頭不動）
  keys.forEach(k => { if (!k.to && !k.abs && !k.loc && k.shot !== 'top' && !k.hold && k._until - k._at > 2.5) k.to = { zoom: (k.zoom ?? 1) * (1 - Math.min(0.05, 0.006 * (k._until - k._at))) }; });
  return keys;
}
function evalCam(ctx, keys, lt, actors) {
  let i = 0; while (i < keys.length - 1 && lt >= keys[i + 1]._at) i++;
  const cur = camState(ctx, keys[i], lt, actors);
  if (i > 0 && keys[i]._dur > 0 && lt < keys[i]._at + keys[i]._dur) {
    const prev = camState(ctx, keys[i - 1], lt, actors), s = easeInOut((lt - keys[i]._at) / keys[i]._dur);
    const mix = (a, b) => a.map((v, j) => lerp(v, b[j], s));
    return { pos: mix(prev.pos, cur.pos), look: mix(prev.look, cur.look), fov: lerp(prev.fov, cur.fov, s), up: cur.up };
  }
  return cur;
}

function evalLead(keys, lt) { let i = 0; while (i < keys.length - 1 && lt >= keys[i + 1]._at) i++; return keys[i].a || 0; }

// ── 動作時間 ──：{pairs:[[場景時間, 動作時間]...]}、{loop:{from,to,rate,gap,at}}、數字（定格）、函式
function prepTime(spec, info) {
  if (spec === undefined) spec = { loop: { from: -1.5, to: 1.15, rate: 1, gap: 0.9 } };
  if (typeof spec === 'number') return () => spec;
  if (typeof spec === 'function') return lt => spec(lt, info);
  if (spec.pairs) {
    const ks = spec.pairs.map(([a, b]) => [T(info, a), b]).sort((p, q) => p[0] - q[0]);
    for (let i = 1; i < ks.length; i++) if (ks[i][0] <= ks[i - 1][0]) ks[i][0] = ks[i - 1][0] + 0.001;
    if (spec.linear) return lt => { if (lt <= ks[0][0]) return ks[0][1]; for (let i = 1; i < ks.length; i++) if (lt <= ks[i][0]) return lerp(ks[i - 1][1], ks[i][1], (lt - ks[i - 1][0]) / (ks[i][0] - ks[i - 1][0])); return ks[ks.length - 1][1]; };
    return pchip(ks);
  }
  if (spec.loop) {
    const L = spec.loop, at = T(info, L.at ?? 0), rate = L.rate ?? 1, span = (L.to - L.from) / rate, per = span + (L.gap ?? 0.8);
    return lt => { const u = lt - at; if (u < 0) return L.from; const c = ((u % per) + per) % per; return L.from + Math.min(c, span) * rate; };
  }
  throw new Error('bad time spec');
}
// 動作時間走多快（1＝原速）：跳接的地方（迴圈從頭開始、切鏡頭）不算進去
const rateAt = (f, lt, h) => { const m = f(lt), a = (m - f(lt - h)) / h, b = (f(lt + h) - m) / h, ok = r => Math.abs(r) < 1.9; return ok(a) && ok(b) ? (a + b) / 2 : ok(b) ? b : ok(a) ? a : 0; };
// 前後 0.45 秒平均起來幾乎沒有在動 → 1（要有呼吸），正常播放 → 0
const stillness = (f, lt) => { let s = 0; for (let i = -4; i <= 4; i++) { const t = lt + i * 0.11; s += Math.min(1, Math.abs(f(t + 0.05) - f(t - 0.05)) / 0.1); } return 1 - smooth(0.10, 0.62, s / 9); };
function resolveMotion(ctx, m) {
  if (!m || m === 'pitch') return ctx.pitch({});
  if (typeof m === 'function') return m(ctx);
  if (Array.isArray(m)) { const [kind, opt = {}] = m; if (kind === 'pitch') return ctx.pitch(opt); return ctx.motion(kind + JSON.stringify(opt), () => MOTIONS[kind](ctx, opt)); }
  if (MOTIONS[m]) return ctx.motion(m, () => MOTIONS[m](ctx, {}));
  throw new Error('motion ' + m);
}
export const MOTIONS = {
  medball: (ctx, o) => ctx.DR.makeMedballThrow(o), chestRot: (ctx) => ctx.DR.makeChestRotation(), waterbag: (ctx, o) => ctx.DR.makeWaterbag(o), skip: () => makeSkip(), massage: () => makeMassage(), bandER: () => makeBandER(), jump: (ctx, o) => ctx.DR.makeJump(o),
  hipSupine: ctx => ctx.HD.makeHipSupine(), kneeToT: ctx => ctx.HD.makeKneeToT(), finishReturn: ctx => ctx.HD.makeFinishReturn(), airplane: (ctx, o) => ctx.HD.makeAirplane(o),
};

// 守備與打擊的聲音：擊球、進手套、打到護胸、離手、踏地
function playEvents(m) { const p = m.props, o = []; if (p.swing) o.push(['swing', -0.06], ['hit', 0]); else if (p.noCatch) o.push(['thud', 0], ['step', -0.05]); else o.push(['catch', 0]); if (p.rel) o.push(['br', p.rel]); for (const f of p.fx || []) if (f.a > 0.25) o.push(['step', f.t]); return o; }

// ── 場景 ──
// 自動排版：tools/fit_layout.mjs 把每個標籤整段出現的時間都試過，選出不擋到頭、手、球、手套的位置
const plain = x => String(typeof x === 'string' ? x : '').replace(/<[^>]*>/g, '').slice(0, 12);
export const hudKey = (c, i) => `${i}:${c.kind || ''}:${plain(c.text || c.title || (c.items && c.items[0] && c.items[0].text) || (typeof c.html === 'string' ? c.html : ''))}`;
function placeStatic(c) { const f = c._fit, e = c.el; if (!e || c.kind === 'tag') return;
  if (f.col) Object.assign(e.style, { left: f.col === 'R' ? 'auto' : '60px', right: f.col === 'R' ? '60px' : 'auto', top: f.y + 'px', flexDirection: 'column', alignItems: f.col === 'R' ? 'flex-end' : 'flex-start', gap: '16px' });
  else if (f.x !== undefined) Object.assign(e.style, { right: 'auto', left: f.x + 'px', top: f.y + 'px' }); else if (f.y !== undefined) e.style.top = f.y + 'px'; }
export function scene(cfg) {
  return {
    minDur: cfg.minDur, transition: cfg.transition,
    build(el, ctx, info) {
      const st = this._st = { hud: [], svg: svgEl('svg', { width: G.W, height: G.H, viewBox: `0 0 ${G.W} ${G.H}`, style: 'position:absolute;inset:0;overflow:visible' }, el) };
      st.actors = (cfg.actors || [{}]).map(a => ({ ...a, _time: prepTime(a.time, info),
        _face: (a.face || []).map(([at, n]) => [T(info, at), n]), _hl: (a.hl || []).map(([a0, a1, map, col]) => [T(info, a0), T(info, a1), map, col]),
        _tint: a.tint ? [T(info, a.tint[0]), T(info, a.tint[1]), a.tint[2], a.tint[3] ?? 0.5] : null,
        _op: a.opacity ? pchip(a.opacity.map(([at, v]) => [T(info, at), v])) : null, _on: a.on ? [T(info, a.on[0]), T(info, a.on[1] ?? 'end')] : null }));
      st.cam = prepCam(cfg.cam, info);
      st.views = cfg.views ? cfg.views.map(v => ({ ...v, _cam: prepCam(v.cam, info) })) : null;
      if (st.views) for (const v of st.views) {
        div('vframe', '', el, `left:${v.rect[0]}px;top:${v.rect[1]}px;width:${v.rect[2]}px;height:${v.rect[3]}px`);
        if (v.cap) v._cap = div('vcap ' + (v.cap.cls || ''), v.cap.text, el, `left:${v.rect[0] + v.rect[2] / 2}px;top:${v.rect[1] + (v.cap.bottom ? v.rect[3] - 86 : 22)}px`);
      }
      const fit = (ctx.layout && ctx.layout[info.id]) || {};
      if (st.views) st.views.forEach((v, i) => { const f = fit['cap' + i]; if (f && v._cap) { v._cap.style.left = f.x + 'px'; v._cap.style.top = f.y + 'px'; } });
      (cfg.hud || []).forEach((h, i) => { const c = h; c._fit = fit[hudKey(c, i)] || null; c._at = T(info, c.at ?? 0); c._to = c.to !== undefined ? T(info, c.to) : info.dur + 1; if (c.build) c.build(el, ctx, info, st); if (c._fit) placeStatic(c); st.hud.push(c); });
    },
    update(lt, ctx, info) {
      const st = this._st; if (window.__fit) window.__st = st;
      ctx.env({ stage: cfg.stage || 'field', ...((cfg.actors || []).some(a => a.play) ? { target: false } : {}), ...(cfg.env || {}) });
      const acts = [];
      st.actors.forEach((a, i) => {
        if (a._on && (lt < a._on[0] || lt > a._on[1])) { acts.push(null); return; }
        const mt = a._time(lt);
        const A = a.play ? ctx.play(a.slot || 'p' + i, a.play, a.spot, a.opts || {}) : ctx.actor(a.slot ?? i, { colors: a.colors, cap: a.cap });
        if (!a.play) { A.setMotion(resolveMotion(ctx, a.motion)); if (a.offset) A.offset.set(a.offset[0], 0, a.offset[1]); } else A.showBall = a.showBall !== false;
        A.mt = mt; A.rate = rateAt(a._time, lt, 1 / 120);
        A._o = { showBall: a.showBall, glove: a.glove, look: a.look, ground: a.ground, clock: ctx.t + i * 2.3, alive: a.still ? 0 : stillness(a._time, lt) };
        A.update(mt, A._o);
        A._ballWin = a.ball;
        if (a.ball && (mt < a.ball[0] || mt >= a.ball[1])) A.ball.visible = false;
        let face = a.faceDefault || 'focus', prev = face, fat = -9; for (const [at, n] of a._face) if (lt >= at) { prev = face; face = n; fat = at; }
        // 眨眼：投球出手前後不眨
        const bt = (ctx.t + i * 1.7) % 4.4, busy = A.motion.props.kind === 'pitch' && mt > -0.25 && mt < 0.35;
        const blink = (!busy && bt < 0.16 && face !== 'ouch' && face !== 'closed') ? Math.sin(Math.PI * bt / 0.16) : 0;
        A.hero.setFace(face, prev, clamp((lt - fat) / 0.32, 0, 1), blink);
        const hl = {}; let hc; for (const [a0, a1, map, col] of a._hl) { const w = win(lt, a0, a1, 0.2, 0.3); if (w > 0) { for (const k in map) hl[k] = Math.max(hl[k] || 0, map[k] * w); hc = col || hc; } }
        A.hero.highlight(hl, hc);
        if (a._tint) A.hero.tint(a._tint[2], a._tint[3] * win(lt, a._tint[0], a._tint[1]));
        if (a._op) A.hero.setOpacity(a._op(lt));
        acts.push(A);
      });
      st.live = acts; ctx.lead = acts[evalLead(st.cam, lt)] || acts.find(Boolean);
      const ref = acts.filter(Boolean);
      // 音效收集模式：記下前腳落地、出手、球進手套的瞬間（動作時間跨過事件的那一格）
      if (window.__collect) for (const A of ref) {
        const m = A.motion, pm = A._pm; A._pm = { mt: A.mt, lt, sc: info.id };
        if (!pm || pm.sc !== info.id || lt <= pm.lt || Math.abs(A.mt - pm.mt) > 0.2 || A.mt <= pm.mt) continue;
        const rate = (A.mt - pm.mt) / (lt - pm.lt), evs = m.props.kind === 'play' ? playEvents(m) : m.props.kind === 'pitch' ? [['fc', m.events.FC ?? 0], ['br', m.props.release], ['catch', m.props.release + (m.props.flightTime || 0.46)]] : m.props.kind === 'jump' ? [['land', m.events.land]] : [];
        for (const [kind, ev] of evs) if (!(kind === 'catch' && A._ballWin && ev >= A._ballWin[1]) && pm.mt < ev && A.mt >= ev) window.__collect.push({ kind, rate, slot: A.slot, scene: info.id });
      }
      if (st.views) ctx.setViews(st.views.map(v => ({ rect: v.rect, show: v.show, cam: evalCam(ctx, v._cam, lt, v.show.map(s => acts.find(a => a && a.slotNum === s)).filter(Boolean).concat(ref)) })));
      else ctx.setCam(evalCam(ctx, st.cam, lt, acts.map(a => a || ref[0])));
      for (const c of st.hud) if (c.update) c.update(lt, ctx, info, st);
      if (cfg.update) cfg.update(lt, ctx, info, st);
      // 場景在自己的 update 裡才切成分割畫面時，指定了格子（view）的標記要用那一格的鏡頭再定位一次
      if (!st.views && ctx.views && ctx.views.length) for (const c of st.hud) if (c.update && c.view !== undefined) c.update(lt, ctx, info, st);
    },
  };
}
// 章節卡：背景是投手持續投球
export const chapter = (no, title, small = 'PART') => scene({
  actors: [{ time: { loop: { from: -1.3, to: 1.0, rate: 0.5, gap: 0.6 } } }],
  cam: [{ at: 0, shot: 'front34', zoom: 1.25, dl: [0, 0.2, 0], to: { orbit: 18, zoom: 1.1 } }],
  hud: [band({ at: 0.25, no, small, title })],
});
// 接力四棒的顏色：腳、骨盆、軀幹、手臂
export const RELAY = [[{ legR: 1, legL: 1 }, '#ffd23f'], [{ pelvis: 1 }, '#ff9a4d'], [{ trunk: 1 }, '#58c4ff'], [{ armR: 1 }, '#ff5d73']];
// 投影（分割畫面時指定第幾格）
function proj(ctx, st, p, view) { return (st.views || (ctx.views && ctx.views.length)) && view !== undefined ? ctx.projectView(view, p) : ctx.project(p); }
const vis = (c, lt, fi = 0.25, fo = 0.25) => win(lt, c._at, c._to, fi, fo);

// ── 畫面元件 ──
// 片頭／章節：橫的深藍色帶（上下橘色邊）
export function band(o) {
  return { ...o, build(el) { this.el = div('band', `${o.no ? `<div class="no">${o.no}</div>` : ''}<div class="tt">${o.small ? `<small>${o.small}</small>` : ''}${o.title}</div>`, el, `top:${o.y ?? 330}px;height:${o.h ?? 330}px;opacity:0`); },
    update(lt) { const a = vis(this, lt, 0.35, 0.3), s = easeOut(clamp((lt - this._at) / 0.5, 0, 1)); this.el.style.opacity = a; this.el.style.transform = `translateX(${(1 - s) * -120}px)`; } };
}
// 卡片：標題＋條列（每一條可以有自己的出現時間）
export function card(o) {
  return { ...o, kind: 'card', build(el, ctx, info) {
      const items = (o.items || []).map((it, i) => `<div class="item" data-i="${i}"><div class="ic ${it.cls || (it.n ? 'n' : '')}">${it.n ?? (it.icon ? ctx.icon(it.icon, 34, '#fff', 2.6) : it.ic ?? '')}</div><div>${it.text}${it.sub ? `<small>${it.sub}</small>` : ''}</div></div>`).join('');
      this.el = div('card', `${o.title ? `<h3>${o.small ? `<small>${o.small}</small>` : ''}${o.title}</h3>` : ''}<div class="items">${items}</div>${o.html || ''}`, el, `left:${o.x ?? 110}px;top:${o.y ?? 150}px;${o.w ? `width:${o.w}px;` : ''}opacity:0`);
      this.its = [...this.el.querySelectorAll('.item')]; this.itAt = (o.items || []).map(it => it.at !== undefined ? T(info, it.at) : this._at);
    },
    update(lt) {
      const a = vis(this, lt), s = easeOut(clamp((lt - this._at) / 0.4, 0, 1)); this.el.style.opacity = a; this.el.style.transform = `translateY(${(1 - s) * 30}px)`;
      this.its.forEach((e, i) => { const k = easeOut(clamp((lt - this.itAt[i]) / 0.35, 0, 1)); e.style.opacity = k; e.style.transform = `translateX(${(1 - k) * -26}px)`; });
    } };
}
// 標籤的位置修正：不跑出畫面、不壓到下方字幕、也不蓋到左上角的標誌
function keepClear(el, x, y, ctx, fixed) {
  let w = fixed ? el._w : 0, h = fixed ? el._h : 0;
  if (!w) { w = el.offsetWidth / 2 || 110; h = el.offsetHeight / 2 || 31; if (fixed && el.offsetWidth) { el._w = w; el._h = h; } }
  const x0 = x, y0 = y;
  x = clamp(x, w + 16, G.W - w - 16); y = clamp(y, h + 16, 940 - h);
  if (!(ctx.views && ctx.views.length) && x - w < 500 && y - h < 142) y = 142 + h;      // 左上角標誌的範圍
  if (Math.abs(x - x0) + Math.abs(y - y0) > 1) window.__moved = (window.__moved || 0) + 1;
  return [x, y];
}
// 釘在關節上的標籤（含引線與圓點）
export function tag(o) {
  return { ...o, kind: 'tag', build(el, ctx, info, st) {
      this.ln = svgEl('line', { stroke: '#ffffff', 'stroke-width': 3.5, 'stroke-linecap': 'round', opacity: 0, style: 'filter:drop-shadow(0 1px 3px rgba(8,16,36,.55))' }, st.svg);
      this.dot = svgEl('circle', { r: 9, fill: o.color || (/green/.test(o.cls || '') ? '#22a565' : OR), stroke: '#fff', 'stroke-width': 4, opacity: 0, style: 'filter:drop-shadow(0 1px 3px rgba(8,16,36,.55))' }, st.svg);
      this.el = div('tag ' + (o.cls || ''), o.text, el, 'opacity:0');
    },
    update(lt, ctx, info, st) {
      const a = vis(this, lt), A = st.live[o.a || 0];
      if (!A || a <= 0.001) { this.el.style.opacity = 0; this.ln.setAttribute('opacity', 0); this.dot.setAttribute('opacity', 0); return; }
      const p = proj(ctx, st, joint(A, o.joint), o.view), s = easeOut(clamp((lt - this._at) / 0.3, 0, 1));
      // pin: [x, y]：標籤固定在畫面上的位置，只有引線跟著關節走（關節動得很大時，標籤才不會蓋到人或跑出格子）
      const f = this._fit || o, pin = f.pin || (f === o && o.pin), [x, y] = pin ? pin : keepClear(this.el, p.x + (f.dx ?? 150) * s, p.y + (f.dy ?? -90) * s, ctx, true); if (window.__fit) this._p = [p.x, p.y];
      this.el.style.opacity = a; this.el.style.left = x + 'px'; this.el.style.top = y + 'px';
      for (const [k, v] of [['x1', p.x], ['y1', p.y], ['x2', x], ['y2', y]]) this.ln.setAttribute(k, v);
      this.ln.setAttribute('opacity', a); this.dot.setAttribute('cx', p.x); this.dot.setAttribute('cy', p.y); this.dot.setAttribute('opacity', a);
    } };
}
// 關節上的圓圈（會呼吸）
export function ring(o) {
  return { ...o, build(el, ctx, info, st) { this.c = svgEl('circle', { fill: 'none', stroke: o.color || YEL, 'stroke-width': o.sw || 8, opacity: 0 }, st.svg); this.c2 = svgEl('circle', { fill: 'none', stroke: INK, 'stroke-width': 3, opacity: 0 }, st.svg); },
    update(lt, ctx, info, st) {
      const a = vis(this, lt), A = st.live[o.a || 0]; if (!A) { this.c.setAttribute('opacity', 0); this.c2.setAttribute('opacity', 0); return; }
      const p = proj(ctx, st, joint(A, o.joint), o.view), r = (o.r || 44) * (1 + 0.10 * Math.sin(lt * 6));
      for (const c of [this.c, this.c2]) { c.setAttribute('cx', p.x); c.setAttribute('cy', p.y); c.setAttribute('opacity', a); }
      this.c.setAttribute('r', r); this.c2.setAttribute('r', r + 6);
    } };
}
// 角度：三個關節 [A, B, C]，在 B 畫出夾角與度數（3D 實際角度）
export function angle(o) {
  return { ...o, build(el, ctx, info, st) {
      this.path = svgEl('path', { fill: 'rgba(255,210,63,0.55)', stroke: INK, 'stroke-width': 4, 'stroke-linejoin': 'round', opacity: 0 }, st.svg);
      this.l1 = svgEl('line', { stroke: o.color || OR, 'stroke-width': 8, 'stroke-linecap': 'round', opacity: 0 }, st.svg); this.l2 = svgEl('line', { stroke: o.color || OR, 'stroke-width': 8, 'stroke-linecap': 'round', opacity: 0 }, st.svg);
      this.el = div('tag navy', '', el, 'opacity:0');
    },
    update(lt, ctx, info, st) {
      const a = vis(this, lt), A = st.live[o.a || 0]; if (!A || a <= 0.001) { for (const e of [this.path, this.l1, this.l2]) e.setAttribute('opacity', 0); this.el.style.opacity = 0; return; }
      const [ja, jb, jc] = o.joints.map(j => joint(A, j));
      // 度數用沒有呼吸的骨架算，數字才不會在兩個值之間跳
      const S1 = A.S; if (A._o && A._o.alive > 0 && A.offset && !A.spot) A.S = A.solveAt(A.mt, { ...A._o, alive: 0 }); const [ka, kb, kc] = o.joints.map(j => joint(A, j));
      const deg = o.value ? o.value(A.S, A) : THREE.MathUtils.radToDeg(ka.clone().sub(kb).angleTo(kc.clone().sub(kb))); A.S = S1;
      const pa = proj(ctx, st, ja, o.view), pb = proj(ctx, st, jb, o.view), pc = proj(ctx, st, jc, o.view);
      const a1 = Math.atan2(pa.y - pb.y, pa.x - pb.x), a2 = Math.atan2(pc.y - pb.y, pc.x - pb.x); let da = a2 - a1; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      const R = o.r || 78, L = o.len || 150;
      this.path.setAttribute('d', `M${pb.x},${pb.y} L${pb.x + Math.cos(a1) * R},${pb.y + Math.sin(a1) * R} A${R},${R} 0 0 ${da > 0 ? 1 : 0} ${pb.x + Math.cos(a2) * R},${pb.y + Math.sin(a2) * R} Z`);
      const seg = (l, ang) => { l.setAttribute('x1', pb.x); l.setAttribute('y1', pb.y); l.setAttribute('x2', pb.x + Math.cos(ang) * L); l.setAttribute('y2', pb.y + Math.sin(ang) * L); l.setAttribute('opacity', a); };
      seg(this.l1, a1); seg(this.l2, a2); this.path.setAttribute('opacity', a);
      const am = a1 + da / 2; this.el.style.opacity = a;
      this.el.innerHTML = `${o.label ? o.label + ' ' : ''}<span class="num" style="font-size:42px">${Math.round(o.show ? o.show(deg) : deg)}°</span>`;
      const [lx, ly] = keepClear(this.el, pb.x + Math.cos(am) * (R + 92) + (o.dx || 0), pb.y + Math.sin(am) * (R + 70) + (o.dy || 0), ctx, false);
      this.el.style.left = lx + 'px'; this.el.style.top = ly + 'px';
    } };
}
// 箭頭：from → tip（關節名稱或世界座標），畫出來的過程有動畫；bend 讓箭頭彎曲
export function arrow(o) {
  return { ...o, build(el, ctx, info, st) {
      this.p0 = svgEl('path', { fill: 'none', stroke: '#fff', 'stroke-width': (o.sw || 16) + 10, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0 }, st.svg);
      this.p = svgEl('path', { fill: 'none', stroke: o.color || OR, 'stroke-width': o.sw || 16, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0 }, st.svg);
      this.h0 = svgEl('path', { fill: '#fff', stroke: '#fff', 'stroke-width': 10, 'stroke-linejoin': 'round', opacity: 0 }, st.svg); this.h = svgEl('path', { fill: o.color || OR, opacity: 0 }, st.svg);
    },
    update(lt, ctx, info, st) {
      const a = vis(this, lt), A = st.live[o.a || 0]; if (a <= 0.001 || !A) { for (const e of [this.p, this.p0, this.h, this.h0]) e.setAttribute('opacity', 0); return; }
      const P = q => (Array.isArray(q) && q.length === 2) ? { x: q[0], y: q[1] } : proj(ctx, st, o.rel ? joint(A, o.rel).clone().add(V3(q)) : joint(A, q), o.view);
      const p0 = P(o.from), p1 = P(o.tip), k = easeOut(clamp((lt - this._at) / (o.draw || 0.5), 0, 1));
      const mx = (p0.x + p1.x) / 2, my = (p0.y + p1.y) / 2, nx = -(p1.y - p0.y), ny = p1.x - p0.x, b = o.bend || 0;
      const cx = mx + nx * b, cy = my + ny * b;
      const q = s => ({ x: (1 - s) * (1 - s) * p0.x + 2 * s * (1 - s) * cx + s * s * p1.x, y: (1 - s) * (1 - s) * p0.y + 2 * s * (1 - s) * cy + s * s * p1.y });
      const e = q(k), e0 = q(Math.max(0, k - 0.05)), ang = Math.atan2(e.y - e0.y, e.x - e0.x), hs = (o.sw || 16) * 1.9;
      let d = `M${p0.x},${p0.y}`; for (let i = 1; i <= 20; i++) { const pt = q(k * i / 20); d += ` L${pt.x},${pt.y}`; }
      const head = `M${e.x + Math.cos(ang) * hs * 1.5},${e.y + Math.sin(ang) * hs * 1.5} L${e.x + Math.cos(ang + 2.2) * hs},${e.y + Math.sin(ang + 2.2) * hs} L${e.x + Math.cos(ang - 2.2) * hs},${e.y + Math.sin(ang - 2.2) * hs} Z`;
      this.p.setAttribute('d', d); this.p0.setAttribute('d', d); this.h.setAttribute('d', head); this.h0.setAttribute('d', head);
      for (const el2 of [this.p, this.p0, this.h, this.h0]) el2.setAttribute('opacity', a);
    } };
}
// 大字（關鍵詞、數字）
export function big(o) {
  return { ...o, kind: 'big', build(el) { this.el = div('big ' + (o.cls || ''), o.text, el, `left:${o.x ?? 960}px;top:${o.y ?? 300}px;font-size:${o.size || 150}px;opacity:0`); },
    update(lt) { const a = vis(this, lt, 0.12, 0.25), u = clamp((lt - this._at) / 0.3, 0, 1), s = u < 0.6 ? 1.35 - 0.45 * (u / 0.6) : 0.9 + 0.1 * ((u - 0.6) / 0.4); this.el.style.opacity = a; this.el.style.transform = `translate(-50%,-50%) scale(${s})`; } };
}
// 小標（角落）
export function chip(o) {
  return { ...o, kind: 'chip', build(el) { this.el = div('chip ' + (o.cls || ''), o.text, el, `${o.right !== undefined ? `right:${o.right}px` : `left:${o.x ?? 44}px`};top:${o.y ?? (o.right !== undefined ? 60 : 130)}px;opacity:0`); },
    update(lt) { this.el.style.opacity = vis(this, lt); } };
}
// 投球階段條：游標跟著動作時間走
export function phase(o) {
  const SEG = o.segs || [['準備', -1.6, -1.12], ['抬腿', -1.12, -0.62], ['跨步', -0.62, 0], ['落地到出手', 0, 0.145], ['收尾', 0.145, 1.0]];
  return { ...o, build(el) {
      const W = o.w || 1100; this.W = W; this.el = div('phase', '', el, `left:${o.x ?? (960 - W / 2)}px;top:${o.y ?? 70}px;width:${W}px;opacity:0`);
      const wsum = SEG.reduce((s, g) => s + (g[3] || 1), 0); let x = 0;
      this.segs = SEG.map(g => { const w = (g[3] || 1) / wsum * W, e = div('seg', g[0], this.el, `left:${x}px;width:${w}px`); const r = { e, x, w, t0: g[1], t1: g[2] }; x += w; return r; });
      this.cur = div('cur', '', this.el);
    },
    update(lt, ctx, info, st) {
      const A = st.live[o.a || 0]; this.el.style.opacity = vis(this, lt); if (!A) return; const mt = A.mt; let cx = 0;
      for (const s of this.segs) { const on = mt >= s.t0 && mt < s.t1; s.e.classList.toggle('on', on); if (mt >= s.t1) cx = s.x + s.w; else if (mt >= s.t0) cx = s.x + s.w * (mt - s.t0) / (s.t1 - s.t0); }
      this.cur.style.left = clamp(cx, 0, this.W) + 'px';
    } };
}
// 步驟列：一排膠囊，依時間一個一個亮起來（目前那個最亮）
export function steps(o) {
  return { ...o, kind: 'steps', build(el, ctx, info) {
      this.el = div('', o.items.map((it, i) => `<div class="chip" style="position:static;display:flex;align-items:center;gap:12px;background:#fff;color:#1b2540;border-radius:999px;box-shadow:0 8px 20px rgba(8,16,36,.30),0 1px 4px rgba(8,16,36,.22);font-size:${o.size || 32}px;padding:10px 24px 12px"><span class="num" style="font-size:${(o.size || 32) + 10}px;color:#f47a22">${it.n ?? i + 1}</span>${it.text}</div>`).join(''), el,
        `position:absolute;left:0;right:0;top:${o.y ?? 64}px;display:flex;justify-content:center;gap:${o.gap ?? 26}px;opacity:0`);
      this.cs = [...this.el.children]; this.ats = o.items.map(it => T(info, it.at ?? this._at));
    },
    update(lt) {
      this.el.style.opacity = vis(this, lt);
      let cur = -1; this.ats.forEach((a, i) => { if (lt >= a) cur = i; });
      this.cs.forEach((c, i) => { const on = i === cur, seen = i <= cur; c.style.opacity = seen ? 1 : 0.38; c.style.background = on ? '#f47a22' : '#fff'; c.style.color = on ? '#fff' : '#1b2540'; c.firstChild.style.color = on ? '#ffd23f' : '#f47a22'; c.style.transform = `scale(${on ? 1.08 : 1})`; });
    } };
}
// 碼表：顯示動作時間（從 t0 起算），停在 t1
export function timer(o) {
  return { ...o, build(el) { this.el = div('card', `<div style="font-size:28px;font-weight:900;color:#f47a22;letter-spacing:4px">${o.label || '經過時間'}</div><div class="num" style="font-size:${o.size || 130}px;line-height:1"><span></span><span style="font-size:0.45em;margin-left:10px;font-family:'Noto Sans TC'">秒</span></div>`, el, `left:${o.x ?? 110}px;top:${o.y ?? 150}px;opacity:0`); this.v = this.el.querySelector('span'); },
    update(lt, ctx, info, st) { const A = st.live[o.a || 0]; this.el.style.opacity = vis(this, lt); if (!A) return; this.v.textContent = clamp(A.mt - (o.t0 ?? 0), 0, (o.t1 ?? 0.145) - (o.t0 ?? 0)).toFixed(2); } };
}
// 速度線、衝擊閃光、暗角（特寫時讓視線集中）
export function speed(o) { return { ...o, update(lt) { const a = vis(this, lt, 0.08, 0.2); if (a > 0.01) G.req.speed = { a: a * (o.amount ?? 0.75), kind: o.kind || 'radial', cx: o.cx, cy: o.cy }; } }; }
export function flash(o) { return { ...o, update(lt) { const u = lt - this._at; if (u >= 0 && u < 0.35) { G.req.flash = (1 - u / 0.35) * (o.amount ?? 0.85); if (o.shake !== false) G.req.shake = 1 - u / 0.35; } } }; }
export function vignette(o) { return { ...o, update(lt) { const a = vis(this, lt, 0.4, 0.4); if (a > 0.01) G.req.vig = a * (o.amount ?? 1); } }; }
// 自訂：{build(el, ctx, info, st), update(lt, ctx, info, st)}
export function custom(o) { return o; }
// 一塊可以放任意 HTML 的浮層
export function html(o) {
  return { ...o, kind: 'html', build(el, ctx) { this.el = div(o.cls || '', typeof o.html === 'function' ? o.html(ctx) : o.html, el, `position:absolute;left:${o.x ?? 0}px;top:${o.y ?? 0}px;${o.w ? `width:${o.w}px;` : ''}opacity:0;${o.css || ''}`); },
    update(lt) { const a = vis(this, lt), s = easeOut(clamp((lt - this._at) / 0.4, 0, 1)); this.el.style.opacity = a; if (o.rise !== false) this.el.style.transform = `translateY(${(1 - s) * 24}px)`; } };
}
export { win, div, svgEl, vis, proj };

// 從上面看的兩條線：骨盆（橘）和肩膀（藍），加上兩者的夾角
export const sepLines = (at, to, a = 0, view, label = true) => ({ at, to, a, view,
  build(el, ctx, info, st) { const mk = c => svgEl('line', { stroke: c, 'stroke-width': 14, 'stroke-linecap': 'round', opacity: 0 }, st.svg); this.bg1 = mk('#fff'); this.bg2 = mk('#fff'); this.bg1.setAttribute('stroke-width', 24); this.bg2.setAttribute('stroke-width', 24); this.lp = mk('#f47a22'); this.ls = mk('#2f7fd6'); this.el = div('tag navy', '', el, 'opacity:0'); },
  update(lt, ctx, info, st) { const A = st.live[this.a], o = vis(this, lt); if (!A) { for (const l of [this.bg1, this.bg2, this.lp, this.ls]) l.setAttribute('opacity', 0); this.el.style.opacity = 0; return; } const S = A.S, ext = (p, q, k) => [p.clone().lerp(q, -k), q.clone().lerp(p, -k)];
    const set = (ls, a, b) => { const pa = proj(ctx, st, a, this.view), pb = proj(ctx, st, b, this.view); for (const l of ls) { l.setAttribute('x1', pa.x); l.setAttribute('y1', pa.y); l.setAttribute('x2', pb.x); l.setAttribute('y2', pb.y); l.setAttribute('opacity', o); } };
    set([this.bg1, this.lp], ...ext(S.rLeg.hip, S.lLeg.hip, 1.3)); set([this.bg2, this.ls], ...ext(S.rArm.sh, S.lArm.sh, 0.55));
    const yaw = v => Math.atan2(-v.z, v.x), d = THREE.MathUtils.radToDeg(yaw(S.pF) - yaw(S.F)), c = proj(ctx, st, S.P3, this.view);
    this.el.style.opacity = label ? o : 0; this.el.style.left = (this.pin ? this.pin[0] : c.x + (this.dx ?? 250)) + 'px'; this.el.style.top = (this.pin ? this.pin[1] : c.y + (this.dy ?? -150)) + 'px'; this.el.innerHTML = !this.num && d < 12 && S.F.x > 0.9 && S.pF.x > 0.85 ? '肩膀跟著轉過來' : `肩髖分離 <span class="num" style="font-size:42px">${Math.round(Math.max(0, d))}°</span>`; } });
// 鏡頭切到本壘後面的捕手手套：看球打進口袋、手套夾住（自動捕手會在球到的時候接住）
export const mittCam = (at, o = {}) => ({ at, dur: 0, abs: true, pos: [17.95, 0.80, 0.55], look: [19.36, 0.47, -0.13], fov: 21, f: 5, fd: 1.6, to: { pos: [18.10, 0.72, 0.40] }, ...o });
