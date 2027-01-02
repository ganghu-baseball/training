// 人物測試頁的截圖：node shots.mjs out.jpg "shots字串" [cols] [w] [h] [extra query]
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process';
const [out, shots, cols = '4', w = '640', h = '720', extra = ''] = process.argv.slice(2);
const srv = await serve(path.resolve('.'), 0);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } });
page.on('pageerror', e => { console.log('PAGEERR', e.message); if (!page.__ok) process.exit(1); });
page.on('console', m => { if (/^ms /.test(m.text())) console.log(m.text()); if (m.type() === 'error' && !/404/.test(m.text())) console.log('ERR', m.text().slice(0, 600)); });
await page.goto(`http://localhost:${srv.address().port}/engine/${process.env.PAGE || 'hero-test'}.html?shots=${encodeURIComponent(shots)}${extra}`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 60000 }); page.__ok = true;
const n = shots.split(';').length, tmp = fs.mkdtempSync('/tmp/claude-0/shots-'), files = [];
for (let i = 0; i < n; i++) { await page.evaluate(k => window.shot(k), i); const f = path.join(tmp, `s${i}.png`); await page.screenshot({ path: f }); files.push(f); }
if (process.env.MEASURE) { const [a, b, k] = process.env.MEASURE.split(',').map(Number); fs.writeFileSync(out.replace(/\.\w+$/, '.json'), JSON.stringify(await page.evaluate(q => window.measure(...q), [a, b, k]))); }
await browser.close(); srv.close();
execFileSync('python3', ['-c', `
from PIL import Image
import sys
fs=${JSON.stringify(files)}; c=${cols}; ims=[Image.open(f).convert('RGB') for f in fs]
W,H=ims[0].size; r=(len(ims)+c-1)//c; sh=Image.new('RGB',(W*c,H*r),'white')
for i,im in enumerate(ims): sh.paste(im,((i%c)*W,(i//c)*H))
sh.save('${out}',quality=88)`]);
console.log('saved', out);
