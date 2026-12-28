// 逐格體檢每個動作：關節速度、急動、手臂有沒有穿過身體、腳有沒有穿地／滑動、腿有沒有伸過頭
// 用法：node tools/check_moves.mjs [動作…] （不用開瀏覽器，幾秒鐘）
import * as P from '../engine/js/play.js';
import { solveSkeleton, chestDepth } from '../engine/js/rig.js';
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(P.MOVES), hz = 240;
for (const n of names) {
  const m = P.MOVES[n](), t0 = -2, t1 = 1.6, N = Math.round((t1 - t0) * hz), J = {}, bad = [], slide = { r: 0, l: 0 }, low = { v: 9, t: 0 }; let prev = null, over = [];
  for (let i = 0; i <= N; i++) {
    const t = t0 + i / hz, S = solveSkeleton(P.playPose(m, t)), pts = { hip: S.P0, chest: S.Pc, head: S.head, rElbow: S.rArm.elbow, lElbow: S.lArm.elbow, rWrist: S.rArm.wrist, lWrist: S.lArm.wrist, rKnee: S.rLeg.knee, lKnee: S.lLeg.knee, rAnk: S.rLeg.ankle, lAnk: S.lLeg.ankle };
    for (const k in pts) (J[k] = J[k] || []).push(pts[k].clone());
    for (const [k, a] of [['R', S.rArm], ['L', S.lArm]]) for (const [w, q] of [['wrist', 0], ['mid', 0.5], ['elbow', 1]]) { const p = a.wrist.clone().lerp(a.elbow, q), d = chestDepth(p, S, w === 'wrist' ? 0.03 : 0.035); if (d > 0.012) bad.push([k + w, t, d]); }
    for (const [k, L] of [['r', S.rLeg], ['l', S.lLeg]]) { for (const q of [L.toe, L.heel, L.ankle]) if (q.y < low.v) { low.v = q.y; low.t = t; }
      if (L.reach === false) over.push([k, t.toFixed(2)]);
      if (prev) { const pl = prev[k], y = Math.min(L.toe.y, L.heel.y), y0 = Math.min(pl.toe.y, pl.heel.y); if (y < 0.006 && y0 < 0.006) { const c = L.toe.y < L.heel.y ? 'toe' : 'heel', v = Math.hypot(L[c].x - pl[c].x, L[c].z - pl[c].z) * hz; if (v > 0.35) slide[k] = Math.max(slide[k], v); } } }
    prev = { r: S.rLeg, l: S.lLeg };
  }
  console.log(`== ${n}   最低點 ${low.v.toFixed(3)} @${low.t.toFixed(2)}   腳滑 r ${slide.r.toFixed(2)} l ${slide.l.toFixed(2)} m/s   腿不夠長 ${over.length} 格 ${over.slice(0, 1).join()} ${over.slice(-1).join()}`);
  const g = {}; for (const [k, t, d] of bad) { const e = g[k] = g[k] || { a: t, b: t, d: 0 }; e.b = t; e.d = Math.max(e.d, d); } for (const k in g) console.log(`   穿身 ${k} ${g[k].a.toFixed(2)}～${g[k].b.toFixed(2)} 最深 ${(g[k].d * 100).toFixed(1)} cm`);
  const out = []; for (const k in J) { const p = J[k]; let vm = [0, 0], am = [0, 0]; for (let i = 2; i < p.length - 2; i++) { const v = p[i + 1].distanceTo(p[i - 1]) * hz / 2, a = p[i + 1].clone().add(p[i - 1]).addScaledVector(p[i], -2).length() * hz * hz / 9.81; if (v > vm[0]) vm = [v, t0 + i / hz]; if (a > am[0]) am = [a, t0 + i / hz]; } out.push(`${k} ${vm[0].toFixed(1)}m/s@${vm[1].toFixed(2)} ${am[0].toFixed(0)}g@${am[1].toFixed(2)}`); }
  console.log('   ' + out.slice(0, 6).join('  ') + '\n   ' + out.slice(6).join('  '));
}
