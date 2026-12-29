// 握球檢查圖：node tools/gripshots.mjs out.jpg grips.json [cols] ；grips.json = [{ g:{…}, q:[x,y,z,w], cams:[[指向,掌心,食指側],…], fov, ball }]
import { chromium } from 'playwright-core'; import { serve } from './serve.mjs'; import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process';
const [out, file, cols = '4', w = '520', h = '560'] = process.argv.slice(2), jobs = JSON.parse(fs.readFileSync(file));
const srv = await serve(path.resolve('.'), 0), browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h } }); page.on('pageerror', e => console.log('PAGEERR', e.message));
await page.goto(`http://localhost:${srv.address().port}/engine/grip-test.html`); await page.waitForFunction(() => window.ready === true, null, { timeout: 60000 });
const tmp = fs.mkdtempSync('/tmp/claude-0/grip-'), files = [];
for (const j of jobs) for (const c of j.cams) { await page.evaluate(a => window.show(...a), [j.g, j.q, c, j.fov || 16, j.ball !== false]); const f = path.join(tmp, `s${files.length}.png`); await page.screenshot({ path: f }); files.push(f); }
await browser.close(); srv.close();
execFileSync('python3', ['-c', `
from PIL import Image
fs=${JSON.stringify(files)}; c=${cols}; ims=[Image.open(f).convert('RGB') for f in fs]; W,H=ims[0].size; r=(len(ims)+c-1)//c; sh=Image.new('RGB',(W*c,H*r),'white')
for i,im in enumerate(ims): sh.paste(im,((i%c)*W,(i//c)*H))
sh.save('${out}',quality=88)`]); fs.rmSync(tmp, { recursive: true }); console.log('saved', out);
