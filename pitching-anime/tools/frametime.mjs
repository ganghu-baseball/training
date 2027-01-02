// 量算圖速度：從 t0 開始連續算 n 格（含截圖），回報每格平均毫秒。在 epN/ 底下跑：node tools/frametime.mjs [t0] [n]
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import path from 'path';
const [t0 = '100', n = '30'] = process.argv.slice(2);
const srv = await serve(path.resolve('.'), 8750 + Math.floor(Math.random() * 9));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(`http://localhost:${srv.address().port}/engine/index.html`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 180000 });
const a = Date.now();
for (let i = 0; i < +n; i++) { await page.evaluate(tt => window.renderAt(tt), +t0 + i / 30); await page.screenshot({ type: 'jpeg', quality: 90 }); }
console.log(`t=${t0}: ${((Date.now() - a) / +n).toFixed(0)} ms/frame`);
await browser.close(); srv.close();
