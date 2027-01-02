// 只預覽 2D 圖卡（不開 3D，幾秒就好）：node tools/card_preview.mjs out.png <場景> <圖卡> 秒1,秒2,… [欄數]
// 圖卡＝content/cards.js 匯出的名稱；要帶時間參數的寫成 "名稱|L2+0.2|L3"。在某一集的資料夾裡執行
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import fs from 'fs';
const [out, scene, card, ts, cols = '4'] = process.argv.slice(2), n = +cols, W = 960, H = 860;
const srv = await serve(process.cwd(), 0), base = `http://localhost:${srv.address().port}`;
const sc = JSON.parse(fs.readFileSync('build/timeline.json', 'utf8')).scenes.find(s => s.id === scene); if (!sc) throw new Error('no scene ' + scene);
const info = { dur: sc.t1 - sc.t0, lines: sc.lines.map(l => ({ ...l, t0: l.t0 - sc.t0, t1: l.t1 - sc.t0 })) }, times = ts.split(',').map(Number);
const map = fs.readFileSync('engine/index.html', 'utf8').match(/<script type="importmap">[\s\S]*?<\/script>/)[0];
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--disable-gpu'] }), p = await b.newPage({ viewport: { width: W * n, height: H * Math.ceil(times.length / n) } });
p.on('pageerror', e => console.log('PAGEERR', e.message));
await p.route('**/engine/__card.html', r => r.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset=utf8>${map}<link rel=stylesheet href="css/style.css"><body style="margin:0;background:#4a7a3a">` }));
await p.goto(base + '/engine/__card.html');
await p.evaluate(async ([card, times, info, n, W, H]) => {
  const M = await import('/content/cards.js'), K = await import('/engine/js/kit.js'), [name, ...args] = card.split('|').map(v => (v !== '' && !isNaN(v) ? +v : v));
  times.forEach((t, i) => {
    const c = { ...(args.length ? M[name](...args) : M[name]) }; c._at = K.T(info, c.at ?? 0); c._to = K.T(info, c.to ?? 'end');
    const w = document.createElement('div'); w.style.cssText = `position:absolute;left:${(i % n) * W}px;top:${Math.floor(i / n) * H}px;width:${W}px;height:${H}px;overflow:hidden`;
    w.innerHTML = `<div style="position:absolute;right:8px;top:4px;color:#fff;font:700 26px sans-serif">${t.toFixed(2)}</div>`; document.body.append(w); c.build(w, {}, info, {}); c.update(t, {}, info, {});
    // 同一頁有好幾張同樣的圖卡：編號要分開，剪裁和漸層才不會互相干擾
    w.innerHTML = w.innerHTML.replace(/id="(\w+)"/g, `id="$1_${i}"`).replace(/url\((?:&quot;)?#(\w+)(?:&quot;)?\)/g, `url(#$1_${i})`);
  });
  await document.fonts.ready;
}, [card, times, info, n, W, H]);
await p.waitForTimeout(400); await p.screenshot({ path: out }); await b.close(); srv.close(); console.log('saved', out);
