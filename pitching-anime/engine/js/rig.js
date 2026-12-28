// 骨架解算（比例取自人物模型，見 dim.js）
// 座標：Y 向上、+X 朝本壘、+Z 為投手右手側（三壘側）
// yaw：0 = 面向本壘，-90 = 面向三壘（右投固定式準備姿勢）
import * as THREE from 'three';

const DEG = Math.PI / 180;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Y_UP = V(0, 1, 0);

// 關節量測值（公尺）由 tools/build_human.py 依人物模型產生。軀幹各段 = [往前, 往上]；鎖骨與肩關節 = [往前, 往上, 往外]
import { DIM } from './dim.js';
export { DIM };

export function quatYZX(x, y, z) { return new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YZX')); }
function rotAround(v, axis, ang) { return v.clone().applyAxisAngle(axis, ang); }
const off2 = (o, q) => V(o[0], o[1], 0).applyQuaternion(q);

// 由姿勢參數求出所有關節位置與各段朝向
export function solveSkeleton(p) {
  const S = { pad: p.pad };
  // 骨盆：yaw 繞世界 Y；tilt 前傾；roll 向手套側（左）側傾為正
  const qP = quatYZX(-(p.pel.roll || 0) * DEG, p.pel.yaw * DEG, -(p.pel.tilt || 0) * DEG);
  // spin：繞骨盆自己的脊椎軸轉（身體前傾成 T 字時，骨盆「打開／關起來」用）
  if (p.pel.spin) qP.multiply(new THREE.Quaternion().setFromAxisAngle(Y_UP, p.pel.spin * DEG));
  const P0 = V(p.pel.x, p.pel.y, p.pel.z);          // 兩個髖關節的中點
  // 軀幹相對骨盆的扭轉／前屈／側彎，分給腰椎、下胸椎、上胸椎三段
  const tw = (p.tr.twist || 0) * DEG, fl = (p.tr.flex || 0) * DEG, bd = (p.tr.bend || 0) * DEG;
  const q1 = qP.clone().multiply(quatYZX(-bd * 0.35, tw * 0.15, -fl * 0.40));
  const q2 = q1.clone().multiply(quatYZX(-bd * 0.35, tw * 0.35, -fl * 0.35));
  const qC = q2.clone().multiply(quatYZX(-bd * 0.30, tw * 0.50, -fl * 0.25));
  const hips = P0.clone().add(off2(DIM.hipsOff, qP));
  const P1 = hips.clone().add(off2(DIM.spine, qP));
  const P2 = P1.clone().add(off2(DIM.spine1, q1));
  const Pc = P2.clone().add(off2(DIM.spine2, q2));     // 胸椎最上面一節（Spine2）
  // P3：兩肩連線中點再往上 shDrop（手的目標位置都以這裡為原點）
  const shMid = Pc.clone().add(V(DIM.clav[0] + DIM.armOff[0], DIM.clav[1] + DIM.armOff[1], 0).applyQuaternion(qC));
  const P3 = shMid.clone().add(V(0, DIM.shDrop, 0).applyQuaternion(qC));
  S.qP = qP; S.q1 = q1; S.q2 = q2; S.qL = q1; S.qC = qC; S.P0 = P0; S.hips = hips; S.P1 = P1; S.P2 = P2; S.Pc = Pc; S.P3 = P3;
  const F = V(1, 0, 0).applyQuaternion(qC), U = V(0, 1, 0).applyQuaternion(qC), R = V(0, 0, 1).applyQuaternion(qC);
  S.F = F; S.U = U; S.R = R;
  S.pF = V(1, 0, 0).applyQuaternion(qP); S.pR = V(0, 0, 1).applyQuaternion(qP); S.pU = V(0, 1, 0).applyQuaternion(qP);

  // ── 手臂（胸廓座標系內的角度）──
  if (p.bat) solveBat(p, S);
  else {
    S.lArm = clearArm(p.lIK && p.lIK.w > 0 ? solveArmIK(p.la, toWorldIK(p.lIK, S), -1, S) : solveArm(p.la, -1, S), -1, S, p.la);
    S.rArm = clearArm(p.rIK && p.rIK.w > 0 ? solveArmIK(p.ra, toWorldIK(p.rIK, S), +1, S) : solveArm(p.ra, +1, S), +1, S, p.ra);
  }

  // ── 雙腳 ──
  const hipR = P0.clone().add(V(0, 0, DIM.hipHalf).applyQuaternion(qP));
  const hipL = P0.clone().add(V(0, 0, -DIM.hipHalf).applyQuaternion(qP));
  const ground = p.ground || (() => 0);
  S.rLeg = solveLeg(hipR, p.rf, p.rk || {}, ground);
  S.lLeg = solveLeg(hipL, p.lf, p.lk || {}, ground);

  // ── 頸與頭：看向目標（本壘好球帶），轉動角度有生理限制 ──
  const N1 = Pc.clone().add(off2(DIM.neck, qC));       // 頸根
  S.N0 = P3; S.N1 = N1;
  let qH;
  if (p.head && p.head.rel) {
    // 頭跟著胸口（躺下、身體前傾時用）：只在胸口座標系內加上偏轉
    qH = qC.clone().multiply(quatYZX(0, (p.head.yawOff || 0) * DEG, (p.head.pitchOff || 0) * DEG));
  } else {
    let look = p.head && p.head.look ? V(...p.head.look) : V(18.4, 0.9, 0);
    if (p.head && p.head.lookChest) look = P3.clone().add(V(F.x, 0, F.z).normalize().multiplyScalar(5)).setY(P3.y + 0.05);
    const d = look.clone().sub(N1).normalize();
    const chestYaw = Math.atan2(-F.z, F.x);
    let yaw = Math.atan2(-d.z, d.x);
    let rel = wrapPi(yaw - chestYaw);
    const lim = ((p.head && p.head.lim) || 85) * DEG;
    rel = Math.max(-lim, Math.min(lim, rel));
    yaw = chestYaw + rel + ((p.head && p.head.yawOff) || 0) * DEG;
    const pitch = Math.max(((p.head && p.head.pitchMin) || -35) * DEG, Math.min(30 * DEG, Math.asin(d.y) + ((p.head && p.head.pitchOff) || 0) * DEG));
    const tilt = (U.z * Math.cos(yaw) + U.x * Math.sin(yaw)) * ((p.head && p.head.tiltK) ?? 0.45); // 跟著軀幹側傾一部分
    qH = quatYZX(tilt, yaw, pitch);
  }
  S.qH = qH;
  S.qN = qC.clone().slerp(qH, 0.45);
  S.headJ = N1.clone().add(off2(DIM.headJ, S.qN));
  S.head = S.headJ.clone().add(off2(DIM.headC, qH));
  return S;
}

function wrapPi(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }

// 肩胛帶：手臂往後拉時後收、往前伸時前引、舉高時上提（以鎖骨轉動表現）
function clavicle(a, side, S) {
  const hzw = a.hz < -135 ? a.hz + 360 : a.hz;
  const retr = Math.max(-1, Math.min(1.25, -hzw / 45));
  const elev = Math.max(0, Math.min(1, (a.abd - 80) / 70));
  const ay = -side * (retr > 0 ? retr * 15 : retr * 13) * DEG;
  const ax = -side * (elev * 13 + (a.shrug || 0)) * DEG;
  const q = S.qC.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(ax, ay, 0, 'YXZ')));
  const head = S.Pc.clone().add(V(DIM.clav[0], DIM.clav[1], side * DIM.clav[2]).applyQuaternion(S.qC));
  const sh = head.clone().add(V(DIM.armOff[0], DIM.armOff[1], side * DIM.armOff[2]).applyQuaternion(q));
  return { q, head, sh };
}

function solveArm(a, side, S) {
  const { F, U, R } = S;
  const abd = a.abd * DEG, hz = a.hz * DEG, er = a.er * DEG, ef = a.ef * DEG;
  const Rs = R.clone().multiplyScalar(side);
  const cl = clavicle(a, side, S);
  const sh = cl.sh;
  const lat = Rs.clone().multiplyScalar(Math.cos(hz)).add(F.clone().multiplyScalar(Math.sin(hz)));
  const h = U.clone().multiplyScalar(-Math.cos(abd)).add(lat.clone().multiplyScalar(Math.sin(abd))).normalize();
  const p0 = F.clone().multiplyScalar(Math.cos(hz)).sub(Rs.clone().multiplyScalar(Math.sin(hz))).normalize();
  const hx = h.clone().cross(p0);
  const p = p0.clone().multiplyScalar(Math.cos(er)).add(hx.multiplyScalar(side * Math.sin(er))).normalize();
  const elbow = sh.clone().add(h.clone().multiplyScalar(DIM.upperArm));
  const f = h.clone().multiplyScalar(Math.cos(ef)).add(p.clone().multiplyScalar(Math.sin(ef))).normalize();
  const wrist = elbow.clone().add(f.clone().multiplyScalar(DIM.foreArm));
  // 前臂「正面」方向（沒有旋前時）：肘關節是鉸鏈，跟著屈曲角度轉
  const front = p.clone().multiplyScalar(Math.cos(ef)).sub(h.clone().multiplyScalar(Math.sin(ef))).normalize();
  // 掌心方向：p×h（右手）/ h×p（左手），再依前臂旋前角度繞前臂轉
  let n0 = side > 0 ? p.clone().cross(h) : h.clone().cross(p);
  n0.sub(f.clone().multiplyScalar(n0.dot(f))).normalize();
  const n = rotAround(n0, f, side * (a.pro || 0) * DEG);
  // 手腕屈伸
  const wf = (a.wf || 0) * DEG;
  const hd = f.clone().multiplyScalar(Math.cos(wf)).add(n.clone().multiplyScalar(-Math.sin(wf))).normalize();
  const n2 = n.clone().multiplyScalar(Math.cos(wf)).add(f.clone().multiplyScalar(Math.sin(wf))).normalize();
  const hand = wrist.clone().add(hd.clone().multiplyScalar(0.075)).add(n2.clone().multiplyScalar(0.012));
  const ball = wrist.clone().add(hd.clone().multiplyScalar(0.105)).add(n2.clone().multiplyScalar(0.040));
  return { sh, elbow, wrist, hand, ball, h, f, hd, n: n2, nf: n, p, front, clavQ: cl.q, clavHead: cl.head, side };
}

// 手要到指定的地方、朝指定的方向（接球、傳球前的換球、握棒）。
// ik：{ p: 掌心那一點（球或手套口袋）的位置, hd: 手指方向, n: 掌心方向, pole: 手肘往哪邊（胸口座標）, off: [沿手指, 沿掌心, 側邊] 從手腕到那一點, w: 比重 }
// w < 1 時跟關節角度（FK）的姿勢混合：接球用 IK、甩臂用 FK，中間連續過渡
const near = (a, b) => { while (a - b > 180) a -= 360; while (a - b < -180) a += 360; return a; };
// 胸口（含寬鬆球衣）的表面：在胸口座標裡，高度 u、左右 r 的地方，往前要多遠才不會穿進身體
export function chestFront(u, r) { const top = u < 0.03 ? 0.222 : Math.max(0, 0.222 - (u - 0.03) * 0.52), k = 1 - (r / 0.25) ** 2; return k <= 0 || u < -0.40 ? 0 : top * Math.sqrt(k); }
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function chestDepth(p, S, rad = 0) { const d = p.clone().sub(S.Pc), u = d.dot(S.U), r = d.dot(S.R), f = d.dot(S.F), m = chestFront(u, r); return m > 0 ? m + rad * Math.min(1, m / 0.12) - f - 0.25 * (1 - ss(-0.10, 0.02, f)) : -1; }        // > 0：穿進去多深
// 手太靠近胸口時，順著胸口往前推開（平滑過渡；到身體側邊就漸漸不推）
function pushOut(x) { const w = 0.012; return x < -0.08 ? 0 : x > 0.2 ? x : w * Math.log(1 + Math.exp(x / w)); }
function chestPush(p, S, rad) { const d = p.clone().sub(S.Pc), r = d.dot(S.R), u = d.dot(S.U); return pushOut(chestDepth(p, S, rad)) * (1 - ss(0.17, 0.25, Math.abs(r))) * ss(-0.42, -0.32, u); }
function clearChest(W, S, rad) { return W.addScaledVector(S.F, chestPush(W, S, rad)); }
// 整隻手臂都不穿進身體：手腕、前臂往前推，手肘往外推，再用同一套關節重新解一次
function clearArm(A, side, S, fk) {
  const pad = S.pad || 0.050, mid = A.wrist.clone().lerp(A.elbow, 0.5), a = chestPush(A.wrist, S, pad), b = chestPush(mid, S, pad), c = chestPush(A.elbow, S, pad);
  const sum = a + b + c; if (sum < 0.0015) return A;
  // 剛碰到身體時從 0 開始推：手臂幾乎打直時，手肘只要突然偏 2 mm，整隻手臂就會轉一下
  const k = 1 - 0.0015 / sum;
  const W = A.wrist.clone().addScaledVector(S.F, k * Math.max(a, b * 0.9)), E = A.elbow.clone().addScaledVector(S.R, k * side * 1.5 * Math.max(c, b * 0.7)).addScaledVector(S.F, k * (b * 0.8 + c * 0.4));
  const g = armAnglesFromTarget(S, side, W, E.sub(A.sh).normalize()), B = solveArm({ ...g, pro: fk.pro, wf: fk.wf }, side, S);
  if (A.wr) { wristPose(B, side, A.wr); B.miss = A.miss; } else if (A.miss !== undefined) { B.hd = A.hd; B.n = A.n; setHand(B, A.swing); B.miss = A.miss; } return B;
}
// ik.chest：手腕位置 p 用胸口座標 [前, 上, 右] 寫，手掌方向用 ik.wrist 的關節角度；ik.inGlove：p、hd、n 用左手手套的座標寫（投球手伸進手套裡握球）
function toWorldIK(ik, S) {
  if (ik.local) { const w = a => S.F.clone().multiplyScalar(a[0]).addScaledVector(S.U, a[1]).addScaledVector(S.R, a[2]); return { ...ik, p: w(ik.p).add(S.P3).toArray(), hd: w(ik.hd).toArray(), n: w(ik.n).toArray() }; }
  if (ik.chest) return { ...ik, p: S.F.clone().multiplyScalar(ik.p[0]).addScaledVector(S.U, ik.p[1]).addScaledVector(S.R, ik.p[2]).add(S.P3).toArray(), hd: [1, 0, 0], n: [0, 1, 0] };
  if (ik.inGlove) { const L = S.lArm, z = L.hd.clone().cross(L.n).normalize(), g = ([a, b, c]) => L.hd.clone().multiplyScalar(a).addScaledVector(L.n, b).addScaledVector(z, c); return { ...ik, p: g(ik.p).add(gloveOrigin(L)).toArray(), hd: g(ik.hd).toArray(), n: g(ik.n).toArray() }; }
  return ik;
}
// 手套的原點（掌心）：手腕沿手指方向 7.8 公分、往掌心 1.6 公分
export const gloveOrigin = L => L.wrist.clone().addScaledVector(L.hd, 0.078).addScaledVector(L.n, 0.016);
export function solveArmIK(fk, ik, side, S) {
  const hd = V(...ik.hd).normalize(), n = V(...ik.n); n.addScaledVector(hd, -n.dot(hd)).normalize();
  const o = ik.off, W = V(...ik.p).addScaledVector(hd, -o[0]).addScaledVector(n, -o[1]).addScaledVector(hd.clone().cross(n), -o[2]); clearChest(W, S, S.pad || 0.050);
  const pole = S.F.clone().multiplyScalar(ik.pole[0]).addScaledVector(S.U, ik.pole[1]).addScaledVector(S.R, ik.pole[2]).normalize();
  const a = armAnglesFromTarget(S, side, W, pole), w = Math.min(1, ik.w ?? 1), b = {};
  for (const k of ['abd', 'hz', 'er', 'ef']) b[k] = w >= 1 ? a[k] : fk[k] + (near(a[k], fk[k]) - fk[k]) * w;
  const A = solveArm({ ...b, pro: fk.pro, wf: fk.wf }, side, S);
  if (ik.wrist) { wristPose(A, side, ik.wrist); A.swing = true; A.miss = A.wrist.distanceTo(W) * w; return A; }
  if (w < 1) { A.hd = A.hd.clone().lerp(hd, w).normalize(); const m = A.n.clone().lerp(n, w); m.addScaledVector(A.hd, -m.dot(A.hd)).normalize(); A.n = m; } else { A.hd = hd; A.n = n; }
  A.swing = !!(ik.chest || ik.inGlove); setHand(A, A.swing); A.miss = A.wrist.distanceTo(W) * w; return A;
}
// 手掌方向定了以後，前臂的扭轉跟著掌心走
// 用關節角度擺手掌：[前臂旋轉（正＝旋後、掌心朝上；負＝旋前、拇指朝下）, 手腕屈（正＝往掌心彎）, 尺偏（正＝往小指側）]
function wristPose(A, side, [pro, flex, dev]) {
  const n0 = side > 0 ? A.p.clone().cross(A.h) : A.h.clone().cross(A.p); n0.addScaledVector(A.f, -n0.dot(A.f)).normalize();
  A.nf = rotAround(n0, A.f, side * pro * DEG); const sd = A.f.clone().cross(A.nf).normalize(), b = Math.hypot(flex, dev) * DEG;       // 手指彎向 flex·掌心 + dev·側邊
  if (b < 1e-5) { A.hd = A.f.clone(); A.n = A.nf.clone(); }
  else { const to = A.nf.clone().multiplyScalar(flex * DEG / b).addScaledVector(sd, dev * DEG / b), ax = A.f.clone().cross(to).normalize(); A.hd = rotAround(A.f, ax, b).normalize(); A.n = rotAround(A.nf, ax, b).normalize(); }
  A.wr = [pro, flex, dev]; setHand(A, true);
}
// swing：手腕彎很多時（例如手套立在胸前），先把手掌「扳回」跟前臂成一直線，再看掌心朝哪，前臂才不會多扭一圈
function setHand(A, swing) {
  if (swing) A.nf = A.n.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(A.hd, A.f));
  const nf = A.n.clone().addScaledVector(A.f, -A.n.dot(A.f)); if (!swing && nf.lengthSq() > 1e-4) A.nf = nf.normalize();
  A.hand = A.wrist.clone().addScaledVector(A.hd, 0.075).addScaledVector(A.n, 0.012); A.ball = A.wrist.clone().addScaledVector(A.hd, 0.105).addScaledVector(A.n, 0.040);
}
// 雙手握棒。bat：{ h: 雙手中間的位置, d: 棒頭方向, rp/lp: 兩邊手肘往哪邊（胸口座標）, low: 'l' 左手在下（右打）, wr/wl: 手還握著棒子的比重（收棒時上面的手可以放開） }
export const BAT_GRIP = { low: 0.058, high: 0.150, mid: 0.104, r: 0.0135 };
function solveBat(p, S) {
  const H = V(...p.bat.h);
  for (let i = 0; i < 6; i++) { const m = batArms(p, S, H); if (m.length() < 0.0004) break; H.add(m); }
}
function batArms(p, S, H) {
  const b = p.bat, d = V(...b.d).normalize(), miss = V(); S.bat = { d, h: H.clone(), knob: H.clone().addScaledVector(d, -BAT_GRIP.mid) };
  for (const [side, key] of [[1, 'r'], [-1, 'l']]) {
    const at = (b.low === key ? BAT_GRIP.low : BAT_GRIP.high), C = S.bat.knob.clone().addScaledVector(d, at), fk = side > 0 ? p.ra : p.la, w = b['w' + key] ?? 1;
    const pole = b[key + 'p']; let pw = S.F.clone().multiplyScalar(pole[0]).addScaledVector(S.U, pole[1]).addScaledVector(S.R, pole[2]).normalize();
    // 手指方向：盡量順著前臂、又要跟棒子垂直（棒子斜斜地橫過手指，所以留 22 度的斜角）
    // 前臂快跟棒子連成一直線時（擊球前後），方向改由揮棒方向決定（手掌一上一下），手腕才不會翻來翻去
    const sw = V(-d.z, 0, d.x), sl = Math.hypot(d.x, d.z); if (sl > 1e-4) sw.multiplyScalar((b.sw ?? 0) * -1 * Math.min(1, sl * 3) / sl);
    let hd = C.clone().sub(S.P3).normalize(), n, W, ang, A;
    for (let i = 0; i < 16; i++) {
      hd.addScaledVector(d, -hd.dot(d)).normalize(); n = side > 0 ? d.clone().cross(hd) : hd.clone().cross(d);
      const h2 = hd.clone().multiplyScalar(Math.cos(0.38)).addScaledVector(d, Math.sin(0.38));       // 斜角
      W = C.clone().addScaledVector(h2, -0.088).addScaledVector(n, -0.026);
      ang = armAnglesFromTarget(S, side, W, pw); A = solveArm({ ...ang, pro: 0, wf: 0 }, side, S); A._h2 = h2;
      const g = A.f.clone().addScaledVector(d, -A.f.dot(d)).add(sw); if (g.lengthSq() > 1e-6) hd = hd.lerp(g.normalize(), 0.45);
      // 手肘或前臂會碰到身體時，手肘往外、往前抬
      if (i > 2) { const e = chestPush(A.elbow, S, 0.05), q = chestPush(A.wrist.clone().lerp(A.elbow, 0.5), S, 0.05), x = Math.max(e, q); if (x > 1e-4) pw = pw.clone().addScaledVector(S.R, (side > 0 ? 1 : -1) * x * 2.2).addScaledVector(S.F, x * 4).normalize(); }
    }
    if (w < 1) { const q = {}; for (const k of ['abd', 'hz', 'er', 'ef']) q[k] = fk[k] + (near(ang[k], fk[k]) - fk[k]) * w; const B = solveArm({ ...q, pro: fk.pro, wf: fk.wf }, side, S); B.hd = B.hd.clone().lerp(A._h2, w).normalize(); const m = B.n.clone().lerp(n, w); m.addScaledVector(B.hd, -m.dot(B.hd)).normalize(); B.n = m; A = B; }
    else { A.hd = A._h2; A.n = n.clone().addScaledVector(A.hd, -n.dot(A.hd)).normalize(); }
    setHand(A); A.miss = w >= 1 ? A.wrist.distanceTo(W) : 0; if (w >= 1) miss.add(A.wrist).sub(W); S[key + 'Arm'] = A;
  }
  return miss;
}

// 由目標位置反求手臂角度（用在雙手抱球、握水袋等姿勢）
export function armAnglesFromTarget(S, side, target, pole, soft = 0) {
  // 肩關節位置會跟著手臂角度（肩胛帶）移動：先用中立位置求一次，再代回去修正兩次
  let ang = armAnglesFrom(S, side, target, pole, null, soft);
  let sh = clavicle(ang, side, S).sh;
  for (let i = 0; i < 7; i++) { ang = armAnglesFrom(S, side, target, pole, sh, soft); sh = sh.clone().lerp(clavicle(ang, side, S).sh, 0.8); }
  return ang;
}
function armAnglesFrom(S, side, target, pole, sh0, soft = 0) {
  const { F, U, R, P3, qC } = S;
  const Rs = R.clone().multiplyScalar(side);
  const sh = sh0 || S.Pc.clone().add(V(DIM.clav[0] + DIM.armOff[0], DIM.clav[1] + DIM.armOff[1], side * (DIM.clav[2] + DIM.armOff[2])).applyQuaternion(qC));
  const L1 = DIM.upperArm, L2 = DIM.foreArm;
  const toT = target.clone().sub(sh);
  let d = toT.length();
  const dn = toT.clone().normalize();
  if (soft && d > L1 + L2 - soft) d = L1 + L2 - soft * Math.exp(-(d - (L1 + L2 - soft)) / soft);     // 快伸直時漸進，不會一下子鎖死
  d = Math.min(d, L1 + L2 - 1e-4);
  d = Math.max(d, Math.abs(L1 - L2) + 0.02);
  const aa = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const hh = Math.sqrt(Math.max(0, L1 * L1 - aa * aa));
  const pp = pole.clone().sub(dn.clone().multiplyScalar(pole.dot(dn))).normalize();
  const elbow = sh.clone().add(dn.clone().multiplyScalar(aa)).add(pp.multiplyScalar(hh));
  const wrist = sh.clone().add(dn.clone().multiplyScalar(d));
  const h = elbow.clone().sub(sh).normalize();
  const f = wrist.clone().sub(elbow).normalize();
  const abd = Math.acos(Math.max(-1, Math.min(1, -h.dot(U))));
  const hz = Math.atan2(h.dot(F), h.dot(Rs));
  const ef = Math.acos(Math.max(-1, Math.min(1, h.dot(f))));
  const p0 = F.clone().multiplyScalar(Math.cos(hz)).sub(Rs.clone().multiplyScalar(Math.sin(hz))).normalize();
  let pvec = f.clone().sub(h.clone().multiplyScalar(f.dot(h)));
  let er = 0;
  if (pvec.length() > 1e-4) {
    pvec.normalize();
    const hx = h.clone().cross(p0).multiplyScalar(side);
    er = Math.atan2(pvec.dot(hx), pvec.dot(p0));
  }
  return { abd: abd / DEG, hz: hz / DEG, er: er / DEG, ef: ef / DEG };
}

function solveLeg(hip, f, k, ground) {
  const yaw = (f.yaw || 0) * DEG;
  let pitch = (f.pitch || 0) * DEG;
  const fw0 = V(Math.cos(yaw), 0, -Math.sin(yaw));
  const gy = ground(f.x, f.z);
  const ball = V(f.x, (f.y || 0) + gy, f.z);
  const ankleAt = pc => ball.clone().add(fw0.clone().multiplyScalar(-DIM.ballFwd * Math.cos(pc) + DIM.ankleH * Math.sin(pc))).add(V(0, DIM.ballFwd * Math.sin(pc) + DIM.ankleH * Math.cos(pc), 0));
  // 腿打直還搆不到腳踝時，先把腳跟墊起來（繞前腳掌轉），讓小腿和鞋子不會分開
  // 差 2.5 cm 以內交給下面的微幅拉長（看不出來），超過才墊腳跟，兩者銜接連續、不會跳動
  const Lmax = DIM.thigh + DIM.shank + 0.025;
  if (ankleAt(pitch).distanceTo(hip) > Lmax) {
    // 找腳跟墊多高時腳踝最靠近髖部；搆得到就二分法找剛好搆到的角度，搆不到就停在最近的角度
    let best = pitch, bestD = 1e9;
    for (let i = 0; i <= 40; i++) { const pc = pitch + i * 2 * DEG, dd = ankleAt(pc).distanceTo(hip); if (dd < bestD) { bestD = dd; best = pc; } }
    if (bestD <= Lmax) {
      let lo = pitch, hi = best;
      for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (ankleAt(mid).distanceTo(hip) > Lmax) lo = mid; else hi = mid; }
      pitch = hi;
    } else pitch = best;
  }
  const fw = fw0.clone().multiplyScalar(Math.cos(pitch)).add(V(0, -Math.sin(pitch), 0));
  const up = V(0, Math.cos(pitch), 0).add(fw0.clone().multiplyScalar(Math.sin(pitch)));
  let ankle = ball.clone().sub(fw.clone().multiplyScalar(DIM.ballFwd)).add(up.clone().multiplyScalar(DIM.ankleH));
  // 膝蓋方向：腳尖方向 + 內外角度（kneeYaw>0 表示膝蓋往身體內側倒）
  const kyaw = (k.yaw || 0) * DEG, kup = (k.up || 0) * DEG;
  let horiz = rotAround(fw0, Y_UP, kyaw);
  let pole = horiz.clone().multiplyScalar(Math.cos(kup)).add(V(0, Math.sin(kup), 0)).normalize();
  if (k.pole) pole = V(...k.pole).normalize();
  let L1 = DIM.thigh, L2 = DIM.shank;
  const toA = ankle.clone().sub(hip);
  let d = toA.length();
  const dn = toA.clone().normalize();
  let reach = true;
  // 只差一點點（< 3.5 cm）時把腿微微拉長，腳踝仍接在鞋子上；差太多才真的搆不到
  const over = d - (L1 + L2 - 1e-4);
  // k.soft（公尺）：腿快打直的那一小段改成漸進式，膝蓋不會從「鎖死」一瞬間彈成彎的
  // 做法：腳踝距離 d 接近腿長時，用比較短的 d' 來決定膝蓋彎多少，骨頭等比例微微拉長（最多約 3%）讓腳踝仍在原位
  const ds = k.soft || 0, L0 = L1 + L2;
  if (ds > 1e-4 && d > L0 - ds && over < 0.035) {
    const d2 = L0 - ds * Math.exp(-(d - (L0 - ds)) / ds), sc = d / d2;
    L1 *= sc; L2 *= sc;
  }
  else if (over > 0 && over < 0.035) { const sc = (d + 1e-4) / (L1 + L2); L1 *= sc; L2 *= sc; }
  else if (over > 0) { d = L1 + L2 - 1e-4; reach = false; }
  d = Math.max(d, 0.12);
  const aa = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const hh = Math.sqrt(Math.max(0, L1 * L1 - aa * aa));
  const pp = pole.clone().sub(dn.clone().multiplyScalar(pole.dot(dn))).normalize();
  const knee = hip.clone().add(dn.clone().multiplyScalar(aa)).add(pp.multiplyScalar(hh));
  if (!reach) ankle = hip.clone().add(dn.clone().multiplyScalar(d));
  // 腳趾：著地時平貼地面；離地後腳尖還會往下找地面，慢慢才放鬆（一瞬間彈直會像機器人）
  const lift = Math.max(0, Math.min(1, ((f.y || 0) - 0.002) / 0.13)), grounded = 1 - lift * lift * (3 - 2 * lift);
  const gToe = ground(f.x + fw0.x * DIM.toeLen, f.z + fw0.z * DIM.toeLen);
  const twG = fw0.clone().multiplyScalar(DIM.toeLen).add(V(0, gToe - gy, 0)).normalize();
  const tw = fw.clone().lerp(twG, grounded).normalize();
  const toe = ball.clone().add(tw.clone().multiplyScalar(DIM.toeLen));
  const heel = ball.clone().sub(fw.clone().multiplyScalar(DIM.ballFwd + DIM.heelBack)).add(up.clone().multiplyScalar(0.012));
  const kneeAng = Math.acos(Math.max(-1, Math.min(1, knee.clone().sub(hip).normalize().dot(ankle.clone().sub(knee).normalize())))) / DEG;
  return { hip, knee, ankle, ball, toe, heel, fw, up, fw0, tw, reach, kneeAng, pole };
}

