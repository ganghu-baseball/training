// 棒球手套：攤平的立體模型（tools/build_glove.py）＋「掌根到網子」的折線 → 播放時彎成有深度的口袋，可以張開、也可以夾住球
// 局部座標（左手）：x = 手指方向、y = 掌心（口袋）方向、z = 小指側；大拇指在 -z 側；原點在掌心
import * as THREE from 'three';
import { clothFrag, clothUniforms } from './shade.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), DEG = Math.PI / 180;
const ss = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)), mix = (a, b, k) => a + (b - a) * k;
let SRC = null;
export async function loadGloves(base = '../assets/glove/') {
  if (SRC) return SRC; const meta = await (await fetch(base + 'glove.json')).json(), out = {};
  await Promise.all(Object.keys(meta).map(async k => {
    const buf = await (await fetch(base + k + '.bin')).arrayBuffer(), [n, m] = new Uint32Array(buf, 0, 2); let o = 8; const f = c => { const a = new Float32Array(buf, o, c); o += c * 4; return a; };
    out[k] = { meta: meta[k], p: f(n * 3), n: f(n * 3), part: f(n * 3), idx: new Uint32Array(buf, o, m) };
  })); return SRC = out;
}
export const gloveMeta = k => SRC && SRC[k].meta;

// 攤平的點 → 彎好的點。f：0 張開、1 夾緊；hit：球打進來時口袋被往後推的深度（公尺）
export function bender(meta, f, hit = 0) {
  const B = meta.bend, C = meta.crease, c = Math.cos(C.ang * DEG), s = Math.sin(C.ang * DEG), ox = C.o[0], oz = C.o[1], mx = a => mix(a[0], a[1], f) * DEG;
  const T = mix(B.open, B.shut, f) * DEG, cf = mx(B.cf), cw = mx(B.cw), ct = mx(B.ct), T2 = mx(B.side), Lc = B.curl1 - B.curl0, K2 = T2 / B.sw, pr = (meta.pocket[0] - ox) * c - (meta.pocket[1] - oz) * s, ps = (meta.pocket[0] - ox) * s + (meta.pocket[1] - oz) * c;
  return (px, py, pz, nx, ny, nz, o) => {
    const dx = px - ox, dz = pz - oz; let r = dx * c - dz * s, w = dx * s + dz * c, y = py, nr = nx * c - nz * s, nw = nx * s + nz * c, n = ny;
    if (hit) { const q = ((r - pr) ** 2 + (w - ps) ** 2) / 0.0016; if (q < 9) y -= hit * Math.exp(-q); }
    // 1. 指尖、網子頂端、拇指尖往球的方向捲
    const t = r - B.curl0;
    if (t > 0) {
      const phi = w > 0.025 ? mix(cw, cf, ss((w - 0.025) / 0.035)) : w < -0.025 ? mix(cw, ct, ss((-w - 0.025) / 0.03)) : cw, k = phi / Lc, a = k * t * (t < 0.03 ? 0.5 + t / 0.06 : 1), S = Math.sin(a), CC = Math.cos(a);
      const r0 = t < 1e-6 ? 0 : k * t * t * 0.5 * (1 - a * a / 12), rr = t * (1 - a * a / 6 + a ** 4 / 120);
      r = B.curl0 + rr - y * S; y = r0 + y * CC; const m = nr * CC - n * S; n = nr * S + n * CC; nr = m;
    }
    // 2. 沿著折線對折：拇指那一半往小指那一半合過去；小指側也稍微包進來
    const rf = dx * c - dz * s, hi = mix(B.hi0, B.hi1, ss((rf - B.r0) / (B.r1 - B.r0))), L = hi + B.lo, d = hi - w; let s2 = w, y2 = y;
    if (d > 0) { const K = T / L, a = d < L ? K * d : T, S = Math.sin(a), CC = Math.cos(a); let ds = S / K, dy = (1 - CC) / K; if (d > L) { ds += (d - L) * CC; dy += (d - L) * S; }
      s2 = hi - ds + y * S; y2 = dy + y * CC; const m = nw * CC + n * S; n = -nw * S + n * CC; nw = m; }
    else if (w > B.s1) { const e = w - B.s1, a = K2 * e, S = Math.sin(a), CC = Math.cos(a); s2 = B.s1 + S / K2 - y * S; y2 = (1 - CC) / K2 + y * CC; const m = nw * CC - n * S; n = nw * S + n * CC; nw = m; }
    o[0] = ox + r * c + s2 * s; o[1] = y2; o[2] = oz - r * s + s2 * c; o[3] = nr * c + nw * s; o[4] = n; o[5] = -nr * s + nw * c; return o;
  };
}
// 球在口袋裡的位置（手套座標）
export function pocketAt(kind, f, R = 0.0366) { const m = SRC[kind].meta, o = bender(m, f)(m.pocket[0], (m.pocketY ?? -0.004) + R, m.pocket[1], 0, 1, 0, []); return V(o[0], o[1], o[2]); }

const COL = c => new THREE.Color(c);
function gloveMat() {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.5, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, clothUniforms());
    sh.vertexShader = 'attribute vec3 aLo; attribute vec3 aP; varying vec3 vLo; varying vec3 vP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLo = aLo; vP = aP;');
    sh.fragmentShader = 'varying vec3 vLo; varying vec3 vP;\n' + clothFrag + `
      float isL() { return 1.0 - step(1.5, vP.x); }
      // 皮面的顆粒：不規則的小格子
      float pebble(vec3 p) { vec3 i = floor(p), f = fract(p); float a = 9.0, b = 9.0; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 g = vec3(float(x), float(y), float(z)), o = vec3(hash3(i + g), hash3(i + g + 17.0), hash3(i + g + 31.0)); float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; }
      ` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float L = isL(), a = texNoise(vLo * 34.0), b = texNoise(vLo * 110.0 + 5.0), c = texNoise(vLo * vec3(240.0, 90.0, 60.0));
          vec3 d = diffuseColor.rgb; float w = vP.z * L;
          d *= mix(1.0, 0.86 + 0.20 * a + 0.09 * b, max(L, step(6.5, vP.x)));                                       // 染色深淺
          d = mix(d, d * vec3(0.60, 0.50, 0.42), clamp(w * (0.62 + 0.5 * a), 0.0, 1.0));                             // 口袋：吃了油、磨深的顏色
          d *= 1.0 - 0.10 * L * smoothstep(0.62, 0.82, c) * (0.4 + w);
          if (abs(vP.x - 2.0) < 0.5) d *= 0.84 + 0.30 * texNoise(vLo * 260.0);
          if (abs(vP.x - 4.0) < 0.5) d *= 0.72 + 0.50 * texNoise(vLo * 620.0);
          diffuseColor.rgb = d * mix(0.30, 1.0, smoothstep(0.0, 0.95, vP.y)); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        { float L = isL(); roughnessFactor = L > 0.5 ? 0.50 - 0.14 * vP.z + (texNoise(vLo * 60.0) - 0.5) * 0.22 : abs(vP.x - 4.0) < 0.5 ? 0.96 : abs(vP.x - 3.0) < 0.5 ? 0.42 : 0.62; roughnessFactor = clamp(roughnessFactor, 0.25, 1.0); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float h = 0.0, px = length(fwidth(vLo)), g1 = 1.0 - smoothstep(0.0004, 0.0012, px); float L = max(isL(), step(6.5, vP.x));
          if (L > 0.5) { if (g1 > 0.0) h += g1 * 0.000085 * smoothstep(0.02, 0.32, pebble(vLo * 620.0)); float q = texNoise(vLo * vec3(46.0, 60.0, 30.0) + 3.0); float cr = 1.0 - smoothstep(0.0, 0.10, abs(texNoise(vLo * vec3(330.0, 160.0, 130.0) + q * 2.2) - 0.52)); h -= 0.00010 * cr * smoothstep(0.35, 0.75, q); h += 0.0005 * texNoise(vLo * 60.0); }
          else if (abs(vP.x - 4.0) < 0.5) h += (texNoise(vLo * 500.0) + 0.5 * texNoise(vLo * 1100.0)) * 0.0011 * (1.0 - smoothstep(0.0008, 0.003, px));
          else if (abs(vP.x - 2.0) < 0.5) h += texNoise(vLo * 420.0) * 0.00016;
          normal = bumpN(normal, h, -vViewPosition, faceDirection); }`);
  };
  m.customProgramCacheKey = () => 'glove3'; return m;
}
// 每個部位的顏色：皮、網、皮繩、滾邊、內襯、縫線、標、腕帶
export function gloveColors(pal) { return [pal.glove, pal.gloveWeb || pal.glove, pal.lace, pal.gloveDark, pal.gloveLining || '#cdbfa4', pal.gloveThread || '#e9dcc0', pal.capDark, pal.glove].map(COL); }

export function makeGloveMesh(kind, pal) {
  const s = SRC[kind], n = s.p.length / 3, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), C = gloveColors(pal);
  for (let i = 0; i < n; i++) { const c = C[Math.round(s.part[i * 3])]; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  const P = new THREE.BufferAttribute(pos, 3), N = new THREE.BufferAttribute(nor, 3); g.setAttribute('position', P); g.setAttribute('normal', N); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aLo', new THREE.BufferAttribute(s.p, 3)); g.setAttribute('aP', new THREE.BufferAttribute(s.part, 3)); g.setIndex(new THREE.BufferAttribute(s.idx, 1));
  const m = new THREE.Mesh(g, gloveMat()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; const G = new THREE.Group(); G.add(m); let last = null;
  G.userData.kind = kind; G.userData.f = 0;
  G.userData.fold = (f, hit = 0) => {
    G.userData.f = f; const key = f.toFixed(4) + ',' + hit.toFixed(5); if (key === last) return; last = key; const b = bender(s.meta, f, hit), o = [], a = s.p, q = s.n;
    for (let i = 0; i < n * 3; i += 3) { b(a[i], a[i + 1], a[i + 2], q[i], q[i + 1], q[i + 2], o); pos[i] = o[0]; pos[i + 1] = o[1]; pos[i + 2] = o[2]; nor[i] = o[3]; nor[i + 1] = o[4]; nor[i + 2] = o[5]; }
    P.needsUpdate = N.needsUpdate = true;
  };
  G.userData.fold(0.2); return G;
}

// 手指放進皮指套裡：每一節手指朝向它在指套裡該在的位置（手套怎麼彎，手指就跟著怎麼彎）
// hero 的手（靜止姿勢座標）→ 每一節的方向
export function gloveFingers(kind, f, rest, pos, tails) {
  const meta = SRC[kind].meta, B = bender(meta, f), d = rest.LeftHand.d.clone().normalize(), n = rest.LeftHand.r.clone(); n.addScaledVector(d, -n.dot(d)).normalize(); const e = d.clone().cross(n), O = pos.LeftHand.clone().addScaledVector(d, 0.078).addScaledVector(n, 0.016);
  const toG = p => { const q = p.clone().sub(O); return V(q.dot(d), q.dot(n), q.dot(e)); }, dir = v => d.clone().multiplyScalar(v.x).addScaledVector(n, v.y).addScaledVector(e, v.z).normalize(), out = {};
  for (const F of ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb']) {
    const nm = [1, 2, 3].map(k => 'LeftHand' + F + k), J = nm.map(k => pos[k]).concat([tails(nm[2])]), len = [0, 1, 2].map(k => J[k + 1].distanceTo(J[k])), line = meta.stalls[F.toLowerCase()];
    // 指套中心線（攤平座標），手指從自己的根部慢慢靠到中心線上
    const L = new THREE.CatmullRomCurve3(line.map(p => V(p[0], 0, p[1]))).getPoints(80), start = toG(J[0]); let cur = start.clone(), W = new THREE.Quaternion(), flat = start.clone(), run = 0;
    for (let k = 0; k < 3; k++) {
      run += len[k]; const blend = F === 'Thumb' ? [0.55, 1, 1][k] : [0.8, 1, 1][k]; let best = null, bd = 1e9; for (const p of L) { const q = Math.abs(Math.hypot(p.x - flat.x, p.z - flat.z) - len[k]); if (q < bd && (p.x > flat.x || F === 'Thumb' && p.z < flat.z)) { bd = q; best = p; } }
      const yc = (meta.fingerY || [-0.0085, -0.0060, -0.0040])[k], tgt = V(best ? best.x : flat.x + len[k], yc, best ? best.z : flat.z), dd = tgt.clone().sub(flat); if (blend < 1) { const o = V(1, 0, 0); if (F === 'Thumb') o.set(0.72, 0.06, -0.69); dd.normalize().lerp(o, 1 - blend); } dd.normalize().multiplyScalar(len[k]); flat.add(dd);
      const o = B(flat.x, flat.y, flat.z, 0, 1, 0, []), want = V(o[0], o[1], o[2]).sub(cur).normalize(); cur.addScaledVector(want, len[k]);
      const rd = J[k + 1].clone().sub(J[k]).normalize().applyQuaternion(W), q = new THREE.Quaternion().setFromUnitVectors(rd, dir(want)), W2 = q.multiply(W); out[nm[k]] = W.clone().invert().multiply(W2); W = W2.clone();
    }
  }
  return out;
}
