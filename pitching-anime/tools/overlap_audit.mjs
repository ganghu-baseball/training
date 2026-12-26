// 排版檢查：整集每 0.5 秒看一次，找出「字幕／左上角標誌」被標籤、字卡壓到，或標籤跑出畫面的地方
// 用法（在 epN/ 裡）：node tools/overlap_audit.mjs [step=0.5]
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import fs from 'fs'; import path from 'path';
const tl = JSON.parse(fs.readFileSync('build/timeline.json', 'utf8'));
const step = +(process.argv[2] || 0.5);
const srv = await serve(path.resolve('.'), 8750 + Math.floor(Math.random() * 9));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('pageerror', e => console.log('PAGEERR', e.message));
await page.goto(`http://localhost:${srv.address().port}/engine/index.html`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 180000 });
await page.evaluate(() => {
  window.__world.renderer.render = () => {};          // 只看排版，不算 3D
  const op = (el) => { let a = 1; for (let e = el; e && e.id !== 'stage'; e = e.parentElement) a *= parseFloat(getComputedStyle(e).opacity); return a; };
  const hit = (a, b, pad = 0) => !(a.right <= b.left + pad || b.right <= a.left + pad || a.bottom <= b.top + pad || b.bottom <= a.top + pad);
  window.__audit = () => {
    const out = [];
    const items = [...document.querySelectorAll('#ov .card, #ov .tag, #ov .chip, #ov .big, #ov .vcap, #ov .phase')].filter(e => op(e) > 0.35).map(e => ({ e, r: e.getBoundingClientRect(), k: e.className.split(' ')[0], txt: e.textContent.trim().slice(0, 14) })).filter(o => o.r.width > 2);
    const cap = document.querySelector('#subs .sub'), brand = document.getElementById('brand');
    if (cap && op(cap) > 0.35) { const r = cap.getBoundingClientRect(); const rr = { left: r.left + 30, right: r.right - 30, top: r.top + 8, bottom: r.bottom - 8 }; for (const o of items) if (hit(rr, o.r)) out.push(`字幕 × ${o.k}「${o.txt}」`); }
    if (op(brand) > 0.35) { const r = brand.getBoundingClientRect(); for (const o of items) if (hit(r, o.r, 2)) out.push(`標誌 × ${o.k}「${o.txt}」`); }
    for (const o of items) if (o.k === 'tag' && (o.r.left < 6 || o.r.right > 1914 || o.r.top < 6 || o.r.bottom > 1074)) out.push(`出界 ${o.k}「${o.txt}」`);
    // 標籤、字卡有沒有蓋到身體的重點部位（頭、手、腳、球）
    const ctx = window.__ctx, parts = { 頭: S => S.head, 投球手: S => S.rArm.hand, 手套: S => S.lArm.hand, 後腳: S => S.rLeg.ball, 前腳: S => S.lLeg.ball, 後膝: S => S.rLeg.knee, 前膝: S => S.lLeg.knee, 手肘: S => S.rArm.elbow };
    for (const a of window.__actors) {
      if (!a.used || !a.S || !a.root.visible) continue;
      const vs = ctx.views && ctx.views.length ? ctx.views.map((v, i) => v.show.some(x => x === a.slotNum || x === a.slot) ? i : -1).filter(i => i >= 0) : [null];
      for (const vi of vs) for (const name in parts) {
        let q; try { const p = parts[name](a.S); q = vi === null ? ctx.project(p) : ctx.projectView(vi, p); } catch (e) { continue; }
        if (!q || q.vis === false || q.x < 0 || q.x > 1920 || q.y < 0 || q.y > 1080) continue;
        for (const o of items) if (q.x > o.r.left + 4 && q.x < o.r.right - 4 && q.y > o.r.top + 4 && q.y < o.r.bottom - 4) out.push(`蓋到${name} ← ${o.k}「${o.txt}」`);
      }
    }
    return out;
  };
});
const found = new Map();
for (let t = 0.25; t < tl.duration; t += step) {
  const sc = tl.scenes.find(s => t >= s.t0 && t < s.t1); if (!sc) continue;
  const res = await page.evaluate(tt => { window.__moved = 0; window.renderAt(tt); const r = window.__audit(); if (window.__moved) r.push('（位置有自動修正）'); return r; }, t);
  // 會變的數字（角度、計時）當成同一個標籤
  for (const m of new Set(res.map(x => x.replace(/[\d.]+/g, '#').replace(/\s+/g, ' ')))) { const k = sc.id + '  ' + m; const v = found.get(k) || { n: 0, t0: t, t1: t, sc, ts: [] }; v.n++; v.t1 = t; v.ts.push(t); found.set(k, v); }
}
const MIN = +(process.env.MIN || 0), spec = [];
for (const [k, v] of found) {
  if (v.n * step < MIN) continue;
  const mid = v.ts[Math.floor(v.ts.length / 2)];
  console.log(`${k}   ${v.t0.toFixed(1)}–${v.t1.toFixed(1)}s (${(v.n * step).toFixed(1)}s)  @${(mid - v.sc.t0).toFixed(1)}`);
  spec.push(`${v.sc.id}@${(mid - v.sc.t0).toFixed(2)}`);
}
console.log(`issues: ${found.size}` + (MIN ? `  (shown: ≥ ${MIN}s)` : ''));
if (process.env.SPEC) console.log('spec: ' + [...new Set(spec)].join(','));
await browser.close(); srv.close();
