// 幫「說明小條」（note）找不擋到人的位置：整集掃一遍，每個小條在幾個候選位置各會擋到身體幾次
// 用法（在 epN/ 裡）：node tools/place_notes.mjs
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import fs from 'fs'; import path from 'path';
const tl = JSON.parse(fs.readFileSync('build/timeline.json', 'utf8'));
const srv = await serve(path.resolve('.'), 8740 + Math.floor(Math.random() * 9));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('pageerror', e => console.log('PAGEERR', e.message));
await page.goto(`http://localhost:${srv.address().port}/engine/index.html`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 180000 });
await page.evaluate(() => {
  window.__world.renderer.render = () => {};
  const op = (el) => { let a = 1; for (let e = el; e && e.id !== 'stage'; e = e.parentElement) a *= parseFloat(getComputedStyle(e).opacity); return a; };
  window.__notes = () => {
    const ctx = window.__ctx, pts = [];
    for (const a of window.__actors) {
      if (!a.used || !a.S || !a.root.visible) continue; const S = a.S;
      const list = [[S.head, 86], [S.N1, 40], [S.P3, 60], [S.P1, 60], [S.P0, 60]];
      for (const arm of [S.rArm, S.lArm]) list.push([arm.sh, 40], [arm.elbow, 34], [arm.wrist, 30], [arm.hand, 40]);
      for (const leg of [S.rLeg, S.lLeg]) list.push([leg.hip, 44], [leg.knee, 38], [leg.ankle, 34], [leg.ball, 36], [leg.toe, 30]);
      if (a.ball && a.ball.visible) list.push([a.ball.position, 24]);
      const vs = ctx.views && ctx.views.length ? ctx.views.map((v, i) => v.show.some(x => x === a.slotNum || x === a.slot) ? i : -1).filter(i => i >= 0) : [null];
      for (const vi of vs) for (const [p, r] of list) { if (!p) continue; const q = vi === null ? ctx.project(p) : ctx.projectView(vi, p); if (q && q.vis !== false) pts.push([q.x, q.y, r]); }
    }
    const boxes = [...document.querySelectorAll('#ov .card, #ov .tag, #ov .chip, #ov .big, #ov .vcap, #ov .phase')].filter(e => op(e) > 0.35).filter(e => e.getBoundingClientRect().width > 2);
    const brand = document.getElementById('brand'); const obst = boxes.map(e => ({ e, r: e.getBoundingClientRect() })); if (op(brand) > 0.35) obst.push({ e: brand, r: brand.getBoundingClientRect() });
    const out = [];
    for (const e of boxes) {
      if (!e.classList.contains('tag') || e.style.position !== 'static') continue;       // 只看「說明小條」
      const r = e.getBoundingClientRect(), W = r.width, H = r.height;
      const cands = { now: [r.left, r.top], bottom: [r.left, 868], top: [Math.max(520, 960 - W / 2), 146], right: [1920 - 70 - W, 470], left: [70, 470], rightLow: [1920 - 70 - W, 700], leftLow: [70, 700], rightHigh: [1920 - 70 - W, 250] };
      const res = {};
      for (const k in cands) { const [x, y] = cands[k]; let n = 0;
        if (x < 20 || x + W > 1900) n += 50;
        for (const [px, py, pr] of pts) if (px > x - pr && px < x + W + pr && py > y - pr && py < y + H + pr) n++;
        for (const o of obst) if (o.e !== e && !(o.r.right <= x - 10 || x + W + 10 <= o.r.left || o.r.bottom <= y - 10 || y + H + 10 <= o.r.top)) n += 3;
        res[k] = n; }
      out.push({ text: e.textContent.trim().slice(0, 16), W: Math.round(W), pos: [Math.round(r.left), Math.round(r.top)], res });
    }
    return out;
  };
});
const acc = new Map();
for (let t = 0.2; t < tl.duration; t += 0.25) {
  const sc = tl.scenes.find(s => t >= s.t0 && t < s.t1); if (!sc) continue;
  const res = await page.evaluate(tt => { window.renderAt(tt); return window.__notes(); }, t);
  for (const n of res) { const k = sc.id + '｜' + n.text; const v = acc.get(k) || { n: 0, W: n.W, pos: n.pos, res: {} }; v.n++; for (const c in n.res) v.res[c] = (v.res[c] || 0) + n.res[c]; acc.set(k, v); }
}
for (const [k, v] of acc) { const best = Object.entries(v.res).sort((a, b) => a[1] - b[1]); console.log(`${k}  W${v.W} @${v.pos}  ${(v.n * 0.25).toFixed(1)}s  ` + best.map(([c, n]) => `${c}:${n}`).join(' ')); }
await browser.close(); srv.close();
