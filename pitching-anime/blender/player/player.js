// 播放器：把算好的逐格畫面依旁白時間播放（切鏡、重疊、慢推），字卡用 kit.js，釘在人物的關節上
import * as THREE from 'three';
import * as K from './engine/js/kit.js';
import { clamp, lerp, easeInOut } from './engine/js/interp.js';
const $ = q => document.querySelector(q), J = async u => (await fetch(u, { cache: 'no-store' })).json(), V = (x, y) => new THREE.Vector3(x, y, 0), W = 1920, H = 1080;
const TL = await J('build/timeline.json'), fin = await J('content/finalize.json'); $('#brand .lv').textContent = (fin.group || '').replace(/^\d+_/, ''); $('#brand .tt').textContent = (/EP\d+/.exec(fin.file) || [''])[0];
const { SCENES } = await import('./content/scenes.js'), cv = $('#cv'), g = cv.getContext('2d', { alpha: false }); g.imageSmoothingQuality = 'high';
K.init({ stage: $('#stage'), W, H });
// 線條圖示（lucide，ISC 授權）
const IC = {}, icon = (n, size = 48, color = 'currentColor', sw = 2) => { if (!(n in IC)) { const x = new XMLHttpRequest(); x.open('GET', `node_modules/lucide-static/icons/${n}.svg`, false); x.send(); IC[n] = x.status === 200 ? x.responseText : ''; }
  return IC[n].replace(/<!--[\s\S]*?-->/g, '').replace(/width="24"/, `width="${size}"`).replace(/height="24"/, `height="${size}"`).replace(/stroke="currentColor"/, `stroke="${color}"`).replace(/stroke-width="2"/, `stroke-width="${sw}"`).replace('<svg', '<svg style="display:block"'); };
// 每個鏡頭：每一格的動作時間、關節在畫面上的位置
const PT = {}, need = new Set(); for (const s of Object.values(SCENES)) for (const c of s.cuts) for (const v of c.views || [c]) need.add(v.c);
await Promise.all([...need].map(async c => { try { PT[c] = await J(`w/points_${c}.json`); } catch (e) { console.log('MISSING points', c); } }));
const fi = (c, mt) => { const t = PT[c].t; let b = 0, e = 1e9; for (let i = 0; i < t.length; i++) { const d = Math.abs(t[i] - mt); if (d < e - 1e-7) { e = d; b = i; } } return b; };
// 補格：s1 這種開頭停住的鏡頭，同一個動作時間只用第一格
const img = new Map(), miss = new Set();
async function load(c, i) { const k = c + '/' + String(i).padStart(4, '0'); if (!img.has(k)) { const im = new Image(); im.src = `${window.WD || 'w'}/${k}.jpg`; img.set(k, im.decode().then(() => im, () => { if (!miss.has(k)) { miss.add(k); } return null; })); if (img.size > 260) img.delete(img.keys().next().value); } return img.get(k); }
// 時間寫法跟 kit 一樣；t：{loop:{from,to,rate,gap,x}}、[[場景時間, 動作時間]…]、數字
function prep(c, info, i, all) {
  const o = { ...c, _at: K.T(info, c.at ?? 0) }; o._to = all[i + 1] ? K.T(info, all[i + 1].at) : info.dur; const sp = c.t ?? 0;
  if (typeof sp === 'number') o._f = () => [[sp, 1]];
  else if (sp.loop) { const L = { rate: 1, gap: 0, x: .35, ...sp.loop }, at = L.at !== undefined ? K.T(info, L.at) : o._at, span = (L.to - L.from) / L.rate, per = span + L.gap;
    o._f = lt => { const u = lt - at; if (u < 0) return [[L.from, 1]]; const n = Math.floor(u / per), q = u - n * per, m = L.from + Math.min(q, span) * L.rate; return n > 0 && q < L.x ? [[L.to, 1], [m, easeInOut(q / L.x)]] : [[m, 1]]; }; }
  else { const P = sp.map(([a, b]) => [K.T(info, a), b]); o._f = lt => { if (lt <= P[0][0]) return [[P[0][1], 1]]; for (let i = 1; i < P.length; i++) if (lt <= P[i][0]) { const d = P[i][0] - P[i - 1][0]; return [[d < .02 ? P[i][1] : lerp(P[i - 1][1], P[i][1], (lt - P[i - 1][0]) / d), 1]]; } return [[P.at(-1)[1], 1]]; }; }
  if (c.step) { const f = o._f; o._f = lt => f(lt).map(([m, a]) => [Math.round(m / c.step) * c.step, a]); }          // 像機器人一樣一格一格跳
  return o;
}
// 慢推：z＝[開始, 結束] 倍數、o＝放大的中心（畫面比例）
const EXT = { cardF: [80, .9, 1.65] }, pan = (c, mt) => { const e = EXT[c]; if (!e || mt === undefined) return 0; const q = clamp((mt - e[1]) / (e[2] - e[1]), 0, 1); return (e[0] - 8) * q * q * (3 - 2 * q); };
const SR = /^(cardS|cardF|roll)$/, cam = (c, lt, mt) => { const z = c.z || [1, 1.035], u = clamp((lt - c._at) / Math.max(.5, c._to - c._at), 0, 1), Z = lerp(z[0], z[1], (easeInOut(u) + u) / 2); let [ox, oy] = c.o || [SR.test(c.c) ? 1 : .5, .55]; if (c.follow && mt !== undefined) { const q = clamp((mt - c.follow[0]) / (c.follow[1] - c.follow[0]), 0, 1); ox = q * q * (3 - 2 * q); } return { Z, x: ox * W * (1 - Z) - pan(c.c, mt) * Z, y: oy * H * (1 - Z) }; };
const crop = (v, mt) => { const q = [...v.crop]; if (v.move) { const u = clamp((mt - v.move[0]) / (v.move[1] - v.move[0]), 0, 1); q[0] += v.move[2] * u * u * (3 - 2 * u); } q[0] = clamp(q[0], q[2] / 2, W + pan(v.c, mt) - q[2] / 2); return q; };
const JN = { head: 'head', N1: 'neck', P3: 'chest', P2: 'chest', P1: 'pelvis', P0: 'pelvis' };
function pose(c, mt) { const P = PT[c], i = fi(c, mt), p = k => V(P.p[k][i][0] * W, P.p[k][i][1] * H), arm = s => ({ sh: p('shoulder' + s), elbow: p('elbow' + s), wrist: p('wrist' + s), hand: p(s === 'R' ? 'fing2' : 'wristL'), hd: V(0, 0), n: V(0, 0) }), leg = s => ({ hip: p('hip' + s), knee: p('knee' + s), ankle: p('ankle' + s), ball: p('toe' + s), toe: p('toe' + s) });
  const S = {}; for (const k in JN) S[k] = p(JN[k]); S.rArm = arm('R'); S.lArm = arm('L'); S.rLeg = leg('R'); S.lLeg = leg('L'); return { S, i, ball: p('ball') }; }
const ctx = { icon, project: p => ({ x: p.x * ctx.M.Z + ctx.M.x, y: p.y * ctx.M.Z + ctx.M.y }), M: { Z: 1, x: 0, y: 0 } };
let cur = null; const els = {};
function enter(sc) { const d = SCENES[sc.id]; if (!els[sc.id]) { const el = document.createElement('div'); el.className = 'scene'; $('#ov').appendChild(el); els[sc.id] = el; const info = sc._i = { ...sc, dur: sc.t1 - sc.t0, lines: sc.lines.map(l => ({ ...l, t0: l.t0 - sc.t0, t1: l.t1 - sc.t0 })) };
    const st = sc._st = { live: [null], svg: K.svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, style: 'position:absolute;inset:0;overflow:visible' }, el) }; sc._c = d.cuts.map((c, i) => c.views ? { ...prep(c, info, i, d.cuts), views: c.views.map(v => ({ ...prep({ ...v, at: c.at }, info, i, d.cuts) })) } : prep(c, info, i, d.cuts));
    sc._h = (d.hud || []).flat().map(h => { h._at = K.T(info, h.at ?? 0); h._to = h.to !== undefined ? K.T(info, h.to) : info.dur + 1; if (h.build) h.build(el, ctx, info, st); return h; }); } els[sc.id].classList.add('on'); }
async function paint(c, lt, a, clip) { // 畫一個鏡頭（含循環的重疊）
  const L = c._f(lt), D = []; for (const [m, al] of L) { if (!c.blend) { D.push([m, al, fi(c.c, m)]); continue; } const t = PT[c.c].t; let j = t.findIndex(x => x > m + 1e-9) - 1; if (j < 0) j = m <= t[0] ? 0 : t.length - 1; const w = j < t.length - 1 ? clamp((m - t[j]) / (t[j + 1] - t[j]), 0, 1) : 0; D.push([m, al, j]); if (w > .02) D.push([m, al * w, j + 1]); }
  for (const [m, al, i] of D) { const { Z, x, y } = cam(c, lt, m), im = await load(c.c, i), ex = EXT[c.c] && im ? await load(c.c + '_x', i) : null; g.save(); if (clip) { g.beginPath(); g.roundRect(...clip.r, 18); g.clip(); } g.globalAlpha = a * al; if (c.look) g.filter = c.look;
    if (clip) { const [X, Y, w, h] = clip.r, q = crop(c, m); /* q＝[中心 x, 中心 y, 寬] 取景 */ const s = w / q[2] * Z; g.setTransform(s, 0, 0, s, X + w / 2 - q[0] * s, Y + h / 2 - q[1] * s); } else g.setTransform(Z, 0, 0, Z, x, y);
    if (im) { g.drawImage(im, 0, 0, W, H); if (ex) g.drawImage(ex, 1, 0, EXT[c.c][0] + 7, H, W - 7, 0, EXT[c.c][0] + 7, H); /* 窄條從 W−8 開始，多疊 7 個像素就不會有接縫 */ } else { g.filter = 'none'; g.fillStyle = '#31475c'; g.fillRect(0, 0, W, H); { const b = new Image(); b.src = `pv/plate_${c.c}.jpg`; try { await b.decode(); g.drawImage(b, 0, 0, W, H); } catch (e) {} } const s = pose(c.c, m).S; g.strokeStyle = '#fff'; g.lineWidth = 16; g.lineCap = 'round'; const ln = (...p) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); g.stroke(); }; ln(s.head, s.N1, s.P3, s.P0); ln(s.rArm.wrist, s.rArm.elbow, s.rArm.sh, s.lArm.sh, s.lArm.elbow, s.lArm.wrist); ln(s.rLeg.toe, s.rLeg.ankle, s.rLeg.knee, s.rLeg.hip, s.lLeg.hip, s.lLeg.knee, s.lLeg.ankle, s.lLeg.toe); g.font = '900 40px sans-serif'; g.fillStyle = '#fff'; g.fillText(c.c, s.head.x + 60, s.head.y); }
    g.restore(); if (c.tint) { g.save(); if (clip) { g.beginPath(); g.roundRect(...clip.r, 18); g.clip(); } g.globalCompositeOperation = 'multiply'; g.globalAlpha = a * c.tint[1]; g.fillStyle = c.tint[0]; g.fillRect(0, 0, W, H); g.restore(); } } }
const subs = $('#subs'); let last = null;
window.draw = async (f) => { const t = f / TL.fps, sc = TL.scenes.find(s => t >= s.t0 - 1e-6 && t < s.t1 - 1e-6) || TL.scenes.at(-1); if (cur !== sc) { if (cur) els[cur.id].classList.remove('on'); enter(sc); cur = sc; } const lt = t - sc.t0, C = sc._c; let i = 0; while (i < C.length - 1 && lt >= C[i + 1]._at - 1e-6) i++;
  const c = C[i], fd = c.fade ?? .3; g.fillStyle = '#16233b'; g.fillRect(0, 0, W, H); const k = i && fd ? clamp((lt - c._at) / fd, 0, 1) : 1; if (k < 1) { const b = C[i - 1]; if (b.views) for (const v of b.views) await paint({ ...v, _at: b._at, _to: b._to }, lt, 1, { r: v.rect}); else await paint(b, lt, 1); }
  const a = easeInOut(k); if (c.views) { if (k < 1) { g.save(); g.globalAlpha = a; g.fillStyle = '#16233b'; g.fillRect(0, 0, W, H); g.restore(); } for (const v of c.views) await paint({ ...v, _at: c._at, _to: c._to }, lt, a, { r: v.rect}); } else await paint(c, lt, a);
  // 字卡：關節位置跟著主鏡頭
  const m = (c.views ? c.views[0] : c), L = m._f(lt), mt = L[L.length - 1][0], po = pose(m.c, mt), A = { S: po.S, mt, offset: null, _o: {}, ball: { position: po.ball }, motion: { props: { release: 1.466, kind: 'pitch' } }, releasePos: () => pose(m.c, 1.467).ball };
  ctx.M = c.views ? (() => { const v = m, [X, Y, w, h] = v.rect, q = crop(v, mt), s = w / q[2] * cam({ ...v, _at: c._at, _to: c._to }, lt).Z; return { Z: s, x: X + w / 2 - q[0] * s, y: Y + h / 2 - q[1] * s }; })() : cam(c, lt, mt); ctx.t = t; ctx.cut = m.c; sc._st.live = [A];
  for (const h of sc._h) if (h.update) h.update(lt, ctx, sc._i, sc._st); K.frame(ctx, t); 
  const ix = TL.scenes.indexOf(sc), nx = TL.scenes[ix + 1], pv = TL.scenes[ix - 1]; let o = 0; if (pv && sc.transition !== 'cut') o = Math.max(o, 1 - clamp((t - sc.t0) / .2, 0, 1)); if (nx && nx.transition !== 'cut') o = Math.max(o, 1 - clamp((sc.t1 - t) / .2, 0, 1)); if (!ix) o = Math.max(o, 1 - clamp(t / .8, 0, 1)); if (!nx) o = Math.max(o, clamp((t - (sc.t1 - 1.2)) / 1.1, 0, 1)); $('#curtain').style.opacity = o;
  const s = TL.subtitles.find(x => t >= x.t0 && t < x.t1), tx = s ? s.text : ''; if (tx !== last) { subs.innerHTML = tx ? `<div class="sub">${tx.replace(/「([^」]+)」/g, '<em>「$1」</em>')}</div>` : ''; last = tx; } if (s) subs.style.opacity = clamp((t - s.t0) / .12, 0, 1) * clamp((s.t1 - t) / .08, 0, 1);
  // 左上角標誌：被字卡蓋到就淡出
  { let bo = c.views ? 0 : 1; const br = $('#brand').getBoundingClientRect(); for (const e of els[sc.id].querySelectorAll('.card,.chip,.big,.phase,.tag')) { const r = e.getBoundingClientRect(); if (r.width < 2 || r.right <= br.left || br.right <= r.left || r.bottom <= br.top || br.bottom <= r.top) continue; let a = 1; for (let q = e; q && q.id !== 'ov'; q = q.parentElement) a *= parseFloat(getComputedStyle(q).opacity); bo = Math.min(bo, 1 - a); } $('#brand').style.opacity = bo; }
  return { id: sc.id, c: m.c, mt, L }; };
// 前腳落地、出手的時刻（給音效用）
window.events = () => { const E = []; for (const sc of TL.scenes) { enter(sc); let p = null; for (let t = 0; t < sc.t1 - sc.t0; t += 1 / 60) { let i = 0; while (i < sc._c.length - 1 && t >= sc._c[i + 1]._at) i++; const c = sc._c[i], m = (c.views || [c])[0], L = m._f(t), mt = L.at(-1)[0]; if (p && p.i === i && mt > p.mt && mt - p.mt < .2 && /^(card|b34|behind|wide|face|feet|bar|s1|s2|diag|roll)/.test(m.c)) for (const [k, e] of m.c === 'roll' ? [['fc', 1.8625], ['br', 1.976]] : [['fc', 1.352], ['br', 1.466]]) if (p.mt < e && mt >= e) E.push({ t: +(sc.t0 + t).toFixed(3), kind: k, rate: +((mt - p.mt) * 60).toFixed(3), scene: sc.id }); p = { i, mt }; } els[sc.id].classList.remove('on'); } cur = null; return E; };
window.uses = () => { const U = {}; for (const sc of TL.scenes) { enter(sc); els[sc.id].classList.remove('on'); for (let t = 0; t < sc.t1 - sc.t0; t += 1 / 30) { let i = 0; while (i < sc._c.length - 1 && t >= sc._c[i + 1]._at) i++; for (const m of sc._c[i].views || [sc._c[i]]) for (const [mt] of m._f(t)) { const q = fi(m.c, mt), u = (U[m.c] ??= new Set()); u.add(q); if (m.blend) for (const z of [q - 1, q + 1]) if (z >= 0 && z < PT[m.c].t.length) u.add(z); } } } cur = null; return Object.fromEntries(Object.entries(U).map(([k, v]) => [k, [...v].sort((a, b) => a - b)])); };
window.missed = () => [...miss];
await Promise.all([...document.fonts].filter(f => /Noto Sans TC|Barlow/.test(f.family)).map(f => f.load().catch(() => {}))); await document.fonts.ready; window.N = Math.round(TL.duration * TL.fps); window.ready = true;
