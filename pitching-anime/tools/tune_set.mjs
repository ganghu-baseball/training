import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
const srv = await serve('/home/user/training/pitching-anime', 8990);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 240 } });
page.on('pageerror', e => console.log('PAGEERR', e.message));
await page.goto(`http://localhost:8990/engine/hero-test.html?shots=0,5,1,3,0,1,0,30`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 180000 });
const res = await page.evaluate(() => {
  const cost = P => {
    const m = window.tuneSet(P);
    let c = m.d * 100;                                                   // 球到口袋（公分）
    c += 40 * Math.hypot(m.pocket[0] - 0.24, m.pocket[1] + 0.31, m.pocket[2] - 0.0);
    c += 14 * Math.max(0, 0.62 - (-0.85 * m.gy[0] + 0.30 * m.gy[1]));     // 口袋朝向身體（手套背面對著打者，把球藏起來）
    c += 10 * Math.max(0, 0.25 - m.gx[1]);                                // 手套指尖朝上
    c += 5 * (1 + (m.gy[0] * m.nr[0] + m.gy[1] * m.nr[1] + m.gy[2] * m.nr[2]));            // 兩個掌心相對
    c += 300 * Math.max(0, 0.08 - m.wsep);
    c += 6 * Math.max(0, -m.fr[1] - 0.2);                                 // 右前臂不要往下垂太多
    return [c, m];
  };
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  let best = { r: [0.20, -0.36, 0.06], l: [0.20, -0.32, -0.10], rpro: 0, lpro: 0, rwf: 0, lwf: 0 }, [bc] = cost(best);
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  for (let it = 0; it < 6000; it++) {
    const sc = it < 2500 ? 1 : it < 4500 ? 0.35 : 0.1, P = JSON.parse(JSON.stringify(best));
    const k = Math.floor(rnd() * 10);
    if (k < 3) P.r[k] += (rnd() - 0.5) * 0.10 * sc; else if (k < 6) P.l[k - 3] += (rnd() - 0.5) * 0.10 * sc;
    else if (k === 6) P.rpro = lim(P.rpro + (rnd() - 0.5) * 80 * sc, -100, 100); else if (k === 7) P.lpro = lim(P.lpro + (rnd() - 0.5) * 80 * sc, -100, 100);
    else if (k === 8) P.rwf = lim(P.rwf + (rnd() - 0.5) * 40 * sc, -35, 35); else P.lwf = lim(P.lwf + (rnd() - 0.5) * 40 * sc, -35, 35);
    const [c] = cost(P); if (c < bc) { bc = c; best = P; }
  }
  return { best, bc, m: cost(best)[1] };
});
console.log(JSON.stringify(res, (k, v) => typeof v === 'number' ? +v.toFixed(3) : v));
await browser.close(); srv.close();
