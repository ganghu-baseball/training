// 手指檢查：出手前後每一刻，量手的皮膚離球面多遠（負＝穿進去）、球的速度方向、縫線方向有沒有跳
import { chromium } from 'playwright-core'; import { serve } from './serve.mjs'; import path from 'path';
const srv = await serve(path.resolve('.'), 0), browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ts = [-0.3, -0.1, 0.05, 0.09, 0.107, 0.12, 0.13, 0.1365, 0.138, 0.1395, 0.141, 0.1425, 0.1435, 0.1445, 0.1449, 0.1453, 0.1457, 0.1462, 0.147, 0.148, 0.150];
const page = await browser.newPage({ viewport: { width: 320, height: 240 } }); page.on('pageerror', e => console.log('PAGEERR', e.message));
await page.goto(`http://localhost:${srv.address().port}/engine/hero-test.html?shots=${encodeURIComponent(ts.map(t => t + ',1,0,1,0,0,0,20,H').join(';'))}`); await page.waitForFunction(() => window.ready === true, null, { timeout: 60000 });
const rows = await page.evaluate(ts => {
  const h = window.hero, m = h.meshes.skin, g = m.geometry, I = g.attributes.skinIndex, W = g.attributes.skinWeight, names = m.skeleton.bones.map(b => b.name), ids = [];
  for (let i = 0; i < I.count; i++) { let w = 0, best = 0, bn = ''; for (let j = 0; j < 4; j++) { const n = names[I.getComponent(i, j)], v = W.getComponent(i, j); if (n.startsWith('RightHand')) w += v; if (v > best) { best = v; bn = n; } } if (w > 0.95) ids.push([i, bn.replace('RightHand', '').replace(/\d/, '') || 'Palm']); }
  const out = []; let prev = null; const v = h.ballPos().clone();
  ts.forEach((t, k) => { window.shot(k); const b = window.ball.position, d = {}; for (const [i, n] of ids) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); const q = (v.distanceTo(b) - 0.0366) * 1000; if (d[n] === undefined || q < d[n]) d[n] = q; }
    const q = window.ball.quaternion, a = prev ? 2 * Math.acos(Math.min(1, Math.abs(q.dot(prev.q)))) * 57.3 : 0, sp = prev ? b.distanceTo(prev.p) / (t - prev.t) : 0; out.push({ t, d, a, sp, vy: prev ? (b.y - prev.p.y) / (t - prev.t) : 0 }); prev = { q: q.clone(), p: b.clone(), t }; });
  return out;
}, ts);
let bad = 0; for (const r of rows) { const min = Math.min(...Object.values(r.d)); if (min < -2) bad++; console.log(((r.t - 0.145) * 1000).toFixed(1).padStart(7), 'ms', Object.entries(r.d).map(([k, v]) => k + ' ' + v.toFixed(1)).join('  '), '| 球速', r.sp.toFixed(1), '上下', r.vy.toFixed(1), '球轉了', r.a.toFixed(0) + '°'); }
console.log(bad ? `手指穿進球裡超過 2 公釐：${bad} 格` : '手指沒有穿進球裡（2 公釐以內）'); await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
