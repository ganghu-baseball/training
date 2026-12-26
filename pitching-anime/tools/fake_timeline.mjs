// 還沒配音時，用字數估每句旁白的長度，先排出時間軸來預覽畫面
// 用法（在某一集的資料夾裡）：node tools/fake_timeline.mjs
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const { SCRIPT } = await import(pathToFileURL(path.resolve('content/script.js')).href);
let meta = {}; try { meta = (await import(pathToFileURL(path.resolve('content/scenes.js')).href)).SCENES || {}; } catch (e) { console.warn('scenes.js:', e.message); }
let t = 0; const scenes = [], subtitles = [];
for (const sc of SCRIPT) {
  const t0 = t; t += sc.pre ?? 0.4; const L = [];
  sc.lines.forEach((ln, i) => { const dur = Math.max(1.2, ln.t.replace(/[，。？！、「」：；\s]/g, '').length * 0.235 + 0.3); L.push({ t0: t, t1: t + dur, text: ln.t }); subtitles.push({ t0: t, t1: t + dur, text: ln.t.slice(0, 26) }); t += dur; if (i < sc.lines.length - 1) t += ln.gap ?? 0.42; else t += ln.gap ?? 0; });
  t += sc.post ?? 0.6; const m = meta[sc.id] || {}; if (m.minDur && t - t0 < m.minDur) t = t0 + m.minDur;
  scenes.push({ id: sc.id, t0: +t0.toFixed(3), t1: +t.toFixed(3), lines: L, transition: m.transition || 'dip' });
}
fs.mkdirSync('build', { recursive: true });
fs.writeFileSync('build/timeline.json', JSON.stringify({ fps: 30, duration: +t.toFixed(3), scenes, subtitles }, null, 1));
console.log(`scenes ${scenes.length}, duration ${t.toFixed(1)}s`); for (const s of scenes) console.log(s.id.padEnd(10), s.t0.toFixed(1).padStart(7), (s.t1 - s.t0).toFixed(1).padStart(6));
