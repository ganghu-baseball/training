// node tools/cloth/anim.mjs jobs.json outdir ：把每段動作的骨頭矩陣存成檔案
import { chromium } from 'playwright-core'; import { serve } from '../serve.mjs'; import fs from 'fs'; import path from 'path';
const [jobsF, out] = process.argv.slice(2), jobs = JSON.parse(fs.readFileSync(jobsF, 'utf8'));
const srv = await serve(path.resolve('.'), 0), br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }), pg = await br.newPage();
pg.on('pageerror', e => console.log('PAGEERR', e.message)); pg.on('console', m => { if (m.type() === 'error') console.log('ERR', m.text()); });
await pg.goto(`http://localhost:${srv.address().port}/engine/bake.html`); await pg.waitForFunction(() => window.ready === true, null, { timeout: 60000 });
for (const j of jobs) {
  const r = await pg.evaluate(([s, a, b, f, p]) => window.anim(s, a, b, f, p), [j.spec, j.s0 ?? j.t0, j.t1, j.fps, j.pre || 0]);
  fs.writeFileSync(path.join(out, j.name + '.anim'), Buffer.from(r.data, 'base64')); fs.writeFileSync(path.join(out, j.name + '.json'), JSON.stringify({ F: r.F, B: r.B, names: r.names }));
}
await br.close(); srv.close(); console.log('anim', jobs.length);
