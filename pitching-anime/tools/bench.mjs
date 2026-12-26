// 量每一格畫面的算圖時間：比較「地面用標準材質」和「地面用簡單材質」
// 用法（在 epN/ 裡）：node tools/bench.mjs four,check 12 [out.png]
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import fs from 'fs'; import path from 'path';
const tl = JSON.parse(fs.readFileSync('build/timeline.json', 'utf8'));
const scenes = (process.argv[2] || 'four,check').split(',');
const N = +(process.argv[3] || 12);
const shot = process.argv[4];
const srv = await serve(path.resolve('.'), 8770 + Math.floor(Math.random() * 9));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('pageerror', e => console.log('PAGEERR', e.message));
await page.goto(`http://localhost:${srv.address().port}/engine/index.html`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 180000 });
const cdp = await page.context().newCDPSession(page);
await page.evaluate(async () => {
  const THREE = await import('three');
  const w = window.__world; const list = [];
  for (const g of [w.env, w.studio, w.mound]) g.traverse(o => { if (o.isMesh && o.material && o.material.isMeshStandardMaterial) list.push(o); });
  const cache = new Map();
  for (const o of list) {
    o.userData.std = o.material;
    if (!cache.has(o.material)) cache.set(o.material, new THREE.MeshLambertMaterial({ map: o.material.map, color: o.material.color.clone().multiplyScalar(1.0) }));
    o.userData.lam = cache.get(o.material);
  }
  window.__ground = (k) => list.forEach(o => { o.material = o.userData[k]; });
  window.__n = list.length;
});
console.log('ground meshes', await page.evaluate(() => window.__n));
const sum = {};
async function run(label, setup) {
  await page.evaluate(setup);
  for (const id of scenes) {
    const sc = tl.scenes.find(x => x.id === id); const t0 = sc.t0 + (sc.t1 - sc.t0) * 0.5;
    await page.evaluate(tt => window.renderAt(tt), t0); await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 94, optimizeForSpeed: true });
    const a = Date.now();
    for (let i = 1; i <= N; i++) { await page.evaluate(tt => window.renderAt(tt), t0 + i / 30); await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 94, optimizeForSpeed: true }); }
    (sum[label + ' ' + id] ||= []).push((Date.now() - a) / N);
  }
}
for (let r = 0; r < 3; r++) { await run('standard', `window.__ground('std')`); await run('lambert ', `window.__ground('lam')`); }
for (const k in sum) console.log(k.padEnd(20), sum[k].map(v => v.toFixed(0) + 'ms').join(' '), ' mean', (sum[k].reduce((a, b) => a + b) / sum[k].length).toFixed(0));
if (shot) {
  const sc = tl.scenes.find(x => x.id === scenes[0]); const t = sc.t0 + (sc.t1 - sc.t0) * 0.5;
  for (const k of ['std', 'lam']) { await page.evaluate(([kk, tt]) => { window.__ground(kk); window.renderAt(tt); }, [k, t]); await page.screenshot({ path: shot.replace('.png', `_${k}.png`) }); }
}
await browser.close(); srv.close();
