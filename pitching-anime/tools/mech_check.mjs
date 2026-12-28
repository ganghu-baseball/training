// 投球機制量測：把動作資料的關鍵角度量出來（骨盆、胸口、肩髖分離、手臂、前膝、跨步…），改動作時逐點核對用
import * as THREE from 'three';
import { makePitch, poseAt, EV } from '../engine/js/motions.js';
import { solveSkeleton } from '../engine/js/rig.js';
const D = 180 / Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
const opt = process.argv[2] ? JSON.parse(process.argv[2]) : {}, table = process.argv.includes('--table');
const m = makePitch(opt), ev = m.events, at = t => solveSkeleton(poseAt(m, t));
const yaw = r => { let a = Math.atan2(-r.x, r.z) * D; return -a; };       // 兩側連線在地面上的方向：-90 面向三壘、0 面向本壘
const M = t => {
  const S = at(t), py = yaw(S.pR), cy = yaw(S.R), sh = S.lArm.sh.clone().sub(S.rArm.sh); // 肩線（含肩胛）
  const shy = -Math.atan2(sh.x, -sh.z) * D;
  const tl = S.P3.clone().sub(S.P0), tilt = Math.atan2(tl.x, tl.y) * D, lat = Math.atan2(-tl.z, tl.y) * D;
  const tk = S.U; const flex = Math.atan2(tk.x, tk.y) * D;
  const fa = Math.asin(S.rArm.f.y) * D, elb = 180 - Math.acos(S.rArm.h.dot(S.rArm.f)) * D;
  const abd = Math.acos(-S.rArm.h.dot(S.U)) * D, hz = Math.atan2(S.rArm.h.dot(S.F), S.rArm.h.dot(S.R)) * D;
  return { S, py, cy, shy, sep: py - cy, tilt, flex, lat, ptilt: Math.atan2(S.pU.x, S.pU.y) * D, fk: S.lLeg.kneeAng, bk: S.rLeg.kneeAng, fa, elb, abd, hz, er: m.get('ra.er', t), pel: S.P0, heel: S.rLeg.heel.y, kt: S.rLeg.knee.clone().sub(S.rLeg.toe).dot(S.rLeg.fw0) };
};
const FC = ev.FC, BR = ev.BR, h = 1 / 480;
const vel = (k, t) => (M(t + h)[k] - M(t - h)[k]) / (2 * h);
let best = {}; for (let t = FC - 0.30; t <= BR + 0.12; t += h) { const q = M(t); for (const [k, v] of [['sep', q.sep], ['er', q.er], ['vp', vel('py', t)], ['vc', vel('cy', t)]]) if (!best[k] || v > best[k][0]) best[k] = [v, t]; }
const r = x => Math.round(x * 10) / 10, f = M(FC), b = M(BR), ta = (() => { for (let t = FC - 0.1; t < BR; t += h) if (vel('cy', t) > 0.25 * best.vc[0]) return t; })(), a = M(ta), hgt = 1.85;
const line = f.S.rLeg.heel;
const out = {
  '落地：骨盆/胸口/分離': [f.py, f.cy, f.sep].map(r), '最大分離（度、落地後幾秒）': [r(best.sep[0]), (best.sep[1] - FC).toFixed(3)],
  '骨盆最快（度/秒、落地後）': [Math.round(best.vp[0]), (best.vp[1] - FC).toFixed(3)], '胸口最快': [Math.round(best.vc[0]), (best.vc[1] - FC).toFixed(3)],
  '出手瞬間胸口速度／最快': r(vel('cy', BR) / best.vc[0]), '出手：骨盆/胸口/分離': [b.py, b.cy, b.sep].map(r),
  '落地：軀幹側傾、前傾': [f.lat, f.tilt].map(r), '出手：軀幹前壓（骨盆→肩連線、胸口）': [b.tilt, b.flex].map(r), '出手：側傾、骨盆前傾': [b.lat, b.ptilt].map(r),
  '軀幹開始加速的時間、前臂與地面、手肘夾角': [(ta - FC).toFixed(3), r(a.fa), r(a.elb)], '落地：前臂與地面、手肘夾角、外展、水平後拉': [f.fa, f.elb, f.abd, f.hz].map(r),
  '最大外旋（度、時間）': [r(best.er[0]), (best.er[1] - FC).toFixed(3)], '出手：手肘夾角、外展': [b.elb, b.abd].map(r),
  '前膝：落地→出手': [f.fk, M(FC + 0.05).fk, M(FC + 0.09).fk, b.fk].map(r), '跨步長/身高': r((f.S.lLeg.ankle.x - f.S.rLeg.ankle.x) / hgt * 100) + '%',
  '踩位離後腳跟連線（公分，+＝三壘側）': r((f.S.lLeg.ball.z - line.z) * 100), '抬腿最高點重心前移速度（公尺/秒）': r((M(ev.PKH + h).pel.x - M(ev.PKH - h).pel.x) / (2 * h) * 100) / 100,
  '下沉時後膝超過腳尖（公分，負＝沒超過）': [-0.4, -0.3, -0.2, -0.1].map(d => r(M(FC + d).kt * 100)), '下沉時後膝彎曲': [-0.4, -0.3, -0.2, -0.1, 0].map(d => r(M(FC + d).bk)), '後腳跟離地（公分）': [-0.1, -0.05, 0, 0.05, 0.1, 0.145].map(d => r(M(FC + d).heel * 100)),
};
for (const [k, v] of Object.entries(out)) console.log(k.padEnd(28), Array.isArray(v) ? v.join('  ') : v);
if (table) for (let t = FC - 0.3; t <= FC + 0.4; t += 0.02) { const q = M(t); console.log((t - FC).toFixed(2).padStart(6), ['py', 'cy', 'shy', 'sep', 'tilt', 'lat', 'ptilt', 'fk', 'bk', 'fa', 'elb', 'abd', 'hz', 'er'].map(k => k + ' ' + String(r(q[k])).padStart(6)).join('  ')); }
