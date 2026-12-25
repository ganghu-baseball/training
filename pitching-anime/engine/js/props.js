// 道具：手套、棒球、藥球、水袋、牆（都用動漫風著色＋描邊）
import * as THREE from 'three';
import { toonMat, toonify, addOutline } from './toon.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const DEG = Math.PI / 180, Y_UP = V(0, 1, 0);
const SPH = new THREE.SphereGeometry(1, 24, 16);

// 棒球手套（左手）：局部座標 x = 手指方向、y = 掌心（口袋）方向、z = 小指側；大拇指在 -z 側
export function makeGlove(pal, line = true) {
  const g = new THREE.Group();
  const M = { glove: toonMat(pal.glove), dark: toonMat(pal.gloveDark), lace: toonMat(pal.lace), patch: toonMat(pal.sleeve) };
  const add = (geo, mat, pos, quat, scale, ol = true) => {
    const m = new THREE.Mesh(geo, mat);
    if (pos) m.position.copy(pos); if (quat) m.quaternion.copy(quat); if (scale) m.scale.copy(scale);
    m.castShadow = true; g.add(m); if (ol && line) addOutline(m, pal.line, 1); return m;
  };
  const blob = (mat, pos, scale, rot, ol = true) => add(SPH, mat, pos, rot ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)) : null, scale, ol);
  const capGeo = {};
  const seg = (a, b, r, mat) => {
    const d = b.clone().sub(a), len = d.length(), key = r.toFixed(4) + '_' + len.toFixed(4);
    const geo = capGeo[key] || (capGeo[key] = new THREE.CapsuleGeometry(r, len, 6, 14));
    return add(geo, mat, a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(Y_UP, d.normalize()));
  };
  const curl = (dir, deg) => dir.clone().applyAxisAngle(V(0, 0, 1), deg * DEG).normalize();
  const finger = (base, dir, L1, L2, r, c1, c2) => {
    const d1 = curl(dir, c1), j = base.clone().add(d1.multiplyScalar(L1));
    const d2 = curl(dir, c2), tip = j.clone().add(d2.multiplyScalar(L2));
    seg(base, j, r, M.glove); seg(j, tip, r * 0.96, M.glove);
    return tip;
  };
  blob(M.glove, V(-0.006, -0.004, 0.002), V(0.09, 0.036, 0.08));                 // 手背主體
  blob(M.dark, V(0.022, 0.021, -0.01), V(0.062, 0.013, 0.056), null, false);     // 口袋
  blob(M.glove, V(-0.068, 0.006, 0.004), V(0.032, 0.032, 0.074));                // 根部厚墊
  blob(M.dark, V(-0.05, -0.024, 0.006), V(0.018, 0.017, 0.062), null, false);    // 腕帶
  blob(M.patch, V(-0.05, -0.04, 0.012), V(0.01, 0.0035, 0.018), null, false);    // 小標
  const tips = [];
  const FZ = [-0.045, -0.0155, 0.0135, 0.041], L1 = [0.08, 0.086, 0.08, 0.068], L2 = [0.058, 0.064, 0.058, 0.05], FR = [0.0225, 0.023, 0.0225, 0.0215];
  for (let i = 0; i < 4; i++) tips.push(finger(V(0.035, 0.0, FZ[i]), V(1, 0, (i - 1.5) * 0.04).normalize(), L1[i], L2[i], FR[i], 4, 16));
  const thumbTip = finger(V(-0.035, 0.004, -0.064), V(0.9, 0, -0.43).normalize(), 0.075, 0.056, 0.0215, 8, 24);
  const webC = V(0.105, 0.02, -0.088);                                            // 網子
  blob(M.glove, webC, V(0.075, 0.011, 0.036), [0, -0.38, 0.18]);
  for (let k = -1; k <= 1; k++) blob(M.lace, webC.clone().add(V(k * 0.036, 0.008, k * 0.016)), V(0.006, 0.004, 0.03), [0, -0.42, 0.16], false);
  const lacePts = [thumbTip.clone(), ...tips].map(p => p.clone().add(V(0.004, 0.004, 0)));
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lacePts.slice(1)), 24, 0.0035, 6, false), M.lace, null, null, null, false);
  for (const t of tips) blob(M.lace, t.clone().add(V(0.012, 0.002, 0)), V(0.006, 0.006, 0.012), null, false);
  for (let k = 0; k < 5; k++) blob(M.lace, V(-0.09, 0.012, -0.04 + k * 0.022), V(0.004, 0.005, 0.008), null, false);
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
  const mat = toonify(new THREE.MeshToonMaterial({ map: BALL_TEX }), { rim: 0.1 });
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.0366 * scale, 28, 18), mat);
  m.castShadow = true; addOutline(m, pal.line, 0.9);
  return m;
}

export function makeMedball(r = 0.115, pal = { line: '#2b1c16' }) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#414c55'; g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#f47a22'; g.fillRect(0, 116, 512, 24);
  for (const x of [0, 128, 256, 384]) g.fillRect(x, 0, 12, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), toonify(new THREE.MeshToonMaterial({ map: t })));
  m.castShadow = true; addOutline(m, pal.line, 1);
  return m;
}

export function makeWall(pal = { line: '#2b1c16' }) {
  const grp = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.2, 4.5), toonMat('#7d8f9c'));
  wall.position.set(0.1, 1.6, 0); addOutline(wall, pal.line, 1);
  const tMat = new THREE.MeshBasicMaterial({ color: '#f47a22', side: THREE.DoubleSide });
  for (const [a, b] of [[0.26, 0.3], [0.1, 0.13]]) { const ring = new THREE.Mesh(new THREE.RingGeometry(a, b, 48), tMat); ring.rotation.y = -Math.PI / 2; ring.position.set(-0.005, 1.3, 0); grp.add(ring); }
  grp.add(wall);
  return grp;
}

// 水袋：半透明的管子＋會晃動的水
export function makeWaterBag(pal = { line: '#2b1c16' }) {
  const grp = new THREE.Group();
  const tube = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.72, 8, 24), new THREE.MeshBasicMaterial({ color: '#cfeaff', transparent: true, opacity: 0.34, depthWrite: false }));
  tube.rotation.z = Math.PI / 2;
  const hull = new THREE.Mesh(tube.geometry, new THREE.MeshBasicMaterial({ color: pal.line, side: THREE.BackSide })); hull.scale.setScalar(1.035); hull.rotation.z = Math.PI / 2;
  const water = new THREE.Mesh(SPH, new THREE.MeshBasicMaterial({ color: '#3d9be0', transparent: true, opacity: 0.9 }));
  water.scale.set(0.3, 0.06, 0.07);
  const hm = toonMat('#2c3444');
  const h1 = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 8, 20), hm); h1.position.set(0.44, 0, 0); h1.rotation.y = Math.PI / 2;
  const h2 = h1.clone(); h2.position.set(-0.44, 0, 0);
  grp.add(hull, water, tube, h1, h2);
  grp.userData = { tube, water };
  return grp;
}
