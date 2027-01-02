// 手套手量測：手肘彎曲、前臂旋轉、手腕角度、手套角速度，每一刻是不是人做得到的姿勢。用法：node tools/glove_check.mjs '{opts}'
import * as THREE from 'three';
import { makePitch, poseAt, pitchFold } from '../engine/js/motions.js';
import { solveSkeleton } from '../engine/js/rig.js';
const D = 180 / Math.PI, opt = process.argv[2] ? JSON.parse(process.argv[2]) : {}, m = makePitch(opt), at = t => solveSkeleton(poseAt(m, t)), r = x => Math.round(x);
const arm = (A, side) => {
  const n0 = (side > 0 ? A.p.clone().cross(A.h) : A.h.clone().cross(A.p)); n0.addScaledVector(A.f, -n0.dot(A.f)).normalize();
  const nf = A.n.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(A.hd, A.f)), z = A.f.clone().cross(n0);      // 先把手腕扳直，再看前臂轉多少
  const pro = side * Math.atan2(nf.dot(z), nf.dot(n0)) * D;                 // 正：旋前（掌心朝下）；負：旋後
  const b = Math.acos(Math.max(-1, Math.min(1, A.hd.dot(A.f)))) * D, sd = A.f.clone().cross(nf), p = A.hd.clone().addScaledVector(A.f, -A.hd.dot(A.f)).normalize(), flex = b * p.dot(nf), dev = b * p.dot(sd);
  return { ef: Math.acos(Math.max(-1, Math.min(1, A.h.dot(A.f)))) * D, pro, flex, dev, bend: Math.acos(Math.max(-1, Math.min(1, A.hd.dot(A.f)))) * D };
};
const Qd = A => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(A.hd, A.n, A.hd.clone().cross(A.n)));
const IN = [0.079, 0.0405, -0.023], OFF = [0.1341, 0.0583, 0.0186];
const gap = S => { const f = (A, o) => A.hd.clone().multiplyScalar(o[0]).addScaledVector(A.n, o[1]).addScaledVector(A.hd.clone().cross(A.n), o[2]), L = S.lArm, R = S.rArm; const d = R.wrist.clone().add(f(R, OFF)).sub(L.wrist.clone().addScaledVector(L.hd, 0.078).addScaledVector(L.n, 0.016).add(f(L, IN))); return [d.length(), d.dot(L.n)]; };
console.log('   t   | 左：手肘 旋前 腕屈 腕偏 | 差距mm 手套角速度 手速m/s 開合 | 右：手肘 旋前 腕屈 腕偏 球離口袋 沿掌心');
let bad = 0;
for (let t = -1.7; t <= 1.2001; t += (t < -0.65 || t > 0.3) ? 0.1 : 0.03) {
  const S = at(t), S2 = at(t + 0.004), L = arm(S.lArm, -1), R = arm(S.rArm, 1), w = Qd(S.lArm).angleTo(Qd(S2.lArm)) * D / 0.004, v = S2.lArm.hand.distanceTo(S.lArm.hand) / 0.004;
  const flag = (Math.abs(L.pro) > 95 ? '轉' : '') + (L.flex > 75 || L.flex < -65 ? '腕' : '') + (Math.abs(L.dev) > 35 ? '偏' : '') + ((S.lArm.miss || 0) > 0.004 ? '遠' : '') + (m.get('gl.in', t) > 0.98 && (gap(S)[0] > 0.004 || Math.abs(R.pro) > 95 || Math.abs(R.flex) > 75 || Math.abs(R.dev) > 35) ? ' 右!' : ''); if (flag) bad++;
  console.log(t.toFixed(2).padStart(6), '|', [L.ef, L.pro, L.flex, L.dev].map(x => String(r(x)).padStart(5)).join(''), '|', String(r((S.lArm.miss || 0) * 1000)).padStart(4), String(r(w)).padStart(6), v.toFixed(1).padStart(5), pitchFold(m, t).toFixed(2), '|', [R.ef, R.pro, R.flex, R.dev, ...(t < -0.45 ? gap(S).map(x => x * 1000) : [0, 0])].map(x => String(r(x)).padStart(5)).join(''), flag);
}
console.log('不合理的時刻：', bad);
