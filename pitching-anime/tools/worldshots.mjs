// 自由機位看球場：在某個場景時間點上，換幾個鏡頭位置各拍一張（不含字卡）
// 在 epN/ 底下跑：node tools/worldshots.mjs out.jpg "t" "cx,cy,cz,lx,ly,lz,fov;…" [cols] [width]
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process';
const [out, t = '10', spec, cols = '3', width = '960'] = process.argv.slice(2);
const srv = await serve(path.resolve('.'), 8770 + Math.floor(Math.random() * 9));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('pageerror', e => console.log('PAGEERR', e.message));
page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) console.log('ERR', m.text()); });
await page.goto(`http://localhost:${srv.address().port}/engine/index.html`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 180000 });
await page.evaluate(tt => window.renderAt(tt), +t);
const tmp = fs.mkdtempSync('/tmp/claude-0/ws-'), files = [];
const shots = spec.split(';').map(s => s.split(',').map(Number));
for (let i = 0; i < shots.length; i++) {
  const url = await page.evaluate(c => {
    const w = window.__world, cam = w.camera; cam.position.set(c[0], c[1], c[2]); cam.fov = c[6] || 30; cam.updateProjectionMatrix(); cam.up.set(0, 1, 0); cam.lookAt(c[3], c[4], c[5]); cam.updateMatrixWorld();
    const t0 = performance.now(); w.render(); window.__ms = performance.now() - t0;
    return w.renderer.domElement.toDataURL('image/jpeg', 0.92);
  }, shots[i]);
  const f = path.join(tmp, `s${i}.jpg`); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64'));
  if (width !== '1920') execFileSync('python3', ['-c', `from PIL import Image; im=Image.open('${f}'); im.resize((${width}, ${Math.round(+width * 9 / 16)}), Image.LANCZOS).save('${f}')`]);
  files.push({ f, label: shots[i].slice(0, 6).join(',') });
}
console.log('render ms', await page.evaluate(() => window.__ms));
await browser.close(); srv.close();
fs.writeFileSync(path.join(tmp, 'list.json'), JSON.stringify(files));
execFileSync('python3', ['tools/tile.py', path.join(tmp, 'list.json'), out, cols], { stdio: 'inherit' });
