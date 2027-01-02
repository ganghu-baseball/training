// 檢查骨架有沒有突然翻轉：node tools/cloth/check.mjs jobs.json （列出每段動作裡，骨頭角加速度最大的地方）
import { chromium } from 'playwright-core'; import { serve } from '../serve.mjs'; import fs from 'fs'; import path from 'path';
const jobs = JSON.parse(fs.readFileSync(process.argv[2])), srv = await serve(path.resolve('.'), 0), br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }), pg = await br.newPage(); pg.on('pageerror', e => console.log(e.message));
await pg.goto(`http://localhost:${srv.address().port}/engine/bake.html`); await pg.waitForFunction(() => window.ready === true, null, { timeout: 60000 }); let bad = 0;
for (const j of jobs) {
  const r = await pg.evaluate(([s, a, b]) => {
    const fps = 120, q = window.anim(s, a, b, fps, 0), bin = atob(q.data), u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i); const M = new Float32Array(u.buffer), out = [];
    // 兩格之間的旋轉角度；突然一格轉很多、前後兩格又很少 → 翻轉
    const ang = (f, b) => { const p = (f * q.B + b) * 12, n = ((f + 1) * q.B + b) * 12; let tr = 0; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) tr += M[p + r * 4 + c] * M[n + r * 4 + c]; return Math.acos(Math.max(-1, Math.min(1, (tr - 1) / 2))) * 57.3; };
    for (let b = 0; b < q.B; b++) { if (/Hand(Thumb|Index|Middle|Ring|Pinky)/.test(q.names[b])) continue; const A = []; for (let f = 0; f < q.F - 1; f++) A.push(ang(f, b)); for (let f = 1; f < A.length - 1; f++) { const d = A[f] - Math.max(A[f - 1], A[f + 1]); if (d > 9) out.push([q.names[b], +(a + f / fps).toFixed(3), Math.round(A[f]), Math.round(A[f - 1]), Math.round(A[f + 1])]); } }
    return out.sort((x, y) => (y[2] - Math.max(y[3], y[4])) - (x[2] - Math.max(x[3], x[4]))).slice(0, 8);
  }, [j.spec, j.s0, j.t1]);
  if (r.length) { bad++; console.log(j.key, JSON.stringify(r)); }
}
console.log('動作', jobs.length, '有突然翻轉', bad); await br.close(); srv.close();
