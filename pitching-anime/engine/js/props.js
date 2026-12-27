// 道具：手套、棒球、藥球、水袋、牆（柔和立體風的材質）
import * as THREE from 'three';
import { toonMat, softMat } from './toon.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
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

// 棒球手套（左手）：局部座標 x = 手指方向、y = 掌心（口袋）方向、z = 小指側；大拇指在 -z 側。原點在掌心。
// 真的手套的樣子：扁扁的皮指套緊靠在一起、拇指和食指之間一整片網、背面有滾邊與腕帶、指尖用皮繩串起來
export function makeGlove(pal) {
  const g = new THREE.Group();
  const M = { glove: softMat({ color: pal.glove, side: THREE.DoubleSide }, { rough: 0.52 }), dark: softMat({ color: pal.gloveDark, side: THREE.DoubleSide }, { rough: 0.6 }),
    lace: toonMat(pal.lace, { rough: 0.6 }), patch: toonMat(pal.sleeve) };
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  const tube = (pts, r, mat) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), Math.max(8, pts.length * 6), r, 6, false), mat);
  // 指套的中心線：從根部往指尖，逐漸往掌心彎（口袋的弧度）
  const stall = (base, phi, len, curl, w, th, mat = M.glove) => {
    const N = 14, b = V(-Math.sin(phi), 0, Math.cos(phi)), pts = [], rings = [];
    let q = base.clone();
    for (let i = 0; i <= N; i++) {
      const s = i / N, c = curl * Math.pow(s, 1.25), d = V(Math.cos(phi) * Math.cos(c), Math.sin(c), Math.sin(phi) * Math.cos(c));
      if (i) q = q.clone().addScaledVector(d, len / N);
      pts.push({ p: q.clone(), d, s });
      const tip = s > 0.84 ? Math.sqrt(Math.max(0.03, 1 - Math.pow((s - 0.84) / 0.16, 2))) : 1;
      rings.push({ p: q.clone(), b, w: w * (1 - 0.10 * s) * tip, th: th * (1 - 0.15 * s) * (0.5 + 0.5 * tip) });
    }
    add(stallGeo(rings, false, true), mat);
    const at = s => { const x = s * N, i = Math.min(N - 1, Math.floor(x)), f = x - i; return pts[i].p.clone().lerp(pts[i + 1].p, f); };
    const back = s => { const i = Math.min(N, Math.round(s * N)), nn = V().crossVectors(pts[i].d, b); return at(s).addScaledVector(nn, th * (1 - 0.15 * s) / 2 + 0.0015); };   // 背面（-y 側）
    const front = s => { const i = Math.min(N, Math.round(s * N)), nn = V().crossVectors(pts[i].d, b); return at(s).addScaledVector(nn, -(th * (1 - 0.15 * s) / 2 + 0.0015)); };
    return { at, back, front, b };
  };
  const FZ = [-0.043, -0.014, 0.015, 0.043], PHI = [-11, -2, 8, 19], LEN = [0.170, 0.176, 0.164, 0.142], CURL = [30, 30, 32, 36];
  const F = FZ.map((z, i) => stall(V(0.012, 0.0, z), PHI[i] * DEG, LEN[i], CURL[i] * DEG, 0.0335, 0.027));
  const T = stall(V(-0.050, 0.004, -0.058), -40 * DEG, 0.138, 30 * DEG, 0.041, 0.031);
  // 掌面與手背：一整塊，根部厚、往指根變薄
  { const rings = []; for (let i = 0; i <= 10; i++) { const s = i / 10, x = -0.104 + 0.128 * s, e = s < 0.18 ? Math.sqrt(Math.max(0.05, 1 - Math.pow(1 - s / 0.18, 2))) : 1;
      rings.push({ p: V(x, 0.001 + 0.004 * s, 0.001), b: V(0, 0, 1), w: (0.116 + 0.016 * s) * (0.72 + 0.28 * e), th: (0.050 - 0.016 * s) * e }); }
    add(stallGeo(rings, true, true), M.glove); }
  // 口袋：掌心那一面稍微深色的一塊皮
  { const rings = []; for (let i = 0; i <= 8; i++) { const s = i / 8, e = Math.sqrt(Math.max(0.05, 1 - Math.pow(2 * s - 1, 2)));
      rings.push({ p: V(-0.062 + 0.094 * s, 0.021 - 0.002 * s, -0.004), b: V(0, 0, 1), w: 0.090 * (0.55 + 0.45 * e), th: 0.010 * (0.4 + 0.6 * e) }); }
    add(stallGeo(rings), M.dark); }
  // 網：拇指和食指之間一整片皮
  { const rings = []; for (let i = 0; i <= 8; i++) { const s = i / 8, a = T.at(0.26 + 0.70 * s), c = F[0].at(0.12 + 0.76 * s), w = a.distanceTo(c);
      rings.push({ p: a.clone().lerp(c, 0.5), b: c.clone().sub(a).normalize(), w: w * (i === 8 ? 0.80 : 1.0), th: 0.012 }); }
    add(stallGeo(rings), M.glove);
    // 網上的橫向皮繩（正反兩面）
    for (const sgn of [1, -1]) for (let k = 0; k < 4; k++) { const s = 0.18 + 0.2 * k, a = T.at(0.26 + 0.70 * s), c = F[0].at(0.12 + 0.76 * s), off = V(0, sgn * 0.0075, 0);
      tube([a.clone().lerp(c, 0.12).add(off), a.clone().lerp(c, 0.5).add(off), a.clone().lerp(c, 0.88).add(off)], 0.0021, M.lace); } }
  // 手背的滾邊：每根指套背面中間一條
  for (const f of [...F, T]) tube([0.06, 0.25, 0.45, 0.65, 0.84].map(s => f.back(s)), 0.0024, M.dark);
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
  return g;
}

let BALL_TEX = null;
export function makeBaseball(pal = { line: '#2b1c16' }, scale = 1) {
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
  const tube = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.72, 8, 24), new THREE.MeshBasicMaterial({ color: '#e3f3ff', transparent: true, opacity: 0.82, depthWrite: false }));
  tube.rotation.z = Math.PI / 2; tube.renderOrder = 1;      // 透明的管身先畫，水畫在它上面，才看得出是透明水袋
  const hull = new THREE.Mesh(tube.geometry, new THREE.MeshBasicMaterial({ color: pal.line, side: THREE.BackSide })); hull.scale.setScalar(1.035); hull.rotation.z = Math.PI / 2;
  const water = new THREE.Mesh(SPH, new THREE.MeshBasicMaterial({ color: '#3d9be0', transparent: true, opacity: 0.95, depthWrite: false })); water.renderOrder = 2;
  water.scale.set(0.3, 0.06, 0.07);
  const hm = toonMat('#2c3444');
  const h1 = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 8, 20), hm); h1.position.set(0.44, 0, 0); h1.rotation.y = Math.PI / 2;
  const h2 = h1.clone(); h2.position.set(-0.44, 0, 0);
  grp.add(hull, water, tube, h1, h2);
  grp.userData = { tube, water };
  return grp;
}
