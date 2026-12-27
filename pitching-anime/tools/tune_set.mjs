// 找「雙手合在一起、球剛好在手套口袋裡」的手腕位置與前臂角度
// node tools/tune_set.mjs <set|top|low> <t> <口袋目標 前,上,右> [up|flat]   （up：手套直立、口袋朝身體；flat：手套掌心朝上）
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import path from 'path';
const [name = 'set', t = '-1.4', tgt = '0.24,-0.31,0', mode = 'up'] = process.argv.slice(2);
const srv = await serve(path.resolve('.'), 8960 + Math.floor(Math.random() * 30));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 240 } });
page.on('pageerror', e => console.log('PAGEERR', e.message));
await page.goto(`http://localhost:${srv.address().port}/engine/hero-test.html?shots=0,5,1,3,0,1,0,30`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 180000 });
const res = await page.evaluate(({ name, t, T, mode }) => {
  const cost = P => {
    const m = window.tuneSet(P, t, name);
    let c = m.d * 100;                                                   // 球到口袋（公分）
    c += 40 * Math.hypot(m.pocket[0] - T[0], m.pocket[1] - T[1], m.pocket[2] - T[2]);
    if (mode === 'up') {
      c += 14 * Math.max(0, 0.62 - (-0.85 * m.gy[0] + 0.30 * m.gy[1]));   // 口袋朝向身體（把球藏起來）
      c += 10 * Math.max(0, 0.25 - m.gx[1]);                              // 手套指尖朝上
    } else {
      c += 14 * Math.max(0, 0.6 - m.gy[1]);                               // 口袋朝上
    }
    c += 5 * (1 + (m.gy[0] * m.nr[0] + m.gy[1] * m.nr[1] + m.gy[2] * m.nr[2]));            // 兩個掌心相對
    c += 300 * Math.max(0, 0.08 - m.wsep);
    c += 6 * Math.max(0, -m.fr[1] - 0.2);                                 // 右前臂不要往下垂太多
    c += 8 * Math.max(0, Math.abs(P.r[1] - P.l[1]) - 0.06);               // 兩手腕差不多高
    return [c, m];
  };
  let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  let best = { r: [T[0] - 0.04, T[1] - 0.04, 0.07], l: [T[0] - 0.03, T[1] - 0.02, -0.10], rpro: 0, lpro: 0, rwf: 0, lwf: 0 }, [bc] = cost(best);
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  for (let it = 0; it < 7000; it++) {
    const sc = it < 3000 ? 1 : it < 5500 ? 0.35 : 0.1, P = JSON.parse(JSON.stringify(best));
    const k = Math.floor(rnd() * 10);
    if (k < 3) P.r[k] += (rnd() - 0.5) * 0.10 * sc; else if (k < 6) P.l[k - 3] += (rnd() - 0.5) * 0.10 * sc;
    else if (k === 6) P.rpro = lim(P.rpro + (rnd() - 0.5) * 80 * sc, -100, 100); else if (k === 7) P.lpro = lim(P.lpro + (rnd() - 0.5) * 80 * sc, -100, 100);
    else if (k === 8) P.rwf = lim(P.rwf + (rnd() - 0.5) * 40 * sc, -35, 35); else P.lwf = lim(P.lwf + (rnd() - 0.5) * 40 * sc, -35, 35);
    const [c] = cost(P); if (c < bc) { bc = c; best = P; }
  }
  return { best, bc, m: cost(best)[1] };
}, { name, t: +t, T: tgt.split(',').map(Number), mode });
console.log(JSON.stringify(res, (k, v) => typeof v === 'number' ? +v.toFixed(3) : v));
await browser.close(); srv.close();
