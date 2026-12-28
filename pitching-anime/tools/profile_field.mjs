// 場地各部分的耗時：一次藏一種，看每格省多少毫秒。在 epN/ 裡跑：node tools/profile_field.mjs t
import { chromium } from 'playwright-core'; import { serve } from './serve.mjs'; import path from 'path';
const t = +(process.argv[2] || 30), srv = await serve(path.resolve('.'), 0);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-compositing'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); page.on('pageerror', e => console.log('PAGEERR', e.message));
await page.goto(`http://localhost:${srv.address().port}/engine/index.html`); await page.waitForFunction(() => window.ready === true, null, { timeout: 180000 });
console.log(await page.evaluate(t => {
  const w = __world, gl = w.renderer.getContext(), b = new Uint8Array(4), time = () => { const a = performance.now(); for (let i = 1; i <= 3; i++) { renderAt(t + i / 30); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); } return (performance.now() - a) / 3; };
  renderAt(t); time(); const G = {}; const seen = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  w.scene.children.forEach(o => o.traverse(c => { const isA = __actors.some(a => a.root === o); if (c.isMesh && seen(c)) { const m = c.material, k = isA ? '[人] ' + (c.name || m.type) : (m.customProgramCacheKey && m.onBeforeCompile.toString().length > 40 ? m.customProgramCacheKey().slice(0, 18) : m.type) + (m.map ? '+map' + (m.map.image?.width || '') : '') + (c.isInstancedMesh ? ' inst' : '') + (c.name ? ' ' + c.name : ''); (G[k] = G[k] || []).push(c); } }));
  time(); const base = (time() + time() + time()) / 3, out = ['base ' + base.toFixed(0)];
  for (const k in G) { const L = G[k], ms = L.map(c => c.layers.mask); L.forEach(c => c.layers.set(5)); const d = time(); L.forEach((c, i) => { c.layers.mask = ms[i]; }); out.push(`${k}  x${L.length}  tris ${L.reduce((s, c) => s + (c.geometry.index ? c.geometry.index.count : c.geometry.attributes.position.count) / 3 * (c.count || 1), 0) | 0}  saves ${(base - d).toFixed(0)}`); }
  out.push('base ' + time().toFixed(0)); return out.join('\n');
}, t));
await browser.close(); srv.close();
