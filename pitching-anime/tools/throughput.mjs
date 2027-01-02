// 實際算圖速度：node tools/throughput.mjs "1,2,4" [每頁格數] [起始秒數...]（在 epN/ 裡跑）
import { chromium } from 'playwright-core'; import { serve } from './serve.mjs'; import path from 'path';
const ws = (process.argv[2] || '1,4').split(',').map(Number), n = +(process.argv[3] || 10), T = (process.argv[4] || '12,40,72,100').split(',').map(Number);
const srv = await serve(path.resolve('.'), 0), P = [];
const open = async () => { const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-compositing'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); await page.goto(`http://localhost:${srv.address().port}/engine/index.html${process.env.Q || ''}`); await page.waitForFunction(() => window.ready === true, null, { timeout: 180000 }); return { browser, page, cdp: await page.context().newCDPSession(page) }; };
P.push(...await Promise.all(Array.from({ length: Math.max(...ws) }, open)));
const go = async (p, t0, k) => { let a = 0, b = 0; for (let i = 0; i < k; i++) { const s = Date.now(); await p.page.evaluate(t => window.renderAt(t), t0 + i / 30); const m = Date.now(); await p.cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 94, optimizeForSpeed: true }); a += m - s; b += Date.now() - m; } return [a / k, b / k]; };
await Promise.all(P.map((p, i) => go(p, T[i % T.length], 2)));
for (const w of ws) { const s = Date.now(), r = await Promise.all(P.slice(0, w).map((p, i) => go(p, T[i % T.length], n))); console.log(`${w} 頁  ${(w * n / (Date.now() - s) * 1000).toFixed(2)} fps   ` + r.map(x => x.map(Math.round).join('+')).join('  ')); }
await Promise.all(P.map(p => p.browser.close())); srv.close();
