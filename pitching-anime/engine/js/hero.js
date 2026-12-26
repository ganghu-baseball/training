// 主角投手：蒙皮模型（Y Bot 骨架，沿用港湖 3D 人物模組的基底）＋動漫風著色
// 解算好的骨架（rig.js）→ 每根骨頭的世界朝向 → 蒙皮網格
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { bodyMaterial, outlineMaterial, toonMat, addOutline, PALETTES } from './toon.js';
import { buildHead } from './head.js';
import { buildBody } from './shape.js';
import { makeGlove } from './props.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
// 模型座標（+Z 朝前、+X 是左手）→ 解算座標（+X 朝前、+Z 是右手）
const C = Q().setFromAxisAngle(V(0, 1, 0), Math.PI / 2);
const CI = C.clone().invert();
const X_L = V(1, 0, 0), X_R = V(-1, 0, 0), FWD = V(0, 0, 1), DOWN = V(0, -1, 0), PALM = V(0, -1, 0);
const REST_THIGH = V(0, -44.37, 0.285).normalize(), REST_SHIN = V(0, -44.43, -2.98).normalize();

let SRC = null;
const BALL = new THREE.SphereGeometry(1, 28, 20);
const smooth = (a, b, x) => { const s = Math.min(1, Math.max(0, (x - a) / (b - a))); return s * s * (3 - 2 * s); };

export async function loadHero(url = '../assets/body.glb') {
  if (SRC) return SRC;
  const gltf = await new GLTFLoader().loadAsync(url);
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);
  const meshes = []; scene.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
  const sk0 = meshes[0].skeleton;
  const bones = sk0.bones.slice(), inv = sk0.boneInverses.map(m => m.clone());
  const name = b => b.name.replace('mixamorig:', '').replace('mixamorig', '');
  const idx = {}; bones.forEach((b, i) => { idx[name(b)] = i; });
  // 加上「不帶扭轉」與「前臂旋轉」輔助骨：肩膀外旋、前臂旋前時，皮膚的扭轉沿著整段手臂分散，不會擠在關節
  const extra = (nm, parent, like) => {
    const b = new THREE.Bone(); b.name = 'mixamorig:' + nm;
    const src = bones[idx[like]];
    bones[idx[parent]].add(b);
    if (parent === like) b.position.set(0, 0, 0); else b.position.copy(src.position);
    b.updateMatrixWorld(true);
    idx[nm] = bones.length; bones.push(b); inv.push(inv[idx[like]].clone());
  };
  // 上臂：不帶扭轉(0%) → 25% → 50% → 75% → 原本的 Arm(100%)；前臂：ForeArm(0%) → 50% → ForeArmRoll(100%)
  for (const s of ['Left', 'Right']) {
    extra(s + 'ArmSwing', s + 'Shoulder', s + 'Arm');
    for (const k of [1, 2, 3]) extra(s + 'ArmTw' + k, s + 'Shoulder', s + 'Arm');
    extra(s + 'ForeArmTw1', s + 'ForeArm', s + 'ForeArm'); extra(s + 'ForeArmRoll', s + 'ForeArm', s + 'ForeArm');
  }
  const skeleton = new THREE.Skeleton(bones, inv);
  // 把頂點在 Arm／ForeArm 上的權重，依位置分給扭轉鏈上相鄰的兩根骨頭
  const splitTwist = (geo) => {
    const pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, map = new Map();
    for (let v = 0; v < pos.count; v++) {
      const x = pos.getX(v), ax = Math.abs(x), s = x > 0 ? 'Left' : 'Right';
      map.clear();
      for (let k = 0; k < 4; k++) { const w = sw.getComponent(v, k); if (w > 0) map.set(si.getComponent(v, k), (map.get(si.getComponent(v, k)) || 0) + w); }
      const split = (from, chain, t) => {
        const w = map.get(idx[from]); if (!w) return;
        map.delete(idx[from]);
        const f = Math.min(0.9999, Math.max(0, t)) * (chain.length - 1), i = Math.floor(f), u = f - i;
        const add = (n, ww) => { if (ww > 1e-4) map.set(idx[n], (map.get(idx[n]) || 0) + ww); };
        add(chain[i], w * (1 - u)); add(chain[i + 1], w * u);
      };
      split(s + 'Arm', [s + 'ArmSwing', s + 'ArmTw1', s + 'ArmTw2', s + 'ArmTw3', s + 'Arm'], smooth(0.0, 0.92, (ax - 0.1516) / 0.2784));
      split(s + 'ForeArm', [s + 'ForeArm', s + 'ForeArmTw1', s + 'ForeArmRoll'], smooth(0.10, 0.95, (ax - 0.43) / 0.2833));
      const top = [...map.entries()].sort((p, q) => q[1] - p[1]).slice(0, 4), tot = top.reduce((a, e) => a + e[1], 0) || 1;
      for (let k = 0; k < 4; k++) { si.setComponent(v, k, top[k] ? top[k][0] : 0); sw.setComponent(v, k, top[k] ? top[k][1] / tot : 0); }
    }
    si.needsUpdate = sw.needsUpdate = true;
  };
  const bodyGeo = buildBody(meshes);          // 權重取自原模型（還沒分扭轉之前）
  splitTwist(bodyGeo);
  for (const m of meshes) { splitTwist(m.geometry); fixWinding(m.geometry); m.bind(skeleton, m.bindMatrix); }
  const body = new THREE.SkinnedMesh(bodyGeo, meshes[0].material);
  body.name = 'Body'; meshes[0].parent.add(body); body.bind(skeleton, meshes[0].bindMatrix);
  SRC = { scene, name };
  return SRC;
}

// 原始模型是雙面材質，有些三角形的頂點順序是反的：依頂點法線把它們翻正（單面著色與描邊才會正確）
function fixWinding(g) {
  const P = g.attributes.position, N = g.attributes.normal, I = g.index;
  const a = V(), b = V(), c = V(), n = V(), e1 = V(), e2 = V(); let flips = 0;
  for (let t = 0; t < I.count; t += 3) {
    const i0 = I.getX(t), i1 = I.getX(t + 1), i2 = I.getX(t + 2);
    a.fromBufferAttribute(P, i0); b.fromBufferAttribute(P, i1); c.fromBufferAttribute(P, i2);
    e1.subVectors(b, a); e2.subVectors(c, a); e1.cross(e2);
    n.fromBufferAttribute(N, i0).add(b.fromBufferAttribute(N, i1)).add(c.fromBufferAttribute(N, i2));
    if (e1.dot(n) < 0) { I.setX(t + 1, i2); I.setX(t + 2, i1); flips++; }
  }
  I.needsUpdate = true;
  return flips;
}

// 把「靜止方向＋參考方向」對到「目標方向＋參考方向」的旋轉
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _v = new THREE.Vector3();
function basis(d, r, out) {
  const x = d.clone().normalize();
  const y = r.clone().sub(x.clone().multiplyScalar(r.dot(x)));
  if (y.lengthSq() < 1e-10) { y.set(0, 1, 0).sub(x.clone().multiplyScalar(x.y)); if (y.lengthSq() < 1e-6) y.set(0, 0, 1).sub(x.clone().multiplyScalar(x.z)); }
  y.normalize();
  return out.makeBasis(x, y, x.clone().cross(y));
}
function align(d0, r0, d1, r1) {
  basis(d0, r0, _m1); basis(d1, r1, _m2);
  return Q().setFromRotationMatrix(_m2.multiply(_m1.transpose()));
}
const frame = (fwd, up) => align(FWD, V(0, 1, 0), fwd, up);

export class Hero {
  constructor(opts = {}) {
    this.opts = opts;
    this.pal = typeof opts.colors === 'string' ? { ...PALETTES[opts.colors] } : { ...PALETTES.home, ...(opts.colors || {}) };
    this.root = SkeletonUtils.clone(SRC.scene);
    this.bones = {};
    this.meshes = [];
    this.root.traverse(o => {
      if (o.isBone) this.bones[SRC.name(o)] = o;
      if (o.isSkinnedMesh) this.meshes.push(o);
    });
    this.matBody = bodyMaterial(this.pal, opts);
    this.outlines = [];
    for (const m of this.meshes) {
      m.frustumCulled = false; m.castShadow = true; m.receiveShadow = false;
      m.material = this.matBody;
      if (opts.outline !== false) {
        const o = new THREE.SkinnedMesh(m.geometry, outlineMaterial(this.pal.line, opts.lineWidth || 1, 1.592));
        o.bind(m.skeleton, m.bindMatrix); o.frustumCulled = false; o.renderOrder = -1;
        m.parent.add(o); this.outlines.push(o);
      }
    }
    // 關節處的圓球：補上肩膀、手肘、髖、膝、腳踝彎曲時的體積（蒙皮在大角度彎曲時會塌）
    this.joints = [];
    const ball = (bone, r, color, y = 0, z = 0, sc = [1, 1, 1]) => {
      const m = new THREE.Mesh(BALL, toonMat(color));
      m.scale.set(r * 100 * sc[0], r * 100 * sc[1], r * 100 * sc[2]); m.position.set(0, y * 100, z * 100); m.castShadow = true;
      this.bones[bone].add(m); this.joints.push(m);
      if (opts.outline !== false) { const o = addOutline(m, this.pal.line, opts.lineWidth || 1); }
      return m;
    };
    if (opts.shoulderCaps === true) for (const s of ['Left', 'Right']) {
      ball(s + 'ArmSwing', 0.064, this.pal.sleeve, 0, 0, [1.25, 1, 1]).position.x = (s === 'Left' ? 1 : -1) * 2.0;
    }
    // 頭：掛在 Head 骨頭上（骨頭空間單位是公分）
    this.head = buildHead(this.pal, opts);
    const hg = new THREE.Group(); hg.scale.setScalar(100); hg.add(this.head.group);
    this.bones.Head.add(hg);
    this.grip = { r: 'ball', l: 'glove' };
    this._w = {};
    // 手套：獨立物件，每格依左手的位置與朝向擺放
    this.glove = makeGlove(this.pal, opts.outline !== false);
    this.group = new THREE.Group(); this.group.add(this.root, this.glove);
    this.gloveOn = true;
  }

  // S：solveSkeleton 的結果
  update(S) {
    const b = this.bones, w = this._w;
    const set = (n, q) => { w[n] = q; };
    set('Hips', S.qP.clone().multiply(C));
    set('Spine', S.q1.clone().multiply(C));
    set('Spine1', S.q2.clone().multiply(C));
    set('Spine2', S.qC.clone().multiply(C));
    set('Neck', S.qN.clone().multiply(C));
    set('Head', S.qH.clone().multiply(C));
    const chest = w.Spine2, chestI = chest.clone().invert();
    for (const [s, A, X] of [['Right', S.rArm, X_R], ['Left', S.lArm, X_L]]) {
      set(s + 'Shoulder', A.clavQ.clone().multiply(C));
      set(s + 'Arm', align(X, FWD, A.h, A.p));
      // 不帶扭轉：胸口座標系裡，從靜止方向到目前方向的最短旋轉
      const hl = A.h.clone().applyQuaternion(chestI);
      const swing = chest.clone().multiply(Q().setFromUnitVectors(X, hl));
      set(s + 'ArmSwing', swing);
      // 扭轉角（繞上臂軸，連續不跳動：投球手外旋可以超過 180°）
      const f0 = FWD.clone().applyQuaternion(swing); f0.addScaledVector(A.h, -f0.dot(A.h)).normalize();
      let tw = Math.atan2(_v.crossVectors(f0, A.p).dot(A.h), f0.dot(A.p));
      if (A.side > 0) { if (tw < -Math.PI * 0.6) tw += 2 * Math.PI; } else if (tw > Math.PI * 0.6) tw -= 2 * Math.PI;
      for (const k of [1, 2, 3]) set(s + 'ArmTw' + k, Q().setFromAxisAngle(A.h, tw * k / 4).multiply(swing));
      set(s + 'ForeArm', align(X, FWD, A.f, A.front));
      const roll = align(X, PALM, A.f, A.nf);
      set(s + 'ForeArmRoll', roll);
      set(s + 'ForeArmTw1', w[s + 'ForeArm'].clone().slerp(roll, 0.5));
      set(s + 'Hand', align(X, PALM, A.hd, A.n));
    }
    for (const [s, L] of [['Right', S.rLeg], ['Left', S.lLeg]]) {
      const td = L.knee.clone().sub(L.hip), sd = L.ankle.clone().sub(L.knee);
      set(s + 'UpLeg', align(REST_THIGH, FWD, td, L.pole));
      set(s + 'Leg', align(REST_SHIN, FWD, sd, L.pole));
      set(s + 'Foot', frame(L.fw, L.up));
      set(s + 'ToeBase', frame(L.tw, L.up));
    }
    const PARENT = Hero.PARENT;
    for (const n of Hero.ORDER) {
      const bone = b[n]; if (!bone) continue;
      const p = PARENT[n];
      if (p) bone.quaternion.copy(w[p]).invert().multiply(w[n]); else bone.quaternion.copy(w[n]);
    }
    b.Hips.position.set(S.hips.x * 100, S.hips.y * 100, S.hips.z * 100);
    this.applyFingers();
    this.S = S;
    const la = S.lArm, on = this.gloveOn;
    this.glove.visible = on;
    if (on) {
      this.glove.position.copy(la.wrist).addScaledVector(la.hd, 0.078).addScaledVector(la.n, 0.016);
      this.glove.quaternion.setFromRotationMatrix(_m1.makeBasis(la.hd, la.n, la.hd.clone().cross(la.n).normalize()));
    }
    // 戴手套時把左手手指收起來（藏在手套裡）
    const fs = on ? 0.02 : 1;
    for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) { const bn = this.bones['LeftHand' + f + '1']; if (bn) bn.scale.setScalar(fs); }
  }

  // 手指：ball＝四縫線握球、glove＝手套裡、open＝放鬆張開、fist＝握拳
  applyFingers() {
    const b = this.bones, ax = V(0, 0, 1);
    const curl = (side, sgn, finger, a1, a2, a3, spread = 0) => {
      const arr = [a1, a2, a3];
      for (let k = 1; k <= 3; k++) {
        const bone = b[side + 'Hand' + finger + k]; if (!bone) continue;
        bone.quaternion.setFromAxisAngle(ax, sgn * arr[k - 1]);
        if (k === 1 && spread) bone.quaternion.premultiply(Q().setFromAxisAngle(V(0, 1, 0), sgn * spread));
      }
    };
    for (const [side, sgn, mode] of [['Right', 1, this.grip.r], ['Left', -1, this.grip.l]]) {
      // mode 可以是名稱，或 [起, 訖, 比例]（例如球離手時手指張開）
      const G = Array.isArray(mode) ? mixGrip(GRIPS[mode[0]], GRIPS[mode[1]], mode[2]) : (GRIPS[mode] || GRIPS.open);
      curl(side, sgn, 'Index', ...G.index); curl(side, sgn, 'Middle', ...G.middle);
      curl(side, sgn, 'Ring', ...G.ring); curl(side, sgn, 'Pinky', ...G.pinky);
      const t = G.thumb;
      for (let k = 1; k <= 3; k++) {
        const bone = b[side + 'HandThumb' + k]; if (!bone) continue;
        const e = t[k - 1];
        bone.quaternion.setFromEuler(new THREE.Euler(e[0], sgn * e[1], sgn * e[2], 'YZX'));
      }
    }
  }

  // 球在投球手裡的位置（食指、中指壓在球上，拇指在下面）
  ballPos(out = V()) {
    const h = this.bones.RightHand; h.updateWorldMatrix(true, false);
    return out.set(-9.6, -3.5, 1.5).applyMatrix4(h.matrixWorld);
  }
  // 身體分區發光：{ legR, legL, pelvis, trunk, armR, armL }（0~1）；color 可換
  highlight(map = {}, color) {
    const u = this.matBody.userData.u; if (!u) return;
    const k = ['legR', 'legL', 'pelvis', 'trunk', 'armR', 'armL'];
    u.uHL.value = k.map(n => map[n] || 0);
    if (color) u.uHLc.value.set(color); else u.uHLc.value.set('#ffd23f');
  }
  tint(color, amount) {
    const u = this.matBody.userData.u; if (!u) return;
    const c = new THREE.Color(color); u.uTint.value.set(c.r, c.g, c.b, amount);
    this.head.tint(color, amount);
  }
  setFace(name) { this.head.setFace(name); }
  // 骨頭的世界位置（公尺）
  bonePos(n) { const v = V(); this.bones[n].updateWorldMatrix(true, false); return v.setFromMatrixPosition(this.bones[n].matrixWorld); }
  setOpacity(a) { this.matBody.transparent = a < 1; this.matBody.opacity = a; for (const o of this.outlines) o.visible = a > 0.95; this.head.setOpacity(a); }
}
Hero.PARENT = {
  Spine: 'Hips', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck',
  RightShoulder: 'Spine2', LeftShoulder: 'Spine2', RightArm: 'RightShoulder', LeftArm: 'LeftShoulder',
  RightArmSwing: 'RightShoulder', LeftArmSwing: 'LeftShoulder',
  RightArmTw1: 'RightShoulder', RightArmTw2: 'RightShoulder', RightArmTw3: 'RightShoulder', LeftArmTw1: 'LeftShoulder', LeftArmTw2: 'LeftShoulder', LeftArmTw3: 'LeftShoulder',
  RightForeArm: 'RightArm', LeftForeArm: 'LeftArm', RightForeArmRoll: 'RightForeArm', LeftForeArmRoll: 'LeftForeArm',
  RightForeArmTw1: 'RightForeArm', LeftForeArmTw1: 'LeftForeArm',
  RightHand: 'RightForeArm', LeftHand: 'LeftForeArm',
  RightUpLeg: 'Hips', LeftUpLeg: 'Hips', RightLeg: 'RightUpLeg', LeftLeg: 'LeftUpLeg',
  RightFoot: 'RightLeg', LeftFoot: 'LeftLeg', RightToeBase: 'RightFoot', LeftToeBase: 'LeftFoot',
};
Hero.ORDER = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'RightShoulder', 'LeftShoulder', 'RightArm', 'LeftArm', 'RightArmSwing', 'LeftArmSwing',
  'RightArmTw1', 'RightArmTw2', 'RightArmTw3', 'LeftArmTw1', 'LeftArmTw2', 'LeftArmTw3',
  'RightForeArm', 'LeftForeArm', 'RightForeArmRoll', 'LeftForeArmRoll', 'RightForeArmTw1', 'LeftForeArmTw1', 'RightHand', 'LeftHand',
  'RightUpLeg', 'LeftUpLeg', 'RightLeg', 'LeftLeg', 'RightFoot', 'LeftFoot', 'RightToeBase', 'LeftToeBase'];

function mixGrip(a, b, k) {
  const mx = (x, y) => x.map((v, i) => Array.isArray(v) ? mx(v, y[i]) : v + ((y[i] ?? 0) - v) * k);
  const pad = x => [x[0], x[1], x[2], x[3] || 0];
  return { index: mx(pad(a.index), pad(b.index)), middle: mx(pad(a.middle), pad(b.middle)), ring: mx(pad(a.ring), pad(b.ring)), pinky: mx(pad(a.pinky), pad(b.pinky)), thumb: mx(a.thumb, b.thumb) };
}
// 手指彎曲角度（弧度）：[掌指關節, 近端指間, 遠端指間, 張開]；拇指每節 [x, y, z]
export const GRIPS = {
  open: { index: [0.12, 0.18, 0.1], middle: [0.15, 0.2, 0.12], ring: [0.2, 0.25, 0.15], pinky: [0.25, 0.28, 0.18], thumb: [[0, 0.1, 0], [0, 0.15, 0], [0, 0.1, 0]] },
  ball: { index: [0.50, 0.72, 0.42, 0.10], middle: [0.52, 0.75, 0.42, -0.06], ring: [1.15, 1.45, 0.9, -0.10], pinky: [1.2, 1.5, 0.95, -0.16], thumb: [[1.0, 0.12, 0.0], [0.3, 0.0, 0.1], [0.25, 0.0, 0.1]] },
  fist: { index: [1.3, 1.6, 1.0], middle: [1.35, 1.6, 1.0], ring: [1.4, 1.6, 1.0], pinky: [1.4, 1.6, 1.0], thumb: [[0.4, 0.7, 0.2], [0, 0.6, 0.3], [0, 0.5, 0.2]] },
  hold: { index: [0.35, 0.35, 0.2, 0.12], middle: [0.35, 0.38, 0.2], ring: [0.38, 0.4, 0.2, -0.1], pinky: [0.4, 0.42, 0.22, -0.2], thumb: [[0.1, 0.1, -0.2], [0, 0.15, 0], [0, 0.1, 0]] },
  glove: { index: [0.3, 0.4, 0.25], middle: [0.3, 0.4, 0.25], ring: [0.32, 0.42, 0.25], pinky: [0.35, 0.45, 0.25], thumb: [[0.1, 0.3, 0.1], [0, 0.2, 0.1], [0, 0.1, 0]] },
};
