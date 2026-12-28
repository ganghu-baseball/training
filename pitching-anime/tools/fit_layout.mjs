// 自動排版：把每個標籤、小標、字卡在「整段出現時間」裡的位置都試過，選出不擋到頭、手、球、手套、膝蓋和腳的位置
// 用法（在 epN/ 裡）：node tools/fit_layout.mjs [step=0.25] [場景,場景…]   → content/layout.json（只寫需要移動的）
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import fs from 'fs'; import path from 'path';
const tl = JSON.parse(fs.readFileSync('build/timeline.json', 'utf8')), step = +(process.argv[2] || 0.25), only = process.argv[3] ? process.argv[3].split(',') : null;
const OUT = 'content/layout.json', old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {}, scenes = tl.scenes.filter(s => !only || only.includes(s.id));
fs.writeFileSync(OUT, JSON.stringify(Object.fromEntries(Object.entries(old).filter(([k]) => only && !only.includes(k))), null, 1));      // 從原本的位置開始量
const srv = await serve(path.resolve('.'), 8800 + process.pid % 190), NP = +(process.env.PAGES || 1);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function collect(list) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), out = {}; page.on('pageerror', e => console.log('PAGEERR', e.message));
  await page.goto(`http://localhost:${srv.address().port}/engine/index.html`); await page.waitForFunction(() => window.ready === true, null, { timeout: 180000 });
  await page.evaluate(async () => {
    window.__fit = 1; window.__noBlur = 1; window.__world.renderer.render = () => {}; const K = await import('./js/kit.js'); const X = new Map();
    const op = el => { let a = 1; for (let e = el; e && e.id !== 'stage'; e = e.parentElement) a *= parseFloat(getComputedStyle(e).opacity); return a; }, R = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(v => Math.round(v)); };
    const PARTS = { 頭: [S => S.head, 0.105], 球: [(S, a) => a.ball.visible ? a.ball.position : null, 0.045], 投球手: [S => S.rArm.hand, 0.075], 手套: [(S, a) => a.hero.gloveOn ? K.joint(a, 'glove') : S.lArm.hand, 0.12], 手肘: [S => S.rArm.elbow, 0.05], 後膝: [S => S.rLeg.knee, 0.07], 前膝: [S => S.lLeg.knee, 0.07], 後腳: [S => S.rLeg.ball, 0.09], 前腳: [S => S.lLeg.ball, 0.09], 胸: [S => S.P3, 0.14], 骨盆: [S => S.pelvis || S.P0, 0.13] };
    window.__grab = () => {
      const st = window.__st, ctx = window.__ctx, body = [], items = [], vs = ctx.views && ctx.views.length ? ctx.views : null, f = [];
      for (const a of window.__actors) { if (!a.used || !a.S || !a.root.visible) continue;
        const vis = vs ? vs.map((v, i) => v.show.some(x => x === a.slotNum || x === a.slot) ? i : -1).filter(i => i >= 0) : [null];
        for (const vi of vis) for (const n in PARTS) { let p; try { p = PARTS[n][0](a.S, a); } catch (e) {} if (!p) continue; const P = v => vi === null ? ctx.project(v) : ctx.projectView(vi, v), q = P(p); if (q.vis === false) continue;
          const c = p.clone(), k = PARTS[n][1], e1 = P(c.clone().add(new p.constructor(0, k, 0))), e2 = P(c.clone().add(new p.constructor(k, 0, 0))), e3 = P(c.clone().add(new p.constructor(0, 0, k))), r = Math.max(...[e1, e2, e3].map(e => Math.hypot(e.x - q.x, e.y - q.y)));
          let cx = q.x, cy = q.y; if (vi !== null) { const [x, y, w, h] = vs[vi].rect; if (cx < x - r || cx > x + w + r || cy < y - r || cy > y + h + r) continue; } if (cx < -r || cx > 1920 + r || cy < -r || cy > 1080 + r) continue; body.push([n, Math.round(cx), Math.round(cy), Math.round(r)]); } }
      const add = (key, kind, el, o, extra = {}) => { if (!el) return; const a = op(el); if (a < 0.3) return; if (!X.has(el)) X.set(el, { w: el.offsetWidth, h: el.offsetHeight }); const z = X.get(el); if (el.offsetWidth) { z.w = el.offsetWidth; z.h = el.offsetHeight; } if (!z.w || !z.h || z.w > 1500) { if (kind !== 'steps') return; } items.push({ key, kind, r: R(el), w: z.w, h: z.h, ...extra }); };
      (st.hud || []).forEach((c, i) => { const key = K.hudKey(c, i);
        if (c.kind === 'steps') { if (c.el && op(c.el) >= 0.3) { const rs = [...c.el.children].map(R), u = [Math.min(...rs.map(r => r[0])), Math.min(...rs.map(r => r[1])), Math.max(...rs.map(r => r[2])), Math.max(...rs.map(r => r[3]))]; items.push({ key, kind: 'steps', r: u, w: u[2] - u[0], h: u[3] - u[1], cw: Math.max(...[...c.el.children].map(e => e.offsetWidth)), n: rs.length }); } return; }
        if (c.kind === 'tag') { if (c._p) add(key, 'tag', c.el, c, { p: c._p.map(Math.round), o: [c.dx ?? 150, c.dy ?? -90], pin: c.pin, view: vs ? c.view : undefined, joint: typeof c.joint === 'string' ? c.joint : '' }); return; }
        if (c.kind === 'html' && (c.x === undefined || c.y === undefined)) { for (const e of c.el ? c.el.querySelectorAll('.tag,.card,.chip') : []) add('fix', 'fix', e, c); return; }
        add(c.kind && !c.lock ? key : 'fix', c.kind && !c.lock ? c.kind : 'fix', c.el, c); });
      (st.views || []).forEach((v, i) => add('cap' + i, 'cap', v._cap, v, { view: i }));
      const seen = new Set(items.map(i => i.r.join())); document.querySelectorAll('#ov .scene.on .vcap').forEach(e => { if (op(e) > 0.3 && !seen.has(R(e).join())) items.push({ key: 'fix', kind: 'fix', r: R(e) }); });
      const cap = document.querySelector('#subs .sub'), br = document.getElementById('brand'); if (cap && op(cap) > 0.3) f.push([...R(cap)]); if (br && op(br) > 0.3) f.push([...R(br)]);
      return { body, items, fixed: f, views: vs ? vs.map(v => v.rect) : null };
    };
  });
  for (const sc of list) { const fr = []; for (let t = sc.t0 + 0.12; t < sc.t1 - 0.05; t += step) fr.push(await page.evaluate(tt => { window.renderAt(tt); return window.__grab(); }, t)); out[sc.id] = fr; }
  await page.close(); return out;
}
const lists = Array.from({ length: NP }, () => []); [...scenes].sort((a, b) => (b.t1 - b.t0) - (a.t1 - a.t0)).forEach(s => lists.sort((a, b) => a.reduce((x, y) => x + y.t1 - y.t0, 0) - b.reduce((x, y) => x + y.t1 - y.t0, 0))[0].push(s));
const data = process.env.LOAD ? JSON.parse(fs.readFileSync(process.env.LOAD, 'utf8')) : Object.assign({}, ...await Promise.all(lists.map(collect))); await browser.close(); srv.close(); if (process.env.DUMP) fs.writeFileSync(process.env.DUMP, JSON.stringify(data));

// ── 選位置 ──
const W = { 頭: 3, 球: 3, 投球手: 2.5, 手套: 2.2, 手肘: 0.8, 後膝: 0.8, 前膝: 0.8, 後腳: 1.0, 前腳: 1.0, 胸: 0.35, 骨盆: 0.3 }, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), OWN = { glove: '手套', handR: '投球手', ball: '球', elbowR: '手肘', kneeR: '後膝', kneeL: '前膝', footR: '後腳', footL: '前腳', chest: '胸', pelvis: '骨盆' };
const inter = (a, b, pad = 6) => { const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]) + pad, h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]) + pad; return w > 0 && h > 0 ? Math.min(1, w / 60) * Math.min(1, h / 40) : 0; };
const circ = (R, x, y, r) => { const d = Math.hypot(Math.max(R[0] - x, 0, x - R[2]), Math.max(R[1] - y, 0, y - R[3])); return d >= r ? 0 : 1 - d / r; };
const seg = (p, q, x, y, r) => { const vx = q[0] - p[0], vy = q[1] - p[1], u = clamp(((x - p[0]) * vx + (y - p[1]) * vy) / (vx * vx + vy * vy + 1e-6), 0, 1); return Math.hypot(p[0] + u * vx - x, p[1] + u * vy - y) < r * 0.75 ? 1 : 0; };
const rectAt = (it, c, fr) => {                                             // 這個候選位置在這一格的外框
  if (it.kind === 'fix' || c === null) return it.r;
  if (it.kind === 'tag') { let x, y; const w = it.w / 2, h = it.h / 2; if (c.pin) [x, y] = c.pin; else { x = clamp(it.p[0] + c.dx, w + 16, 1904 - w); y = clamp(it.p[1] + c.dy, h + 16, 940 - h); if (!fr.views && x - w < 500 && y - h < 142) y = 142 + h; } return [x - w, y - h, x + w, y + h]; }
  if (it.kind === 'steps' && c.col) { const w = it.cw * 1.08, h = it.n * (it.h / 1.08 + 16); return c.col === 'R' ? [1860 - w, c.y, 1860, c.y + h] : [60, c.y, 60 + w, c.y + h]; }
  if (it.kind === 'steps') return [it.r[0], c.y, it.r[2], c.y + it.h];
  if (it.kind === 'big' || it.kind === 'cap') { const oy = it.kind === 'big' ? it.h / 2 : 0; return [c.x - it.w / 2, c.y - oy, c.x + it.w / 2, c.y - oy + it.h]; }
  return [c.x, c.y, c.x + it.w, c.y + it.h];
};
const layout = {}, report = [];
for (const sc of scenes) {
  const frs = data[sc.id], by = new Map(); frs.forEach((f, i) => f.items.forEach(it => { if (it.key === 'fix') return; if (!by.has(it.key)) by.set(it.key, []); by.get(it.key).push([i, it]); }));
  const chosen = new Map(), order = [...by.keys()].sort((a, b) => ({ steps: 0, cap: 1, card: 2, big: 3, chip: 4, html: 5, tag: 6 }[by.get(a)[0][1].kind] - { steps: 0, cap: 1, card: 2, big: 3, chip: 4, html: 5, tag: 6 }[by.get(b)[0][1].kind]));
  const cost = (key, c, detail) => { let s = 0; const L = by.get(key);
    for (const [i, it] of L) { const fr = frs[i], R = rectAt(it, c, fr); let k = 0;
      for (const [n, x, y, r] of fr.body) { const v = circ(R, x, y, r) * W[n]; if (v) { k += v; if (detail) detail[n] = (detail[n] || 0) + 1 / L.length; } }
      for (const f of fr.fixed) k += 4 * inter(R, f); for (const o of fr.items) if (o !== it && !(o.key === key)) k += 4 * inter(R, chosen.has(o.key) ? rectAt(o, chosen.get(o.key), fr) : o.r);
      const b = it.view !== undefined && fr.views && fr.views[it.view] ? [fr.views[it.view][0] + 8, fr.views[it.view][1] + 8, fr.views[it.view][0] + fr.views[it.view][2] - 8, fr.views[it.view][1] + fr.views[it.view][3] - 8] : [12, 12, 1908, 1068]; k += (Math.max(0, b[0] - R[0]) + Math.max(0, R[2] - b[2]) + Math.max(0, b[1] - R[1]) + Math.max(0, R[3] - b[3])) / 25;
      if (it.kind === 'tag') { const q = [(R[0] + R[2]) / 2, (R[1] + R[3]) / 2]; for (const [n, x, y, r] of fr.body) if (W[n] > 2 && n !== OWN[it.joint] && Math.hypot(x - it.p[0], y - it.p[1]) > r * 1.1) k += 0.9 * seg(it.p, q, x, y, r); }
      s += k; } return s / L.length; };
  for (let pass = 0; pass < 2; pass++) for (const key of order) {
    const it = by.get(key)[0][1], frame = frs[by.get(key)[0][0]], c0 = chosen.get(key) || null, base = cost(key, null); if (pass && !c0 && cost(key, null) < 0.06) continue; if (!pass && base < 0.06) { continue; }
    const C = [];
    if (it.kind === 'tag') { const o = it.pin ? [0, -150] : it.o; for (const r of [110, 150, 190, 230, 280, 330, 390, 450, 520]) for (let a = 0; a < 24; a++) { const dx = Math.round(Math.cos(a * Math.PI / 12) * (r + it.w * 0.32)), dy = Math.round(Math.sin(a * Math.PI / 12) * r); C.push([{ dx, dy }, 0.00035 * Math.hypot(dx - o[0], dy - o[1]) + 0.0005 * Math.max(0, Math.hypot(dx, dy) - 330)]); }
      const v = it.view !== undefined && frame.views ? frame.views[it.view] : [0, 40, 1920, 890]; const ps = by.get(key).map(([, i]) => i.p), mx = ps.reduce((s, p) => s + p[0], 0) / ps.length, my = ps.reduce((s, p) => s + p[1], 0) / ps.length;
      for (let x = v[0] + it.w / 2 + 24; x <= v[0] + v[2] - it.w / 2 - 24; x += 55) for (let y = v[1] + it.h / 2 + 20; y <= Math.min(930, v[1] + v[3]) - it.h / 2 - 12; y += 55) C.push([{ pin: [Math.round(x), Math.round(y)] }, 0.10 + 0.0003 * Math.hypot(x - mx, y - my)]); }
    else if (it.kind === 'steps') { for (const y of [64, 866]) C.push([{ y }, 0.02]); for (const col of ['L', 'R']) for (const y of col === 'L' ? [160, 300, 440, 560] : [70, 200, 340, 480, 600]) C.push([{ col, y }, 0.10 + 0.0001 * y]); }
    else { const v = it.kind === 'cap' && frame.views ? frame.views[it.view] : null, mid = it.kind === 'big' || it.kind === 'cap', x0 = mid ? (it.r[0] + it.r[2]) / 2 : it.r[0], y0 = it.kind === 'big' ? (it.r[1] + it.r[3]) / 2 : it.r[1], [ax, ay, bx, by_] = v ? [v[0] + 22, v[1] + 22, v[0] + v[2] - 22, v[1] + v[3] - 22] : [60, 60, 1860, 930], ox = mid ? it.w / 2 : 0, oy = it.kind === 'big' ? it.h / 2 : 0;
      const xs = v ? [ax, (ax + bx - it.w) / 2, bx - it.w] : [ax, 210, 360, 510, 660, (1920 - it.w) / 2, bx - it.w - 300, bx - it.w - 150, bx - it.w, x0 - ox], ys = v ? [ay, by_ - it.h] : [ay, 150, 230, 310, 400, 490, 580, 670, 760, 840, by_ - it.h, y0 - oy];
      for (const x of xs) for (const y of ys) if (x >= ax - 1 && x + it.w <= bx + 1 && y >= ay - 1 && y + it.h <= by_ + 1) C.push([{ x: Math.round(x + ox), y: Math.round(y + oy) }, 0.00015 * Math.hypot(x + ox - x0, y + oy - y0)]); }
    let best = [null, base]; for (const [c, pen] of C) { const v = cost(key, c) + pen; if (v < best[1] - 1e-9) best = [c, v]; }
    if (best[0] && best[1] < base - 0.05) chosen.set(key, best[0]); else chosen.delete(key);
    if (pass) { const d = {}; cost(key, chosen.get(key) || null, d); report.push([sc.id, key, base, chosen.has(key) ? best[1] : base, JSON.stringify(chosen.get(key) || '不動'), Object.entries(d).filter(([, v]) => v > 0.04).map(([n, v]) => n + Math.round(v * 100) + '%').join(' ')]); }
  }
  if (chosen.size) layout[sc.id] = Object.fromEntries([...chosen].map(([k, c]) => [k, c]));
}
const prev = JSON.parse(fs.readFileSync(OUT, 'utf8')); fs.writeFileSync(OUT, JSON.stringify({ ...prev, ...layout }, null, 1));
for (const r of report) console.log(`${r[0].padEnd(9)} ${r[1].padEnd(26)} ${r[2].toFixed(2)} → ${r[3].toFixed(2)}  ${r[4]}  ${r[5]}`);
console.log('moved:', Object.values(layout).reduce((s, o) => s + Object.keys(o).length, 0), ' still ≥0.3:', report.filter(r => r[3] >= 0.3).length);
