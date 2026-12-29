// 身體的物理反應：肌肉用力時繃緊、落地與出手時軟組織晃動、落地的震動往上傳
// 每塊肌肉當成掛在骨頭上的彈簧（質量＋阻尼）：骨頭突然加速或停住時，肌肉會慢一點才跟上，然後晃幾下停住。
// 全部由「動作時間」算出來，跳著算圖結果也一樣；原速看不太出來，慢動作才看得到，跟真人一樣
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), sm = (a, b, x) => { const s = Math.min(1, Math.max(0, (x - a) / (b - a))); return s * s * (3 - 2 * s); };
const bump = (t, a, b, c, d) => sm(a, b, t) * (1 - sm(c, d, t));
// [名稱, 取骨頭上的點, 頻率 Hz, 阻尼比, 對加速度的反應, 最大位移（公尺）, 落地瞬間往下衝的速度, 出手瞬間往前甩的速度]
const SEG = [
  ['fr', S => S.rArm.elbow.clone().lerp(S.rArm.wrist, 0.35), 11, 0.13, 0.050, 0.0065, 0, 0.42],
  ['fl', S => S.lArm.elbow.clone().lerp(S.lArm.wrist, 0.35), 11, 0.16, 0.050, 0.0045, 0.12, 0],
  ['ur', S => S.rArm.sh.clone().lerp(S.rArm.elbow, 0.55), 9, 0.15, 0.040, 0.0060, 0, 0.30],
  ['ul', S => S.lArm.sh.clone().lerp(S.lArm.elbow, 0.55), 9, 0.18, 0.040, 0.0045, 0.14, 0],
  ['cl', S => S.lLeg.knee.clone().lerp(S.lLeg.ankle, 0.3), 10, 0.15, 0.030, 0.0060, 0.46, 0],
  ['cr', S => S.rLeg.knee.clone().lerp(S.rLeg.ankle, 0.3), 10, 0.18, 0.030, 0.0040, 0, 0],
  ['tl', S => S.lLeg.hip.clone().lerp(S.lLeg.knee, 0.5), 7.5, 0.17, 0.040, 0.0120, 0.62, 0],
  ['tr', S => S.rLeg.hip.clone().lerp(S.rLeg.knee, 0.5), 7.5, 0.20, 0.040, 0.0080, 0.16, 0],
  ['bt', S => S.hips.clone(), 6.5, 0.20, 0.035, 0.0090, 0.36, 0],
  ['tk', S => S.P2.clone(), 6, 0.24, 0.030, 0.0060, 0.20, 0],
];
const DT = 1 / 400;
export class Tissue {
  constructor(at, FC, BR, k = 1) {                    // at(t) → 解好的骨架
    this.t0 = FC - 0.30; const n = this.n = Math.round((BR - FC + 0.30 + 0.95) / DT), S = []; for (let i = -1; i <= n + 1; i++) S.push(at(this.t0 + i * DT));
    this.d = {};
    for (const [name, get, f, z, g, lim, vF, vR] of SEG) {
      const P = S.map(get), w = 2 * Math.PI * f, a = Array.from({ length: n + 1 }, (_, i) => P[i + 2].clone().addScaledVector(P[i + 1], -2).add(P[i]).multiplyScalar(1 / (DT * DT)));
      const sa = a.map((_, i) => { const s = V(); let c = 0; for (let j = -3; j <= 3; j++) { const q = a[i + j]; if (q) { s.add(q); c++; } } return s.multiplyScalar(1 / c); });       // 關鍵影格交界的尖點磨平
      const x = V(), v = V(), out = new Float32Array((n + 1) * 3), iF = Math.round((FC - this.t0) / DT), iR = Math.round((BR - this.t0) / DT), H = P[iR + 2].clone().sub(P[iR]).normalize();
      for (let i = 0; i <= n; i++) {
        if (i === iF) v.y -= vF * k; if (i === iR) v.addScaledVector(H, vR);
        for (let q = 0; q < 4; q++) { const h = DT / 4; v.addScaledVector(x, -w * w * h).addScaledVector(v, -2 * z * w * h).addScaledVector(sa[i], -g * h); x.addScaledVector(v, h); }
        const l = x.length(), s = l > 1e-9 ? lim * Math.tanh(l / lim) / l : 0; out[i * 3] = x.x * s; out[i * 3 + 1] = x.y * s; out[i * 3 + 2] = x.z * s;
      }
      this.d[name] = out;
    }
  }
  at(name, t, out = V()) { const u = (t - this.t0) / DT; if (u <= 0 || u >= this.n) return out.set(0, 0, 0); const i = Math.floor(u), f = u - i, a = this.d[name], j = i * 3, e = Math.min(1, (this.n - u) / 60); return out.set(a[j] + (a[j + 3] - a[j]) * f, a[j + 1] + (a[j + 4] - a[j + 1]) * f, a[j + 2] + (a[j + 5] - a[j + 2]) * f).multiplyScalar(e); }
}
// 肌肉出力的程度（0～1）：時間點依投球各階段的肌電研究的一般規律（示意，不是量測值）
//   前臂屈肌：手臂加速到出手最用力；上臂與肩：加速＋減速；小腿：後腳蹬、前腳撐
export function effort(t, FC, BR) {
  return {
    fr: 0.22 + 0.30 * sm(-0.35, -0.05, t - FC) * (1 - sm(0.25, 0.7, t - BR)) + 0.48 * bump(t - BR, -0.075, -0.02, 0.05, 0.30),
    fl: 0.18 + 0.55 * bump(t - FC, -0.10, 0.05, 0.25, 0.6),
    ur: 0.15 + 0.85 * bump(t - BR, -0.16, -0.03, 0.10, 0.45), nk: 0.22 + 0.78 * bump(t - BR, -0.14, -0.02, 0.08, 0.40),
    cr: bump(t - FC, -0.55, -0.22, -0.02, 0.12), cl: bump(t - FC, -0.02, 0.05, 0.30, 0.7),
  };
}
// 落地的震動：腳一踩住，骨盆先沉一下，再往上傳到軀幹、頭（越上面越晚、越小）；出手後頭與手套手也會被帶一下
const ring = (t, f, z, A) => t > 0 && t < 0.8 ? A * Math.exp(-z * t) * Math.sin(2 * Math.PI * f * t) : 0;
export function impact(pose, t, FC, BR, k = 1) {
  const a = t - FC, b = t - BR;
  pose.pel.y -= ring(a, 6.5, 13, 0.0085 * k); pose.tr.flex += ring(a - 0.012, 6, 12, 1.1 * k); pose.tr.bend += ring(a - 0.015, 5, 12, 0.5 * k);
  pose.head.pitchOff = (pose.head.pitchOff || 0) + ring(a - 0.028, 5, 10, 2.2 * k) + ring(b - 0.010, 4.5, 9, 1.5); pose.head.yawOff = (pose.head.yawOff || 0) + ring(b - 0.010, 4, 9, 1.4);
  pose.la.abd += ring(a - 0.015, 6, 10, 1.8 * k); pose.la.ef += ring(a - 0.02, 7, 11, 1.6 * k);
}
