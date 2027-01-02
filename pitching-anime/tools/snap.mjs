// 擷取測試頁面畫面：node tools/snap.mjs "<path?query>" out.png [w h]
import { chromium } from 'playwright-core';
import path from 'path';
import { serve } from './serve.mjs';
const [url, out, w = 1920, h = 1080] = process.argv.slice(2);
const port = 8900 + Math.floor(Math.random() * 90);
const srv = await serve(path.resolve('.'), port);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-compositing'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
page.on('pageerror', e => console.log('PAGEERR', e.message));
page.on('console', m => { if (m.type() === 'error' || m.text().startsWith('LOG')) console.log(m.text()); });
await page.goto(`http://localhost:${port}/${url}`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 120000 });
// 多張：out 以逗號分隔時，依序呼叫 window.shot(i)
const outs = out.split(',');
for (let i = 0; i < outs.length; i++) {
  if (outs.length > 1 || await page.evaluate(() => !!window.shot)) await page.evaluate(k => window.shot && window.shot(k), i);
  await page.screenshot({ path: outs[i], type: outs[i].endsWith('.jpg') ? 'jpeg' : 'png', quality: outs[i].endsWith('.jpg') ? 90 : undefined });
}
await browser.close(); srv.close();
