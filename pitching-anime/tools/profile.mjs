// 找出算圖最花時間的部分：node tools/profile.mjs "t1,t2" → 各種開關下每格的毫秒數（在 epN/ 裡跑）
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import path from 'path';
const ts = (process.argv[2] || '30').split(',').map(Number), q = process.argv[3] || '';
const srv = await serve(path.resolve('.'), 0);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-compositing'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('console', m => { if (m.type() === 'log') console.log(m.text().slice(0, 600)); });
page.on('pageerror', e => console.log('PAGEERR', e.message));
await page.goto(`http://localhost:${srv.address().port}/engine/index.html${q}`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 180000 });
const cdp = await page.context().newCDPSession(page);
await page.evaluate(async () => { const T = await import('three'); window.__basic = new T.MeshBasicMaterial({ color: '#888' }); window.__basic.userData.vib = { value: new T.Vector3() }; window.__occU = (await import('/engine/js/shade.js')).occUniforms; const i = {}; window.__actors.forEach(a => a.root.traverse(c => { if (c.isMesh) i[c.name || c.material.type] = c.geometry.attributes.position.count; })); console.log(JSON.stringify(i)); });
const run = async (name, on, off) => {
  const r = await page.evaluate(({ ts, on, off }) => {
    const w = window.__world, gl = w.renderer.getContext(), b = new Uint8Array(4), out = []; if (on) (0, eval)(on);
    window.renderAt(ts[0]); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b);
    for (const t of ts) { const a = performance.now(); for (let i = 1; i <= 4; i++) { window.renderAt(t + i / 30); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); } out.push(Math.round((performance.now() - a) / 4)); }
    if (off) (0, eval)(off); return out;
  }, { ts, on, off });
  console.log(name.padEnd(16), r.join('  '));
};
const all = '__f=__world.scene.children.filter(o=>!o.isLight);__f.forEach(o=>o.traverse(c=>{c.__l=c.layers.mask;c.layers.set(5)}))', allOff = '__f.forEach(o=>o.traverse(c=>{c.layers.mask=c.__l}))';
const SETS = { baseline: [], 'empty scene': [all, allOff], 'no hero': ['__h=__actors.map(a=>a.root);__h.forEach(o=>o.traverse(c=>{c.__l=c.layers.mask;c.layers.set(5)}))', '__h.forEach(o=>o.traverse(c=>{c.layers.mask=c.__l}))'], 'no occluders': ['__oN=__world.__occ;__po=__occU.oN;Object.defineProperty(__po,"value",{get(){return 0},set(){},configurable:true})', 'delete __po.value;__po.value=1'],
  'hero basic': ['__m=[];__actors.forEach(a=>a.root.traverse(c=>{if(c.isMesh){__m.push([c,c.material]);c.material=__basic}}))', '__m.forEach(([c,m])=>{c.material=m})'],
  'field basic': ['__m=[];__world.scene.children.filter(o=>!__actors.some(a=>a.root===o)).forEach(o=>o.traverse(c=>{if(c.isMesh){__m.push([c,c.material]);c.material=__basic}}))', '__m.forEach(([c,m])=>{c.material=m})'],
  'field hidden': ['__m=[];__world.scene.children.filter(o=>!o.isLight&&!__actors.some(a=>a.root===o)).forEach(o=>o.traverse(c=>{if(c.isMesh){__m.push([c,c.layers.mask]);c.layers.set(5)}}))', '__m.forEach(([c,m])=>{c.layers.mask=m})'],
  'no lens blur': ['__ap=__world.fstop;Object.defineProperty(__world,"fstop",{get(){return 1e6},set(){},configurable:true})', 'delete __world.fstop;__world.fstop=2.4'], 'no shadow map': ['__world.renderer.shadowMap.enabled=false', '__world.renderer.shadowMap.enabled=true'] };
for (const k of (process.argv[4] || Object.keys(SETS).join()).split(',')) { await run(k, ...SETS[k]); }
console.log('JS update ms', await page.evaluate(ts => ts.map(t => { window.renderAt(t); return [Math.round(window.__tUpdate), Math.round(window.__tRender)]; }).join(' | '), ts));
let a = Date.now(); for (let i = 0; i < 5; i++) await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 94, optimizeForSpeed: true }); console.log('screenshot', (Date.now() - a) / 5);
await browser.close(); srv.close();
