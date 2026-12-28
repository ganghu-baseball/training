// 道具：球棒、棒球、藥球、水袋、牆（柔和立體風的材質）
import * as THREE from 'three';
import { toonMat, softMat } from './toon.js';
import { clothFrag, clothUniforms } from './shade.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SPH = new THREE.SphereGeometry(1, 24, 16);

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
