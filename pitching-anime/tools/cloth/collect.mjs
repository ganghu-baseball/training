// 走過整集的時間軸，列出用到的動作與時間範圍（在 epN/ 裡跑）：node tools/cloth/collect.mjs out.json [取樣間隔秒]
import { chromium } from 'playwright-core'; import { serve } from '../serve.mjs'; import fs from 'fs'; import path from 'path';
const out = process.argv[2], dt = +(process.argv[3] || 0.1);
const srv = await serve(path.resolve('.'), 0), br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), pg = await br.newPage({ viewport: { width: 1920, height: 1080 } });
pg.on('pageerror', e => console.log('PAGEERR', e.message));
await pg.goto(`http://localhost:${srv.address().port}/engine/index.html`); await pg.waitForFunction(() => window.ready === true, null, { timeout: 90000 });
const D = await pg.evaluate(() => { window.__clothLog = {}; window.__world.render = window.__world.renderRect = () => {}; const S = window.timeline.scenes; return S[S.length - 1].t1; });
if (!D) { console.log('no duration'); process.exit(1); }
for (let t = 0; t < D; t += dt * 100) await pg.evaluate(([a, d, D]) => { for (let i = 0; i < 100 && a + i * d < D; i++) window.renderAt(a + i * d); }, [t, dt, D]);
fs.writeFileSync(out, JSON.stringify(await pg.evaluate(() => window.__clothLog), null, 1)); await br.close(); srv.close(); console.log(out, D);
