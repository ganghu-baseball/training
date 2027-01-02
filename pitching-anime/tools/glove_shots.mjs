// 手套近照拼圖：node tools/glove_shots.mjs out.jpg '[{shot}, …]' [欄數] [寬x高]   （在 pitching-anime 根目錄跑）
import path from 'path'; import fs from 'fs'; import { execFileSync } from 'child_process'; import { chromium } from 'playwright-core'; import { serve } from './serve.mjs';
const [out, list, cols = '3', wh = '640x520'] = process.argv.slice(2), [w, h] = wh.split('x').map(Number), srv = await serve(path.resolve('.'), 0), shots = JSON.parse(list);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: w, height: h } }); page.on('pageerror', e => console.log('PAGEERR', e.message)); page.on('console', m => { if (m.type() === 'error' || /MISSING|STALE/.test(m.text())) console.log(m.text().slice(0, 300)); });
await page.goto(`http://localhost:${srv.address().port}/engine/glove-test.html`); await page.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
const fs_ = []; for (let i = 0; i < shots.length; i++) { await page.evaluate(o => window.shot(o), shots[i]); const f = `${out}.${i}.png`; await page.screenshot({ path: f }); fs_.push(f); }
await b.close(); srv.close();
execFileSync('python3', ['-c', `
import sys
from PIL import Image
ims=[Image.open(f).convert('RGB') for f in sys.argv[2:]]; k=min(${+cols},len(ims)); W,H=ims[0].size
c=Image.new('RGB',(W*k,H*((len(ims)+k-1)//k)))
for i,m in enumerate(ims): c.paste(m,(i%k*W,i//k*H))
c.save(sys.argv[1],quality=92)`, out, ...fs_]); fs_.forEach(f => fs.unlinkSync(f));
