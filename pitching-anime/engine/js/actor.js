// 演員：主角（蒙皮模型）＋球、藥球、水袋，依動作資料擺出每一格的姿勢
import * as THREE from 'three';
import { solveSkeleton, armAnglesFromTarget } from './rig.js';
import { poseAt, ballFlight, pitchFold, pitchSqueeze } from './motions.js';
import { Hero } from './hero.js';
import { throwGrip } from './fingers.js';
import { makeBaseball, makeMedball, makeWaterBag } from './props.js';
import { setWater } from './gear.js';
import { Gear } from './warmups.js';
import { Tissue, effort, impact } from './tissue.js';
const SPIN = 240;      // 直球每秒轉的弧度（約 2300 轉／分）

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// 定格或很慢的時候，人不會像雕像：呼吸、重心微微調整、頭有一點點小動作。clock＝影片時間，alive＝0～1（動作正常播放時是 0）
function breathe(pose, kind, clock, k) {
  if (!(k > 0.001) || clock === undefined) return;
  const w = (f, p) => Math.sin(clock * f * 6.2832 + p), b = w(0.27, 0) + 0.18 * w(0.54, 0.9), stand = kind === 'pitch';
  pose.tr.flex -= (stand ? 0.85 : 0.5) * k * b; pose.head.pitchOff = (pose.head.pitchOff || 0) + k * (0.55 * b + 0.45 * w(0.13, 2.1)); pose.head.yawOff = (pose.head.yawOff || 0) + k * (0.9 * w(0.09, 0.4) + 0.4 * w(0.21, 1.7));
  if (!stand) return;
  pose.pel.y += 0.0028 * k * b; pose.pel.x += k * (0.0045 * w(0.11, 0.6) + 0.002 * w(0.23, 2.0)); pose.pel.z += k * (0.0040 * w(0.083, 1.9) + 0.0018 * w(0.19, 0.3)); pose.tr.bend += 0.35 * k * w(0.10, 1.1);
  pose.ra.abd += 0.6 * k * b; pose.ra.er += 0.5 * k * w(0.17, 0.2);
}

export class Actor {
  constructor(scene, opts = {}) {
    this.hero = new Hero(opts);
    this.pitcher = this.hero;
    this.root = this.hero.group;
    scene.add(this.root);
    this.ball = makeBaseball(this.hero.pal);
    scene.add(this.ball);
    this.ball.visible = false;
    this.medball = null; this.waterbag = null;
    this.motion = null;
    this.offset = V(0, 0, 0);      // 整個人的位移（例如並排比較時）
    this.relPos = new Map();
  }
  setMotion(m) { if (m !== this.motion) { this.medState = null; this.slosh = null; } this.motion = m; }
  ensureMedball() { if (!this.medball) { this.medball = makeMedball(0.115, this.hero.pal); this.root.parent.add(this.medball); } return this.medball; }
  ensureWaterbag() { if (!this.waterbag) { this.waterbag = makeWaterBag(this.hero.pal); this.root.parent.add(this.waterbag); } return this.waterbag; }

  // 投球時釘鞋帶起的紅土：前腳踩地、後腳腳尖拖過投手丘
  fx() {
    const m = this.motion; if (!m || m.props.kind !== 'pitch' || m.events.FC === undefined || !this.dirt) return [];
    if (this._fxM !== m) { this._fxM = m; const at = (t, k) => { const p = this.solveAt(t)[k].ball; return [p.x - this.offset.x, p.y, p.z - this.offset.z]; }, F = m.events.FC, B = m.props.release;
      this._fx = [{ t: F, p: at(F + 0.02, 'lLeg'), dir: [0.55, 0], a: 0.95 }, { t: F + 0.045, p: at(F + 0.02, 'lLeg'), dir: [0.2, 0.25], a: 0.5 }, { t: F + 0.02, p: at(F + 0.02, 'lLeg'), dir: [0.95, 0.05], a: 0.85, sp: 1.5 }, ...[0.07, 0.11, 0.15, 0.19, 0.23].map(u => ({ t: F + u, p: at(F + u, 'rLeg'), dir: [0.55, 0], a: 0.22 }))]; }
    return this._fx.map((f, i) => ({ age: (this.mt ?? 0) - f.t, p: [f.p[0] + this.offset.x, f.p[1], f.p[2] + this.offset.z], dir: f.dir, a: f.a, seed: i * 17 + 3 }));
  }

  // 落地有多重：看重心往前衝得多快（只用手臂丟的示範，落地就很輕）
  hit(m) { if (m._hit === undefined) { const F = m.events.FC; m._hit = Math.min(1.1, Math.max(0.1, (m.get('pel.x', F) - m.get('pel.x', F - 0.05)) / 0.05 / 1.6)); } return m._hit; }
  // 肌肉的狀態交給模型：用力的程度、軟組織的位移
  flesh(m, t) {
    const h = this.hero, F = m.events.FC, B = m.props.release; if (m.props.kind !== 'pitch' || F === undefined) return h.flesh(null);
    if (!m._tis) { const o = this.offset.clone(); this.offset.set(0, 0, 0); m._tis = new Tissue(x => this.solveAt(x), F, B, this.hit(m)); this.offset.copy(o); }
    h.flesh(effort(t, F, B), (n, out) => m._tis.at(n, t, out));
  }
  // 紅土上的痕跡：前腳踩出來的腳印、後腳腳尖拖出來的溝（做到哪裡，溝就拖到哪裡）
  marks() {
    const m = this.motion; if (!m || m.props.kind !== 'pitch' || m.events.FC === undefined || !this.dirt || this.offset.x || this.offset.z) return null;
    if (this._mkM !== m) { this._mkM = m; const F = m.events.FC, S = this.solveAt(F + 0.05), a = S.lLeg.ball, fw = S.lLeg.fw, d = []; for (let i = 0; i <= 14; i++) { const t = F + 0.02 + i * 0.022, L = this.solveAt(t).rLeg, gy = m.ground ? m.ground(L.toe.x, L.toe.z) : null; d.push({ t, x: L.toe.x, z: L.toe.z, y: L.toe.y }); } const y0 = d[0].y; this._mk = { F, foot: [a.x, a.z, Math.atan2(fw.z, fw.x)], d: d.filter((q, i) => i < 2 || q.y < y0 + 0.055) }; }
    const k = this._mk, t = this.mt ?? 0; if (t < k.F - 0.005) return null; const D = k.d, P = []; let end = 0; while (end < D.length - 1 && D[end + 1].t <= t) end++;
    const N = 5; for (let i = 0; i <= N; i++) { const u = i / N * end, j = Math.min(D.length - 2, Math.floor(u)), f = u - j; P.push([D[j].x + (D[j + 1].x - D[j].x) * f, D[j].z + (D[j + 1].z - D[j].z) * f]); }
    return { foot: k.foot, w: Math.min(1, (t - k.F) / 0.03), drag: P, dw: Math.min(1, end / 3) };
  }

  // 某時刻的骨架（含位移）
  solveAt(t, o = {}) {
    const m = this.motion, pose = poseAt(m, t), kind = m.props.kind; breathe(pose, kind, o.clock, o.alive || 0);
    if (kind === 'pitch' && m.events.FC !== undefined) impact(pose, t, m.events.FC, m.props.release, this.hit(m));
    if (kind === 'medball' || kind === 'waterbag' || kind === 'chest') this.applyHoldIK(pose, m, t);
    pose.pel.x += this.offset.x; pose.pel.z += this.offset.z;
    for (const f of [pose.rf, pose.lf]) { f.x += this.offset.x; f.z += this.offset.z; }
    if (o.look) pose.head.look = o.look;
    else if (pose.head && pose.head.look) pose.head.look = [pose.head.look[0] + (m.props.lookFollow ? this.offset.x : 0), pose.head.look[1], pose.head.look[2] + this.offset.z];
    const ground = pose.ground;
    if (this.offset.x || this.offset.z) pose.ground = (x, z) => ground(x - this.offset.x, z - this.offset.z);
    if (o.ground) {
      // 投手丘的動作搬到平地做：骨盆跟著降下來（兩腳底下高度差的平均），不然人會浮在半空
      const drop = f => pose.ground(f.x, f.z) - o.ground(f.x, f.z);
      pose.pel.y -= (drop(pose.rf) + drop(pose.lf)) / 2; pose.ground = o.ground;
    }
    return solveSkeleton(pose);
  }

  update(t, o = {}) {
    const m = this.motion;
    if (!m) return null;
    const kind = m.props.kind, h = this.hero;
    const S = this.solveAt(t, o);
    // 手套與握法
    h.gloveOn = o.glove !== undefined ? o.glove : (kind === 'pitch');
    if (kind === 'pitch' || kind === 'toss') h.grip.r = this.ballGrip(m, t);
    else if (kind === 'medball' || kind === 'chest') h.grip.r = 'hold';
    else if (kind === 'waterbag') h.grip.r = 'fist';
    else h.grip.r = o.gripR || 'open';
    h.grip.l = h.gloveOn ? 'glove' : (kind === 'medball' || kind === 'chest') ? 'hold' : kind === 'waterbag' ? 'fist' : 'open';
    if (m.props.band) h.grip.r = h.grip.l = 'bat'; if (m.props.grips) Object.assign(h.grip, m.props.grips);      // 拉彈力帶：雙手握住握把
    if (h.gloveOn) h.glove.userData.fold(kind === 'pitch' ? pitchFold(m, t) : 0.3, 0, null, null, kind === 'pitch' ? pitchSqueeze(m, t) : 0);
    h.update(S);
    this.S = S;
    this.updateProps(t, S, o);
    this.flesh(m, t);
    h.dress(m.key || 'pitch:{}', t);
    return S;
  }

  applyHoldIK(pose, m, t) {
    const S0 = solveSkeleton(pose), kind = m.props.kind;
    const item = this.itemLocal(m, t);
    if (!item) return;
    const w = m.get('hold', t, 1);
    const toW = (l) => S0.P3.clone().add(S0.F.clone().multiplyScalar(l[0])).add(S0.U.clone().multiplyScalar(l[1])).add(S0.R.clone().multiplyScalar(l[2]));
    const dirW = (l) => S0.F.clone().multiplyScalar(l[0]).add(S0.U.clone().multiplyScalar(l[1])).add(S0.R.clone().multiplyScalar(l[2])).normalize();
    const g = m.props.grip;
    const cW = item.world ? item.world.clone().add(V(pose.pel.x - m.get('pel.x', t), 0, pose.pel.z - m.get('pel.z', t))) : null;
    for (const side of ['r', 'l']) {
      const tgt = cW ? cW.clone().add(dirW(g[side]).multiplyScalar(Math.hypot(...g[side]))) : toW(item[side]);
      const pole = dirW(item[side + 'Pole'] || g[side + 'Pole']);
      const ang = armAnglesFromTarget(S0, side === 'r' ? 1 : -1, tgt, pole, kind === 'medball' ? 0.06 : 0);   // 推球時手肘漸漸伸直，不會一瞬間鎖死
      const a = side === 'r' ? pose.ra : pose.la;
      for (const k of ['abd', 'hz', 'er', 'ef']) a[k] = a[k] * (1 - w) + ang[k] * w;
    }
  }

  itemLocal(m, t) {
    // 道具中心（胸廓座標 f,u,r，或世界座標 item.x/y/z）與雙手抓握點
    if (m.has('item.x')) return { world: V(m.get('item.x', t), m.get('item.y', t), m.get('item.z', t)) };
    if (!m.has('item.f')) return null;
    const c = [m.get('item.f', t), m.get('item.u', t), m.get('item.r', t)];
    const g = m.props.grip;
    return {
      c,
      r: [c[0] + g.r[0], c[1] + g.r[1], c[2] + g.r[2]], rPole: g.rPole,
      l: [c[0] + g.l[0], c[1] + g.l[1], c[2] + g.l[2]], lPole: g.lPole,
    };
  }

  // 投球手的手指（握球、滾到指尖、扣下去、放鬆）；輕拋的動作比較慢
  ballGrip(m, t) { return throwGrip(t - m.props.release, m.props.kind === 'toss' ? 2.4 : 1); }
  // 離手之後球怎麼轉：接著離手那一刻的縫線方向，繞著垂直於飛行方向的軸往後轉（下旋）
  spinBall(ball, rp, dt, dir) {
    const v = dir.clone().normalize(), ax = rp.ax.clone(); ax.addScaledVector(v, -ax.dot(v)).normalize();
    ball.quaternion.setFromAxisAngle(ax, dt * SPIN).multiply(rp.q);
  }
  // 球離手那一刻的位置、縫線方向與轉軸（由手掌骨頭算；每個動作只算一次）
  releasePos(m) {
    const key = m, cur = this.relPos.get(key);
    if (cur && cur.ox === this.offset.x && cur.oz === this.offset.z) return cur.p;
    const h = this.hero, grip = h.grip.r, S = this.solveAt(m.props.release);
    h.grip.r = this.ballGrip(m, m.props.release); h.update(S); h.root.updateMatrixWorld(true);
    const p = h.ballPos(), q = h.ballQuat(), ax = h.ballAxis.clone();
    this.relPos.set(key, { p, q, ax, ox: this.offset.x, oz: this.offset.z });
    // 量完就把這一格原本的姿勢擺回去；不然第一次呼叫的那一格，人會閃成離手的姿勢
    h.grip.r = grip;
    if (this.S) { h.update(this.S); h.root.updateMatrixWorld(true); }
    return p;
  }

  updateProps(t, S, o) {
    const m = this.motion, kind = m.props.kind;
    if (kind === 'pitch') {
      const rel = m.props.release;
      this.ball.visible = o.showBall !== false;
      if (t < rel) {
        const h = this.hero; h.root.updateMatrixWorld(true); h.ballPos(this.ball.position); h.ballQuat(this.ball.quaternion);
        // 球和握球的手指還在手套裡：皮革順著它們撐開、包住
        if (h.gloveOn && this.ball.position.distanceTo(h.glove.position) < 0.30) { const inv = h.glove.matrixWorld.clone().invert(); h.glove.userData.fold(pitchFold(m, t), 0, this.ball.position.clone().applyMatrix4(inv), h.fingerPads(inv)); }
      }
      else {
        // 先暫存目前姿勢，算出離手點後再還原
        let rp = this.relPos.get(m);
        if (!rp || rp.ox !== this.offset.x || rp.oz !== this.offset.z) { this.releasePos(m); this.hero.grip.r = this.ballGrip(m, t); this.hero.update(S); rp = this.relPos.get(m); }
        const tgt = m.props.target ? V(...m.props.target) : V(18.3, 0.82, 0.05);
        tgt.x += this.offset.x; tgt.z += this.offset.z;
        const ft = m.props.flightTime || 0.46, dt = t - rel;
        if (dt <= ft) this.ball.position.copy(ballFlight(rp.p, dt, ft, tgt)); else this.ball.position.copy(tgt);
        this.spinBall(this.ball, rp, Math.min(dt, ft), tgt.clone().sub(rp.p));
      }
    } else if (kind === 'toss') {
      this.ball.visible = o.showBall !== false && t < m.props.release;
      this.hero.root.updateMatrixWorld(true); this.hero.ballPos(this.ball.position); this.hero.ballQuat(this.ball.quaternion);
    } else {
      this.ball.visible = false;
    }
    if (kind === 'medball') this.updateMedball(t, S);
    if (kind === 'waterbag') this.updateWaterbag(t, S);
    if (kind === 'chest') this.updateMedball(t, S, true);
    // 跳繩、按摩球、彈力帶：握把放在手指圈住的地方（跟 hero.js 的 fitBatGrip 同一個位置）
    const grip = (side, A) => { const e = A.hd.clone().cross(A.n).multiplyScalar(side === 'Right' ? 1 : -1); return { c: A.wrist.clone().addScaledVector(A.hd, 0.088).addScaledVector(A.n, 0.026), ax: e.multiplyScalar(Math.cos(0.38)).addScaledVector(A.hd, Math.sin(0.38)).normalize() }; };
    (this.gear || (this.gear = new Gear(this.root))).update(t, S, this.motion, this.offset, grip);
  }

  itemWorld(S, l) {
    if (l && l.isVector3) return l.clone().add(this.offset);
    return S.P3.clone().add(S.F.clone().multiplyScalar(l[0])).add(S.U.clone().multiplyScalar(l[1])).add(S.R.clone().multiplyScalar(l[2]));
  }

  updateMedball(t, S, noThrow = false) {
    const mb = this.ensureMedball();
    mb.visible = true;
    const m = this.motion;
    const rel = m.props.release;
    if (noThrow || t < rel) {
      const it = this.itemLocal(m, t);
      mb.position.copy(this.itemWorld(S, it.world || it.c));
      mb.quaternion.copy(S.qC);
      return;
    }
    // 出手後：以出手瞬間的速度做拋體運動，撞牆反彈後落地
    const st = this.medState || (this.medState = this.computeMedFlight());
    const p = st.at(t - rel);
    mb.position.copy(p.pos);
    mb.rotation.set(0, 0, -(t - rel) * 9);
  }

  computeMedFlight() {
    const m = this.motion, rel = m.props.release;
    const posAt = (tt) => {
      const pose = poseAt(m, tt);
      pose.pel.x += this.offset.x; pose.pel.z += this.offset.z;
      for (const f of [pose.rf, pose.lf]) { f.x += this.offset.x; f.z += this.offset.z; }
      const S = solveSkeleton(pose);
      const it = this.itemLocal(m, tt);
      return this.itemWorld(S, it.world || it.c);
    };
    const p0 = posAt(rel), pm = posAt(rel - 0.02);
    const v0 = p0.clone().sub(pm).multiplyScalar(1 / 0.02);
    const wallX = (m.props.wallX ?? 4.0) + this.offset.x - 0.115;
    const g = -9.8, r = 0.115;
    // 以固定步長預先模擬
    const dt = 1 / 240, samples = [];
    let pos = p0.clone(), vel = v0.clone(), hitWall = false, T = 0;
    for (let i = 0; i < 240 * 3; i++) {
      samples.push({ t: T, pos: pos.clone() });
      vel.y += g * dt;
      pos.add(vel.clone().multiplyScalar(dt));
      if (!hitWall && pos.x > wallX) { pos.x = wallX; vel.x *= -0.35; vel.y *= 0.6; vel.z *= 0.6; hitWall = true; this.wallHit = T; }
      if (pos.y < r) { pos.y = r; vel.y *= -0.3; vel.x *= 0.6; vel.z *= 0.6; }
      T += dt;
    }
    this.medV0 = v0;
    return {
      at: (tt) => {
        const i = Math.max(0, Math.min(samples.length - 2, Math.floor(tt / dt)));
        const a = samples[i], b = samples[i + 1];
        const s = Math.max(0, Math.min(1, (tt - a.t) / dt));
        return { pos: a.pos.clone().lerp(b.pos, s) };
      },
    };
  }

  updateWaterbag(t, S) {
    const wb = this.ensureWaterbag();
    wb.visible = true;      // 每一格開頭都會先把道具藏起來，這裡要重新打開
    const m = this.motion;
    const it = this.itemLocal(m, t);
    wb.position.copy(this.itemWorld(S, it.c));
    // 水袋方向：沿胸廓左右軸
    const R = S.R.clone(), U = S.U.clone(), F = S.F.clone();
    wb.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(R, U, F.negate()));
    // 水的晃動（預先模擬好的表格）
    const sl = this.slosh || (this.slosh = this.computeSlosh());
    const s = sl.at(t);
    setWater(wb, s, t);
  }

  computeSlosh() {
    // 管子裡的水來回衝：水面斜率 x 是一個會自己盪回來的擺，由管子沿軸向的加速度推動
    // （重力方向另外由水面保持水平處理；等速帶著走不會晃，急停才會衝到一端再彈回來）
    const m = this.motion;
    const dt = 1 / 240;
    const t0 = m.start, t1 = m.duration;
    const axisPos = (tt) => {
      const pose = poseAt(m, tt);
      this.applyHoldIK(pose, m, tt);
      const S = solveSkeleton(pose);
      const it = this.itemLocal(m, tt);
      const c = this.itemWorld(S, it.c);
      return { c, R: S.R.clone() };
    };
    const samples = [];
    const W = 7.2, Z = 0.09, G = 1.5, LP = 0.02;      // 盪一次約 0.9 秒、慢慢停下來；小加速度水幾乎不動，急停急動才衝得起來
    let x = 0, v = 0, a = 0, prev = axisPos(t0), prevV = V();
    for (let tt = t0; tt <= t1 + dt; tt += dt) {
      const cur = axisPos(tt), vel = cur.c.clone().sub(prev.c).multiplyScalar(1 / dt), acc = vel.clone().sub(prevV).multiplyScalar(1 / dt);
      a += (acc.dot(cur.R) - a) * dt / LP;
      v += (-W * W * (x + G * a * Math.abs(a) / (Math.abs(a) + 5) / 9.8) - 2 * Z * W * v) * dt; x += v * dt;
      if (Math.abs(x) > 0.55) { x = 0.55 * Math.sign(x); v *= -0.25; }      // 撞到端蓋
      samples.push({ t: tt, x, v });
      prev = cur; prevV = vel;
    }
    return {
      at: (tt) => {
        const i = Math.max(0, Math.min(samples.length - 1, Math.round((tt - t0) / dt)));
        return samples[i];
      },
    };
  }
}
