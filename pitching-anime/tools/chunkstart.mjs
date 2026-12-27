// 分段算圖檢查：每一段都從 30 秒的整數倍開始，常常落在場景中間。
// 這支程式比對「全新頁面直接跳到那個時間」和「全新頁面從場景開頭一路算到那個時間」畫出來的畫面，
// 並且一路比到該場景結束。位元組不同的成對畫面會存到 outdir，再用 chunkstart_diff.py 濾掉四捨五入的雜訊。
// 在 epN/ 裡執行：node tools/chunkstart.mjs outdir [k1,k2,...] [step]
//   k 是分段編號（時間 = k × 30 秒），不給就全部檢查；step 是連續算圖時的取樣間隔（秒，預設 0.25）
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import fs from 'fs'; import path from 'path';
const out = process.argv[2]; if (!out) { console.log('usage: node tools/chunkstart.mjs outdir [k1,k2,...] [step]'); process.exit(1); }
fs.mkdirSync(out, { recursive: true });
const tl = JSON.parse(fs.readFileSync('build/timeline.json', 'utf8'));
const CH = 30, n = Math.ceil(Math.round(tl.duration * 30) / (CH * 30));
const ks = process.argv[3] && process.argv[3] !== 'all' ? process.argv[3].split(',').map(Number) : Array.from({ length: n - 1 }, (_, i) => i + 1);
const step = +(process.argv[4] || 0.25);
const srv = await serve(path.resolve('.'), 8800 + Math.floor(Math.random() * 150));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = `http://localhost:${srv.address().port}/engine/index.html`;
const open = async () => { const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); p.on('pageerror', e => console.log('PAGEERR', e.message)); await p.goto(url); await p.waitForFunction(() => window.ready === true, null, { timeout: 180000 }); return p; };
const at = (p, t) => p.evaluate(tt => window.renderAt(tt), t);
const shot = p => p.screenshot({ type: 'png' });
for (const k of ks) {
  const t = k * CH, sc = tl.scenes.find(s => t >= s.t0 && t < s.t1);
  if (!sc) continue;
  const A = await open(), B = await open();
  await at(A, t); const a1 = await shot(A); await at(A, t); const a2 = await shot(A);
  await at(B, sc.t0 + 0.004);
  for (let u = sc.t0 + step; u < t - 0.04; u += step) await at(B, u);
  if (t - 1 / 30 > sc.t0) await at(B, t - 1 / 30);
  await at(B, t); const b = await shot(B);
  const res = [];
  const rec = (tag, x, y) => { const same = Buffer.compare(x, y) === 0; if (!same) { const f = path.join(out, `k${k}_${tag}`); fs.writeFileSync(f + '_A.png', x); fs.writeFileSync(f + '_B.png', y); } res.push(`${tag}${same ? '=' : '≠'}`); };
  rec('first', a1, b); rec('second', a2, b);
  const later = []; for (let u = t + 1.5; u < sc.t1 - 0.3; u += 1.5) later.push(u); if (sc.t1 - 0.3 > t + 0.2) later.push(sc.t1 - 0.3);
  for (const u of later) { await at(A, u); await at(B, u); rec(`t${u.toFixed(1)}`, await shot(A), await shot(B)); }
  console.log(`k${k} t=${t} ${sc.id}+${(t - sc.t0).toFixed(2)} (to ${sc.t1.toFixed(1)}): ${res.join(' ')}`);
  await A.close(); await B.close();
}
await browser.close(); srv.close();
