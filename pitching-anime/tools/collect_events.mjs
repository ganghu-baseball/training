// 收集動作音效的時間點：逐格跑場景邏輯（不算圖），記下前腳落地、出手、球進手套的瞬間
// 用法（在某一集的資料夾裡）：node tools/collect_events.mjs → content/sfx_events.json
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import fs from 'fs';
const fps = 30, port = 8700 + process.pid % 1000;
const srv = await serve(process.cwd(), port);
// 分成幾段同時收集（每段從前一秒開始暖身，只留下自己那段的事件），一集約五分鐘
const D = JSON.parse(fs.readFileSync('build/timeline.json', 'utf8')).duration, END = Math.min(D, +(process.env.END || 1e9)), N = +(process.env.PARTS || 4);
const part = async (a, b) => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', e => console.log('PAGEERR', e.message));
  await page.goto(`http://localhost:${port}/engine/index.html`);
  await page.waitForFunction(() => window.ready === true, null, { timeout: 180000 });
  const r = await page.evaluate(([fps, a, b]) => {
    const out = []; window.__collect = []; window.__noBlur = 1;
    for (let f = Math.max(0, a - fps); f < b; f++) { const t = f / fps; window.__collect.length = 0; window.renderAt(t); if (f >= a) for (const e of window.__collect) if (e.kind) out.push({ t: +t.toFixed(3), kind: e.kind, rate: +e.rate.toFixed(2), scene: e.scene }); }
    window.__collect = null; return out;
  }, [fps, a, b]);
  await browser.close(); return r;
};
// START、END（秒）：只收集某一段；PARTS：同時開幾個瀏覽器（算圖還在跑時用 1，記憶體才夠）
const F0 = Math.round(+(process.env.START || 0) * fps), F = Math.ceil(END * fps) - F0, events = (await Promise.all(Array.from({ length: N }, (_, i) => part(F0 + Math.round(F * i / N), F0 + Math.round(F * (i + 1) / N))))).flat();
// 分割畫面同時有兩個人：同一種聲音 0.12 秒內只留一個；極慢的慢動作（< 0.12 倍）不出聲
// 例外：sfx.json 的 slow_kinds 列出的種類，慢動作也出聲（混音時會放慢、壓低音高）
const cfg = fs.existsSync('content/sfx.json') ? JSON.parse(fs.readFileSync('content/sfx.json', 'utf8')) : {}, SLOW = cfg.slow_kinds || ['hit'];
const kept = [];
for (const e of events) if ((e.rate >= 0.12 || SLOW.includes(e.kind)) && !kept.some(k => k.kind === e.kind && Math.abs(k.t - e.t) < 0.12)) kept.push(e);
fs.writeFileSync(process.env.OUT || 'content/sfx_events.json', JSON.stringify(kept));
console.log(events.length, 'raw →', kept.length, 'sounds', JSON.stringify(kept.reduce((m, e) => (m[e.kind] = (m[e.kind] || 0) + 1, m), {})));
srv.close();
