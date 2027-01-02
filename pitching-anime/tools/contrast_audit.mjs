// 對照檢查：左右兩格（對／錯）同一時間、同一個關節，在各自格子裡差多少像素 → 差太少代表鏡頭看不出對錯
// 用法（在 epN/ 裡）：node tools/contrast_audit.mjs [step=0.5] [場景,場景…]
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import fs from 'fs'; import path from 'path';
const tl = JSON.parse(fs.readFileSync('build/timeline.json', 'utf8')), step = +(process.argv[2] || 0.5), only = process.argv[3] ? process.argv[3].split(',') : null;
const srv = await serve(path.resolve('.'), 8300 + process.pid % 190);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); page.on('pageerror', e => console.log('PAGEERR', e.message));
await page.goto(`http://localhost:${srv.address().port}/engine/index.html`); await page.waitForFunction(() => window.ready === true, null, { timeout: 180000 });
await page.evaluate(() => {
  window.__noBlur = 1; window.__world.renderer.render = () => {};
  const J = { 頭: S => S.head, 胸口: S => S.P3, 骨盆: S => S.P0, 投球肘: S => S.rArm.elbow, 投球手: S => S.rArm.hand, 手套肘: S => S.lArm.elbow, 手套手: S => S.lArm.hand, 前膝: S => S.lLeg.knee, 後膝: S => S.rLeg.knee, 前腳: S => S.lLeg.ball, 後腳: S => S.rLeg.ball };
  window.__contrast = () => { const ctx = window.__ctx, V = ctx.views; if (!V || V.length !== 2) return null;
    const A = V.map(v => window.__actors.find(a => a.used && a.S && (v.show.includes(a.slot) || a.slotNum !== undefined && v.show.includes(a.slotNum)))); if (!A[0] || !A[1] || A[0] === A[1]) return null;
    const out = []; for (const n in J) { const q = A.map((a, i) => { const p = ctx.projectView(i, J[n](a.S)), r = V[i].rect; return [p.x - r[0], p.y - r[1], p.x > r[0] - 5 && p.x < r[0] + r[2] + 5 && p.y > r[1] - 5 && p.y < r[1] + r[3] + 5]; });
      if (q[0][2] && q[1][2]) out.push([n, Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1])]); }
    return out.sort((a, b) => b[1] - a[1]).slice(0, 3); };
});
for (const sc of tl.scenes) { if (only && !only.includes(sc.id)) continue; let best = [], n = 0, clear = 0;
  for (let t = sc.t0 + 0.3; t < sc.t1 - 0.05; t += step) { const f = await page.evaluate(tt => { window.renderAt(tt); return window.__contrast(); }, t); if (!f || !f.length) continue; n++; if (f[0][1] > 50) clear++; if (!best.length || f[0][1] > best[0][1]) best = f; }
  if (n) console.log(`${sc.id.padEnd(9)} 最大差 ${best.map(([k, d]) => k + ' ' + d.toFixed(0)).join('、')}  看得出差別的時間 ${(clear / n * 100).toFixed(0)}%（${n} 格）${best[0][1] < 60 || clear / n < 0.25 ? '  ← 看不清楚' : ''}`); }
await browser.close(); srv.close();
