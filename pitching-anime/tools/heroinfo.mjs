// 量測投球動作的關鍵數字：node tools/heroinfo.mjs "t1,t2,..." ["&extra"] [欄位,欄位…] → 球、手腕、肩、髖、腳的位置與各種角度
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import path from 'path';
const times = (process.argv[2] || '0.145').split(',').map(Number), keys = process.argv[4] ? process.argv[4].split(',') : null;
const srv = await serve(path.resolve('.'), 8900 + Math.floor(Math.random() * 90));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 240 } });
page.on('pageerror', e => console.log('PAGEERR', e.message));
await page.goto(`http://localhost:${srv.address().port}/engine/hero-test.html?shots=0,5,1,3,0,1,0,30${process.argv[3] || ''}`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 180000 });
const out = await page.evaluate(ts => ts.map(t => window.measure(t)), times);
for (const o of out) console.log(JSON.stringify(keys ? Object.fromEntries([['t', o.t], ...keys.map(k => [k, o[k]])]) : o));
await browser.close(); srv.close();
