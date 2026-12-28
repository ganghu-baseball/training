// 守備位置與打者：把 play.js 的動作（本地座標）放到球場上的真實位置
import * as THREE from 'three';
import * as P from './play.js';
import { solveSkeleton } from './rig.js';
import { Hero } from './hero.js';
import { makeBat, makeBaseball } from './props.js';

const DEG = Math.PI / 180, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// 場地座標：投手板前緣是原點、+X 朝本壘、+Z 三壘側。yaw：球員面對的方向（0 = 朝本壘、180 = 朝中外野）
export const SPOTS = {
  batter: { p: [18.62, 0.80], yaw: 90 },            // 右打：站三壘側、面對本壘板
  catcher: { p: [19.95, 0.02], yaw: 180 },
  shortstop: { p: [-13.2, 9.6], yaw: 17 },
  second: { p: [-13.6, -9.6], yaw: -17 },
  third: { p: [-3.2, 17.2], yaw: 38 },
  first: { p: [-0.62, -19.05], yaw: -112 },         // 面對游擊手的傳球，右腳踩一壘壘包
  center: { p: [-66, 6], yaw: 4 },
  left: { p: [-46, 44], yaw: 34 },
  right: { p: [-46, -44], yaw: -34 },
};
export const ROLE_OPTS = {
  batter: { gear: { helmet: true }, battingGloves: '#e4e1d8', number: '27' }, catcher: { gear: { catcher: true }, number: '12' },
  first: { number: '35' }, fielder: { number: '6' },
};
export class Player {
  constructor(scene, move, spot, opts = {}) {
    this.m = typeof move === 'string' ? P.MOVES[move](opts.move) : move; const gs = this.m.props.gearSet;
    this.hero = new Hero({ ...(ROLE_OPTS[gs] || ROLE_OPTS.fielder), ...opts }); this.root = this.hero.group; scene.add(this.root);
    this.ball = makeBaseball(); scene.add(this.ball); this.ball.visible = false; this.showBall = true;
    if (this.m.props.swing) { this.bat = makeBat(); this.root.add(this.bat); }
    this.place(spot || { p: [0, 0], yaw: 0 }); this.hero.gloveOn = !this.m.props.swing; this.hero.grip.l = this.m.props.swing ? 'bat' : 'glove'; this.hero.grip.r = this.m.props.swing ? 'bat' : 'open';
  }
  place(s) { this.M = new THREE.Matrix4().makeRotationY(s.yaw * DEG).setPosition(s.p[0], s.y || 0, s.p[1]); this.yaw = s.yaw; this.pos = s.p; }
  setLocal(on) { const g = this.root; if (on) { g.position.set(0, 0, 0); g.rotation.y = 0; } else { g.position.setFromMatrixPosition(this.M); g.rotation.y = this.yaw * DEG; } g.updateMatrixWorld(true); }
  update(t) {
    const m = this.m, h = this.hero, rel = m.props.rel; this.setLocal(true);
    if (rel && !h._rel) { h.grip.r = 'ball'; h.update(solveSkeleton(P.playPose(m, rel))); this.root.updateMatrixWorld(true); h._rel = h.ballPos(V()); }
    if (!m.props.swing) h.grip.r = !rel ? 'open' : t < 0.10 ? 'open' : t < 0.20 ? ['open', 'ball', (t - 0.10) / 0.10] : t < rel ? 'ball' : ['ball', 'open', Math.min(1, (t - rel) / 0.05)];
    const S = solveSkeleton(P.playPose(m, t)); h.update(S); this.root.updateMatrixWorld(true); S.glove = h.glove && h.glove.visible ? h.glove.position.clone() : null;
    if (this.bat && S.bat) { this.bat.position.copy(S.bat.knob); this.bat.quaternion.setFromUnitVectors(V(0, 1, 0), S.bat.d); }
    const b = this.showBall && m.props.ball ? m.props.ball(t, S, h) : null; this.ball.visible = !!b;
    if (b) { this.ball.position.copy(b).applyMatrix4(this.M); this.ball.rotation.set(t * 9, t * 31, t * 5); }
    this.setLocal(false); this.S = S; this.focus = S.P0.clone().applyMatrix4(this.M); return S;
  }
  occ() { return { S: this.S, M: this.M }; }
  world(v) { return (v.isVector3 ? v.clone() : V(...v)).applyMatrix4(this.M); }
}
