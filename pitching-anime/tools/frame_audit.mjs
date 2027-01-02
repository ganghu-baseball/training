// 取景檢查：每個場景裡，身體（頭、手、手套、腳）左右最遠到哪裡、字卡的右緣在哪裡 → 看有沒有被畫面切掉
// 用法（在 epN/ 裡）：node tools/frame_audit.mjs [step=0.5] [場景,場景…]
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import fs from 'fs'; import path from 'path';
const tl = JSON.parse(fs.readFileSync('build/timeline.json', 'utf8')), step = +(process.argv[2] || 0.5), only = process.argv[3] ? process.argv[3].split(',') : null;
const srv = await serve(path.resolve('.'), 8600 + process.pid % 190);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); page.on('pageerror', e => console.log('PAGEERR', e.message));
await page.goto(`http://localhost:${srv.address().port}/engine/index.html`); await page.waitForFunction(() => window.ready === true, null, { timeout: 180000 });
await page.evaluate(async () => {
  window.__noBlur = 1; window.__world.renderer.render = () => {}; const K = await import('./js/kit.js');
  const PARTS = { 頭: [S => S.head, 0.105], 投球手: [S => S.rArm.hand, 0.08], 手套: [(S, a) => a.hero.gloveOn ? K.joint(a, 'glove') : S.lArm.hand, 0.13], 前腳: [S => S.lLeg.ball, 0.09], 後腳: [S => S.rLeg.ball, 0.09] };
  window.__frame = () => { const ctx = window.__ctx, r = []; if (ctx.views && ctx.views.length) return null;
    for (const a of window.__actors) { if (!a.used || !a.S || !a.root.visible) continue; const h = ctx.project(a.S.head), k = ctx.project(a.S.head.clone().add(new a.S.head.constructor(0, 0.105, 0))), hr = Math.hypot(h.x - k.x, h.y - k.y); if (hr > 95) continue;   // 特寫不算
      for (const n in PARTS) { let p; try { p = PARTS[n][0](a.S, a); } catch (e) {} if (!p) continue; const q = ctx.project(p); if (q.vis === false) continue; const rr = hr * PARTS[n][1] / 0.105; r.push([n, q.x - rr, q.x + rr]); } }
    let card = 0; document.querySelectorAll('#ov .scene.on .card').forEach(e => { let o = 1; for (let x = e; x && x.id !== 'stage'; x = x.parentElement) o *= parseFloat(getComputedStyle(x).opacity); if (o > 0.3) card = Math.max(card, e.getBoundingClientRect().right); });
    return { r, card }; };
});
for (const sc of tl.scenes) { if (only && !only.includes(sc.id)) continue; let lo = [9999], hi = [-9999], card = 0, cut = 0, n = 0;
  for (let t = sc.t0 + 0.12; t < sc.t1 - 0.05; t += step) { const f = await page.evaluate(tt => { window.renderAt(tt); return window.__frame(); }, t); if (!f || !f.r.length) continue; n++; card = Math.max(card, f.card); let c = 0;
    for (const [k, a, b] of f.r) { if (a < lo[0]) lo = [a, k, t - sc.t0]; if (b > hi[0]) hi = [b, k, t - sc.t0]; if (a < -10 || b > 1930) c = 1; } cut += c; }
  if (n && (only || cut)) console.log(`${sc.id.padEnd(9)} 左 ${lo[0].toFixed(0)}（${lo[1]} ${lo[2].toFixed(1)}s） 右 ${hi[0].toFixed(0)}（${hi[1]} ${hi[2].toFixed(1)}s） 字卡右緣 ${card.toFixed(0)}  出鏡 ${cut}/${n}`); }
await browser.close(); srv.close();
