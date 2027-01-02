// 指示檢查：圈圈、標籤的圓點「指到的部位」有沒有跑出畫面，或被字幕蓋住（說「看這裡」，就要真的看得到）
// 用法（在 epN/ 裡）：node tools/pointer_audit.mjs [step=0.25] [場景,場景…]
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import fs from 'fs'; import path from 'path';
const tl = JSON.parse(fs.readFileSync('build/timeline.json', 'utf8')), step = +(process.argv[2] || 0.25), only = process.argv[3] ? process.argv[3].split(',') : null;
const srv = await serve(path.resolve('.'), 8600 + process.pid % 190);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); page.on('pageerror', e => console.log('PAGEERR', e.message));
await page.goto(`http://localhost:${srv.address().port}/engine/index.html`); await page.waitForFunction(() => window.ready === true, null, { timeout: 180000 });
await page.evaluate(() => {
  window.__noBlur = 1; window.__world.renderer.render = () => {}; const ids = new Map();
  const op = el => { let a = 1; for (let e = el; e && e.id !== 'stage' && e.nodeType === 1; e = e.parentElement) { a *= parseFloat(getComputedStyle(e).opacity); const o = e.getAttribute('opacity'); if (o !== null && e.namespaceURI.includes('svg') && getComputedStyle(e).opacity === '1') a *= +o; } return a; };
  window.__pt = () => { const out = [], cap = document.querySelector('#subs .sub'), c = cap && op(cap) > 0.35 ? cap.getBoundingClientRect() : null;
    for (const e of document.querySelectorAll('#stage svg circle')) { const r = +e.getAttribute('r'), dot = r === 9, ring = r > 25 && e.getAttribute('fill') === 'none' && +e.getAttribute('stroke-width') >= 6; if (!dot && !ring) continue; if (e.closest('.card') || !e.checkVisibility({ visibilityProperty: true }) || op(e) < 0.4) continue;
      const x = +e.getAttribute('cx'), y = +e.getAttribute('cy'); if (!ids.has(e)) ids.set(e, ids.size); let why = ''; if (x < 8 || x > 1912 || y < 8 || y > 1066) why = '出鏡'; else if (c && x > c.left + 20 && x < c.right - 20 && y > c.top + 12) why = '壓到字幕';
      if (why) { let txt = ''; if (dot) { const l = e.previousElementSibling; if (l && l.tagName === 'line') for (const t of document.querySelectorAll('#ov .tag')) if (Math.abs(parseFloat(t.style.left) - +l.getAttribute('x2')) < 0.6 && Math.abs(parseFloat(t.style.top) - +l.getAttribute('y2')) < 0.6) txt = t.textContent.trim(); } out.push([ids.get(e), (dot ? '標籤' : '圈圈') + (txt ? `「${txt}」` : ''), why, Math.round(x), Math.round(y)]); } }
    return out; };
});
let total = 0;
for (const sc of tl.scenes) { if (only && !only.includes(sc.id)) continue; const m = new Map(); let n = 0;
  for (let t = sc.t0 + 0.12; t < sc.t1 - 0.05; t += step) { n++; for (const [id, k, why, x, y] of await page.evaluate(tt => { window.renderAt(tt); return window.__pt(); }, t)) { const key = id + why, o = m.get(key) || { k, why, a: t - sc.t0, n: 0, pos: [] }; o.n++; o.b = t - sc.t0; o.pos.push([x, y]); m.set(key, o); } }
  for (const o of m.values()) { total++; const p = o.pos[o.pos.length >> 1]; console.log(`${sc.id.padEnd(9)} ${o.why} ${o.k} ${o.a.toFixed(1)}–${o.b.toFixed(1)}s（共 ${(o.n * step).toFixed(1)}s）位置 ${p[0]},${p[1]}`); } }
console.log(`${total} 處`); await browser.close(); srv.close();
