// 道具：手套、棒球、藥球、水袋、牆（柔和立體風的材質）
import * as THREE from 'three';
import { toonMat, softMat } from './toon.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const DEG = Math.PI / 180, Y_UP = V(0, 1, 0);
const SPH = new THREE.SphereGeometry(1, 24, 16);

// 棒球手套（左手）：局部座標 x = 手指方向、y = 掌心（口袋）方向、z = 小指側；大拇指在 -z 側
// 做法照港湖 3D 人物模組的手套：一根一根圓圓的指套、淺色的皮繩、拇指和食指之間有交叉綁線的網
export function makeGlove(pal) {
  const g = new THREE.Group();
  const M = { glove: toonMat(pal.glove, { rough: 0.58 }), dark: toonMat(pal.gloveDark, { rough: 0.7 }), lace: toonMat(pal.lace, { rough: 0.6 }), patch: toonMat(pal.sleeve) };
  const add = (geo, mat, pos, quat, scale) => {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.copy(pos); if (quat) m.quaternion.copy(quat); if (scale) m.scale.copy(scale);
    m.castShadow = true; g.add(m); return m;
  };
  const blob = (mat, pos, scale, rot) => add(SPH, mat, pos, rot ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)) : null, scale);
  const capGeo = {};
  const seg = (a, b, r, mat) => {
    const d = b.clone().sub(a), len = d.length(), key = r.toFixed(4) + '_' + len.toFixed(4);
    const geo = capGeo[key] || (capGeo[key] = new THREE.CapsuleGeometry(r, len, 8, 16));
    return add(geo, mat, a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(Y_UP, d.normalize()));
  };
  const tube = (pts, r, mat, closed = false) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), pts.length * 6, r, 6, closed), mat);
  const curl = (dir, deg) => dir.clone().applyAxisAngle(V(0, 0, 1), deg * DEG).normalize();
  // 一根指套：兩節；回傳關節與指尖的位置，還有背面（-y 側）的朝向，綁線要用
  const finger = (base, dir, L1, L2, r, c1, c2) => {
    const d1 = curl(dir, c1), j = base.clone().addScaledVector(d1, L1);
    const d2 = curl(dir, c2), tip = j.clone().addScaledVector(d2, L2);
    seg(base, j, r, M.glove); seg(j, tip, r * 0.95, M.glove);
    // 指套上兩道橫的皮繩（繞在背面）
    for (const [p0, d, t, rr] of [[base, d1, L1 * 0.62, r], [j, d2, L2 * 0.50, r * 0.95]]) {
      const c = p0.clone().addScaledVector(d, t), side = V(0, 0, 1), out = V().crossVectors(d, side).normalize().multiplyScalar(-1);
      if (out.y > 0) out.multiplyScalar(-1);
      const pts = []; for (let k = -3; k <= 3; k++) { const a = k / 3 * 1.25; pts.push(c.clone().addScaledVector(side, Math.sin(a) * (rr + 0.0012)).addScaledVector(out, Math.cos(a) * (rr + 0.0012))); }
      tube(pts, 0.0024, M.lace);
    }
    return { j, tip, d2 };
  };
  blob(M.glove, V(-0.008, -0.006, 0.000), V(0.088, 0.034, 0.078));               // 手背主體
  blob(M.dark, V(0.022, 0.020, -0.008), V(0.064, 0.014, 0.058));                 // 口袋（掌心那一面比較深）
  blob(M.glove, V(-0.070, 0.004, 0.004), V(0.032, 0.032, 0.074));                // 根部厚墊
  blob(M.dark, V(-0.052, -0.026, 0.006), V(0.018, 0.016, 0.060));                // 腕帶
  blob(M.patch, V(-0.052, -0.041, 0.014), V(0.011, 0.0035, 0.019));              // 小標
  const FZ = [-0.046, -0.0155, 0.0150, 0.0440], L1 = [0.082, 0.088, 0.082, 0.070], L2 = [0.060, 0.066, 0.060, 0.052], FR = [0.0178, 0.0182, 0.0178, 0.0170];
  const F = [];
  for (let i = 0; i < 4; i++) F.push(finger(V(0.030, -0.002, FZ[i]), V(1, 0, (i - 1.5) * 0.055).normalize(), L1[i], L2[i], FR[i], 4, 16));
  const T = finger(V(-0.036, 0.004, -0.066), V(0.88, 0, -0.47).normalize(), 0.078, 0.058, 0.0195, 8, 24);
  // 網：拇指和食指之間的一片皮，上面有交叉的綁線
  const w0 = T.tip.clone().lerp(F[0].tip, 0.5), w1 = T.j.clone().lerp(F[0].j, 0.5), wc = w0.clone().lerp(w1, 0.5);
  const wx = F[0].tip.clone().sub(T.tip), wy = w0.clone().sub(w1), wn = V().crossVectors(wx, wy).normalize();
  const wq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(wx.clone().normalize(), wy.clone().normalize(), wn));
  add(SPH, M.glove, wc, wq, V(wx.length() * 0.50, wy.length() * 0.62, 0.0085));
  for (let k = 0; k < 4; k++) {
    const t = (k + 0.5) / 4, c = w1.clone().lerp(w0, t).addScaledVector(wn, wn.y > 0 ? -0.009 : 0.009), hx = wx.clone().normalize().multiplyScalar(0.013), hy = wy.clone().normalize().multiplyScalar(0.008);
    tube([c.clone().sub(hx).sub(hy), c.clone().add(hx).add(hy)], 0.0022, M.lace); tube([c.clone().sub(hx).add(hy), c.clone().add(hx).sub(hy)], 0.0022, M.lace);
  }
  // 穿過各指尖的皮繩，尾端留一小段
  const lp = [T.tip, ...F.map(f => f.tip)].map(p => p.clone().add(V(0.004, 0.003, 0)));
  tube([lp[0].clone().add(V(0.016, 0.010, -0.014)), ...lp, lp[4].clone().add(V(0.012, 0.012, 0.016)), lp[4].clone().add(V(0.002, 0.030, 0.026))], 0.0030, M.lace);
  for (const f of F) blob(M.lace, f.tip.clone().add(V(0.011, 0.002, 0)), V(0.0055, 0.0055, 0.0105));
  for (let k = 0; k < 5; k++) blob(M.lace, V(-0.092, 0.010, -0.040 + k * 0.022), V(0.004, 0.005, 0.008));      // 根部的綁線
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
