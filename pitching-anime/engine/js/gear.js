// 訓練器材：磚牆、水袋、彈力帶柱子、目標框、橫桿、跳繩、按摩球（實物的樣子、比例和材質）
import * as THREE from 'three';
import { softMat } from './toon.js';
import { MOUND } from './terrain.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = seed => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
const shadow = m => { m.castShadow = true; m.receiveShadow = true; return m; };
const metal = (color, rough = 0.42) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.65 });
const tube = (a, b, r, mat, seg = 14) => { const d = b.clone().sub(a), m = shadow(new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), mat)); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return m; };
const ball = (p, r, mat) => { const m = shadow(new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), mat)); m.position.copy(p); return m; };
// 重底座：橡膠圓盤（立在草地或紅土上，不會倒）
const base = (p, r = 0.19) => { const g = new THREE.Group(), rub = softMat({ color: '#20242b' }, { rough: 0.88 }), d = shadow(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.94, r, 0.035, 36), rub)); d.position.set(0, 0.012, 0); const c = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.040, 0.075, 20), metal('#8b939c'))); c.position.set(0, 0.06, 0); g.add(d, c); g.position.copy(p); return g; };

// ───────── 藥球牆：上了漆的空心磚牆，40×20 公分的磚、水泥縫、球印和掉漆的靶 ─────────
function blockCanvas(w, h, seed, target) {
  const px = 300, W = Math.round(w * px), H = Math.round(h * px), mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }, col = mk(), bmp = mk(), g = col.getContext('2d'), b = bmp.getContext('2d'), R = rnd(seed);
  g.fillStyle = '#6f7c80'; g.fillRect(0, 0, W, H); b.fillStyle = '#404040'; b.fillRect(0, 0, W, H);
  const bw = 0.4 * px, bh = 0.2 * px, m = 3.0;
  for (let r = 0; r * bh < H; r++) for (let x = (r % 2 ? -bw / 2 : 0); x < W; x += bw) {
    const y = H - (r + 1) * bh, k = R(), v = 0.93 + 0.12 * k, hue = [148, 164, 166].map(c => Math.round(c * v)); g.fillStyle = `rgb(${hue})`; g.fillRect(x + m, y + m, bw - 2 * m, bh - 2 * m);
    b.fillStyle = `rgb(${[0, 0, 0].map(() => 205 + Math.round(24 * k))})`; b.fillRect(x + m, y + m, bw - 2 * m, bh - 2 * m);
    g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(x + m, y + m, bw - 2 * m, 2); g.fillStyle = 'rgba(20,30,34,.20)'; g.fillRect(x + m, y + bh - m - 2, bw - 2 * m, 2);
  }
  // 粗糙的顆粒、水痕
  for (let i = 0; i < W * H / 26; i++) { const x = R() * W, y = R() * H, s = 0.6 + R() * 1.7, d = R() < 0.5; g.fillStyle = d ? 'rgba(30,40,44,.14)' : 'rgba(255,255,255,.13)'; g.fillRect(x, y, s, s); b.fillStyle = d ? 'rgba(60,60,60,.35)' : 'rgba(255,255,255,.25)'; b.fillRect(x, y, s, s); }
  for (let i = 0; i < 26 * w; i++) { const x = R() * W, y = R() * H * 0.5, l = 60 + R() * 300, q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, 'rgba(52,64,66,.10)'); q.addColorStop(1, 'rgba(52,64,66,0)'); g.fillStyle = q; g.fillRect(x, y, 4 + R() * 16, l); }
  const low = g.createLinearGradient(0, H - 0.55 * px, 0, H); low.addColorStop(0, 'rgba(70,72,48,0)'); low.addColorStop(0.75, 'rgba(66,66,40,.24)'); low.addColorStop(1, 'rgba(38,42,22,.62)'); g.fillStyle = low; g.fillRect(0, H - 0.55 * px, W, 0.55 * px);
  if (target) {
    const cx = W / 2, cy = H - target * px;
    g.save(); g.lineCap = 'butt'; g.strokeStyle = 'rgba(232,112,34,.92)'; for (const [r, w2] of [[0.30, 0.056], [0.12, 0.050]]) { g.lineWidth = w2 * px; g.beginPath(); g.arc(cx, cy, r * px, 0, 7); g.stroke(); }
    // 漆磨掉的地方＋藥球留下的灰黑印子
    for (let i = 0; i < 420; i++) { const a = R() * 6.283, r = (R() < 0.6 ? 0.30 : 0.13) * px + (R() - 0.5) * 16, s = 0.8 + R() * 3; g.fillStyle = 'rgba(146,160,162,.75)'; g.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, s, s); }
    for (let i = 0; i < 17; i++) { const a = R() * 6.283, q = Math.pow(R(), 0.7) * 0.42 * px, x = cx + Math.cos(a) * q, y = cy + Math.sin(a) * q, r = (0.045 + R() * 0.045) * px, z = g.createRadialGradient(x, y, 0, x, y, r); z.addColorStop(0, `rgba(34,38,42,${0.08 + R() * 0.12})`); z.addColorStop(0.7, 'rgba(34,38,42,.07)'); z.addColorStop(1, 'rgba(34,38,42,0)'); g.fillStyle = z; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    g.restore();
  }
  const T = (c, s) => { const t = new THREE.CanvasTexture(c); if (s) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; }; return { map: T(col, true), bumpMap: T(bmp), bumpScale: 2.2 };
}
export function makeWall() {
  const grp = new THREE.Group(), L = 4.4, H = 3.0, D = 0.2, m = o => softMat(o, { rough: 0.92 }), face = m(blockCanvas(L, H, 11, 1.3)), end = m(blockCanvas(D, H, 5)), top = m({ color: '#aab2b0' });
  const wall = shadow(new THREE.Mesh(new THREE.BoxGeometry(D, H, L), [m(blockCanvas(L, H, 23)), face, top, top, end, end])); wall.position.set(D / 2, H / 2, 0);
  const cap = shadow(new THREE.Mesh(new THREE.BoxGeometry(D + 0.09, 0.07, L + 0.09), m({ color: '#b9bfba' }))); cap.position.set(D / 2, H + 0.035, 0);
  const foot = shadow(new THREE.Mesh(new THREE.BoxGeometry(D + 0.14, 0.05, L + 0.14), m({ color: '#8c9188' }))); foot.position.set(D / 2, 0.012, 0);
  grp.add(wall, cap, foot); return grp;
}

// ───────── 水袋：透明厚塑膠管、裡面半管水（水面會自己保持水平、會往一邊衝）、兩端黑色束套與提把 ─────────
export const BAG = { r: 0.088, half: 0.375 };
const SKIN = `varying vec3 vP; varying vec3 vNv; varying vec3 vVv;`;
export function makeWaterBag() {
  const grp = new THREE.Group(), U = { uN: { value: V(0, 1, 0) }, uH: { value: 0 }, uA: { value: 0 }, uPh: { value: 0 } }, { r, half } = BAG;
  const vert = `${SKIN} void main(){ vP = position; vNv = normalize(normalMatrix * normal); vec4 q = modelViewMatrix * vec4(position, 1.0); vVv = normalize(-q.xyz); gl_Position = projectionMatrix * q; }`;
  const wave = `uniform vec3 uN; uniform float uH, uA, uPh; float lvl(vec3 p){ return dot(uN, p) - uH - uA * (sin(26.0 * p.x + uPh) + 0.45 * sin(61.0 * p.x - 1.7 * uPh + 20.0 * p.z)); }`;
  const mk = (geo, frag, order, side = THREE.FrontSide) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: vert, fragmentShader: SKIN + wave + frag, transparent: true, depthWrite: false, side, toneMapped: true })); m.renderOrder = order; return m; };
  const cyl = k => { const g = new THREE.CapsuleGeometry(r * k, half * 2 - 0.02, 10, 40, 40); g.rotateZ(Math.PI / 2); return g; };
  const out = `gl_FragColor = vec4(c, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n`;
  // 管子的後壁 → 水（後半、水面、前半）→ 管子的前壁
  const back = mk(cyl(1), `void main(){ float f = 1.0 - abs(dot(normalize(vNv), normalize(vVv))); vec3 c = vec3(0.70, 0.78, 0.82) * (0.62 + 0.3 * vNv.y); float a = 0.26 + 0.4 * f * f; ${out} }`, 10, THREE.BackSide);
  const deep = `float d = lvl(vP); if (d > 0.0) discard; float f = 1.0 - abs(dot(normalize(vNv), normalize(vVv)));`;
  const wb = mk(cyl(0.94), `void main(){ ${deep} vec3 c = mix(vec3(0.03, 0.20, 0.36), vec3(0.06, 0.34, 0.52), smoothstep(-0.09, 0.0, d)); float a = 0.80; ${out} }`, 11, THREE.BackSide);
  const sg = new THREE.PlaneGeometry(half * 2 + 2 * r, 2.2 * r, 80, 8); sg.rotateX(-Math.PI / 2);
  const surf = new THREE.Mesh(sg, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `${wave} varying vec3 vP; varying float vF; void main(){ vec3 p = position; p.y = (uH + uA * (sin(26.0 * p.x + uPh) + 0.45 * sin(61.0 * p.x - 1.7 * uPh + 20.0 * p.z)) - uN.x * p.x - uN.z * p.z) / max(uN.y, 0.25); vP = p; vec4 q = modelViewMatrix * vec4(p, 1.0); vF = 1.0 - abs(dot(normalize(q.xyz), normalize(normalMatrix * uN))); gl_Position = projectionMatrix * q; }`,
    fragmentShader: `varying vec3 vP; varying float vF; uniform float uA, uPh; void main(){ float ax = max(abs(vP.x) - ${(half - 0.01).toFixed(4)}, 0.0), e = length(vec3(ax, vP.yz)); if (e > ${(r * 0.945).toFixed(4)}) discard; float rim = smoothstep(${(r * 0.80).toFixed(4)}, ${(r * 0.945).toFixed(4)}, e), foam = clamp(uA * 60.0, 0.0, 1.0) * smoothstep(0.2, 1.0, sin(vP.x * 90.0 + uPh * 2.0) * sin(vP.z * 120.0 + vP.x * 33.0)); vec3 c = mix(vec3(0.16, 0.50, 0.68), vec3(0.62, 0.82, 0.90), 0.55 * vF * vF + 0.35 * rim); c = mix(c, vec3(0.95), 0.75 * foam); float a = 0.86; ${out} }` })); surf.renderOrder = 12;
  const wf = mk(cyl(0.94), `void main(){ ${deep} float s = smoothstep(-0.007, -0.001, d); vec3 c = mix(vec3(0.03, 0.24, 0.44), vec3(0.12, 0.46, 0.66), smoothstep(-0.085, -0.005, d)); c = mix(c, vec3(0.70, 0.88, 0.94), 0.65 * s); float a = mix(0.62, 0.86, f * f); ${out} }`, 13);
  // 前壁：正面幾乎透明、邊緣比較白，上緣有一條窗光反射；兩端是黑色束套（不透明）
  const front = mk(cyl(1.0), `void main(){ vec3 n = normalize(vNv), v = normalize(vVv); float f = pow(1.0 - max(dot(n, v), 0.0), 2.2); vec3 h = normalize(v + normalize(vec3(-0.35, 0.85, 0.45))); float sp = pow(max(dot(n, h), 0.0), 120.0), sf = pow(max(dot(n, h), 0.0), 16.0); vec3 c = mix(vec3(0.80, 0.87, 0.90), vec3(1.0), clamp(sp + 0.4 * sf, 0.0, 1.0)); float a = clamp(0.07 + 0.62 * f + 0.95 * sp + 0.20 * sf, 0.0, 0.97);
    float cap = smoothstep(${(half - 0.052).toFixed(3)}, ${(half - 0.048).toFixed(3)}, abs(vP.x)); vec3 dk = vec3(0.022, 0.027, 0.038) * (0.7 + 0.9 * max(n.y, 0.0)) + 0.10 * sf + 0.03 * sin(abs(vP.x) * 900.0) * step(abs(vP.x), ${(half - 0.01).toFixed(3)}) * 0.3; c = mix(c, dk, cap); a = mix(a, 1.0, cap); ${out} }`, 14);
  front.castShadow = true;
  // 織帶提把：繞過束套的扁帶
  const web = softMat({ color: '#1d222c' }, { rough: 0.95 }), pads = [];
  for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([V(s * (half - 0.03), r * 0.98, 0), V(s * (half + 0.06), r * 1.02, 0), V(s * (half + 0.125), 0.045, 0), V(s * (half + 0.125), -0.045, 0), V(s * (half + 0.06), -r * 1.02, 0), V(s * (half - 0.03), -r * 0.98, 0)]), g = new THREE.TubeGeometry(c, 40, 0.0075, 8, false); g.scale(1, 1, 3.0); pads.push(shadow(new THREE.Mesh(g, web))); }
  // 只寫距離、不改顏色：景深才知道水袋在哪裡
  const zm = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor }); zm.defines = { DEPTH_ALPHA: '' };
  const zd = new THREE.Mesh(cyl(1), zm); zd.renderOrder = 15;
  grp.add(back, wb, surf, wf, front, zd, ...pads); grp.userData = { tube: front, water: wf, U }; return grp;
}
// 水面：水平（看重力方向），再加上晃動造成的傾斜和波紋
const _q = new THREE.Quaternion(), _u = new THREE.Vector3();
export function setWater(bag, s, t) {
  const U = bag.userData.U; _u.set(0, 1, 0).applyQuaternion(_q.copy(bag.quaternion).invert()); _u.x -= Math.max(-0.55, Math.min(0.55, s.x)); U.uN.value.copy(_u.normalize());
  U.uH.value = -0.004 + 0.02 * Math.abs(_u.x); U.uA.value = Math.min(0.013, 0.0005 + 0.0045 * Math.max(0, Math.abs(s.v) - 0.5) + 0.004 * Math.max(0, Math.abs(s.x) - 0.2)); U.uPh.value = t * 13;
}

// ───────── 彈力帶的柱子 ─────────
export function makePole(h = 1.75, hook = 0.95) {
  const g = new THREE.Group(), st = metal('#9aa3ac'); g.add(tube(V(0, 0.02, 0), V(0, h, 0), 0.024, st, 22), ball(V(0, h, 0), 0.026, softMat({ color: '#20242b' })), base(V(0, 0, 0), 0.23));
  const ring = shadow(new THREE.Mesh(new THREE.TorusGeometry(0.030, 0.007, 10, 24), softMat({ color: '#d9772c' }, { rough: 0.5 }))); ring.rotation.x = Math.PI / 2; ring.position.set(0, hook, 0); g.add(ring); return g;
}
// 彈力帶：一條會被拉長、拉越長越細的橡膠管
export function makeBand(color = '#d23b40') {
  const m = shadow(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12), softMat({ color }, { rough: 0.45 }))); m.frustumCulled = false; return m;
}
export function stretch(m, a, b, r0 = 0.011, L0 = 1.0) { const d = b.clone().sub(a), len = d.length(), r = r0 * Math.sqrt(Math.min(1.5, L0 / Math.max(len, 0.2))); m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(r, len, r); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); }

// ───────── 目標框：PVC 水管框＋腳架（中心在框的正中間）─────────
export function makeTarget(y, x, s = 0.62) {
  const g = new THREE.Group(), pvc = softMat({ color: '#f0761f' }, { rough: 0.38 }), st = metal('#5b636d'), r = 0.021, h = s / 2, c = [V(0, h, -h), V(0, h, h), V(0, -h, h), V(0, -h, -h)]; for (let i = 0; i < 4; i++) { g.add(tube(c[i], c[(i + 1) % 4], r, pvc, 18)); const j = ball(c[i], r * 1.32, pvc); g.add(j); }
  const gy = MOUND(x, 0) - y; g.add(tube(V(0, -h, 0), V(0, gy, 0), 0.017, st), ball(V(0, -h, 0), 0.030, softMat({ color: '#20242b' })), base(V(0, gy, 0))); return g;
}
// 橫桿：兩根立柱＋一根橘白相間的桿子（中心在桿子中間）
export function makeBar(y, x, w = 1.3) {
  const g = new THREE.Group(), st = metal('#5b636d'), or = softMat({ color: '#f0761f' }, { rough: 0.38 }), wh = softMat({ color: '#f3f1ea' }, { rough: 0.42 }), n = 7;
  for (let i = 0; i < n; i++) g.add(tube(V(0, 0, -w / 2 + w * i / n), V(0, 0, -w / 2 + w * (i + 1) / n), 0.019, i % 2 ? wh : or, 18));
  for (const z of [-w / 2, w / 2]) { const gy = MOUND(x, z) - y; g.add(tube(V(0, 0.05, z), V(0, gy, z), 0.018, st), ball(V(0, 0, z), 0.030, softMat({ color: '#20242b' })), base(V(0, gy, z), 0.17)); } return g;
}

// ───────── 三腳架＋手機（拍影片用）：手機直立、鏡頭朝 look ─────────
export function makeTripod(h = 1.0) {
  const g = new THREE.Group(), al = metal('#7f8791', 0.38), blk = softMat({ color: '#15181e' }, { rough: 0.6 });
  g.add(tube(V(0, h * 0.42, 0), V(0, h, 0), 0.014, al), ball(V(0, h * 0.72, 0), 0.032, blk), ball(V(0, h, 0), 0.024, blk));
  for (let i = 0; i < 3; i++) { const a = i * 2.0944 + 0.5, f = V(Math.cos(a) * 0.40, 0.012, Math.sin(a) * 0.40), k = V(0, h * 0.70, 0), m = k.clone().lerp(f, 0.55); g.add(tube(k, m, 0.013, blk), tube(m, f, 0.009, al), ball(f, 0.018, blk), tube(V(0, h * 0.44, 0), m, 0.005, al)); }
  const ph = new THREE.Group(), body = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.205, 0.014), blk)), scr = new THREE.Mesh(new THREE.PlaneGeometry(0.095, 0.192), new THREE.MeshStandardMaterial({ color: '#0b1220', emissive: '#7fb4e8', emissiveIntensity: 0.55, roughness: 0.2 }));
  scr.position.z = -0.0075; scr.rotation.y = Math.PI; const lens = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.006, 18), metal('#30353d', 0.2))); lens.rotation.x = Math.PI / 2; lens.position.set(0.030, 0.078, 0.009); const clip = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.03, 0.03), blk)); clip.position.y = -0.075;
  ph.add(body, scr, lens, clip); ph.position.y = h + 0.12; g.add(ph); g.traverse(o => { o.castShadow = false; }); return g;   // 影子貼圖只涵蓋投手附近，腳架不投影才不會只剩半截影子
}
// 手機拍得到的範圍：淡淡的角錐，看得出整個人都在畫面裡
export function makeFrustum(apex, target, w, h, color = '#ffd23f') {
  const d = target.clone().sub(apex).normalize(), r = d.clone().cross(V(0, 1, 0)).normalize(), u = r.clone().cross(d), c = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => target.clone().addScaledVector(r, a * w / 2).addScaledVector(u, b * h / 2)), P = [], I = [];
  for (const p of [apex, ...c]) P.push(p.x, p.y, p.z); for (let i = 0; i < 4; i++) I.push(0, 1 + i, 1 + (i + 1) % 4);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const G = new THREE.Group(), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false })); G.add(m);
  const lm = new THREE.MeshBasicMaterial({ color }); for (let i = 0; i < 4; i++) { const a = tube(apex, c[i], 0.010, lm, 8), b = tube(c[i], c[(i + 1) % 4], 0.016, lm, 8); a.castShadow = b.castShadow = a.receiveShadow = b.receiveShadow = false; G.add(a, b); } return G;
}

// ───────── 跳繩：從左手到右手的一條弧，每一格重畫 ─────────
export function makeRope() {
  const N = 72, K = 7, geo = new THREE.BufferGeometry(), P = new Float32Array((N + 1) * K * 3), I = []; geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(P.length), 3));
  for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) { const a = i * K + k, b = i * K + (k + 1) % K; I.push(a, b, a + K, b, b + K, a + K); } geo.setIndex(I);
  const m = shadow(new THREE.Mesh(geo, softMat({ color: '#f0761f', side: THREE.DoubleSide }, { rough: 0.5 }))); m.frustumCulled = false; m.userData = { N, K }; return m;
}
export function setRope(m, a, b, ang, fwd, R) {
  const { N, K } = m.userData, P = m.geometry.attributes.position.array, ax = b.clone().sub(a), L = ax.length(); ax.normalize(); const dn = V(0, -1, 0), pts = [];
  for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, k = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.6)), 0.62), lag = ang - 0.16 * k, d = dn.clone().multiplyScalar(Math.cos(lag)).addScaledVector(fwd, Math.sin(lag)); pts.push(a.clone().addScaledVector(ax, L * (0.5 + 0.5 * (u + 0.10 * Math.sin(Math.PI * u)))).addScaledVector(d, R * k)); }
  for (let i = 0; i <= N; i++) { const t = pts[Math.min(N, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), s = V(0.3, 0.2, 1).cross(t).normalize(), q = t.clone().cross(s); for (let k = 0; k < K; k++) { const w = k / K * 6.2832, o = (i * K + k) * 3; P[o] = pts[i].x + (s.x * Math.cos(w) + q.x * Math.sin(w)) * 0.0078; P[o + 1] = pts[i].y + (s.y * Math.cos(w) + q.y * Math.sin(w)) * 0.0078; P[o + 2] = pts[i].z + (s.z * Math.cos(w) + q.z * Math.sin(w)) * 0.0078; } }
  m.geometry.attributes.position.needsUpdate = true; m.geometry.computeVertexNormals();
}
export function makeHandle() { const g = new THREE.Group(), a = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0155, 0.15, 16), softMat({ color: '#20242b' }, { rough: 0.7 }))); a.position.y = -0.02; const c = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0165, 0.014, 16), softMat({ color: '#f0761f' }))); c.position.y = 0.056; g.add(a, c); return g; }
export function makeMassageBall() { return shadow(new THREE.Mesh(new THREE.SphereGeometry(0.040, 28, 18), softMat({ color: '#f0761f' }, { rough: 0.55 }))); }

// ───────── 腰上的繩子：麻花繩，繞腰一圈，再一路拉向本壘 ─────────
let ropeTex;
function twist() {
  if (ropeTex) return ropeTex; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#e9dcc0'; g.fillRect(0, 0, 64, 64); g.lineWidth = 9; for (const [w, col] of [[11, '#a98f63'], [4, '#7f6841']]) { g.lineWidth = w; g.strokeStyle = col; for (let i = -2; i < 4; i++) { g.beginPath(); g.moveTo(i * 32 - 8, 72); g.lineTo(i * 32 + 40, -8); g.stroke(); } }
  ropeTex = new THREE.CanvasTexture(c); ropeTex.wrapS = ropeTex.wrapT = THREE.RepeatWrapping; ropeTex.colorSpace = THREE.SRGBColorSpace; ropeTex.anisotropy = 8; return ropeTex;
}
export function makeWaistRope(r = 0.013) {
  const grp = new THREE.Group(), mat = rep => { const t = twist().clone(); t.repeat.set(2, rep); t.needsUpdate = true; return softMat({ map: t }, { rough: 0.9 }); };
  const line = shadow(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 10, 1), mat(220))), knot = shadow(new THREE.Mesh(new THREE.TorusKnotGeometry(r * 1.5, r * 0.95, 48, 8, 2, 3), mat(6)));
  const N = 64, K = 8, geo = new THREE.BufferGeometry(), I = [], uv = []; geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * (K + 1) * 3), 3));
  for (let i = 0; i <= N; i++) for (let k = 0; k <= K; k++) { uv.push(k / K, i / N); if (i < N && k < K) { const a = i * (K + 1) + k; I.push(a, a + 1, a + K + 1, a + 1, a + K + 2, a + K + 1); } }
  geo.setIndex(I); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); const loop = shadow(new THREE.Mesh(geo, mat(28)));
  loop.material.side = THREE.DoubleSide; loop.frustumCulled = line.frustumCulled = false; grp.add(line, knot, loop); grp.userData = { line, knot, loop, N, K, r }; return grp;
}
// S：骨架；end：繩子另一端；a、b：腰的前後與左右半徑；up：比骨盆高多少
export function setWaistRope(grp, S, end, { a = 0.172, b = 0.205, up = 0.045, fwd = 0.012 } = {}) {
  const { line, knot, loop, N, K, r } = grp.userData, C = S.hips.clone().addScaledVector(S.pU, up).addScaledVector(S.pF, fwd), dir = end.clone().sub(C).normalize();
  const at = w => C.clone().addScaledVector(S.pF, Math.cos(w) * a).addScaledVector(S.pR, Math.sin(w) * b), w0 = Math.atan2(dir.dot(S.pR) * b, dir.dot(S.pF) * a), P = loop.geometry.attributes.position.array;
  for (let i = 0; i <= N; i++) { const w = i / N * Math.PI * 2, c = at(w), out = S.pF.clone().multiplyScalar(Math.cos(w) / a).addScaledVector(S.pR, Math.sin(w) / b).normalize();
    for (let k = 0; k <= K; k++) { const q = k / K * Math.PI * 2, p = c.clone().addScaledVector(out, Math.cos(q) * r).addScaledVector(S.pU, Math.sin(q) * r); P.set([p.x, p.y, p.z], (i * (K + 1) + k) * 3); } }
  loop.geometry.attributes.position.needsUpdate = true; loop.geometry.computeVertexNormals();
  const s = at(w0), d = end.clone().sub(s), L = d.length(); knot.position.copy(s); line.position.copy(s).addScaledVector(d, 0.5); line.scale.set(1, L, 1); line.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
}

// ───────── 椅子（坐面中心在原點上方 h，正面朝 +Z）─────────
export function makeChair(h = 0.45) {
  const g = new THREE.Group(), pad = softMat({ color: '#1f3a6e' }, { rough: 0.7 }), tube = softMat({ color: '#b9c0c8' }, { rough: 0.35 }), rub = softMat({ color: '#20242b' }, { rough: 0.85 });
  const rod = (p, q, r = 0.012) => { const d = V(...q).sub(V(...p)), m = shadow(new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 14), tube)); m.position.copy(V(...p)).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); g.add(m); const j = shadow(new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), tube)); j.position.set(...q); g.add(j); };
  const slab = (w, d, t, c = 0.05) => { const s = new THREE.Shape(), x = w / 2, y = d / 2; s.moveTo(-x + c, -y); s.lineTo(x - c, -y); s.quadraticCurveTo(x, -y, x, -y + c); s.lineTo(x, y - c); s.quadraticCurveTo(x, y, x - c, y); s.lineTo(-x + c, y); s.quadraticCurveTo(-x, y, -x, y - c); s.lineTo(-x, -y + c); s.quadraticCurveTo(-x, -y, -x + c, -y);
    const e = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 3, curveSegments: 8 }); e.translate(0, 0, -t / 2); return shadow(new THREE.Mesh(e, pad)); };
  const seat = slab(0.42, 0.40, 0.035); seat.rotation.x = -Math.PI / 2; seat.position.y = h - 0.03; g.add(seat);
  const back = slab(0.42, 0.24, 0.025); back.position.set(0, h + 0.32, -0.245); back.rotation.x = -0.13; g.add(back);
  for (const s of [-1, 1]) { const x = s * 0.195; rod([x, 0, 0.21], [x, h - 0.06, 0.17]); rod([x, 0, -0.27], [x, h - 0.06, -0.19]); rod([x, h - 0.06, 0.17], [x, h - 0.06, -0.19]); rod([x, h - 0.06, -0.19], [x, h + 0.42, -0.262]);
    for (const z of [0.21, -0.27]) { const f = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.03, 14), rub)); f.position.set(x, 0.012, z); g.add(f); } }
  rod([-0.195, h * 0.42, 0.193], [0.195, h * 0.42, 0.193], 0.009); rod([-0.195, h * 0.42, -0.235], [0.195, h * 0.42, -0.235], 0.009); return g;
}

// ───────── 腳下的紙巾＋地上的旋轉箭頭（原點在腳掌下方，turn 為轉動角度）─────────
export function makeTissue(w = 0.27) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#cfe6f7'; g.fillRect(0, 0, 256, 256); g.fillStyle = 'rgba(70,120,170,0.30)';
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { g.beginPath(); g.arc(x * 16 + (y % 2 ? 8 : 0) + 4, y * 16 + 8, 2.2, 0, 7); g.fill(); } g.strokeStyle = 'rgba(60,110,165,0.75)'; g.lineWidth = 6; g.strokeRect(9, 9, 238, 238);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const geo = new THREE.PlaneGeometry(w, w, 24, 24); geo.rotateX(-Math.PI / 2); const P = geo.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i) / w * 2, z = P.getZ(i) / w * 2, e = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 0.55) / 0.45; P.setY(i, e * e * (0.010 + 0.006 * Math.sin(x * 7 + z * 4) + 0.004 * Math.sin(z * 11))); } geo.computeVertexNormals();
  const grp = new THREE.Group(), paper = shadow(new THREE.Mesh(geo, softMat({ map: t, side: THREE.DoubleSide }, { rough: 0.95 }))); grp.add(paper); grp.userData.paper = paper; return grp;
}
export function makeTurnArrow(r = 0.27, from = 0.5, to = 2.5, color = '#f47a22') {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }), grp = new THREE.Group(), ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.016, r + 0.016, 48, 1, from, to - from), m), h = new THREE.Shape(); h.moveTo(-0.045, 0); h.lineTo(0.045, 0); h.lineTo(0, 0.085); h.closePath();
  const tip = new THREE.Mesh(new THREE.ShapeGeometry(h), m); tip.position.set(Math.cos(to) * r, Math.sin(to) * r, 0); tip.rotation.z = to; grp.add(ring, tip); const o = new THREE.Group(); o.add(grp); grp.rotation.x = Math.PI / 2; return o;      // 平放在地上：畫面的 (x, y) → 地面的 (x, z)
}
