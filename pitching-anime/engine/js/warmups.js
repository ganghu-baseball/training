// 熱身動作：跳繩、按摩球放鬆肩膀前側、彈力帶外轉（面向鏡頭 +Z）
import * as THREE from 'three';
import { Motion } from './interp.js';
import { FLAT } from './terrain.js';
import { makeRope, setRope, makeHandle, makePole, makeBand, stretch, makeMassageBall } from './gear.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const flat = (c, o) => { for (const [k, v] of Object.entries(o)) c[k] = [[0, v], [60, v]]; return c; };
const sm = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const dense = (T, dt, f) => { const o = []; for (let t = 0; t <= T + 1e-6; t += dt) o.push([t, f(t)]); return o; };
// 站姿：兩腳與肩同寬、面向鏡頭
const stand = (w = 0.15, z = 0.10) => ({ 'pel.x': 0, 'pel.z': 0, 'pel.yaw': -90, 'rf.x': -w, 'lf.x': w, 'rf.z': z, 'lf.z': z, 'rf.y': 0, 'lf.y': 0, 'rf.yaw': -97, 'lf.yaw': -83 });

// ───────── 跳繩 ─────────
export const SKIP = { P: 0.5, air: 0.23, h: 0.065, T: 7.5 };
export function makeSkip() {
  const { P, air, h, T } = SKIP, c = flat({}, { ...stand(0.075, 0.09), 'pel.tilt': 5, 'tr.flex': 3 }), gnd = P - air;
  // 相位 0＝腳離地最高（繩子正好從腳下通過）
  const ph = t => { let u = (t / P) % 1; if (u > 0.5) u -= 1; return u * P; };
  const lift = t => { const u = ph(t), a = air / 2; return Math.abs(u) < a ? h * (1 - (u / a) ** 2) : 0; };
  const load = t => { const u = Math.abs(ph(t)), a = air / 2; return u < a ? 0 : Math.sin(Math.PI * (P / 2 - u + gnd / 2) / gnd - Math.PI * 0) ** 2 * sm((u - a) / (gnd / 2)); };
  c['pel.y'] = dense(T, 0.0125, t => 0.985 + lift(t) - 0.050 * load(t));
  c['rf.y'] = c['lf.y'] = dense(T, 0.0125, t => lift(t));
  c['rf.pitch'] = c['lf.pitch'] = dense(T, 0.0125, t => 27 - 21 * load(t));
  c['pel.tilt'] = dense(T, 0.0125, t => 4 + 4 * load(t));
  const ang = t => -2 * Math.PI * t / P;                                     // 0＝腳下、π＝頭頂；往前甩
  const hand = (t, s) => { const a = ang(t) - 0.5; return { local: true, p: [0.17 + 0.022 * Math.sin(a), -0.335 - 0.022 * Math.cos(a), s * 0.355], hd: [0.82, -0.12, s * 0.52], n: [0.22, 0.95, 0], pole: [-0.55, -1, s * 0.35], off: [0.075, 0.012, 0], w: 1 }; };
  return new Motion(c, { props: { kind: 'skip', ground: FLAT, look: [0, 1.45, 12], grips: { r: 'bat', l: 'bat' }, ang, ik: t => ({ rIK: hand(t, 1), lIK: hand(t, -1) }) } });
}

// ───────── 按摩球：左手把球壓在右肩前側（胸大肌外側），慢慢畫小圈 ─────────
export function makeMassage() {
  const T = 13, c = flat({}, { ...stand(0.15), 'pel.y': 0.952, 'pel.tilt': 3 });
  c['tr.flex'] = [[0, 2], [1.2, 5], [6, 4], [9, 6], [13, 4]]; c['tr.twist'] = [[0, 0], [1.4, -5], [7, -3], [13, -5]];
  c['head.yaw'] = [[0, 0], [1.2, -22], [5.5, -22], [6.5, -4], [8.5, -4], [9.5, -18], [13, -18]]; c['head.pitch'] = [[0, 0], [1.2, -16], [5.5, -16], [6.5, 0], [8.5, 0], [9.5, -14], [13, -14]];
  Object.assign(c, { 'ra.abd': [[0, 9], [13, 9]], 'ra.hz': [[0, 20], [13, 20]], 'ra.ef': [[0, 16], [2, 20], [7, 15], [13, 20]], 'ra.er': [[0, 0], [13, 0]] });
  const ball = t => { const a = 2 * Math.PI * t / 1.7, r = 0.017 * sm((t - 0.2) / 0.8), press = 0.004 * Math.sin(a * 0.5); return [0.172 - press, -0.085 + r * Math.cos(a), 0.128 + r * Math.sin(a)]; };
  return new Motion(c, { props: { kind: 'massage', ground: FLAT, look: [0, 1.45, 12], grips: { l: 'hold' }, ball, ik: t => ({ lIK: { local: true, p: ball(t), hd: [-0.10, 0.34, 0.93], n: [-1, 0, -0.1], pole: [0.35, -1, -0.75], off: [0.085, 0.052, 0.042], w: 1 } }) } });
}

// ───────── 彈力帶外轉：手肘貼著身體、彎 90 度，前臂慢慢往外打開 ─────────
export function makeBandER() {
  const P = 2.3, T = 7, c = flat({}, { ...stand(0.16), 'pel.y': 0.945, 'pel.tilt': 5, 'tr.flex': 2, 'ra.abd': 9, 'ra.hz': 4, 'ra.ef': 92, 'ra.pro': 0, 'la.abd': 38, 'la.hz': -28, 'la.ef': 88, 'la.er': -42, 'la.pro': 20 });
  const e = t => { const u = (t % P) / P; return u < 0.38 ? sm(u / 0.38) : u < 0.48 ? 1 : 1 - sm((u - 0.48) / 0.52); };
  c['ra.er'] = dense(T, 0.05, t => -34 + 82 * e(t)); c['tr.twist'] = dense(T, 0.05, t => 1.5 * e(t));
  return new Motion(c, { props: { kind: 'band', ground: FLAT, look: [0, 1.45, 12], grips: { r: 'bat', l: 'open' }, band: { at: [0.98, 1.10, 0.26], r: true } } });
}

// ───────── 手上的器材：跟著骨架走（動態模糊時每一次都會重算）─────────
export class Gear {
  constructor(root) { this.g = new THREE.Group(); this.g.matrixAutoUpdate = false; root.add(this.g); this.root = root; this.p = {}; }
  get(n, make) { if (!this.p[n]) { this.p[n] = make(); this.g.add(this.p[n]); } this.p[n].visible = true; return this.p[n]; }
  update(t, S, m, off, grip) {
    for (const k in this.p) this.p[k].visible = false; const P = m.props; if (!(P.kind === 'skip' || P.ball || P.band)) return;
    this.root.updateMatrixWorld(true); this.g.matrix.copy(this.root.matrixWorld).invert(); this.g.matrixWorldNeedsUpdate = true;
    const put = (o, p, ax) => { o.position.copy(p); o.quaternion.setFromUnitVectors(V(0, 1, 0), ax); };
    const c = s => (s > 0 ? S.rArm : S.lArm), hold = s => grip(s > 0 ? 'Right' : 'Left', c(s));
    if (P.kind === 'skip') {
      const e = [1, -1].map(s => { const q = hold(s), h = this.get('h' + s, makeHandle); put(h, q.c, q.ax); return q.c.clone().addScaledVector(q.ax, 0.062); });
      const f = S.F.clone().setY(0).normalize(), a = P.ang(t), y = Math.min(e[0].y, e[1].y), k = 0.5 - 0.5 * Math.cos(a); setRope(this.get('rope', makeRope), e[0], e[1], a, f, (y - 0.012) * (1 - k) + 0.96 * k);
    }
    if (P.ball) { const b = P.ball(t); this.get('ball', makeMassageBall).position.copy(S.P3).addScaledVector(S.F, b[0]).addScaledVector(S.U, b[1]).addScaledVector(S.R, b[2]); }
    if (P.band) {
      const A = V(...P.band.at), at = A.clone().add(off), pole = this.get('pole', () => makePole(1.75, A.y)); pole.position.set(at.x, 0, at.z);
      for (const s of [1, -1]) if (P.band.both || (P.band.r && s > 0)) {
        const q = hold(s), dir = at.clone().sub(q.c).normalize(), j = q.c.clone().addScaledVector(dir, 0.105); stretch(this.get('grip' + s, () => makeBand('#20242b')), q.c.clone().addScaledVector(q.ax, -0.062), q.c.clone().addScaledVector(q.ax, 0.062), 0.0145, 1);
        for (const u of [-1, 1]) stretch(this.get('strap' + s + u, () => makeBand('#20242b')), q.c.clone().addScaledVector(q.ax, 0.060 * u), j, 0.0042, 1);
        stretch(this.get('tube' + s, () => makeBand('#d23b40')), j, at.clone().addScaledVector(dir, -0.028), 0.0105, 1.0);
      }
    }
  }
}
