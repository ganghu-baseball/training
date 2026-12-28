// 道具：手套、棒球、藥球、水袋、牆（柔和立體風的材質）
import * as THREE from 'three';
import { toonMat, softMat } from './toon.js';
import { clothFrag, clothUniforms } from './shade.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// 皮革：細小的毛孔與摺痕（用雜訊算高度）、使用過的深淺；side 兩面都畫
export function leatherMat(color, rough = 0.46, base = false) {          // base：用沒變形前的位置算皮紋（手套合起來時皮紋才不會滑動）
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, clothUniforms());
    sh.vertexShader = `varying vec3 vLo; ${base ? 'attribute vec3 aLo;' : ''}\n` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vLo = ${base ? 'aLo' : 'position'};`);
    sh.fragmentShader = 'varying vec3 vLo;\n' + clothFrag + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n { float a = texNoise(vLo * 38.0), b = texNoise(vLo * 130.0 + 5.0), c = texNoise(vLo * 700.0); diffuseColor.rgb *= 0.90 + 0.16 * a + 0.06 * b - 0.02 * smoothstep(0.66, 0.80, c); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + (texNoise(vLo * 60.0) - 0.5) * 0.25, 0.2, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n { float cr = abs(texNoise(vLo * 95.0) - 0.5) * 2.0; float h = (texNoise(vLo * 900.0) - 0.5) * 0.00010 + smoothstep(0.0, 0.30, cr) * 0.00012 + texNoise(vLo * 26.0) * 0.0016; normal = bumpN(normal, h, -vViewPosition, faceDirection); }');
  };
  m.customProgramCacheKey = () => base ? 'leather-b' : 'leather';
  return m;
}
const DEG = Math.PI / 180, Y_UP = V(0, 1, 0);
const SPH = new THREE.SphereGeometry(1, 24, 16);

// 一段扁的皮套：沿中心線掃出「圓角矩形」截面，兩端收圓。rings：[{ p, b, w, th }]（b = 寬的方向）
function stallGeo(rings, capStart = true, capEnd = true) {
  const SEG = 18, E = 0.70, pos = [], idx = [], n = rings.length;
  const pw = x => Math.sign(x) * Math.pow(Math.abs(x), E);
  rings.forEach((r, i) => {
    const t = (rings[Math.min(n - 1, i + 1)].p).clone().sub(rings[Math.max(0, i - 1)].p).normalize();
    const b = r.b.clone().addScaledVector(t, -r.b.dot(t)).normalize(), nn = V().crossVectors(t, b);
    for (let k = 0; k < SEG; k++) {
      const a = k / SEG * Math.PI * 2, q = r.p.clone().addScaledVector(b, pw(Math.cos(a)) * r.w / 2).addScaledVector(nn, pw(Math.sin(a)) * r.th / 2);
      pos.push(q.x, q.y, q.z);
    }
  });
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < SEG; k++) {
    const a = i * SEG + k, b = i * SEG + (k + 1) % SEG, c = a + SEG, d = b + SEG;
    idx.push(a, b, c, b, d, c);
  }
  for (const [on, ri, flip] of [[capStart, 0, true], [capEnd, n - 1, false]]) {
    if (!on) continue;
    const c = pos.length / 3; pos.push(rings[ri].p.x, rings[ri].p.y, rings[ri].p.z);
    for (let k = 0; k < SEG; k++) { const a = ri * SEG + k, b = ri * SEG + (k + 1) % SEG; if (flip) idx.push(c, b, a); else idx.push(c, a, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// 手套合起來：沿著「掌根 → 網子」這條線對折，手指那一側和拇指那一側往球包過去。f = 0 張開、1 夾住球
// c = 折線經過的點 (x, z)、ang = 折線方向、fin/thb = 兩側折起來的角度、L = 彎曲的那一段寬度；x0~x1：靠手腕的地方不折
function foldable(g, { c, ang, fin, thb, L, x0, x1 }) {
  const ux = Math.cos(ang * DEG), uz = -Math.sin(ang * DEG), wx = -uz, wz = ux, P = [];
  g.updateMatrixWorld(true);
  g.children.forEach(m => { const q = m.geometry.clone(); m.updateMatrix(); q.applyMatrix4(m.matrix); m.position.set(0, 0, 0); m.scale.set(1, 1, 1); m.quaternion.identity(); m.updateMatrix(); m.geometry = q; m.frustumCulled = false;
    const p = q.attributes.position, n = q.attributes.normal; q.setAttribute('aLo', new THREE.BufferAttribute(p.array.slice(), 3)); P.push({ p, n, p0: p.array.slice(), n0: n.array.slice() }); });
  let last = 0;
  g.userData.fold = f => {
    if (Math.abs(f - last) < 1e-4) return; last = f;
    for (const { p, n, p0, n0 } of P) { const a = p.array, b = n.array;
      for (let i = 0; i < a.length; i += 3) {
        const x = p0[i] - c[0], y = p0[i + 1], z = p0[i + 2] - c[1], s = x * wx + z * wz, r = x * ux + z * uz, sg = s < 0 ? -1 : 1, d = Math.abs(s);
        let k = (p0[i] - x0) / (x1 - x0); k = k < 0 ? 0 : k > 1 ? 1 : k; k = k * k * (3 - 2 * k);
        const T = (s < 0 ? thb : fin) * DEG * f * k, K = T / L, th = d < L ? K * d : T;       // 轉了多少角度
        let ds, dy; if (T < 1e-5 && T > -1e-5) { ds = d; dy = 0; } else { ds = Math.sin(th) / K; dy = (1 - Math.cos(th)) / K; if (d > L) { ds += (d - L) * Math.cos(th); dy += (d - L) * Math.sin(th); } }
        const C = Math.cos(th), S = Math.sin(th), s2 = sg * (ds - S * y), y2 = dy + C * y;
        a[i] = c[0] + ux * r + wx * s2; a[i + 1] = y2; a[i + 2] = c[1] + uz * r + wz * s2;
        const nx = n0[i], ny = n0[i + 1], nz = n0[i + 2], ns = (nx * wx + nz * wz) * sg, nr = nx * ux + nz * uz, n2 = (ns * C - ny * S) * sg, ny2 = ns * S + ny * C;
        b[i] = ux * nr + wx * n2; b[i + 1] = ny2; b[i + 2] = uz * nr + wz * n2;
      } p.needsUpdate = n.needsUpdate = true; }
  };
}

// 棒球手套（左手）：局部座標 x = 手指方向、y = 掌心（口袋）方向、z = 小指側；大拇指在 -z 側。原點在掌心。
// 真的手套的樣子：扁扁的皮指套緊靠在一起、拇指和食指之間一整片網、背面有滾邊與腕帶、指尖用皮繩串起來
export function makeGlove(pal) {
  const g = new THREE.Group();
  const M = { glove: leatherMat(pal.glove, 0.48, true), dark: leatherMat(pal.gloveDark, 0.56, true), palm: leatherMat(new THREE.Color(pal.glove).lerp(new THREE.Color(pal.gloveDark), 0.22).getStyle(), 0.42, true),
    lace: toonMat(pal.lace, { rough: 0.6 }), patch: toonMat(pal.sleeve) };
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  const dot = (p, r, mat) => { const m = add(new THREE.SphereGeometry(1, 8, 6), mat); m.position.copy(p); m.scale.setScalar(r); };
  const tube = (pts, r, mat) => { dot(pts[0], r, mat); dot(pts[pts.length - 1], r, mat); return add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), Math.max(8, pts.length * 6), r, 6, false), mat); };
  // 指套的中心線：從根部往指尖，逐漸往掌心彎（口袋的弧度）
  const stall = (base, phi, len, curl, w, th, mat = M.glove) => {
    const thk = s => th * (1 - 0.15 * s) * (1 + 0.38 * Math.max(0, 1 - s / 0.45));      // 指根厚一點，把手指包住
    const b = V(-Math.sin(phi), 0, Math.cos(phi)), pts = [], rings = [], T0 = 0.80, SS = [];
    for (let i = 0; i <= 16; i++) SS.push(T0 * i / 16); for (let i = 1; i <= 12; i++) SS.push(T0 + (1 - T0) * Math.sin(i / 12 * Math.PI / 2));      // 指尖取樣密一點，才會圓
    const N = SS.length - 1; let q = base.clone();
    SS.forEach((s, i) => {
      const c = curl * Math.pow(s, 1.25), d = V(Math.cos(phi) * Math.cos(c), Math.sin(c), Math.sin(phi) * Math.cos(c));
      if (i) q = q.clone().addScaledVector(d, len * (s - SS[i - 1]));
      pts.push({ p: q.clone(), d, s });
      const tip = s > T0 ? Math.sqrt(Math.max(0.0004, 1 - Math.pow((s - T0) / (1 - T0), 2))) : 1;
      rings.push({ p: q.clone(), b, w: w * (1 - 0.06 * s) * Math.pow(tip, 0.8), th: thk(s) * (0.12 + 0.88 * tip) });
    });
    add(stallGeo(rings, false, true), mat);
    const near = s => { let i = 0; while (i < N && SS[i + 1] <= s) i++; return i; };
    const at = s => { const i = Math.min(N - 1, near(s)), f = Math.min(1, (s - SS[i]) / (SS[i + 1] - SS[i])); return pts[i].p.clone().lerp(pts[i + 1].p, f); };
    const back = s => { const i = near(s), nn = V().crossVectors(pts[i].d, b); return at(s).addScaledVector(nn, thk(s) / 2 + 0.0015); };   // 背面（-y 側）
    const front = s => { const i = near(s), nn = V().crossVectors(pts[i].d, b); return at(s).addScaledVector(nn, -(thk(s) / 2 + 0.0015)); };
    return { at, back, front, b };
  };
  const FZ = [-0.054, -0.018, 0.018, 0.053], PHI = [-3.2, -0.8, 1.8, 4.6], LEN = [0.172, 0.180, 0.174, 0.158], CURL = [36, 36, 38, 41];      // 四根指套並排靠緊，指尖用皮繩串在一起
  const F = FZ.map((z, i) => stall(V(0.012, 0.0, z), PHI[i] * DEG, LEN[i], CURL[i] * DEG, 0.0435, 0.0235));
  const T = stall(V(-0.054, 0.004, -0.060), -35 * DEG, 0.154, 36 * DEG, 0.047, 0.027);
  // 掌面與手背：一整塊，根部厚、往指根變薄
  { const rings = []; for (let i = 0; i <= 10; i++) { const s = i / 10, x = -0.104 + 0.128 * s, e = s < 0.18 ? Math.sqrt(Math.max(0.05, 1 - Math.pow(1 - s / 0.18, 2))) : 1;
      rings.push({ p: V(x + 0.020 * s, 0.001 + 0.004 * s, 0.001), b: V(0, 0, 1), w: (0.122 + 0.024 * s) * (0.74 + 0.26 * e), th: (0.048 - 0.031 * s * s * (3 - 2 * s)) * e }); }      // 前緣收薄，順順地接到指套
    add(stallGeo(rings, true, true), M.glove); }
  // 網：拇指和食指之間一整片皮
  { const rings = []; for (let i = 0; i <= 8; i++) { const s = i / 8, a = T.at(0.26 + 0.70 * s), c = F[0].at(0.12 + 0.76 * s), w = a.distanceTo(c);
      rings.push({ p: a.clone().lerp(c, 0.5), b: c.clone().sub(a).normalize(), w: w * (i === 8 ? 0.80 : 1.0), th: 0.012 }); }
    add(stallGeo(rings), M.glove);
    // 網上的橫向皮繩（正反兩面）
    for (const sgn of [1, -1]) for (let k = 0; k < 6; k++) { const s = 0.10 + 0.155 * k, a = T.at(0.26 + 0.70 * s), c = F[0].at(0.12 + 0.76 * s), off = V(0, sgn * 0.0075, 0);
      tube([a.clone().lerp(c, 0.12).add(off), a.clone().lerp(c, 0.5).add(off), a.clone().lerp(c, 0.88).add(off)], 0.0021, M.lace); } }
  // 手背的滾邊：每根指套背面中間一條
  for (const f of [...F, T]) tube([0.06, 0.25, 0.45, 0.65, 0.84].map(s => f.back(s)), 0.0024, M.dark);
  for (let i = 0; i < 3; i++) for (const side of ['front', 'back']) tube([0.10, 0.28, 0.46, 0.64, 0.78].map(s => F[i][side](s).lerp(F[i + 1][side](s), 0.5).add(V(0, side === 'front' ? -0.0050 : 0.0050, 0))), 0.0024, M.dark);      // 指套之間的接縫
  // 指尖的皮繩：在相鄰指套之間交叉穿過，尾端留一小段
  const zig = k => F.map((f, i) => f.back((i + k) % 2 ? 0.80 : 0.88));
  tube(zig(0), 0.0023, M.lace); tube(zig(1), 0.0023, M.lace);
  tube([F[3].back(0.88), F[3].back(0.95).add(V(0.004, -0.004, 0.012)), F[3].back(0.9).add(V(0.0, -0.008, 0.026))], 0.0023, M.lace);
  // 根部：厚厚的一圈墊、背面的腕帶與小標、綁線的結
  { const rings = []; for (let i = 0; i <= 8; i++) { const s = i / 8, e = Math.sqrt(Math.max(0.06, 1 - Math.pow(2 * s - 1, 2)));
      rings.push({ p: V(-0.101, 0.010, -0.052 + 0.108 * s), b: V(1, 0, 0), w: 0.034 * (0.6 + 0.4 * e), th: 0.050 * (0.5 + 0.5 * e) }); }
    add(stallGeo(rings), M.glove); }
  { const rings = []; for (let i = 0; i <= 6; i++) { const s = i / 6, e = Math.sqrt(Math.max(0.08, 1 - Math.pow(2 * s - 1, 2)));
      rings.push({ p: V(-0.070, -0.0245, -0.040 + 0.086 * s), b: V(1, 0, 0), w: 0.036, th: 0.009 * (0.5 + 0.5 * e) }); }
    add(stallGeo(rings), M.dark); }
  { const m = add(new THREE.BoxGeometry(0.022, 0.003, 0.030), M.patch); m.position.set(-0.070, -0.0300, 0.012); }
  for (let k = 0; k < 5; k++) { const m = add(SPH, M.lace); m.position.set(-0.112, 0.012, -0.036 + k * 0.019); m.scale.set(0.004, 0.005, 0.007); }
  foldable(g, { c: [-0.02, -0.035], ang: 25, fin: 58, thb: 50, L: 0.075, x0: -0.10, x1: -0.01 });
  return g;
}

// 捕手手套（左手）：一整塊圓厚的餅，沒有分指；邊緣一圈厚墊、中間深深的口袋、拇指與食指之間一片網
// 座標跟一般手套一樣：x = 手指方向、y = 掌心（口袋）方向、z = 小指側
export function makeMitt(pal) {
  const g = new THREE.Group();
  const M = { glove: leatherMat(pal.glove, 0.46, true), dark: leatherMat(pal.gloveDark, 0.46, true), lace: toonMat(pal.lace, { rough: 0.6 }), edge: leatherMat(pal.gloveDark, 0.7, true) };
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  const tube = (pts, r, mat, closed = false) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, 'centripetal'), Math.max(12, pts.length * 8), r, 8, closed), mat);
  // 外形：俯看是略寬的圓，靠手腕那側收窄，拇指與食指之間有一個缺口（用網補起來）
  const R = a => { const c = Math.cos(a), s = Math.sin(a); const base = 0.128 + 0.012 * c - 0.010 * (Math.max(0, -c) ** 2); const notch = 0.026 * Math.exp(-((((a + 0.62 + Math.PI) % (2 * Math.PI) - Math.PI) / 0.20) ** 2)); return (base + 0.006 * s) - notch; };
  const CX = 0.022, CZ = -0.006, NA = 96, NR = 18, pos = [], idx = [];
  const cup = q => 0.046 * Math.pow(q, 2.2);                        // 口袋的弧度：越外圈越往前包
  const fatness = q => 0.017 + 0.027 * Math.exp(-(((q - 0.80) / 0.17) ** 2));      // 外圈一圈厚墊
  for (const side of [1, -1]) for (let i = 0; i <= NR; i++) for (let j = 0; j < NA; j++) {
    const q = i / NR, a = j / NA * Math.PI * 2, r = R(a) * q, e = q > 0.86 ? Math.sqrt(Math.max(0, 1 - ((q - 0.86) / 0.14) ** 2)) : 1;
    pos.push(CX + Math.cos(a) * r, 0.006 + cup(q) + side * fatness(q) * 0.62 * e, CZ + Math.sin(a) * r);
  }
  const n = (NR + 1) * NA;
  for (let s = 0; s < 2; s++) for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const a = s * n + i * NA + j, b = s * n + i * NA + (j + 1) % NA, c = a + NA, d = b + NA; if (s) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  add(geo, M.glove);
  const surf = (q, a, off = 0) => V(CX + Math.cos(a) * R(a) * q, 0.006 + cup(q) + (fatness(q) * 0.62 + 0.0012) * (off < 0 ? -1 : 1) + off, CZ + Math.sin(a) * R(a) * q);
  // 口袋：中間被球打得發亮的深色皮
  { const p2 = [], i2 = []; for (let i = 0; i <= 10; i++) for (let j = 0; j < 64; j++) { const q = i / 10 * 0.60, a = j / 64 * Math.PI * 2, v = surf(q, a); p2.push(v.x, v.y + 0.0006, v.z); }
    for (let i = 0; i < 10; i++) for (let j = 0; j < 64; j++) { const a = i * 64 + j, b = i * 64 + (j + 1) % 64, c = a + 64, d = b + 64; i2.push(a, b, c, b, d, c); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3)); gg.setIndex(i2); gg.computeVertexNormals(); add(gg, M.dark); }
  // 外圈滾邊與皮繩
  tube(Array.from({ length: 48 }, (_, k) => { const a = k / 48 * Math.PI * 2, r = R(a) * 1.0; return V(CX + Math.cos(a) * r, 0.006 + cup(1), CZ + Math.sin(a) * r); }), 0.0042, M.edge, true);
  for (let k = 0; k < 22; k++) { const a = -0.25 + k / 22 * 4.6, p = surf(0.985, a), p1 = surf(0.90, a + 0.07); tube([p, p.clone().lerp(p1, 0.5).add(V(0, 0.003, 0)), p1], 0.0018, M.lace); }
  // 網：缺口處一片編織的皮條
  { const a0 = -0.62; for (let k = -2; k <= 2; k++) { const a = a0 + k * 0.085, p = surf(0.74, a), e = V(CX + Math.cos(a) * (0.150 - Math.abs(k) * 0.003), 0.052, CZ + Math.sin(a) * (0.150 - Math.abs(k) * 0.003)); add(stallGeo([0, 0.25, 0.5, 0.75, 1].map(s => ({ p: p.clone().lerp(e, s).add(V(0, 0.004 * Math.sin(Math.PI * s), 0)), b: V(-Math.sin(a), 0, Math.cos(a)), w: 0.0105, th: 0.005 }))), M.dark); }
    for (let k = 0; k < 4; k++) { const r = 0.108 + k * 0.0135; tube([-0.27, -0.13, 0, 0.13, 0.27].map(d => V(CX + Math.cos(a0 + d) * r, 0.040 + k * 0.004, CZ + Math.sin(a0 + d) * r)), 0.0030, M.lace); } }
  // 手背：腕帶與手掌套
  { const rings = []; for (let i = 0; i <= 8; i++) { const s = i / 8, e = Math.sqrt(Math.max(0.05, 1 - Math.pow(2 * s - 1, 2))); rings.push({ p: V(-0.062 + 0.010 * s, -0.022, -0.052 + 0.104 * s), b: V(1, 0, 0), w: 0.052 * (0.5 + 0.5 * e), th: 0.016 * (0.5 + 0.5 * e) }); } add(stallGeo(rings), M.dark); }
  g.userData.pocket = V(0.030, 0.052, -0.012); g.userData.mitt = true;
  foldable(g, { c: [0.022, -0.006], ang: 35.5, fin: 44, thb: 48, L: 0.085, x0: -0.11, x1: 0.0 });
  return g;
}

// 球棒：長 0.864 公尺（34 吋）、棒頭直徑 6.5 公分、握把 2.5 公分；局部座標 +Y 朝棒頭、原點在握把尾端
export function makeBat() {
  const prof = [[0, 0], [0.0225, 0.001], [0.0255, 0.006], [0.0250, 0.012], [0.0170, 0.018], [0.0135, 0.026], [0.0124, 0.05], [0.0122, 0.16], [0.0126, 0.26], [0.0142, 0.36], [0.0180, 0.45], [0.0235, 0.53], [0.0285, 0.60], [0.0315, 0.67], [0.0326, 0.74], [0.0326, 0.82], [0.0315, 0.848], [0.0280, 0.858], [0.0220, 0.8605], [0.0190, 0.856], [0, 0.852]];
  const c = new THREE.SplineCurve(prof.map(p => new THREE.Vector2(...p))), g = new THREE.LatheGeometry(c.getPoints(120), 36);
  const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.18 });
  m.userData.vib = { value: new THREE.Vector3() };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, clothUniforms(), { uVib: m.userData.vib });
    sh.vertexShader = 'varying vec3 vLo; uniform vec3 uVib;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLo = position; { float s = clamp(position.y / 0.86, 0.0, 1.0); transformed += uVib * (cos(4.73 * (s - 0.5) * 0.98) * 1.6 - 0.75 - 0.35 * cos(3.1416 * s) * 0.0); }');
    sh.fragmentShader = 'varying vec3 vLo;\n' + clothFrag + sh.fragmentShader
      // 楓木：沿著棒身的木紋；握把 5–40 公分塗了松焦油，顏色深、不反光；靠近尾端與棒頭保留原木色
      .replace('#include <color_fragment>', `#include <color_fragment>\n float a0 = atan(vLo.x, vLo.z); float gr = texNoise(vec3(a0 * 3.0, vLo.y * 3.0, 1.0)) * 0.6 + texNoise(vec3(a0 * 14.0, vLo.y * 9.0, 4.0)) * 0.4; float fine = texNoise(vec3(a0 * 60.0, vLo.y * 26.0, 9.0));
        vec3 wood = mix(vec3(0.60, 0.36, 0.17), vec3(0.42, 0.22, 0.09), gr) * (0.88 + 0.24 * fine); float tar = smoothstep(0.045, 0.06, vLo.y) * (1.0 - smoothstep(0.30 + 0.05 * gr, 0.42, vLo.y)); wood = mix(wood, vec3(0.055, 0.036, 0.024), tar * (0.70 + 0.25 * fine)); diffuseColor.rgb = wood;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(0.30, 0.85, tar);')
      .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>\n');
  };
  m.customProgramCacheKey = () => 'bat'; const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; return o;
}

let BALL_TEX = null;
// 真的棒球掃描檔（Poly Haven 的 baseball_01，CC0）：載入後取代畫出來的球
let BALL_SCAN = null;
export async function loadBall(base = '../assets/ball/') {
  if (BALL_SCAN) return;
  const buf = await (await fetch(base + 'ball.bin')).arrayBuffer(), [n, k] = new Uint32Array(buf, 0, 2); let o = 8; const f = c => { const a = new Float32Array(buf, o, c); o += c * 4; return a; };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(f(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(f(n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(f(n * 2), 2)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, o, k), 1));
  const L = new THREE.TextureLoader(), t = async (u, srgb) => { const x = await L.loadAsync(base + u); x.flipY = false; if (srgb) x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; return x; };
  const [map, normalMap, roughnessMap] = await Promise.all([t('color.jpg', true), t('normal.jpg'), t('rough.jpg')]);
  BALL_SCAN = { g, m: new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, color: '#ffffff' }) };
}
export function makeBaseball(pal = { line: '#2b1c16' }, scale = 1) {
  if (BALL_SCAN) { const m = new THREE.Mesh(BALL_SCAN.g, BALL_SCAN.m); m.scale.setScalar(scale); m.castShadow = true; m.receiveShadow = true; return m; }
  if (!BALL_TEX) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, 512, 256);
    for (const off of [0, 256]) {
      g.strokeStyle = '#d8342c'; g.lineWidth = 7; g.beginPath();
      for (let x = 0; x <= 256; x += 2) { const y = 128 + Math.sin((x / 256) * Math.PI * 2) * 68; if (x === 0) g.moveTo(x + off, y); else g.lineTo(x + off, y); }
      g.stroke();
      // 縫線的小斜線
      g.lineWidth = 3;
      for (let x = 4; x < 256; x += 11) { const y = 128 + Math.sin((x / 256) * Math.PI * 2) * 68, s = Math.cos((x / 256) * Math.PI * 2); g.beginPath(); g.moveTo(x + off - 4, y - 9 + s * 3); g.lineTo(x + off + 4, y + 9 + s * 3); g.stroke(); }
    }
    BALL_TEX = new THREE.CanvasTexture(c); BALL_TEX.colorSpace = THREE.SRGBColorSpace; BALL_TEX.anisotropy = 4;
  }
  const mat = softMat({ map: BALL_TEX }, { rough: 0.6 });
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.0366 * scale, 28, 18), mat);
  m.castShadow = true;
  return m;
}

export function makeMedball(r = 0.115, pal = { line: '#2b1c16' }) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#414c55'; g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#f47a22'; g.fillRect(0, 116, 512, 24);
  for (const x of [0, 128, 256, 384]) g.fillRect(x, 0, 12, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), softMat({ map: t }, { rough: 0.7 }));
  m.castShadow = true;
  return m;
}

export function makeWall(pal = { line: '#2b1c16' }) {
  const grp = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.2, 4.5), toonMat('#7d8f9c'));
  wall.position.set(0.1, 1.6, 0); wall.receiveShadow = true;
  const tMat = new THREE.MeshBasicMaterial({ color: '#f47a22', side: THREE.DoubleSide });
  for (const [a, b] of [[0.26, 0.3], [0.1, 0.13]]) { const ring = new THREE.Mesh(new THREE.RingGeometry(a, b, 48), tMat); ring.rotation.y = -Math.PI / 2; ring.position.set(-0.005, 1.3, 0); grp.add(ring); }
  grp.add(wall);
  return grp;
}

// 水袋：半透明的管子＋會晃動的水
export function makeWaterBag(pal = { line: '#2b1c16' }) {
  const grp = new THREE.Group();
  const tube = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.72, 8, 24), new THREE.MeshBasicMaterial({ color: '#e3f3ff', transparent: true, opacity: 0.82, depthWrite: false, userData: { solid: true } }));
  tube.rotation.z = Math.PI / 2; tube.renderOrder = 1;      // 透明的管身先畫，水畫在它上面，才看得出是透明水袋
  const hull = new THREE.Mesh(tube.geometry, new THREE.MeshBasicMaterial({ color: pal.line, side: THREE.BackSide })); hull.scale.setScalar(1.035); hull.rotation.z = Math.PI / 2;
  const water = new THREE.Mesh(SPH, new THREE.MeshBasicMaterial({ color: '#3d9be0', transparent: true, opacity: 0.95, depthWrite: false, userData: { solid: true } })); water.renderOrder = 2;
  water.scale.set(0.3, 0.06, 0.07);
  const hm = toonMat('#2c3444');
  const h1 = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 8, 20), hm); h1.position.set(0.44, 0, 0); h1.rotation.y = Math.PI / 2;
  const h2 = h1.clone(); h2.position.set(-0.44, 0, 0);
  grp.add(hull, water, tube, h1, h2);
  grp.userData = { tube, water };
  return grp;
}
