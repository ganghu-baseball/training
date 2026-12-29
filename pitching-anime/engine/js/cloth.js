// 球衣、球褲：播放事先模擬好的布料（tools/cloth/bake.py）
// 每一格：先用骨架把衣服帶到位（跟身體一樣的蒙皮），再加上模擬出來的位移，最後細分一次讓輪廓圓滑、重算法線
import * as THREE from 'three';
import { sunUniforms } from './shade.js';
let C = null, INDEX = {}; const CLIPS = new Map();
export async function loadCloth(base = '../assets/') {
  if (C) return C;
  const [meta, bin, idx] = await Promise.all([fetch(base + 'human/cloth.json').then(r => r.json()), fetch(base + 'human/cloth.bin').then(r => r.arrayBuffer()), fetch(base + 'cloth/index.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : {}).catch(() => ({}))]);
  INDEX = idx; const f = o => new Float32Array(bin, o[0], o[1]), g = {};
  for (const n of ['shirt', 'pants']) {
    const m = meta[n], T = new Uint32Array(bin, m.index[0], m.index[1]), P = f(m.position), nv = m.count, rg = f(m.region), E = [m.eCollar || m.eCuff, m.eCuff, m.eHem || m.eWaist].map(f);
    if (n === 'pants') { E[0] = f(m.eCuff); E[1] = f(m.eWaist); E[2] = f(m.eWaist); }
    g[n] = { nv, T, P, I: new Uint16Array(bin, m.skinIndex[0], m.skinIndex[1]), W: f(m.skinWeight), sub: loop(nv, T) };
    const S = g[n].sub, up = (src, w) => { const o = new Float32Array(S.n * w); apply(S, src, o, w); return o; };
    const rA = new Float32Array(nv * 3), rB = new Float32Array(nv * 3), ed = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { rA[i * 3 + k] = rg[i * 6 + k]; rB[i * 3 + k] = rg[i * 6 + 3 + k]; ed[i * 3 + k] = E[k][i]; }
    g[n].bp = up(P, 3); g[n].bn = new Float32Array(S.n * 3); normals(g[n].bp, S.T, g[n].bn); g[n].soft = soft(n, P, rg, E, nv); g[n].rA = up(rA, 3); g[n].rB = up(rB, 3); g[n].ed = up(ed, 3);
  }
  C = { meta, g, base: base + 'cloth/' }; return C;
}
// 衣服底下的肌肉、衣服鬆的地方：每個點對 [左大腿, 右大腿, 臀, 軀幹, 左上臂, 右上臂, 左小腿, 右小腿, 風] 的權重
const SOFT = ['tl', 'tr', 'bt', 'tk', 'ul', 'ur', 'cl', 'cr'];
function soft(n, P, rg, E, nv) {
  const o = new Float32Array(nv * 9), gz = (x, s) => Math.exp(-x * x / (s * s)), st = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
  for (let i = 0; i < nv; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], j = i * 9, L = x > 0;
    if (n === 'pants') { const th = gz(y - 0.735, 0.125) * st(0.95, 0.86, y), ca = gz(y - 0.44, 0.075); o[j + (L ? 0 : 1)] = th; o[j + (L ? 6 : 7)] = ca * 0.8; o[j + 2] = gz(y - 0.93, 0.085) * st(0.02, -0.06, z); o[j + 8] = 0.35 * st(0.90, 0.70, y) + 0.65 * gz(y - 0.47, 0.10); }
    else { const arm = rg[i * 6 + (L ? 5 : 4)]; o[j + (L ? 4 : 5)] = arm * 0.7; o[j + 3] = (1 - Math.min(1, arm * 1.5)) * gz(y - 1.14, 0.10) * st(-0.02, 0.05, z); o[j + 8] = arm * st(0.12, 0.02, E[1][i]) + (1 - arm) * 0.55 * gz(y - 1.18, 0.12); } }
  return o;
}
// Loop 細分：每個新頂點 = 幾個舊頂點的加權平均（權重只算一次）
function loop(nv, T) {
  const E = new Map(), key = (a, b) => a < b ? a * nv + b : b * nv + a, nb = Array.from({ length: nv }, () => []), nt = T.length / 3;
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const a = T[t * 3 + k], b = T[t * 3 + (k + 1) % 3], c = T[t * 3 + (k + 2) % 3], q = key(a, b); let e = E.get(q); if (!e) { E.set(q, e = { a, b, o: [], id: nv + E.size }); nb[a].push(b); nb[b].push(a); } e.o.push(c); }
  const bd = Array.from({ length: nv }, () => []); for (const e of E.values()) if (e.o.length === 1) { bd[e.a].push(e.b); bd[e.b].push(e.a); }
  const n = nv + E.size, off = new Uint32Array(n + 1), id = [], w = []; let v = 0; const put = (i, x) => { id.push(i); w.push(x); }, end = () => { off[++v] = id.length; };
  for (let i = 0; i < nv; i++) {
    if (bd[i].length === 2) { put(i, 0.75); put(bd[i][0], 0.125); put(bd[i][1], 0.125); } else if (bd[i].length) put(i, 1);
    else { const k = nb[i].length, c = 3 / 8 + Math.cos(2 * Math.PI / k) / 4, be = (5 / 8 - c * c) / k; put(i, 1 - k * be); for (const j of nb[i]) put(j, be); } end();
  }
  for (const e of E.values()) { if (e.o.length === 2) { put(e.a, 3 / 8); put(e.b, 3 / 8); put(e.o[0], 1 / 8); put(e.o[1], 1 / 8); } else { put(e.a, 0.5); put(e.b, 0.5); } end(); }
  const O = new Uint32Array(nt * 12); let p = 0;
  for (let t = 0; t < nt; t++) { const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2], ab = E.get(key(a, b)).id, bc = E.get(key(b, c)).id, ca = E.get(key(c, a)).id; for (const x of [a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca]) O[p++] = x; }
  return { n, off, id: Uint32Array.from(id), w: Float32Array.from(w), T: O };
}
function apply(S, src, out, d) { const { n, off, id, w } = S; for (let i = 0; i < n; i++) for (let k = 0; k < d; k++) { let s = 0; for (let j = off[i]; j < off[i + 1]; j++) s += w[j] * src[id[j] * d + k]; out[i * d + k] = s; } }
function normals(P, T, N) {
  N.fill(0);
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    N[a] += x; N[a + 1] += y; N[a + 2] += z; N[b] += x; N[b + 1] += y; N[b + 2] += z; N[c] += x; N[c + 1] += y; N[c + 2] += z;
  }
  for (let i = 0; i < N.length; i += 3) { const l = 1 / (Math.hypot(N[i], N[i + 1], N[i + 2]) || 1); N[i] *= l; N[i + 1] *= l; N[i + 2] *= l; }
}
// 同步讀檔（renderAt 是同步的）：第一次用到某段動作時才載入
function clip(key) {
  if (CLIPS.has(key)) { const c = CLIPS.get(key); CLIPS.delete(key); CLIPS.set(key, c); return c; }      // 只留最近用到的幾段，記憶體才不會爆
  const e = INDEX[key]; let c = null;
  if (e) {
    const x = new XMLHttpRequest(); x.open('GET', C.base + e.file, false); x.overrideMimeType('text/plain; charset=x-user-defined'); x.send();
    if (x.status === 200) { const s = x.responseText, u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i); const h = new DataView(u.buffer), O = h.getInt32(0, true), a = h.getInt32(4, true), b = h.getInt32(8, true); c = { O, nv: [a, b], fps: h.getFloat32(16, true), t0: h.getFloat32(20, true), shirt: new Int16Array(u.buffer, 24, O * a * 3), pants: new Int16Array(u.buffer, 24 + O * a * 6, O * b * 3) }; }
  }
  if (!c) { console.warn('CLOTH-MISSING ' + key); if (key !== 'pitch:{}' && INDEX['pitch:{}']) { const p = clip('pitch:{}'); c = p && { ...p, O: 1 }; } }      // 沒有模擬過的動作：先用站姿的垂墜
  if (c && (c.nv[0] !== C.g.shirt.nv || c.nv[1] !== C.g.pants.nv)) { console.warn('CLOTH-STALE ' + key); c = null; }      // 人物改過、布料還沒重算
  CLIPS.set(key, c); while (CLIPS.size > 6) CLIPS.delete(CLIPS.keys().next().value); return c;
}
export class Cloth {
  constructor(hero, mats) {
    this.hero = hero; this.m = {}; const nb = C.meta.bones.length; this.B = new Float32Array(nb * 12); this.bones = C.meta.bones.map(n => hero.bones[n]); this.rest = C.meta.bones.map(n => C.meta.joints[n]);
    for (const n of ['shirt', 'pants']) {
      const g = C.g[n], geo = new THREE.BufferGeometry(), at = (a, w = 3) => new THREE.BufferAttribute(a, w), pos = at(new Float32Array(g.sub.n * 3)), nor = at(new Float32Array(g.sub.n * 3)); pos.setUsage(THREE.DynamicDrawUsage); nor.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('position', pos); geo.setAttribute('normal', nor); geo.setAttribute('uv', at(new Float32Array(g.sub.n * 2), 2)); geo.setAttribute('bp', at(g.bp)); geo.setAttribute('bn', at(g.bn)); geo.setAttribute('edge', at(g.ed)); geo.setAttribute('rgA', at(g.rA)); geo.setAttribute('rgB', at(g.rB)); geo.setIndex(new THREE.BufferAttribute(g.sub.T, 1));
      const mesh = new THREE.Mesh(geo, mats[n]); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.name = n; hero.root.add(mesh); this.m[n] = { mesh, geo, g, x: new Float32Array(g.nv * 3) };
    }
  }
  // 護具底下的布：貼著身體、再往裡縮一點（護具會把衣服壓住）。geos：護具的幾何
  press(name, geos, near = 0.030, far = 0.062, depth = 0.010) {
    const { g } = this.m[name], P = g.P, N = new Float32Array(g.nv * 3), k = new Float32Array(g.nv), S = 0.07, grid = new Map(), id = (x, y, z) => `${Math.floor(x / S)},${Math.floor(y / S)},${Math.floor(z / S)}`; normals(P, g.T, N);
    for (const q of geos) { const a = q.attributes.position; for (let i = 0; i < a.count; i++) { const v = [a.getX(i), a.getY(i), a.getZ(i)], c = id(...v); (grid.get(c) || grid.set(c, []).get(c)).push(v); } }
    for (let i = 0; i < g.nv; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let d = 9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const v of grid.get(id(x + a * S, y + b * S, z + c * S)) || []) d = Math.min(d, Math.hypot(v[0] - x, v[1] - y, v[2] - z)); const u = Math.max(0, Math.min(1, (far - d) / (far - near))); k[i] = u * u * (3 - 2 * u); }
    this.m[name].press = { k, N, depth };
  }
  update(key, t) {
    if (window.__clothLog) { const a = window.__clothLog[key] || (window.__clothLog[key] = [t, t, 0]); a[0] = Math.min(a[0], t); a[1] = Math.max(a[1], t); a[2]++; return; }      // tools/cloth/collect.mjs：只記錄用到哪些動作、哪段時間
    const h = this.hero, B = this.B; h.root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(h.root.matrixWorld).invert(), m = new THREE.Matrix4();
    this.bones.forEach((b, i) => { const p = this.rest[i]; m.makeTranslation(-p[0], -p[1], -p[2]).premultiply(b.matrixWorld).premultiply(inv); const e = m.elements; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) B[i * 12 + r * 4 + c] = e[c * 4 + r]; });
    const c = key ? clip(key) : null; let f = 0, w = null, fr = null;
    if (c) { f = Math.max(0, Math.min(c.O - 1, (t - c.t0) * c.fps)); const i = Math.min(Math.max(0, c.O - 2), Math.floor(f)), u = f - i, k = j => Math.max(0, Math.min(c.O - 1, j)); fr = [k(i - 1), k(i), k(i + 1), k(i + 2)]; w = [(-u + 2 * u * u - u * u * u) / 2, (2 - 5 * u * u + 3 * u * u * u) / 2, (u + 4 * u * u - 3 * u * u * u) / 2, (u * u * u - u * u) / 2].map(x => x / 20000); }
    for (const n of ['shirt', 'pants']) {
      const { g, x, geo, press: pr } = this.m[n], { P, I, W, nv } = g;
      for (let i = 0; i < nv; i++) {
        let px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2], X = 0, Y = 0, Z = 0; if (pr && pr.k[i]) { const q = pr.k[i] * pr.depth; px -= pr.N[i * 3] * q; py -= pr.N[i * 3 + 1] * q; pz -= pr.N[i * 3 + 2] * q; }
        for (let k = 0; k < 4; k++) { const ww = W[i * 4 + k]; if (ww <= 0) continue; const o = I[i * 4 + k] * 12; X += ww * (B[o] * px + B[o + 1] * py + B[o + 2] * pz + B[o + 3]); Y += ww * (B[o + 4] * px + B[o + 5] * py + B[o + 6] * pz + B[o + 7]); Z += ww * (B[o + 8] * px + B[o + 9] * py + B[o + 10] * pz + B[o + 11]); }
        x[i * 3] = X; x[i * 3 + 1] = Y; x[i * 3 + 2] = Z;
      }
      if (c) { const d = c[n], L = nv * 3, o0 = fr[0] * L, o1 = fr[1] * L, o2 = fr[2] * L, o3 = fr[3] * L; for (let i = 0; i < L; i++) x[i] += (w[0] * d[o0 + i] + w[1] * d[o1 + i] + w[2] * d[o2 + i] + w[3] * d[o3 + i]) * (pr ? 1 - pr.k[(i / 3) | 0] : 1); }
      // 肌肉晃動帶著布一起動；風吹過來，鬆的地方會輕輕飄
      { const q = g.soft, D = this.wob, T = sunUniforms.uTm.value, gu = 0.55 + 0.45 * Math.sin(T * 1.1 + 0.7); for (let i = 0; i < nv; i++) { const j = i * 9, k = i * 3; if (D) for (let s = 0; s < 8; s++) { const a = q[j + s]; if (a > 0.01) { const d = D[SOFT[s]]; x[k] += a * d.x; x[k + 1] += a * d.y; x[k + 2] += a * d.z; } }
        const a = q[j + 8]; if (a > 0.02 && !pr) { const f = a * gu * (0.0021 * Math.sin(T * 5.2 + P[k + 1] * 17 + P[k] * 9) + 0.0012 * Math.sin(T * 11.3 + P[k + 1] * 31 + P[k + 2] * 40)); x[k] += 0.8 * f; x[k + 2] += 0.45 * f; } } }
      const pa = geo.attributes.position, na = geo.attributes.normal; apply(g.sub, x, pa.array, 3); normals(pa.array, g.sub.T, na.array); pa.needsUpdate = na.needsUpdate = true;
    }
  }
}
