// 主角投手：寫實人物（MakeHuman 基礎人體，CC0；由 tools/build_human.py 產生）＋棒球衣、棒球長褲、皮帶、長襪、釘鞋、球帽；捕手護具與打擊頭盔
// 解算好的骨架（rig.js）→ 每根骨頭的世界朝向 → 蒙皮網格
import * as THREE from 'three';
import { toonMat, PALETTES } from './toon.js';
import { loadGloves, makeGloveMesh, gloveFingers } from './glove.js';
import { loadCloth, Cloth } from './cloth.js';
import { clothFrag, clothUniforms, setWrinkles, occFrag, occUniforms } from './shade.js';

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
    load('shoeM', 'shoe_mask.jpg', false), load('shoeN', 'shoe_normal.jpg', false), load('shoeO', 'shoe_orm.jpg', false)]);
  const rest = {}; for (const [k, r] of Object.entries(meta.rest)) rest[k] = { d: VA(r.d), r: VA(r.r), nf: r.nf ? VA(r.nf) : null, len: r.len };
  const pos = {}; for (const b of meta.bones) pos[b.name] = VA(b.pos);
  SRC = { meta, geos, tex, rest, pos };
  fitBallGrip(SRC);
  await Promise.all([loadCloth(base.replace(/human\/$/, '')), loadGloves(base.replace(/human\/$/, 'glove/'))]);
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
  const chain0 = (names, axes, pre, dist) => {
    const offs = names.map((n, k) => (k < names.length - 1 ? pos[names[k + 1]] : VA(meta.tails[n])).clone().sub(pos[n]));
    return ang => {
      const q = pre ? pre.clone() : Q(), p = pos[names[0]].clone(), d = [];
      for (let k = 0; k < names.length; k++) { q.multiply(Q().setFromAxisAngle(axes[k], ang[k])); const e = p.clone().add(offs[k].clone().applyQuaternion(q)); d.push(dist(p, e)); p.copy(e); }
      return { d, tip: p };
    };
  };
  const chain = (n, a, p) => chain0(n, a, p, dist);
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
  fitBatGrip(SRC, chain0, search);
}
// 握棒：手指一節一節繞著握把（圓柱）捲起來，拇指從另一邊扣住食指、中指。握把的位置跟 rig.js 的 solveBat 一致
function fitBatGrip({ meta, rest, pos }, chain0, search) {
  const palm = rest.RightHand.r.clone(), h2 = rest.RightHand.d.clone(); palm.addScaledVector(h2, -palm.dot(h2)).normalize();
  const c = pos.RightHand.clone().addScaledVector(h2, 0.088).addScaledVector(palm, 0.026), e = h2.clone().cross(palm), ax = e.multiplyScalar(Math.cos(0.38)).addScaledVector(h2, Math.sin(0.38)).normalize(), rB = 0.0135;
  const perp = p => { const q = p.clone().sub(c); return q.addScaledVector(ax, -q.dot(ax)); };
  const dist = (a, b) => { let m = 1e9; for (let i = 0; i <= 6; i++) m = Math.min(m, perp(a.clone().lerp(b, i / 6)).length()); return m; };
  const G = GRIPS.bat;
  for (const [f, half] of [['Index', 0.0078], ['Middle', 0.0080], ['Ring', 0.0076], ['Pinky', 0.0068]]) {
    const names = [1, 2, 3].map(k => 'RightHand' + f + k), axes = names.map(n => new THREE.Vector3().crossVectors(rest[n].d, palm).normalize()), fk = chain0(names, axes, null, dist), rho = rB + half;
    const best = search(ang => { const { d, tip } = fk(ang); let v = 0; for (let k = 0; k < 3; k++) v += (d[k] < rho ? 40 : k ? 1 : 0.2) * 1e4 * (d[k] - rho) ** 2; v += 0.4e4 * Math.max(0, perp(tip).length() - rho - 0.002) ** 2; return v - 0.00006 * (ang[0] + ang[1] + ang[2]); }, [0.2, 0.3, 0.1], [1.75, 1.95, 1.4]);
    G[f.toLowerCase()] = [best.ang[0] + REST_CURL[0], best.ang[1] + REST_CURL[1], best.ang[2] + REST_CURL[2], 0];
  }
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

// ── 材質：共用「分區發光、整體染色、膠囊遮蔽（身體各部位互相擋光）」，各部位再加自己的顏色與花樣 ──
// o.bump：GLSL，算出高度 h（公尺）；用螢幕微分轉成法線，做出皺褶、車縫線、皮革紋
// o.skin：皮膚的柔光（光會透進皮膚，明暗交界偏紅）
// 手臂的座標：at＝沿著前臂（0 手肘、1 手腕），ap1/an1＝手背方向，ap2/an2＝拇指方向
const ARM_FRAME = `float aR = step(vB.x, 0.0); vec3 aE = mix(elL, elR, aR), aW = mix(wrL, wrR, aR); vec3 aX = aW - aE; float aL = length(aX); aX /= aL; vec3 aP = vB - aE; float at = dot(aP, aX) / aL; aP -= aX * at * aL;
  vec3 a1 = normalize(vec3(0.0, 1.0, 0.0) - aX * aX.y); vec3 a2 = cross(aX, a1); a2 *= sign(a2.z); float ap1 = dot(aP, a1), ap2 = dot(aP, a2), an1 = dot(vBN, a1), an2 = dot(vBN, a2); float armW = aR > 0.5 ? vArm.y : vArm.z;`;
const ARM_GLSL = `
  float gs(float x, float s) { return exp(-x * x / (s * s)); }
  float bnd(float t, float a, float b, float f) { return smoothstep(a - f, a + f, t) * (1.0 - smoothstep(b - f, b + f, t)); }
  // 淺層靜脈：手背側兩條、掌側一條，走勢彎彎的
  float veins(float t, float p2, float n1) {
    float d = smoothstep(0.15, 0.55, n1), v = smoothstep(-0.10, -0.50, n1);
    float a = gs(p2 - (0.013 + 0.006 * sin(t * 7.0) + 0.0025 * sin(t * 19.0 + 1.0)), 0.0017) * bnd(t, 0.18, 1.12, 0.10);
    float b = gs(p2 - (-0.012 + 0.005 * sin(t * 6.0 + 2.0) + 0.0025 * sin(t * 17.0)), 0.0016) * bnd(t, 0.45, 1.16, 0.10);
    float c = gs(p2 - (mix(0.013, -0.012, clamp((t - 0.62) / 0.26, 0.0, 1.0)) + 0.002 * sin(t * 25.0)), 0.0015) * bnd(t, 0.63, 0.87, 0.03);
    float e = gs(p2 - (0.004 + 0.012 * (0.5 - t) + 0.004 * sin(t * 9.0 + 0.6)), 0.0018) * bnd(t, -0.10, 0.62, 0.08);
    return max(max(a, b), c * 0.8) * d + e * v; }
  float armRelief(float t, float p1, float p2, float n1, float n2, float L) {
    float dors = smoothstep(0.10, 0.55, n1), palm = smoothstep(-0.30, -0.75, n1), h = 0.0;
    h += 0.00055 * veins(t, p2, n1);
    h += palm * bnd(t, 0.74, 1.0, 0.06) * (0.0011 * gs(p2 - 0.0015, 0.0024) + 0.0009 * gs(p2 - 0.0105, 0.0026));                    // 手腕掌側的兩條肌腱
    h -= 0.0010 * bnd(t, 0.02, 0.86, 0.10) * smoothstep(0.1, 0.6, -n2) * gs(n1 - 0.15, 0.22);                                      // 尺骨邊緣的溝
    h -= 0.0012 * bnd(t, 0.02, 0.60, 0.12) * dors * gs(p2 - mix(0.024, 0.008, clamp(t / 0.6, 0.0, 1.0)), 0.0060);                    // 肱橈肌與伸肌之間
    h -= 0.0009 * bnd(t, 0.05, 0.55, 0.12) * palm * gs(p2 - mix(0.012, 0.004, clamp(t / 0.55, 0.0, 1.0)), 0.0060);                   // 屈肌與肱橈肌之間
    float k = clamp((t - 1.02) / 0.30, 0.0, 1.0);                                                                                   // 手背：四條伸指肌腱往指節散開
    float f = 0.0; for (int i = 0; i < 4; i++) { float q = 1.5 - float(i); f = max(f, gs(p2 - (0.002 + q * mix(0.0035, 0.0195, k)), 0.0022)); }
    h += 0.00085 * f * dors * bnd(t, 1.08, 1.32, 0.05);
    h += 0.00022 * sin(t * L * 1500.0 + 3.0 * sin(p2 * 160.0)) * dors * bnd(t, -0.03, 0.035, 0.02);                                // 手肘的皺皮
    return h; }
  vec3 armTint(float t, float p1, float p2, float n1, float n2, float L) {
    float dors = smoothstep(0.10, 0.55, n1); vec3 c = vec3(1.0);
    c = mix(c, vec3(0.93, 0.975, 1.0), 0.75 * veins(t, p2, n1));
    c = mix(c, vec3(1.03, 0.90, 0.86), 0.60 * dors * bnd(t, -0.05, 0.05, 0.05));
    c = mix(c, vec3(1.03, 0.91, 0.88), 0.55 * dors * bnd(t, 1.29, 1.40, 0.03));
    c = mix(c, vec3(1.04, 0.93, 0.90), 0.50 * smoothstep(-0.30, -0.75, n1) * smoothstep(1.02, 1.12, t));
    return c; }
`;
function kitMaterial(U, params, frag = '', key = '', o = {}) {
  const m = new (o.physical ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ metalness: 0, ...params });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, occUniforms);
    sh.vertexShader = (o.cloth ? 'attribute vec3 bp; attribute vec3 bn;' : '') + 'attribute vec3 rgA; attribute vec3 rgB; attribute vec3 edge; uniform vec3 uHLa; uniform vec3 uHLb; varying float vHL; varying vec3 vB; varying vec3 vBN; varying vec3 vEdge; varying vec2 vKUv; varying vec3 vArm; varying vec3 vWP;\n'
      + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vB = ' + (o.cloth ? 'bp' : 'position') + '; vBN = ' + (o.cloth ? 'bn' : 'normal') + '; vEdge = edge; vKUv = uv; vArm = rgB; vHL = dot(rgA, uHLa) + dot(rgB, uHLb);')
        .replace('#include <project_vertex>', '#include <project_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `uniform vec3 uHLc; uniform vec2 uHLn; uniform vec4 uTint; uniform vec3 cA; uniform vec3 cB; uniform vec3 cC; uniform sampler2D jt; varying float vHL; varying vec3 vB; varying vec3 vBN; varying vec3 vEdge; varying vec2 vKUv; varying vec3 vArm; varying vec3 vWP;
      float gRough = -1.0; float gAO = 1.0;\n` + clothFrag + occFrag + (o.pre || '')
      + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n ${frag}
        diffuseColor.rgb = mix(diffuseColor.rgb, uTint.rgb, uTint.a);
        float hlK = clamp(vHL, 0.0, 1.0) * (1.0 - smoothstep(uHLn.x, uHLn.y, vB.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uHLc * 1.08 + uHLc * 0.045, hlK * 0.62);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n if (gRough >= 0.0) roughnessFactor = gRough;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n ${o.bump ? `{ float h = 0.0; ${o.bump} normal = bumpN(normal, h, -vViewPosition, faceDirection); }` : ''}`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { float fr = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0); totalEmissiveRadiance += uHLc * hlK * (0.05 + 1.15 * pow(fr, 2.6)); }')
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
          { vec3 wn = inverseTransformDirection(normal, viewMatrix); float oc = capsuleOcc(vWP, wn) * gAO; reflectedLight.indirectDiffuse *= oc; reflectedLight.indirectSpecular *= oc; reflectedLight.directDiffuse *= mix(1.0, oc, 0.30); ${o.late || ''} ${o.skin ? 'reflectedLight.indirectDiffuse *= vec3(1.42, 1.14, 0.96); reflectedLight.indirectSpecular *= 0.50; { float uj = smoothstep(1.500, 1.515, vB.y) * (1.0 - smoothstep(1.562, 1.580, vB.y)) * smoothstep(0.015, 0.040, vB.z) * smoothstep(0.15, -0.20, vBN.y) * (1.0 - smoothstep(0.085, 0.10, abs(vB.x))); reflectedLight.directDiffuse *= 1.0 - 0.92 * uj; reflectedLight.directSpecular *= 1.0 - uj; reflectedLight.indirectSpecular *= (1.0 - uj) * smoothstep(-0.02, 0.14, dot(normalize(geometryNormal), normalize(vViewPosition))); reflectedLight.directSpecular *= smoothstep(-0.02, 0.10, dot(normalize(geometryNormal), normalize(vViewPosition))); }' : ''} }`);      // 皮膚：陰影裡也要有血色，不要灰灰的
    if (o.skin) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(
      'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
      `{ float nl0 = dot(geometryNormal, directLight.direction); vec3 w = vec3(0.22, 0.13, 0.10); vec3 wr = clamp((nl0 + w) / ((1.0 + w) * (1.0 + w)), 0.0, 1.0); reflectedLight.directDiffuse += mix(irradiance, wr * directLight.color, 0.75) * BRDF_Lambert( material.diffuseColor ); }`));
  };
  m.customProgramCacheKey = () => 'kit:' + key;
  return m;
}
// 球衣號碼（胸前小、背後大，畫在同一張圖：左半胸前、右半背後）
const TEXTS = {};
function numberTexture(num, color, edge) {
  const key = num + color + edge; if (TEXTS[key]) return TEXTS[key];
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.font = "700 500px 'Barlow Condensed',sans-serif";
  for (const x of [256, 768]) { g.lineWidth = 34; g.strokeStyle = edge; g.strokeText(num, x, 274); g.fillStyle = color; g.fillText(num, x, 274); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return (TEXTS[key] = t);
}
// 帽子正面的刺繡：一顆棒球（白底、紅縫線）
const EMBLEMS = {};
function emblemTexture(edge) {
  if (EMBLEMS[edge]) return EMBLEMS[edge];
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = edge; g.beginPath(); g.arc(128, 128, 104, 0, 6.3); g.fill();
  g.fillStyle = '#f5f2ea'; g.beginPath(); g.arc(128, 128, 90, 0, 6.3); g.fill();
  g.strokeStyle = '#c23a30'; g.lineWidth = 7; g.save(); g.beginPath(); g.arc(128, 128, 88, 0, 6.3); g.clip();
  for (const s of [-1, 1]) { g.beginPath(); g.arc(128 + s * 128, 128, 88, 0, 6.3); g.stroke(); for (let k = -5; k <= 5; k++) { const a = k * 0.17 + (s > 0 ? Math.PI : 0), x = 128 + s * 128 + Math.cos(a) * 88, y = 128 + Math.sin(a) * 88; g.beginPath(); g.moveTo(x - Math.cos(a) * 12, y - Math.sin(a) * 12 - 5); g.lineTo(x + Math.cos(a) * 12, y + Math.sin(a) * 12 + 5); g.stroke(); } }
  g.restore();
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return (EMBLEMS[edge] = t);
}
// 表情 = 幾個臉部單元的組合
const FACE_W = {
  calm: { smile: 0.30 },
  focus: { browDown: 0.50, slit: 0.20, compress: 0.12 },
  grit: { browDown: 0.90, slit: 0.50, compress: 0.22, retract: 0.45 },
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
    const U = this.U = { uHLa: { value: V() }, uHLb: { value: V() }, uHLc: { value: col('#ffd23f') }, uHLn: { value: new THREE.Vector2(pos.Neck.y, (pos.Neck.y + pos.Head.y) / 2) }, uTint: { value: new THREE.Vector4(1, 1, 1, 0) }, ...clothUniforms() };
    const u = (o) => ({ ...U, ...o });
    const H = meta.dim.height, e3 = v => new THREE.Vector3(...v);
    const num = opts.number || '18', gear = this.gear = { cap: opts.cap !== false, ...(opts.gear || {}) };
    if (gear.helmet || gear.catcher) gear.cap = false;
    // 緊身袖套與打擊手套：直接畫在皮膚上（依前臂的位置），sleeve = { r: 顏色, l: 顏色 }
    const none = new THREE.Vector4(0, 0, 0, 0), c4 = c => { if (!c) return none; const k = col(c); return new THREE.Vector4(k.r, k.g, k.b, 1); };
    const sl = opts.sleeve || {}, bg = opts.battingGloves;
    const su = { sR: { value: c4(sl.r) }, sL: { value: c4(sl.l) }, bG: { value: c4(bg) }, wrR: { value: pos.RightHand }, wrL: { value: pos.LeftHand }, elR: { value: pos.RightForeArm }, elL: { value: pos.LeftForeArm } };
    const M = this.mats = {
      skin: kitMaterial(u(su), { map: tex.skin, roughness: 0.52, color: away ? '#ece4df' : '#ffffff', ior: 1.42 }, `
        { float ax = abs(vB.x), n = texNoise(vB * vec3(1500.0, 420.0, 1500.0)), st = smoothstep(1.574, 1.612, vB.y) * (1.0 - smoothstep(0.026, 0.044, vB.z));      // 髮際線：後頸與鬢角慢慢變短的短髮，不會像貼上去的
          st = max(st, smoothstep(1.636, 1.668, vB.y) * smoothstep(0.066, 0.072, vB.z) * (1.0 - smoothstep(0.080, 0.096, vB.z)) * smoothstep(0.070, 0.076, ax));
          st *= 1.0 - smoothstep(0.10, 0.11, ax); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.040, 0.034, 0.030), clamp(st * 1.25 - 0.45 * n * (1.0 - st), 0.0, 0.88)); }
        { float R = step(vB.x, 0.0); vec3 E = mix(elL, elR, R), Wr = mix(wrL, wrR, R); vec3 ax = Wr - E; float t = dot(vB - E, ax) / dot(ax, ax); float arm = R > 0.5 ? vArm.y : vArm.z; vec4 sc = mix(sL, sR, R);
          float inS = sc.a * step(0.5, arm) * step(t, 0.93);
          if (inS > 0.5) { diffuseColor.rgb = sc.rgb * (0.94 + 0.06 * sin(t * 900.0)); gRough = 0.78; if (t > 0.905) diffuseColor.rgb *= 0.8; }
          if (bG.a > 0.5 && arm > 0.5 && t > 0.90) { vec3 nv = vec3(0.030, 0.045, 0.095); float palm = smoothstep(-0.10, -0.35, vBN.y); float kn = band(t, 1.24, 1.36) * (1.0 - palm); vec3 gc = mix(bG.rgb, vec3(0.50, 0.50, 0.50), palm); gc = mix(gc, nv, kn); gc = mix(nv, gc, clamp((t - 1.015) / max(fwidth(t), 1e-5) + 0.5, 0.0, 1.0)); diffuseColor.rgb = gc * (0.94 + 0.10 * texNoise(vB * 420.0)); gRough = t < 1.015 ? 0.85 : 0.58; }
          else if (inS < 0.5) { ${ARM_FRAME} diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * armTint(at, ap1, ap2, an1, an2, aL), armW); } }`, 'skin', { skin: true, pre: ARM_GLSL + 'uniform vec4 sR; uniform vec4 sL; uniform vec4 bG; uniform vec3 wrR; uniform vec3 wrL; uniform vec3 elR; uniform vec3 elL;\n',
        bump: `h = (texNoise(vB * 900.0) - 0.5) * 0.00010 + (texNoise(vB * 260.0) - 0.5) * 0.00016;
          { ${ARM_FRAME} if (armW > 0.02) { h += armW * armRelief(at, ap1, ap2, an1, an2, aL); } }
          { float sq = (length(dFdx(vB)) + length(dFdy(vB))) / max(length(dFdx(vViewPosition)) + length(dFdy(vViewPosition)), 1e-7); h *= clamp(2.2 - sq, 0.0, 1.0); }      // 皮膚被擠在一起的地方（脖子轉、關節彎），紋路不能跟著擠成一團
         ` }),
      // 球衣：前襟、鈕釦、滾邊、胸前與背後的號碼
      shirt: kitMaterial(u({ cA: { value: col(pal.shirt) }, cB: { value: col(pal.trim) }, cC: { value: col(pal.trim2) }, jt: { value: numberTexture(num, pal.text, pal.trim2) } }),
        { color: '#ffffff', roughness: 0.82, side: THREE.DoubleSide }, `
        { vec3 c = cA; float ax = abs(vB.x), fr = step(0.0, vBN.z);
          c = mix(c, cB, band(vEdge.y, 0.012, 0.022)); c = mix(c, cC, band(vEdge.y, 0.026, 0.031));       // 袖口兩條邊
          c = mix(c, cB, inside(vEdge.x - 0.017));                                                     // 領口
          if (fr > 0.5) c = mix(c, cB, band(ax, 0.0165, 0.0205));                                           // 前襟兩側的細邊
          float by = mod(vB.y - 1.050, 0.082) - 0.041; float bd = length(vec2(vB.x, by));
          if (fr > 0.5 && vEdge.x > 0.03) { float bk = inside(bd - 0.0062); c = mix(c, mix(vec3(0.93, 0.92, 0.88), vec3(0.55), inside(length(abs(vec2(vB.x, by)) - vec2(0.0014)) - 0.0008)), bk); if (bk > 0.5) gRough = 0.35; }
          vec4 k = vec4(0.0);
          if (vBN.z > 0.15 && vB.x > 0.020 && vB.x < 0.120 && vB.y > 1.165 && vB.y < 1.265) k = texture2D(jt, vec2((vB.x - 0.020) / 0.100 * 0.5, (vB.y - 1.165) / 0.100));
          if (vBN.z < -0.1 && ax < 0.140 && vB.y > 1.110 && vB.y < 1.375) k = texture2D(jt, vec2(0.5 + (0.5 - vB.x / 0.280) * 0.5, (vB.y - 1.110) / 0.265));
          c = mix(c, k.rgb, k.a); if (k.a > 0.5) gRough = 0.6;
          diffuseColor.rgb = c * (0.975 + 0.035 * texNoise(vB * 34.0)); }`, 'shirt',
        { cloth: true, bump: `h = knit(vB.xy * 2400.0) * 0.00006;
            if (vBN.z > 0.0) { h += 0.0009 * smoothstep(0.0195, 0.0170, abs(vB.x)); float by = mod(vB.y - 1.050, 0.082) - 0.041; h += 0.0011 * smoothstep(0.0066, 0.0054, length(vec2(vB.x, by))); }
            h -= 0.0006 * (1.0 - smoothstep(0.0, 0.0012, abs(vEdge.y - 0.010)));` }),
      // 棒球褲：外側滾邊、皺褶集中在膝蓋與胯下
      shorts: kitMaterial(u({ cA: { value: col(pal.pants) }, cB: { value: col(pal.trim) }, cC: { value: col(pal.trim2) } }),
        { color: '#ffffff', roughness: 0.84, side: THREE.DoubleSide }, `
        { vec3 c = cA; vec3 q = legFrame(vB); float s = abs(q.z);
          float zs = abs(vB.z + 0.004 + (0.972 - min(vB.y, 0.972)) * 0.028); c = mix(c, cB, inside(zs - 0.0065) * step(0.0, vB.y < 0.93 ? q.x : abs(vB.x) - 0.06));
          diffuseColor.rgb = c * (0.975 + 0.035 * texNoise(vB * 34.0)); }`, 'pants', { cloth: true, bump: 'h = knit(vB.xy * 2400.0) * 0.00006;' }),
      belt: kitMaterial(u({ cA: { value: col(pal.belt) }, cB: { value: col(pal.pants) } }), { color: '#ffffff', roughness: 0.38 }, `
        { float a = vKUv.x; vec3 c = cA; float w = 0.95;                                                 // w：腰圍（公尺）
          float bx = min(a, 1.0 - a) * w; gRough = 0.36;
          for (int i = 0; i < 6; i++) { float q = (float(i) + 0.75) / 7.0 ; if (abs(a - q) * w < 0.0055) { c = cB; gRough = 0.85; } }     // 褲耳
          if (bx < 0.024) { bool fr2 = bx > 0.0185 || vKUv.y < 0.12 || vKUv.y > 0.88 || bx < 0.002; c = fr2 ? vec3(0.62, 0.62, 0.64) : cA; gRough = fr2 ? 0.25 : 0.4; }
          diffuseColor.rgb = c; }`, 'belt', { bump: 'h = 0.0012 * smoothstep(0.0, 0.10, vKUv.y) * smoothstep(1.0, 0.90, vKUv.y) + (texNoise(vB * 260.0) - 0.5) * 0.00010; for (int i = 0; i < 6; i++) { float q = (float(i) + 0.75) / 7.0; h += 0.0016 * smoothstep(0.0062, 0.0050, abs(vKUv.x - q) * 0.95); }' }),
      socks: kitMaterial(u({ cA: { value: col(pal.sock) }, cB: { value: col(pal.trim2) }, cC: { value: col(pal.trim) } }), { color: '#ffffff', roughness: 0.95 }, `
        { diffuseColor.rgb = cA; }`, 'socks', { bump: 'h = knit(vec2(atan(vB.z, abs(vB.x) - 0.11) * 40.0, vB.y * 700.0)) * 0.0003;' }),
      // 釘鞋：真實球鞋模型，鞋面、飾條、中底分別上色（遮罩：r 布紋明暗、g 飾條、b 中底）
      shoes: kitMaterial(u({ cA: { value: col(pal.shoe) }, cB: { value: col(pal.sole) }, cC: { value: col(pal.trim2) }, sO: { value: tex.shoeO } }), { map: tex.shoeM, normalMap: tex.shoeN, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.6, color: '#ffffff', side: THREE.DoubleSide }, `
        { vec3 k = diffuseColor.rgb, om = texture2D(sO, vMapUv).rgb; vec3 c = cA * (0.35 + 1.5 * k.r); c = mix(c, cC * (0.75 + 0.5 * k.r), k.g); c = mix(c, cB * min(1.05, 2.0 * k.r), k.b);
          gAO = om.r; diffuseColor.rgb = c * mix(0.55, 1.0, om.r); gRough = mix(0.62, 0.50, k.b); }`, 'shoes', { pre: 'uniform sampler2D sO;\n' }),
      studs: kitMaterial(U, { color: '#b9bcc2', roughness: 0.35, metalness: 0.6 }, '', 'studs'),
      eyes: kitMaterial(U, { map: tex.eye, roughness: 0.16, transparent: true, depthWrite: false }, `
        { float mx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), mn = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)), sat = mx - mn;
          float l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); vec3 white = vec3(l) * vec3(0.90, 0.885, 0.87);
          diffuseColor.rgb = mix(white, diffuseColor.rgb * vec3(0.30, 0.25, 0.22), smoothstep(0.10, 0.26, sat) * step(l, 0.42)); }`, 'eyes'),
      brows: kitMaterial(U, { map: tex.brow, roughness: 0.8, transparent: true, depthWrite: false, color: '#1c1512' }, 'diffuseColor.a = clamp(pow(diffuseColor.a, 0.62) * 1.05, 0.0, 1.0);', 'brows'),
      lashes: kitMaterial(U, { map: tex.lash, roughness: 0.8, transparent: true, depthWrite: false, color: '#0e0b0a' }, 'diffuseColor.a *= 0.42;', 'lashes'),
      // 頭髮分兩層：實心的部分先畫（寫深度），邊緣的細髮再用半透明疊上去
      hair: kitMaterial(U, { map: tex.hair, roughness: 0.46, alphaTest: 0.55, side: THREE.DoubleSide }, 'diffuseColor.rgb = diffuseColor.rgb * 1.7 + vec3(0.030, 0.026, 0.024);', 'hair'),
      hairSoft: kitMaterial(U, { map: tex.hair, roughness: 0.46, transparent: true, depthWrite: false, side: THREE.DoubleSide }, 'diffuseColor.rgb = diffuseColor.rgb * 1.7 + vec3(0.030, 0.026, 0.024); if (diffuseColor.a > 0.55) discard;', 'hairSoft'),
      cap: kitMaterial(u({ cA: { value: col(pal.cap) }, cB: { value: col(pal.capDark) }, jt: { value: emblemTexture(pal.capDark) } }),
        { color: '#ffffff', roughness: 0.86, side: THREE.DoubleSide }, `
        { vec3 c = cA; float y = vKUv.y;
          if (y > 2.0 && y < 4.0 && !gl_FrontFacing) discard;              // 帽舌上下兩層只畫朝外的那面，邊緣很薄的地方才不會互相閃爍
          if (y > 3.0) c = cB * 0.82;                                     // 帽舌底面、帽頂扣
          else if (y > 2.0) { c = mix(cA, cB, 0.15); }                    // 帽舌
          else {
            float sx = abs(fract(vKUv.x * 6.0 + 0.5) - 0.5) / 6.0;         // 六片布的車縫線
            c = mix(c, cB, (1.0 - smoothstep(0.0012, 0.0036, sx)) * 0.75);
            vec2 eh = vec2(abs(fract(vKUv.x * 6.0) - 0.5) / 6.0 * 0.62, (y - 0.62) * 0.16); if (length(eh) < 0.0030) c *= 0.35;           // 透氣孔
            vec2 e = vec2((vKUv.x - 0.5) / 0.075 + 0.5, (y - 0.20) / 0.27);
            if (e.x > 0.0 && e.x < 1.0 && e.y > 0.0 && e.y < 1.0) { vec4 k = texture2D(jt, e); c = mix(c, k.rgb, k.a); }
          }
          diffuseColor.rgb = c; }`, 'cap', { late: 'if (vKUv.y > 3.0 && vKUv.y < 4.0) { reflectedLight.directDiffuse *= 0.0; reflectedLight.directSpecular *= 0.0; }', bump: `if (vKUv.y > 2.0 && vKUv.y < 3.0) { float qq = (vKUv.y - 2.0) * 7.0, w = fwidth(qq); h = -0.00035 * (1.0 - smoothstep(0.0, 0.16 + 1.5 * w, abs(fract(qq) - 0.5))) * (1.0 - smoothstep(0.05, 0.16, w)); }
            else if (vKUv.y <= 1.01) { float sx = abs(fract(vKUv.x * 6.0 + 0.5) - 0.5) / 6.0; h = -0.0008 * (1.0 - smoothstep(0.0, 0.004, sx)); vec2 e = vec2((vKUv.x - 0.5) / 0.075 + 0.5, (vKUv.y - 0.20) / 0.27) - 0.5; h += 0.0012 * smoothstep(0.42, 0.38, length(e)); }
            h += (texNoise(vB * 1500.0) - 0.5) * 0.00016;` }),
      helmet: kitMaterial(u({ cA: { value: col(pal.cap) }, cB: { value: col(pal.capDark) } }), { color: '#ffffff', roughness: 0.16, side: THREE.DoubleSide, clearcoat: 0.7, clearcoatRoughness: 0.08 }, `
        { vec3 c = cA; if (vKUv.y >= 2.0 && vKUv.y < 3.5) { c = vec3(0.05); gRough = 0.9; }
          if (vKUv.y < 1.01) { vec2 q = vec2(abs(vKUv.x - 0.5) - 0.0, vKUv.y); float v0 = length(vec2((abs(vKUv.x - 0.5) - 0.06) * 3.2, (vKUv.y - 0.72) * 1.0)); if (v0 < 0.035) c = vec3(0.02); }
          diffuseColor.rgb = c; }`, 'helmet', { physical: true }),
      cmask: kitMaterial(u({ cA: { value: col(pal.cap) }, cB: { value: col(pal.trim2) } }), { color: '#ffffff', roughness: 0.18, side: THREE.DoubleSide, clearcoat: 0.6, clearcoatRoughness: 0.1 }, `
        { vec3 c = cA; float y = vKUv.y;
          if (y > 10.5) { c = vec3(0.045, 0.045, 0.05); gRough = 0.75; } else if (y > 9.5) { c = vec3(0.10, 0.10, 0.11); gRough = 0.32; }
          else if (y >= 2.0) { c = vec3(0.05); gRough = 0.9; }
          else { float d = abs(vKUv.x - 0.5); if (abs(d - 0.045 - 0.05 * y) < 0.006 && y > 0.12) c = cB; if (y < 0.03) c *= 0.4; float v0 = length(vec2((abs(d - 0.11)) * 5.0, abs(y - 0.62))); if (v0 < 0.045) c = vec3(0.015); }
          diffuseColor.rgb = c; }`, 'cmask', { physical: true }),
      // 護胸：一格一格的軟墊；護膝：硬殼三片
      chestp: kitMaterial(u({ cA: { value: col(pal.cap) }, cB: { value: col(pal.trim2) } }), { color: '#ffffff', roughness: 0.62, side: THREE.DoubleSide }, `
        { vec3 c = cA; vec3 q = padCell(vKUv); if (vEdge.x < 0.011) c = cA * 0.55; else if (q.z > 0.5) c = mix(cA, cB, 0.0) * 1.35 + 0.012; if (q.y < 0.0022) c *= 0.45; gAO = 0.55 + 0.45 * smoothstep(0.0, 0.012, q.y); diffuseColor.rgb = c; }`, 'chestp',
        { bump: 'vec3 q = padCell(vKUv); h = 0.0085 * sqrt(clamp(q.y / 0.016, 0.0, 1.0)) + (texNoise(vB * 600.0) - 0.5) * 0.0002; h *= smoothstep(0.004, 0.016, vEdge.x);' }),
      shin: kitMaterial(u({ cA: { value: col(pal.cap) }, cB: { value: col(pal.trim2) } }), { color: '#ffffff', roughness: 0.24, side: THREE.DoubleSide, clearcoat: 0.45, clearcoatRoughness: 0.15 }, `
        { vec3 c = cA; float y = vKUv.y * 4.28, x = vKUv.x * 10.0; float seam = min(min(abs(y - 0.52), abs(y + 0.72)), abs(y + 2.05)); if (seam < 0.045) c = vec3(0.02);
          if (vEdge.x < 0.010) { c = vec3(0.06); gRough = 0.85; } if (abs(abs(x) - 0.26) < 0.022 && y < -0.78 && y > -3.6) c = cB; gAO = 0.6 + 0.4 * smoothstep(0.0, 0.10, seam); diffuseColor.rgb = c; }`, 'shin',
        { physical: true, bump: 'float y = vKUv.y * 4.28, x = vKUv.x * 10.0; float seam = min(min(abs(y - 0.52), abs(y + 0.72)), abs(y + 2.05)); h = 0.0050 * smoothstep(0.0, 0.10, seam); h += y < -0.72 ? 0.0055 * exp(-pow(x / 0.17, 2.0)) + 0.003 * exp(-pow((abs(x) - 0.52) / 0.10, 2.0)) : 0.004 * exp(-pow(x / 0.30, 2.0)) * exp(-pow((y + 0.05) / 0.35, 2.0));' }),
    };
    M.eyes.polygonOffset = true; M.eyes.polygonOffsetFactor = -1;
    this.meshes = {};
    const covered = gear.cap || gear.helmet || gear.catcher, hairGeo = covered ? 'hairCap' : 'hair';
    const use = [['skin'], ['belt'], ['socks'], ['shoes'], ['studs'], ['eyes'], ['brows'], ['lashes'], [hairGeo, 'hair'], [hairGeo, 'hairSoft']];
    if (gear.cap) use.push(['cap']); if (gear.helmet) use.push(['helmet']);
    if (gear.catcher) use.push(['cmask'], ['chestp'], ['shinL', 'shin'], ['shinR', 'shin']);
    for (const [gn, mn = gn] of use) {
      const n = mn === 'hairSoft' ? 'hairSoft' : gn;
      const mesh = new THREE.SkinnedMesh(geos[gn], M[mn]);
      mesh.name = n; mesh.frustumCulled = false; mesh.bind(this.skeleton, new THREE.Matrix4());
      const thin = ['eyes', 'brows', 'lashes', 'hairSoft'].includes(n);
      mesh.castShadow = !thin; mesh.receiveShadow = !thin;
      if (n === 'brows' || n === 'lashes') mesh.renderOrder = 2; if (n === 'eyes') mesh.renderOrder = 1; if (n === 'hairSoft') mesh.renderOrder = 3;
      this.root.add(mesh); this.meshes[n] = mesh;
    }
    this.cloth = new Cloth(this, { shirt: M.shirt, pants: M.shorts }); this.meshes.shirt = this.cloth.m.shirt.mesh; this.meshes.shorts = this.cloth.m.pants.mesh; if (gear.catcher) { this.cloth.press('shirt', [this.meshes.chestp.geometry]); this.cloth.press('pants', [this.meshes.shinL.geometry, this.meshes.shinR.geometry]); }
    this.grip = { r: 'ball', l: 'glove' };
    this._w = {};
    // 手套：獨立物件，每格依左手的位置與朝向擺放
    this.gloveKind = gear.catcher ? 'mitt' : gear.glove || 'glove'; this.glove = makeGloveMesh(this.gloveKind, { ...pal, ...(opts.leather || {}) });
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
      // 前臂中段：扭轉一半。角度取「這個動作自己的連續範圍」（rollC 是範圍的中心），不會在 180 度的地方突然翻面
      const r0 = rf.nf.clone().applyQuaternion(w[s + 'ForeArm']); r0.addScaledVector(A.f, -r0.dot(A.f)).normalize();
      const rc = (this.rollC ? this.rollC[s === 'Right' ? 'r' : 'l'] || 0 : 0) * Math.PI / 180, rt = Math.atan2(_v.crossVectors(r0, A.nf).dot(A.f), r0.dot(A.nf)); (this.rollRaw = this.rollRaw || {})[s] = rt;
      const rw = rt - 2 * Math.PI * Math.round((rt - rc) / (2 * Math.PI));
      set(s + 'ForeArmTw1', Q().setFromAxisAngle(A.f, rw / 2).multiply(w[s + 'ForeArm']));
      set(s + 'Hand', align(rh.d, rh.r, A.hd, A.n));
    }
    for (const [s, L] of [['Right', S.rLeg], ['Left', S.lLeg]]) {
      const td = L.knee.clone().sub(L.hip).normalize(), sd = L.ankle.clone().sub(L.knee).normalize();
      const ru = R[s + 'UpLeg'], rl = R[s + 'Leg'], rfo = R[s + 'Foot'];
      set(s + 'UpLeg', align(ru.d, ru.r, td, L.pole));
      const st = swingTwist(w.Hips, ru.d, ru.r, td, L.pole);
      set(s + 'UpLegSwing', st.swing);
      let tw = st.tw; if (s === 'Right') { if (tw < -Math.PI * 0.6) tw += 2 * Math.PI; } else if (tw > Math.PI * 0.6) tw -= 2 * Math.PI;      // 髖外旋的角度要連續
      set(s + 'UpLegTw1', Q().setFromAxisAngle(td, tw * 0.5).multiply(st.swing));
      // 小腿：膝蓋是鉸鏈，正面方向由「膝蓋的轉軸」決定；彎到很深時才不會前後翻過來
      const hinge = td.clone().cross(L.pole).normalize();
      set(s + 'Leg', align(rl.d, rl.r, sd, hinge.cross(sd)));
      set(s + 'Foot', align(rfo.d, UP, L.fw, L.up));
      // 腳趾：跟著腳掌的左右軸彎，腳尖朝下踮起時才不會翻過來
      set(s + 'ToeBase', align(rfo.d, UP, L.tw, L.fw.clone().cross(L.up).normalize().cross(L.tw)));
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
    setWrinkles(this.U, S);
    const la = S.lArm, on = this.gloveOn;
    this.glove.visible = on;
    if (on) {
      this.glove.position.copy(la.wrist).addScaledVector(la.hd, 0.078).addScaledVector(la.n, 0.016);
      this.glove.quaternion.setFromRotationMatrix(_m1.makeBasis(la.hd, la.n, la.hd.clone().cross(la.n).normalize()));
    }
  }

  // 衣服：這一格的姿勢都擺好之後再算（key：動作名稱、t：動作時間）
  dress(key, t) { this.cloth.update(key, t); }

  // 手指：ball＝四縫線握球、glove＝手套裡、open＝放鬆張開、fist＝握拳、hold＝抱住大球
  applyFingers() {
    const b = this.bones, R = this.rest;
    for (const [side, sgn, mode] of [['Right', 1, this.grip.r], ['Left', -1, this.grip.l]]) {
      // mode 可以是名稱，或 [起, 訖, 比例]（例如球離手時手指張開）
      const G = Array.isArray(mode) ? mixGrip(GRIPS[mode[0]], GRIPS[mode[1]], mode[2]) : (GRIPS[mode] || GRIPS.open);
      const palm = R[side + 'Hand'].r;
      if (mode === 'glove') {                                     // 手真的伸在手套裡：每一節手指跟著指套彎
        const k = (this.glove.userData.f || 0).toFixed(3); if (!this._gf || this._gf.k !== k) this._gf = { k, q: gloveFingers(this.gloveKind, +k, R, this.restPos, n => VA(SRC.meta.tails[n])) };
        for (const [n, q] of Object.entries(this._gf.q)) if (b[n]) b[n].quaternion.copy(q); continue;
      }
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
  bat: { index: [1.1, 1.5, 0.9], middle: [1.1, 1.5, 0.9], ring: [1.1, 1.5, 0.9], pinky: [1.1, 1.5, 0.9], thumb: [0.95, 0.45, 0.55, 0.55] },
  hold: { index: [0.35, 0.35, 0.2, 0.12], middle: [0.35, 0.38, 0.2], ring: [0.38, 0.4, 0.2, -0.1], pinky: [0.4, 0.42, 0.22, -0.2], thumb: [0.2, 0.1, 0.15, 0.1] },
  glove: { index: [0.3, 0.4, 0.25], middle: [0.3, 0.4, 0.25], ring: [0.32, 0.42, 0.25], pinky: [0.35, 0.45, 0.25], thumb: [0.3, 0.1, 0.2, 0.1] },
};
