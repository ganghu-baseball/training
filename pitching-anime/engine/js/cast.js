// 守備位置與打者：把 play.js 的動作（本地座標）放到球場上的真實位置
import * as THREE from 'three';
import * as P from './play.js';
import { solveSkeleton } from './rig.js';
import { Hero } from './hero.js';
import { throwGrip } from './fingers.js';
import { makeBat, makeBaseball } from './props.js';

const DEG = Math.PI / 180, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// 場地座標：投手板前緣是原點、+X 朝本壘、+Z 三壘側。yaw：球員面對的方向（0 = 朝本壘、180 = 朝中外野）
export const SPOTS = {
  batter: { p: [18.62, 0.80], yaw: 90 },            // 右打：站三壘側、面對本壘板
  catcher: { p: [19.95, 0.02], yaw: 180 },
  shortstop: { p: [-13.2, 9.6], yaw: 17 },
  second: { p: [-13.6, -9.6], yaw: -17 },
  third: { p: [-3.2, 17.2], yaw: 38 },
  first: { p: [-0.685, -19.115], yaw: -112 },         // 面對游擊手的傳球，右腳踩一壘壘包
  center: { p: [-66, 6], yaw: 4, grass: true },
  left: { p: [-46, 44], yaw: 34, grass: true },
  right: { p: [-46, -44], yaw: -34, grass: true },
};
// 手套的皮色：每個位置不一樣
export const LEATHER = {
  walnut: { glove: '#6b3a1e', gloveWeb: '#5f3219', gloveDark: '#24120a', gloveThread: '#d8bf92', lace: '#c9a271' },
  black: { glove: '#2a2523', gloveWeb: '#2a2523', gloveDark: '#0f0c0b', gloveThread: '#c9b48c', lace: '#bf955f' },
};
export const ROLE_OPTS = {
  batter: { gear: { helmet: true }, battingGloves: '#e4e1d8', number: '27' }, catcher: { gear: { catcher: true }, number: '12', leather: LEATHER.walnut },
  first: { gear: { glove: 'first' }, number: '35', leather: LEATHER.walnut }, fielder: { gear: { glove: 'field' }, number: '6', leather: LEATHER.black },
};
// 骨架搬到球場座標：位置用整個矩陣、方向只轉
const DIRS = new Set(['F', 'U', 'R', 'pF', 'pR', 'pU', 'hd', 'n', 'h', 'f', 'd', 'fw', 'up', 'pole']);
export function moveS(S, M, q) {
  const f = (o, dep) => { const r = {}; for (const k in o) { const v = o[k]; r[k] = v && v.isVector3 ? (DIRS.has(k) ? v.clone().applyQuaternion(q) : v.clone().applyMatrix4(M)) : v && v.isQuaternion ? q.clone().multiply(v) : v && typeof v === 'object' && !Array.isArray(v) && dep > 0 ? f(v, dep - 1) : v; } return r; };
  return f(S, 1);
}
// 前臂扭轉的連續範圍中心（度）：每個動作自己的範圍，畫面才不會有一格翻面
const ROLL = { swing: { r: 180, l: -50 }, catch: { l: 150 }, grounder: { l: -60 }, outfield: { l: -22 }, block: { l: 209 }, cthrow: { l: -112 }, stretch: { r: 34, l: 173 } };
export class Player {
  constructor(scene, move, spot, opts = {}) {
    this.m = typeof move === 'string' ? P.MOVES[move](opts.move) : move; if (typeof move === 'string') this.m.key = 'play:' + move + (opts.move ? JSON.stringify(opts.move) : ''); const gs = this.m.props.gearSet;
    this.hero = new Hero({ ...(ROLE_OPTS[gs] || ROLE_OPTS.fielder), ...opts }); this.root = this.hero.group; scene.add(this.root); if (typeof move === 'string') this.hero.rollC = ROLL[move];
    this.ball = makeBaseball(); scene.add(this.ball); this.ball.visible = false; this.showBall = true;
    if (this.m.props.swing) { this.bat = makeBat(); this.root.add(this.bat); }
    this.offset = V(); this.yawQ = new THREE.Quaternion(); this.place(spot || { p: [0, 0], yaw: 0 }); this.hero.gloveOn = !this.m.props.swing; this.hero.grip.l = this.m.props.swing ? 'bat' : 'glove'; this.hero.grip.r = this.m.props.swing ? 'bat' : 'open';
  }
  place(s) { this.spot = s; this.yawQ.setFromAxisAngle(V(0, 1, 0), s.yaw * DEG); this.M = new THREE.Matrix4().makeRotationY(s.yaw * DEG).setPosition(s.p[0], s.y || 0, s.p[1]); this.yaw = s.yaw; this.pos = s.p; }
  setLocal(on) { const g = this.root; if (on) { g.position.set(0, 0, 0); g.rotation.y = 0; } else { g.position.setFromMatrixPosition(this.M); g.rotation.y = this.yaw * DEG; } g.updateMatrixWorld(true); }
  solveAt(t, o = {}) { return moveS(solveSkeleton(P.playPose(this.m, t, o.clock)), this.M, this.yawQ); }
  update(t, o = {}) {
    const m = this.m, h = this.hero, rel = m.props.rel, g0 = (m.props.ball && m.props.ball.swap || 0.2) - 0.135; this.setLocal(true);
    if (rel && !h._rel) { h.grip.r = throwGrip(0); h.update(solveSkeleton(P.playPose(m, rel))); this.root.updateMatrixWorld(true); h._rel = h.ballPos(V()); h._relQ = h.ballQuat().clone(); h._relA = h.ballAxis.clone(); }
    if (!m.props.swing) h.grip.r = !rel ? 'open' : t < g0 ? 'open' : t < g0 + 0.07 ? ['open', 'ball', (t - g0) / 0.07] : throwGrip(t - rel);
    const S = solveSkeleton(P.playPose(m, t, o.clock)); if (h.gloveOn) h.glove.userData.fold(P.gloveFold(m, t), P.gloveHit(m, t)); h.update(S); this.root.updateMatrixWorld(true); S.glove = h.glove && h.glove.visible ? h.glove.position.clone() : null;
    if (this.bat && S.bat) { this.bat.position.copy(S.bat.knob); this.bat.quaternion.setFromUnitVectors(V(0, 1, 0), S.bat.d); }
    const b = this.showBall && m.props.ball ? m.props.ball(t, S, h) : null; this.ball.visible = !!b;
    if (b) { this.ball.position.copy(b).applyMatrix4(this.M); this.turnBall(t); }
    // 擊球：球被壓扁（沿著棒面方向），離棒後來回彈幾下；球棒像琴弦一樣振動
    const c = m.props.contact; this.ball.scale.set(1, 1, 1);
    if (c && b) { const u = t - c.t; let k = 0; if (u > -0.0001 && u < c.dur) k = c.squash * Math.sin(Math.PI * Math.min(1, Math.max(0, u / c.dur))); else if (u >= c.dur && u < 0.012) k = -0.05 * Math.sin((u - c.dur) * 2 * Math.PI * 1400) * Math.exp(-(u - c.dur) * 380);
      if (k) { const q = new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), V(...c.n).normalize().applyQuaternion(this.yawQ)); this.ball.quaternion.copy(q); this.ball.scale.set(1 - k, 1 + k * 0.45, 1 + k * 0.45); } }
    if (this.bat && c) { const u = t - c.t, A = u > 0 && u < 0.09 ? 0.0065 * Math.sin(u * 2 * Math.PI * 165) * Math.exp(-u * 42) : 0; this.bat.material.userData.vib.value.copy(V(...c.n).normalize().applyQuaternion(this.bat.quaternion.clone().invert()).multiplyScalar(-A)); }
    h.dress(m.key, t); this.setLocal(false); this.localS = S; this.S = moveS(S, this.M, this.yawQ); this.t = t; this.focus = this.S.P0.clone(); return this.S;
  }
  // 球的方向：飛來時一直轉；進手套後跟著手套；換到手裡跟著手；離手後接著往後轉
  turnBall(t) {
    const m = this.m, h = this.hero, q = this.ball.quaternion, sw = m.props.ball.swap, rel = m.props.rel, fly = u => q.setFromEuler(new THREE.Euler(u * 9, u * 31, u * 5));
    if (m.props.swing || !h.gloveOn || t < 0) { fly(t); return; }
    if (rel && t >= rel) { q.setFromAxisAngle(h._relA, Math.min(t - rel, 3) * 220).multiply(h._relQ).premultiply(this.yawQ); return; }
    const g = fly(0).premultiply(h.glove.quaternion).clone(); if (sw === undefined || t < sw) return;
    q.copy(h.ballQuat()); if (t < sw + 0.05) q.copy(g.slerp(q, (t - sw) / 0.05)); q.premultiply(this.yawQ);
  }
  occ() { return this.S; }
  // 揚塵事件（球場座標）；草地上只留一點點
  fx(k = this.spot.grass ? 0.12 : 1) { return (this.m.props.fx || []).map((f, i) => { const p = this.world(f.p), d = V(f.dir ? f.dir[0] : 0, 0, f.dir ? f.dir[1] : 0).applyQuaternion(this.yawQ); return { age: this.t - f.t, p: [p.x, 0, p.z], dir: [d.x, d.z], a: f.a * k, seed: i * 13 + 5 }; }); }
  world(v) { return (v.isVector3 ? v.clone() : V(...v)).applyMatrix4(this.M); }
}
