// 主角投手：寫實人物（MakeHuman 基礎人體，CC0；由 tools/build_human.py 產生）＋港湖球衣、短褲、球鞋、球帽
// 解算好的骨架（rig.js）→ 每根骨頭的世界朝向 → 蒙皮網格
import * as THREE from 'three';
import { toonMat, PALETTES } from './toon.js';
import { makeGlove } from './props.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const VA = a => new THREE.Vector3(a[0], a[1], a[2]);
const Q = () => new THREE.Quaternion();
// 模型座標（+Z 朝前、+X 是左手）→ 解算座標（+X 朝前、+Z 是右手）
const C = Q().setFromAxisAngle(V(0, 1, 0), Math.PI / 2);
const UP = V(0, 1, 0);

let SRC = null;
export async function loadHero(base = '../assets/human/') {
  if (SRC) return SRC;
  const [meta, bin] = await Promise.all([fetch(base + 'human.json').then(r => r.json()), fetch(base + 'human.bin').then(r => r.arrayBuffer())]);
  const f32 = ([o, n]) => new Float32Array(bin, o, n), geos = {};
  for (const m of meta.meshes) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(f32(m.position), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(f32(m.normal), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(f32(m.uv), 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(bin, m.skinIndex[0], m.skinIndex[1]), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(f32(m.skinWeight), 4));
    // 身體分區（教學用的發光）：[右腿, 左腿, 骨盆] 與 [軀幹, 右臂, 左臂]
    const rg = f32(m.region), a = new Float32Array(m.count * 3), b = new Float32Array(m.count * 3);
    for (let i = 0; i < m.count; i++) for (let k = 0; k < 3; k++) { a[i * 3 + k] = rg[i * 6 + k]; b[i * 3 + k] = rg[i * 6 + 3 + k]; }
    g.setAttribute('rgA', new THREE.BufferAttribute(a, 3)); g.setAttribute('rgB', new THREE.BufferAttribute(b, 3));
    g.setAttribute('edge', new THREE.BufferAttribute(f32(m.edge), 3));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(bin, m.index[0], m.index[1]), 1));
    // 表情：只存有動到的頂點，這裡展開成整張
    const names = Object.keys(m.morphs || {});
    if (names.length) {
      g.morphAttributes.position = names.map(k => {
        const idx = new Uint32Array(bin, m.morphs[k].idx[0], m.morphs[k].idx[1]), d = f32(m.morphs[k].delta), a = new Float32Array(m.count * 3);
        for (let i = 0; i < idx.length; i++) { a[idx[i] * 3] = d[i * 3]; a[idx[i] * 3 + 1] = d[i * 3 + 1]; a[idx[i] * 3 + 2] = d[i * 3 + 2]; }
        return new THREE.BufferAttribute(a, 3);
      });
      g.morphTargetsRelative = true; g.userData.morphs = names;
    }
    geos[m.name] = g;
  }
  const L = new THREE.TextureLoader(), tex = {};
  const load = async (k, f, srgb = true) => { const t = await L.loadAsync(base + f); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; tex[k] = t; };
  await Promise.all([load('skin', 'skin.jpg'), load('eye', 'eye.png'), load('brow', 'brow.png'), load('lash', 'lash.png'), load('hair', 'hair.png'),
    load('shoes', 'shoes.png'), load('suitN', 'suit_normal.png', false), load('suitAO', 'suit_ao.jpg', false)]);
  const rest = {}; for (const [k, r] of Object.entries(meta.rest)) rest[k] = { d: VA(r.d), r: VA(r.r), nf: r.nf ? VA(r.nf) : null, len: r.len };
  const pos = {}; for (const b of meta.bones) pos[b.name] = VA(b.pos);
  SRC = { meta, geos, tex, rest, pos };
  fitBallGrip(SRC);
  return SRC;
}

// 四縫線握球：依這隻手的骨架，把每一節手指彎到剛好貼住球面（不穿進球、也不懸空）
const BALL_R = 0.0365;
function fitBallGrip({ meta, rest, pos }) {
  const palm = rest.RightHand.r, hd = rest.RightHand.d;
  const mcp = pos.RightHandIndex1.clone().lerp(pos.RightHandMiddle1, 0.5);
  const c = mcp.clone().addScaledVector(hd, 0.020).addScaledVector(palm, 0.0465);
  const dist = (a, b) => { const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, c.clone().sub(a).dot(ab) / ab.lengthSq())); return a.clone().addScaledVector(ab, t).distanceTo(c); };
  // 給定各關節角度，算每一節到球心的距離與指尖位置
  const chain = (names, axes, pre) => {
    const offs = names.map((n, k) => (k < names.length - 1 ? pos[names[k + 1]] : VA(meta.tails[n])).clone().sub(pos[n]));
    return ang => {
      const q = pre ? pre.clone() : Q(), p = pos[names[0]].clone(), d = [];
      for (let k = 0; k < names.length; k++) { q.multiply(Q().setFromAxisAngle(axes[k], ang[k])); const e = p.clone().add(offs[k].clone().applyQuaternion(q)); d.push(dist(p, e)); p.copy(e); }
      return { d, tip: p };
    };
  };
  // 在角度範圍裡找最好的組合（先粗後細）
  const search = (cost, lo, hi) => {
    let best = null, c0 = lo.map((v, i) => (v + hi[i]) / 2), span = lo.map((v, i) => (hi[i] - v) / 2);
    for (const steps of [9, 5, 5]) {
      const cand = []; for (let i = -steps; i <= steps; i++) cand.push(i / steps);
      for (const a of cand) for (const b of cand) for (const cc of cand) {
        const ang = [c0[0] + a * span[0], c0[1] + b * span[1], c0[2] + cc * span[2]];
        if (ang.some((v, i) => v < lo[i] - 1e-6 || v > hi[i] + 1e-6)) continue;
        const v = cost(ang); if (!best || v < best.v) best = { v, ang };
      }
      c0 = best.ang; span = span.map(x => x / steps * 1.5);
    }
    return best;
  };
  const G = GRIPS.ball;
  // 食指、中指貼著球面包上去；無名指、小指盡量收起來靠在球的側面
  for (const [f, spread, half, hi, want] of [['Index', 0.10, 0.0078, [1.3, 1.5, 1.1], null], ['Middle', -0.05, 0.0080, [1.3, 1.5, 1.1], null],
    ['Ring', -0.10, 0.0074, [1.25, 1.5, 0.9], [0.7, 1.15, 0.7]], ['Pinky', -0.18, 0.0066, [1.3, 1.5, 0.9], [0.9, 1.25, 0.8]]]) {
    const names = [1, 2, 3].map(k => 'RightHand' + f + k), axes = names.map(n => new THREE.Vector3().crossVectors(rest[n].d, palm).normalize());
    const fk = chain(names, axes, Q().setFromAxisAngle(palm, -spread)), rho = BALL_R + half;
    const best = search(ang => {
      const { d } = fk(ang);
      let v = 0;
      for (let k = 0; k < 3; k++) v += (d[k] < rho ? 40 : want ? 0 : (k ? 1 : 0.15)) * 1e4 * (d[k] - rho) ** 2;      // 穿進球罰很重；食指、中指的第二、三節要貼住
      if (want) v += 0.5 * ((ang[0] - want[0]) ** 2 + (ang[1] - want[1]) ** 2 + (ang[2] - want[2]) ** 2);
      return v + 0.002 * (ang[0] ** 2 + ang[1] ** 2 + ang[2] ** 2);
    }, [-0.35, -0.1, 0], hi);
    G[f.toLowerCase()] = [best.ang[0] + REST_CURL[0], best.ang[1] + REST_CURL[1], best.ang[2] + REST_CURL[2], spread];
  }
  // 拇指：指腹扣在球的下面偏拇指側（食指、中指的對面）
  const across = pos.RightHandPinky1.clone().sub(pos.RightHandIndex1).normalize();
  const bend = across.clone().multiplyScalar(0.8).addScaledVector(palm, 0.45).normalize();
  const names = [1, 2, 3].map(k => 'RightHandThumb' + k), axes = names.map(n => new THREE.Vector3().crossVectors(rest[n].d, bend).normalize());
  const opAx = new THREE.Vector3().crossVectors(rest.RightHandThumb1.d, palm).normalize(), rho = BALL_R + 0.0092;
  const target = c.clone().addScaledVector(palm.clone().multiplyScalar(0.62).addScaledVector(across, -0.72).addScaledVector(hd, -0.05).normalize(), rho);
  let bt = null;
  for (let op = 0; op <= 1.8; op += 0.1) {
    const fk = chain(names, axes, Q().setFromAxisAngle(opAx, op));
    const r = search(ang => {
      const { d, tip } = fk(ang);
      let v = 0; for (let k = 0; k < 3; k++) if (d[k] < rho) v += 40e4 * (d[k] - rho) ** 2;
      return v + 1e4 * tip.distanceToSquared(target) + 0.002 * (ang[0] ** 2 + ang[1] ** 2 + ang[2] ** 2);
    }, [-0.4, -0.3, -0.2], [1.0, 1.0, 1.1]);
    if (!bt || r.v < bt.v) bt = { v: r.v, op, ang: r.ang };
  }
  G.thumb = [bt.op, bt.ang[0], bt.ang[1], bt.ang[2]];
  SRC.ballLocal = c.clone().sub(pos.RightHand);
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
// 不帶扭轉的擺動＋繞骨頭軸的扭轉角：扭轉沿著整段分散，關節才不會像擰毛巾
function swingTwist(parentQ, restD, restR, dir, ref) {
  const dl = dir.clone().applyQuaternion(parentQ.clone().invert());
  const swing = parentQ.clone().multiply(Q().setFromUnitVectors(restD, dl));
  const f0 = restR.clone().applyQuaternion(swing); f0.addScaledVector(dir, -f0.dot(dir)).normalize();
  const r1 = ref.clone().addScaledVector(dir, -ref.dot(dir)).normalize();
  return { swing, tw: Math.atan2(_v.crossVectors(f0, r1).dot(dir), f0.dot(r1)) };
}

// ── 材質：共用「分區發光、整體染色」，各部位再加自己的顏色與花樣 ──
function kitMaterial(U, params, frag = '', key = '') {
  const m = new THREE.MeshStandardMaterial({ metalness: 0, ...params });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute vec3 rgA; attribute vec3 rgB; attribute vec3 edge; uniform vec3 uHLa; uniform vec3 uHLb; varying float vHL; varying vec3 vB; varying vec3 vBN; varying vec3 vEdge; varying vec2 vKUv;\n'
      + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vB = position; vBN = normal; vEdge = edge; vKUv = uv; vHL = dot(rgA, uHLa) + dot(rgB, uHLb);');
    sh.fragmentShader = 'uniform vec3 uHLc; uniform vec4 uTint; uniform vec3 cA; uniform vec3 cB; uniform vec3 cC; uniform sampler2D jt; varying float vHL; varying vec3 vB; varying vec3 vBN; varying vec3 vEdge; varying vec2 vKUv;\n'
      + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n ${frag}
        diffuseColor.rgb = mix(diffuseColor.rgb, uTint.rgb, uTint.a);
        diffuseColor.rgb = mix(diffuseColor.rgb, uHLc, clamp(vHL, 0.0, 1.0) * 0.62);`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uHLc * clamp(vHL, 0.0, 1.0) * 0.30;');
  };
  m.customProgramCacheKey = () => 'kit:' + key;
  return m;
}
// 胸前的字
const TEXTS = {};
function jerseyTexture(color) {
  if (TEXTS[color]) return TEXTS[color];
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = "900 176px 'Noto Sans TC','PingFang TC',sans-serif";
  g.fillStyle = color; g.fillText('港湖', 256, 132);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return (TEXTS[color] = t);
}

// 帽子正面的字
const EMBLEMS = {};
function emblemTexture(color, edge) {
  const key = color + edge; if (EMBLEMS[key]) return EMBLEMS[key];
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = "900 216px 'Arial Black','Noto Sans TC',sans-serif"; g.lineJoin = 'round';
  g.lineWidth = 22; g.strokeStyle = edge; g.strokeText('G', 128, 140);
  g.fillStyle = color; g.fillText('G', 128, 140);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return (EMBLEMS[key] = t);
}
// 表情 = 幾個臉部單元的組合
const FACE_W = {
  calm: { smile: 0.30 },
  focus: { browDown: 0.50, slit: 0.20, compress: 0.40 },
  grit: { browDown: 0.90, slit: 0.50, compress: 0.50, retract: 0.40 },
  shout: { browDown: 0.50, open: 0.35, retract: 0.30 },
  smile: { smile: 0.85, slit: 0.30, browUp: 0.15 },
  closed: { blink: 1, smile: 0.25 },
  ouch: { browIn: 1.0, slit: 0.70, depress: 0.60, retract: 0.30 },
  think: { browUp: 0.60, purse: 0.50 },
};

export class Hero {
  constructor(opts = {}) {
    this.opts = opts;
    const pal = this.pal = typeof opts.colors === 'string' ? { ...PALETTES[opts.colors] } : { ...PALETTES.home, ...(opts.colors || {}) };
    const away = opts.colors === 'away';
    const { meta, geos, tex, rest } = SRC;
    this.rest = rest;
    // 骨架：每根骨頭靜止時的朝向都是單位旋轉，只有位置
    this.root = new THREE.Group(); this.bones = {};
    const list = [], pos = {};
    for (const b of meta.bones) {
      const bone = new THREE.Bone(); bone.name = b.name; pos[b.name] = VA(b.pos);
      if (b.parent) { bone.position.copy(pos[b.name]).sub(pos[b.parent]); this.bones[b.parent].add(bone); } else { bone.position.copy(pos[b.name]); this.root.add(bone); }
      this.bones[b.name] = bone; list.push(bone);
    }
    this.restPos = pos;
    this.root.updateMatrixWorld(true);
    this.skeleton = new THREE.Skeleton(list);
    // 材質
    const col = c => new THREE.Color(c);
    const U = this.U = { uHLa: { value: V() }, uHLb: { value: V() }, uHLc: { value: col('#ffd23f') }, uTint: { value: new THREE.Vector4(1, 1, 1, 0) } };
    const u = (o) => ({ ...U, ...o });
    const hem = 0.016;
    const M = this.mats = {
      skin: kitMaterial(U, { map: tex.skin, roughness: 0.58, color: away ? '#e9e2de' : '#ffffff' }, '', 'skin'),
      shirt: kitMaterial(u({ cA: { value: col(pal.shirt) }, cB: { value: col(pal.sleeve) }, cC: { value: col(pal.trim) }, jt: { value: jerseyTexture(pal.text) } }),
        { color: '#ffffff', roughness: 0.9, normalMap: tex.suitN, normalScale: new THREE.Vector2(0.9, 0.9), aoMap: tex.suitAO, aoMapIntensity: 0.9, side: THREE.DoubleSide }, `
        { vec3 c = cA;
          if (vEdge.x < 0.020 || vEdge.y < ${hem.toFixed(3)}) c = cB;                                      // 領口、袖口的滾邊
          else if (vBN.z > 0.2 && abs(vB.x) < 0.112 && vB.y > CHEST0 && vB.y < CHEST1) {                  // 胸前「港湖」
            vec4 k = texture2D(jt, vec2(0.5 + vB.x / 0.224, (vB.y - CHEST0) / (CHEST1 - CHEST0))); c = mix(c, k.rgb, k.a); }
          diffuseColor.rgb = c; }`.replace(/CHEST0/g, (meta.dim.height * 0.705).toFixed(3)).replace(/CHEST1/g, (meta.dim.height * 0.705 + 0.112).toFixed(3)), 'shirt'),
      shorts: kitMaterial(u({ cA: { value: col(pal.pants) }, cB: { value: col(pal.sleeve) }, cC: { value: col(pal.trim) } }),
        { color: '#ffffff', roughness: 0.88, normalMap: tex.suitN, normalScale: new THREE.Vector2(0.5, 0.5), side: THREE.DoubleSide }, `
        { vec3 c = cA; if (vEdge.x < ${hem.toFixed(3)}) c = cB; diffuseColor.rgb = c; }`, 'shorts'),
      socks: kitMaterial(u({ cA: { value: col(pal.sock) }, cB: { value: col(pal.sleeve) }, cC: { value: col(pal.trim) } }), { color: '#ffffff', roughness: 0.95 }, `
        { vec3 c = cA; if (vKUv.x > 0.80 && vKUv.x < 0.86) c = cC; else if (vKUv.x > 0.70 && vKUv.x < 0.76) c = cB; diffuseColor.rgb = c; }`, 'socks'),
      bands: kitMaterial(u({ cA: { value: col(pal.band) } }), { color: '#ffffff', roughness: 0.95 }, 'diffuseColor.rgb = cA;', 'bands'),
      shoes: kitMaterial(U, { map: tex.shoes, roughness: 0.6, color: away ? '#b9c0c8' : '#ffffff' }, '', 'shoes'),
      eyes: kitMaterial(U, { map: tex.eye, roughness: 0.22, transparent: true, depthWrite: false }, `
        { float sat = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.46, 0.40, 0.36), smoothstep(0.06, 0.22, sat)); }`, 'eyes'),
      brows: kitMaterial(U, { map: tex.brow, roughness: 0.8, transparent: true, depthWrite: false, color: '#1c1512' }, '', 'brows'),
      lashes: kitMaterial(U, { map: tex.lash, roughness: 0.8, transparent: true, depthWrite: false, color: '#0e0b0a' }, '', 'lashes'),
      // 頭髮分兩層：實心的部分先畫（寫深度），邊緣的細髮再用半透明疊上去
      hair: kitMaterial(U, { map: tex.hair, roughness: 0.46, alphaTest: 0.55, side: THREE.DoubleSide }, 'diffuseColor.rgb = diffuseColor.rgb * 1.7 + vec3(0.030, 0.026, 0.024);', 'hair'),
      hairSoft: kitMaterial(U, { map: tex.hair, roughness: 0.46, transparent: true, depthWrite: false, side: THREE.DoubleSide }, 'diffuseColor.rgb = diffuseColor.rgb * 1.7 + vec3(0.030, 0.026, 0.024); if (diffuseColor.a > 0.55) discard;', 'hairSoft'),
      cap: kitMaterial(u({ cA: { value: col(pal.cap) }, cB: { value: col(pal.capDark) }, jt: { value: emblemTexture('#ffffff', away ? '#45566a' : '#262f52') } }),
        { color: '#ffffff', roughness: 0.86, side: THREE.DoubleSide }, `
        { vec3 c = cA; float y = vKUv.y;
          if (y > 3.0) c = cB * 0.82;                                     // 帽舌底面、帽頂扣
          else if (y > 2.0) c = mix(cA, cB, 0.30);                        // 帽舌
          else {
            float sx = abs(fract(vKUv.x * 6.0 + 0.5) - 0.5) / 6.0;         // 六片布的車縫線
            c = mix(c, cB, (1.0 - smoothstep(0.0012, 0.0036, sx)) * 0.75);
            vec2 e = vec2((vKUv.x - 0.5) / 0.115 + 0.5, (y - 0.13) / 0.40);
            if (e.x > 0.0 && e.x < 1.0 && e.y > 0.0 && e.y < 1.0) { vec4 k = texture2D(jt, e); c = mix(c, k.rgb, k.a); }
          }
          diffuseColor.rgb = c; }`, 'cap'),
    };
    M.eyes.polygonOffset = true; M.eyes.polygonOffsetFactor = -1;
    this.meshes = {};
    const withCap = opts.cap !== false;
    const hairGeo = withCap ? 'hairCap' : 'hair';
    const use = [['skin'], ['shirt'], ['shorts'], ['socks'], ['bands'], ['shoes'], ['eyes'], ['brows'], ['lashes'], [hairGeo, 'hair'], [hairGeo, 'hairSoft']].concat(withCap ? [['cap']] : []);
    for (const [gn, mn = gn] of use) {
      const n = mn === 'hairSoft' ? 'hairSoft' : gn;
      const mesh = new THREE.SkinnedMesh(geos[gn], M[mn]);
      mesh.name = n; mesh.frustumCulled = false; mesh.bind(this.skeleton, new THREE.Matrix4());
      const thin = ['eyes', 'brows', 'lashes', 'hairSoft'].includes(n);
      mesh.castShadow = !thin; mesh.receiveShadow = !thin;
      if (n === 'brows' || n === 'lashes') mesh.renderOrder = 2; if (n === 'eyes') mesh.renderOrder = 1; if (n === 'hairSoft') mesh.renderOrder = 3;
      this.root.add(mesh); this.meshes[n] = mesh;
    }
    this.grip = { r: 'ball', l: 'glove' };
    this._w = {};
    // 手套：獨立物件，每格依左手的位置與朝向擺放
    this.glove = makeGlove(pal);
    this.group = new THREE.Group(); this.group.add(this.root, this.glove);
    this.gloveOn = true;
    this.head = { setFace: n => this.setFace(n), tint() {}, setOpacity() {}, group: this.bones.Head };
    // 球在手裡的位置（手掌骨頭的座標）：食指、中指壓在球上，拇指在下面
    this.ballLocal = SRC.ballLocal.clone();
  }

  // S：solveSkeleton 的結果
  update(S) {
    const b = this.bones, w = this._w, R = this.rest;
    const set = (n, q) => { w[n] = q; };
    set('Hips', S.qP.clone().multiply(C));
    set('Spine', S.q1.clone().multiply(C));
    set('Spine1', S.q2.clone().multiply(C));
    set('Spine2', S.qC.clone().multiply(C));
    set('Neck', S.qN.clone().multiply(C));
    set('Head', S.qH.clone().multiply(C));
    const chest = w.Spine2;
    for (const [s, A] of [['Right', S.rArm], ['Left', S.lArm]]) {
      const ra = R[s + 'Arm'], rf = R[s + 'ForeArm'], rh = R[s + 'Hand'];
      set(s + 'Shoulder', A.clavQ.clone().multiply(C));
      set(s + 'Arm', align(ra.d, ra.r, A.h, A.p));
      // 上臂：不帶扭轉 → 25% → 50% → 75% → 100%（投球手外旋可以超過 180°，角度要連續不跳動）
      const st = swingTwist(chest, ra.d, ra.r, A.h, A.p);
      let tw = st.tw;
      if (A.side > 0) { if (tw < -Math.PI * 0.6) tw += 2 * Math.PI; } else if (tw > Math.PI * 0.6) tw -= 2 * Math.PI;
      set(s + 'ArmSwing', st.swing);
      for (const k of [1, 2, 3]) set(s + 'ArmTw' + k, Q().setFromAxisAngle(A.h, tw * k / 4).multiply(st.swing));
      set(s + 'ForeArm', align(rf.d, rf.r, A.f, A.front));
      const roll = align(rf.d, rf.nf, A.f, A.nf);
      set(s + 'ForeArmRoll', roll);
      set(s + 'ForeArmTw1', w[s + 'ForeArm'].clone().slerp(roll, 0.5));
      set(s + 'Hand', align(rh.d, rh.r, A.hd, A.n));
    }
    for (const [s, L] of [['Right', S.rLeg], ['Left', S.lLeg]]) {
      const td = L.knee.clone().sub(L.hip).normalize(), sd = L.ankle.clone().sub(L.knee).normalize();
      const ru = R[s + 'UpLeg'], rl = R[s + 'Leg'], rfo = R[s + 'Foot'];
      set(s + 'UpLeg', align(ru.d, ru.r, td, L.pole));
      const st = swingTwist(w.Hips, ru.d, ru.r, td, L.pole);
      set(s + 'UpLegSwing', st.swing);
      set(s + 'UpLegTw1', Q().setFromAxisAngle(td, st.tw * 0.5).multiply(st.swing));
      set(s + 'Leg', align(rl.d, rl.r, sd, L.pole));
      set(s + 'Foot', align(rfo.d, UP, L.fw, L.up));
      set(s + 'ToeBase', align(rfo.d, UP, L.tw, L.up));
    }
    const PARENT = Hero.PARENT;
    for (const n of Hero.ORDER) {
      const bone = b[n]; if (!bone) continue;
      const p = PARENT[n];
      if (p) bone.quaternion.copy(w[p]).invert().multiply(w[n]); else bone.quaternion.copy(w[n]);
    }
    b.Hips.position.copy(S.hips);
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

  // 手指：ball＝四縫線握球、glove＝手套裡、open＝放鬆張開、fist＝握拳、hold＝抱住大球
  applyFingers() {
    const b = this.bones, R = this.rest;
    for (const [side, sgn, mode] of [['Right', 1, this.grip.r], ['Left', -1, this.grip.l]]) {
      // mode 可以是名稱，或 [起, 訖, 比例]（例如球離手時手指張開）
      const G = Array.isArray(mode) ? mixGrip(GRIPS[mode[0]], GRIPS[mode[1]], mode[2]) : (GRIPS[mode] || GRIPS.open);
      const palm = R[side + 'Hand'].r;
      for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) {
        const a = G[f.toLowerCase()];
        for (let k = 1; k <= 3; k++) {
          const n = side + 'Hand' + f + k, bone = b[n], r = R[n]; if (!bone) continue;
          // 彎曲軸：手指方向 × 掌心方向（往掌心捲）；靜止姿勢手指本來就微彎，所以減掉一點
          const ax = _v.crossVectors(r.d, palm).normalize();
          bone.quaternion.setFromAxisAngle(ax, a[k - 1] - REST_CURL[k - 1]);
          if (k === 1 && a[3]) bone.quaternion.premultiply(Q().setFromAxisAngle(palm, -sgn * a[3]));
        }
      }
      // 拇指：先對掌（往掌心那一面轉過去），再一節一節往小指那一側彎，才會扣在球的下面
      const t = G.thumb, across = _v.copy(this.restPos[side + 'HandPinky1']).sub(this.restPos[side + 'HandIndex1']).normalize().clone();
      const bend = across.multiplyScalar(0.8).addScaledVector(palm, 0.45).normalize();
      for (let k = 1; k <= 3; k++) {
        const n = side + 'HandThumb' + k, bone = b[n], r = R[n]; if (!bone) continue;
        bone.quaternion.setFromAxisAngle(new THREE.Vector3().crossVectors(r.d, bend).normalize(), t[k]);
        if (k === 1) bone.quaternion.premultiply(Q().setFromAxisAngle(new THREE.Vector3().crossVectors(r.d, palm).normalize(), t[0]));
      }
    }
  }

  // 球在投球手裡的位置
  ballPos(out = V()) {
    const h = this.bones.RightHand; h.updateWorldMatrix(true, false);
    return out.copy(this.ballLocal).applyMatrix4(h.matrixWorld);
  }
  // 身體分區發光：{ legR, legL, pelvis, trunk, armR, armL }（0~1）；color 可換
  highlight(map = {}, color) {
    this.U.uHLa.value.set(map.legR || 0, map.legL || 0, map.pelvis || 0);
    this.U.uHLb.value.set(map.trunk || 0, map.armR || 0, map.armL || 0);
    this.U.uHLc.value.set(color || '#ffd23f');
  }
  tint(color, amount) { const c = new THREE.Color(color); this.U.uTint.value.set(c.r, c.g, c.b, amount); }
  // 表情：name（現在）、prev（上一個）、k（0~1 轉換進度）、blink（0~1 眨眼）
  setFace(name, prev, k = 1, blink = 0) {
    this.face = name;
    k = Number.isFinite(k) ? Math.max(0, Math.min(1, k)) : 1; blink = Number.isFinite(blink) ? blink : 0;
    const a = FACE_W[prev] || FACE_W[name] || {}, b = FACE_W[name] || {}, kk = k * k * (3 - 2 * k);
    for (const mn of ['skin', 'brows', 'lashes']) {
      const mesh = this.meshes[mn], names = mesh && mesh.geometry.userData.morphs; if (!names) continue;
      names.forEach((u, i) => {
        let w = (a[u] || 0) * (1 - kk) + (b[u] || 0) * kk;
        if (u === 'blink') w = Math.max(w, blink);
        mesh.morphTargetInfluences[i] = w;
      });
    }
  }
  // 骨頭的世界位置（公尺）
  bonePos(n) { const v = V(); this.bones[n].updateWorldMatrix(true, false); return v.setFromMatrixPosition(this.bones[n].matrixWorld); }
  setOpacity(a) {
    for (const [k, m] of Object.entries(this.mats)) {
      if (['eyes', 'brows', 'lashes', 'hairSoft'].includes(k)) { m.opacity = a; continue; }
      m.transparent = a < 1; m.opacity = a; m.depthWrite = true;
    }
  }
}
Hero.PARENT = {
  Spine: 'Hips', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck',
  RightShoulder: 'Spine2', LeftShoulder: 'Spine2', RightArm: 'RightShoulder', LeftArm: 'LeftShoulder',
  RightArmSwing: 'RightShoulder', LeftArmSwing: 'LeftShoulder',
  RightArmTw1: 'RightShoulder', RightArmTw2: 'RightShoulder', RightArmTw3: 'RightShoulder', LeftArmTw1: 'LeftShoulder', LeftArmTw2: 'LeftShoulder', LeftArmTw3: 'LeftShoulder',
  RightForeArm: 'RightArm', LeftForeArm: 'LeftArm', RightForeArmRoll: 'RightForeArm', LeftForeArmRoll: 'LeftForeArm',
  RightForeArmTw1: 'RightForeArm', LeftForeArmTw1: 'LeftForeArm',
  RightHand: 'RightForeArm', LeftHand: 'LeftForeArm',
  RightUpLeg: 'Hips', LeftUpLeg: 'Hips', RightUpLegSwing: 'Hips', LeftUpLegSwing: 'Hips', RightUpLegTw1: 'Hips', LeftUpLegTw1: 'Hips',
  RightLeg: 'RightUpLeg', LeftLeg: 'LeftUpLeg',
  RightFoot: 'RightLeg', LeftFoot: 'LeftLeg', RightToeBase: 'RightFoot', LeftToeBase: 'LeftFoot',
};
Hero.ORDER = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'RightShoulder', 'LeftShoulder', 'RightArm', 'LeftArm', 'RightArmSwing', 'LeftArmSwing',
  'RightArmTw1', 'RightArmTw2', 'RightArmTw3', 'LeftArmTw1', 'LeftArmTw2', 'LeftArmTw3',
  'RightForeArm', 'LeftForeArm', 'RightForeArmRoll', 'LeftForeArmRoll', 'RightForeArmTw1', 'LeftForeArmTw1', 'RightHand', 'LeftHand',
  'RightUpLeg', 'LeftUpLeg', 'RightUpLegSwing', 'LeftUpLegSwing', 'RightUpLegTw1', 'LeftUpLegTw1', 'RightLeg', 'LeftLeg', 'RightFoot', 'LeftFoot', 'RightToeBase', 'LeftToeBase'];

// 靜止姿勢時手指本來的彎曲（每一節），彎曲角度是從「伸直」算起
const REST_CURL = [0.10, 0.18, 0.12];
function mixGrip(a, b, k) {
  const mx = (x, y) => x.map((v, i) => Array.isArray(v) ? mx(v, y[i]) : v + ((y[i] ?? 0) - v) * k);
  const pad = x => [x[0], x[1], x[2], x[3] || 0];
  return { index: mx(pad(a.index), pad(b.index)), middle: mx(pad(a.middle), pad(b.middle)), ring: mx(pad(a.ring), pad(b.ring)), pinky: mx(pad(a.pinky), pad(b.pinky)), thumb: mx(a.thumb, b.thumb) };
}
// 手指彎曲角度（弧度）：[掌指關節, 近端指間, 遠端指間, 張開]；拇指 [對掌, 第一節, 第二節, 第三節]
export const GRIPS = {
  open: { index: [0.12, 0.18, 0.1], middle: [0.15, 0.2, 0.12], ring: [0.2, 0.25, 0.15], pinky: [0.25, 0.28, 0.18], thumb: [0.0, 0.05, 0.1, 0.1] },
  ball: { index: [0.42, 0.70, 0.50, 0.10], middle: [0.44, 0.72, 0.50, -0.06], ring: [1.10, 1.45, 0.9, -0.10], pinky: [1.2, 1.5, 0.95, -0.16], thumb: [1.05, 0.30, 0.25, 0.35] },
  fist: { index: [1.3, 1.6, 1.0], middle: [1.35, 1.6, 1.0], ring: [1.4, 1.6, 1.0], pinky: [1.4, 1.6, 1.0], thumb: [0.7, 0.5, 0.6, 0.5] },
  hold: { index: [0.35, 0.35, 0.2, 0.12], middle: [0.35, 0.38, 0.2], ring: [0.38, 0.4, 0.2, -0.1], pinky: [0.4, 0.42, 0.22, -0.2], thumb: [0.2, 0.1, 0.15, 0.1] },
  glove: { index: [0.3, 0.4, 0.25], middle: [0.3, 0.4, 0.25], ring: [0.32, 0.42, 0.25], pinky: [0.35, 0.45, 0.25], thumb: [0.3, 0.1, 0.2, 0.1] },
};
