// 身體外型：軀幹、手臂、腿改用自己做的平滑曲面（截面依高度變化），只保留原模型的手掌和腳
// 新曲面的蒙皮權重取自原模型最近的頂點，所以骨架、動作完全相容
// 截面數值以港湖 3D 人物模組的輪廓為基礎，再加上肌肉線條與衣服的層次（T 恤袖口、短褲褲腳、皮帶、襪口、護腕）
import * as THREE from 'three';

const prof = pts => y => {
  if (y <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (y <= pts[i][0]) {
    let s = (y - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]); s = s * s * (3 - 2 * s);
    return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * s;
  }
  return pts[pts.length - 1][1];
};
const sm = (a, b, x) => { const s = Math.min(1, Math.max(0, (x - a) / (b - a))); return s * s * (3 - 2 * s); };
const lerp = (a, b, s) => a + (b - a) * s;

// 軀幹：半寬、半厚、前後中心（依高度）
const TW = prof([[0.84, 0.150], [0.90, 0.172], [0.96, 0.172], [1.00, 0.160], [1.06, 0.153], [1.15, 0.150], [1.27, 0.168], [1.36, 0.186], [1.41, 0.182], [1.445, 0.166], [1.47, 0.140], [1.495, 0.100], [1.52, 0.068], [1.62, 0.060]]);
const TD = prof([[0.84, 0.105], [0.90, 0.128], [0.96, 0.127], [1.00, 0.118], [1.06, 0.112], [1.15, 0.108], [1.27, 0.121], [1.36, 0.127], [1.41, 0.115], [1.445, 0.098], [1.47, 0.080], [1.495, 0.066], [1.52, 0.058], [1.62, 0.055]]);
const TZ = prof([[0.84, -0.006], [0.92, -0.010], [1.00, 0.000], [1.15, 0.006], [1.35, -0.002], [1.45, -0.022], [1.56, -0.020], [1.62, -0.012]]);
// 腿：半徑（依高度）
const LEG = prof([[0.09, 0.040], [0.14, 0.040], [0.20, 0.046], [0.27, 0.055], [0.33, 0.060], [0.39, 0.058], [0.45, 0.061], [0.50, 0.067], [0.56, 0.072], [0.66, 0.083], [0.78, 0.094], [0.90, 0.103], [0.98, 0.100]]);
// 手臂：半徑（依離身體中線的距離）
const ARM = prof([[0.12, 0.060], [0.17, 0.066], [0.23, 0.062], [0.30, 0.055], [0.36, 0.050], [0.41, 0.046], [0.43, 0.043], [0.47, 0.046], [0.52, 0.043], [0.58, 0.036], [0.64, 0.030], [0.70, 0.0275], [0.74, 0.027]]);
const ARM_Y = 1.4378, ARM_Z = -0.0503, LEG_X = 0.082;
export const HEM = { sleeve: 0.318, pants: 0.560, sock: 0.262, belt0: 0.992, belt1: 1.03, band0: 0.646, band1: 0.692 };

// 曲面：rows×cols，fn(u, v, out)；closed＝欄方向首尾相接
function grid(rows, cols, fn, extra = []) {
  const pos = [], idx = [], v = new THREE.Vector3();
  // extra：額外加的列（0~1），用在衣服邊緣，落差才清楚
  const us = []; for (let i = 0; i <= rows; i++) us.push(i / rows);
  for (const e of extra) if (e > 0.001 && e < 0.999 && !us.some(u => Math.abs(u - e) < 1e-4)) us.push(e);
  us.sort((a, b) => a - b); rows = us.length - 1;
  for (let i = 0; i <= rows; i++) for (let j = 0; j < cols; j++) { fn(us[i], j / cols, v); pos.push(v.x, v.y, v.z); }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const a = i * cols + j, b = i * cols + (j + 1) % cols, c = (i + 1) * cols + j, d = (i + 1) * cols + (j + 1) % cols;
    idx.push(a, c, b, b, c, d);
  }
  return { pos, idx, us, cols };
}
// 衣服邊緣加密的那幾列，蒙皮權重都跟邊緣那一列一樣：關節彎曲時邊緣才不會變成鋸齒
function lockEdges(g, w, edges, span) {
  for (const e of edges) {
    let c = 0; for (let i = 1; i < g.us.length; i++) if (Math.abs(g.us[i] - e) < Math.abs(g.us[c] - e)) c = i;
    for (let i = 0; i < g.us.length; i++) {
      if (i === c || Math.abs(g.us[i] - e) > span) continue;
      for (let j = 0; j < g.cols; j++) for (let k = 0; k < 4; k++) { w.SI[(i * g.cols + j) * 4 + k] = w.SI[(c * g.cols + j) * 4 + k]; w.SW[(i * g.cols + j) * 4 + k] = w.SW[(c * g.cols + j) * 4 + k]; }
    }
  }
}
// 邊緣附近多加幾列：edge 是高度（或離中線的距離），a、b 是這塊曲面的兩端
const around = (edge, a, b, w = 0.004) => [-w * 1.5, -w, -w * 0.5, 0, w * 0.5, w, w * 1.5].map(d => (edge + d - a) / (b - a));

function torso() {
  const Y0 = 0.838, Y1 = 1.612;
  return Object.assign(grid(72, 48, (u, v, out) => {
    const y = lerp(Y0, Y1, u), a = -v * Math.PI * 2;
    let w = TW(y), d = TD(y);
    // 底部收成圓弧（褲襠）
    const k = y < 0.905 ? Math.sqrt(Math.max(0, 1 - Math.pow((0.905 - y) / 0.068, 2))) : 1;
    // 球衣紮進皮帶上方時微微鼓出、皮帶略寬一點
    const blouse = 0.006 * sm(HEM.belt1, HEM.belt1 + 0.004, y) * (1 - sm(HEM.belt1 + 0.03, HEM.belt1 + 0.10, y));
    const belt = 0.003 * sm(HEM.belt0 - 0.003, HEM.belt0, y) * (1 - sm(HEM.belt1, HEM.belt1 + 0.003, y));
    w = (w + blouse + belt) * k; d = (d + blouse + belt) * k;
    const s = Math.sin(a), c = Math.cos(a);
    // 胸口、背部略平，側面圓（超橢圓）；臀部往後、胸口往前一點
    const e = 0.86, sx = Math.sign(s) * Math.pow(Math.abs(s), e), cz = Math.sign(c) * Math.pow(Math.abs(c), e);
    const chest = 0.010 * Math.max(0, c) * sm(1.20, 1.30, y) * (1 - sm(1.36, 1.45, y));
    const glute = 0.014 * Math.max(0, -c) * sm(0.86, 0.93, y) * (1 - sm(0.97, 1.03, y)) * k;
    return out.set(sx * w, y, TZ(y) + cz * (d + chest + glute));
  }, [...around(HEM.belt0, Y0, Y1, 0.003), ...around(HEM.belt1, Y0, Y1, 0.003)]), { edges: [HEM.belt0, HEM.belt1].map(e => (e - Y0) / (Y1 - Y0)), span: 0.0075 / (Y1 - Y0) });
}
function leg(side) {
  const Y0 = 0.092, Y1 = 1.01;
  return Object.assign(grid(66, 26, (u, v, out) => {
    const y = lerp(Y0, Y1, u), a = -v * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
    const cz = y > 0.53 ? 0.006 : 0.006 - (0.53 - y) * 0.06;
    let r = LEG(y);
    if (y > 0.945) r *= Math.sqrt(Math.max(0, 1 - Math.pow((y - 0.945) / 0.066, 2)));              // 髖部收成圓頂
    const inPants = sm(HEM.pants - 0.0025, HEM.pants + 0.0015, y);
    r += inPants * (0.0045 + 0.0085 * (1 - sm(HEM.pants + 0.02, HEM.pants + 0.20, y)));                            // 短褲比腿寬，褲腳最寬
    r += 0.0032 * (1 - sm(HEM.sock - 0.0015, HEM.sock + 0.0025, y));                                               // 襪子的厚度
    if (y < 0.47) r *= 1 + 0.20 * sm(0.14, 0.31, y) * (1 - sm(0.34, 0.47, y)) * Math.max(0, -c);                  // 小腿肚
    if (y > 0.47 && y < 0.60) r *= 1 + 0.05 * Math.max(0, c) * Math.sin(Math.PI * (y - 0.47) / 0.13);             // 膝蓋
    if (y > 0.56) r *= 1 + 0.07 * Math.max(0, c) * sm(0.56, 0.70, y) * (1 - sm(0.84, 0.95, y));                    // 股四頭肌
    // 大腿內側往上收（不要互相穿插太多）
    const inner = Math.max(0, -s * side) * sm(0.74, 0.92, y) * 0.022;
    return out.set(side * LEG_X + s * (r - inner * (s * side < 0 ? 1 : 0)), y, cz + c * r);
  }, [...around(HEM.pants, Y0, Y1), ...around(HEM.sock, Y0, Y1)]), { edges: [HEM.pants, HEM.sock].map(e => (e - Y0) / (Y1 - Y0)), span: 0.0075 / (Y1 - Y0) });
}
function arm(side) {
  const X0 = 0.098, X1 = 0.738;
  return Object.assign(grid(60, 22, (u, v, out) => {
    const ax = lerp(X0, X1, u), a = v * Math.PI * 2 * side, s = Math.sin(a), c = Math.cos(a);
    let r = ARM(ax);
    if (ax < 0.152) r *= Math.sqrt(Math.max(0, 1 - Math.pow((0.152 - ax) / 0.054, 2)));          // 肩頭收成圓頂
    const inSleeve = 1 - sm(HEM.sleeve - 0.0015, HEM.sleeve + 0.0025, ax);
    r += inSleeve * 0.0125 * sm(HEM.sleeve - 0.14, HEM.sleeve - 0.015, ax);                                    // T 恤袖子比手臂寬，袖口最寬
    r += 0.0042 * sm(HEM.band0 - 0.002, HEM.band0 + 0.002, ax) * (1 - sm(HEM.band1 - 0.002, HEM.band1 + 0.002, ax));     // 護腕
    if (ax < 0.26) r *= 1 + 0.10 * Math.max(0, s) * sm(0.13, 0.17, ax) * (1 - sm(0.20, 0.26, ax));                       // 三角肌
    if (ax > 0.43 && ax < 0.56) r *= 1 + 0.10 * Math.max(0, -s * 0.6 + c * 0.5) * Math.sin(Math.PI * (ax - 0.43) / 0.13);   // 前臂肌群
    // 手腕：截面從圓形變成扁的（掌心朝下）
    const fl = sm(0.60, 0.72, ax);
    // a=0 朝前（+Z）、s>0 朝上
    return out.set(side * ax, ARM_Y + s * r * (1 - 0.26 * fl), ARM_Z + c * r * (1 + 0.22 * fl));
  }, [...around(HEM.sleeve, X0, X1), ...around(HEM.band0, X0, X1, 0.003), ...around(HEM.band1, X0, X1, 0.003)]), { edges: [HEM.sleeve, HEM.band0, HEM.band1].map(e => (e - X0) / (X1 - X0)), span: 0.0075 / (X1 - X0) });
}

// 由原模型最近的幾個頂點內插蒙皮權重
function makeWeights(pos, src, filter) {
  const n = pos.length / 3, SI = new Uint16Array(n * 4), SW = new Float32Array(n * 4);
  const cell = 0.04, key = (x, y, z) => ((Math.floor(x / cell) + 64) << 16) | ((Math.floor(y / cell) + 8) << 8) | (Math.floor(z / cell) + 64);
  const hash = new Map();
  for (let i = 0; i < src.count; i++) {
    if (filter && !filter(src.P[i * 3], src.P[i * 3 + 1], src.P[i * 3 + 2])) continue;
    const k = key(src.P[i * 3], src.P[i * 3 + 1], src.P[i * 3 + 2]);
    let a = hash.get(k); if (!a) hash.set(k, a = []); a.push(i);
  }
  const acc = new Map();
  for (let v = 0; v < n; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    const best = [];                                   // 最近的 6 個
    for (let R = 1; R <= 4 && best.length < 6; R++) {
      best.length = 0;
      for (let dx = -R; dx <= R; dx++) for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) {
        const a = hash.get(key(x + dx * cell, y + dy * cell, z + dz * cell)); if (!a) continue;
        for (const i of a) { const d = (src.P[i * 3] - x) ** 2 + (src.P[i * 3 + 1] - y) ** 2 + (src.P[i * 3 + 2] - z) ** 2; best.push([d, i]); }
      }
    }
    best.sort((p, q) => p[0] - q[0]); best.length = Math.min(best.length, 6);
    acc.clear();
    for (const [d, i] of best) {
      const w = 1 / (d + 4e-5);
      for (let k = 0; k < 4; k++) { const bw = src.W[i * 4 + k]; if (bw > 0) acc.set(src.I[i * 4 + k], (acc.get(src.I[i * 4 + k]) || 0) + bw * w); }
    }
    const top = [...acc.entries()].sort((p, q) => q[1] - p[1]).slice(0, 4);
    const tot = top.reduce((s, e) => s + e[1], 0) || 1;
    top.forEach(([b, w], k) => { SI[v * 4 + k] = b; SW[v * 4 + k] = w / tot; });
  }
  return { SI, SW };
}

// 脖子：頭轉向本壘時（相對胸口轉將近 90°），讓扭轉沿著整段脖子平均分散，不要擠在下巴底下形成皺摺
function neckWeights(pos, w, bn) {
  const n = pos.length / 3, m = new Map();
  for (let v = 0; v < n; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], k = sm(1.455, 1.50, y) * (1 - sm(0.075, 0.115, Math.abs(x)));
    if (k <= 0) continue;
    m.clear();
    for (let j = 0; j < 4; j++) if (w.SW[v * 4 + j] > 0) m.set(w.SI[v * 4 + j], (m.get(w.SI[v * 4 + j]) || 0) + w.SW[v * 4 + j] * (1 - k));
    const a = sm(1.46, 1.54, y), h = 0.42 * sm(1.54, 1.60, y);      // 胸 → 頸 → 一部分跟著頭
    for (const [b, ww] of [[bn.Spine2, (1 - a)], [bn.Neck, a * (1 - h)], [bn.Head, a * h]]) if (ww > 1e-4) m.set(b, (m.get(b) || 0) + ww * k);
    const top = [...m.entries()].sort((p, q) => q[1] - p[1]).slice(0, 4), tot = top.reduce((s2, e) => s2 + e[1], 0) || 1;
    for (let j = 0; j < 4; j++) { w.SI[v * 4 + j] = top[j] ? top[j][0] : 0; w.SW[v * 4 + j] = top[j] ? top[j][1] / tot : 0; }
  }
}

// meshes：原模型的兩個蒙皮網格（權重已處理好）。回傳新的身體幾何；並把原網格裁到只剩手掌和腳
export function buildBody(meshes) {
  const src = { P: [], I: [], W: [], count: 0 };
  for (const m of meshes) {
    const g = m.geometry, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
    for (let i = 0; i < P.count; i++) {
      src.P.push(P.getX(i), P.getY(i), P.getZ(i));
      for (let k = 0; k < 4; k++) { src.I.push(SI.getComponent(i, k)); src.W.push(SW.getComponent(i, k)); }
    }
    src.count += P.count;
  }
  const parts = [
    [torso(), (x, y, z) => Math.abs(x) < 0.26 && y > 0.75],
    [leg(1), (x, y, z) => x > 0.004 && y < 1.02], [leg(-1), (x, y, z) => x < -0.004 && y < 1.02],
    [arm(1), (x, y, z) => x > 0.10 && y > 1.25], [arm(-1), (x, y, z) => x < -0.10 && y > 1.25],
  ];
  const pos = [], idx = [], si = [], sw = [];
  // 骨頭編號（脖子的權重要另外處理）
  const bn = {}; meshes[0].skeleton.bones.forEach((b, i) => { bn[b.name.replace('mixamorig:', '').replace('mixamorig', '')] = i; });
  let first = true;
  for (const [g, filter] of parts) {
    const base = pos.length / 3, w = makeWeights(g.pos, src, filter);
    if (first) { first = false; neckWeights(g.pos, w, bn); }
    if (g.edges) lockEdges(g, w, g.edges, g.span);
    for (const p of g.pos) pos.push(p);
    for (const i of g.idx) idx.push(base + i);
    for (const v of w.SI) si.push(v); for (const v of w.SW) sw.push(v);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  geo.setIndex(idx); geo.computeVertexNormals();
  // 原網格只留手掌（手腕以外）和腳（腳踝以下）；腳放大成球鞋的份量（鞋頭圓、鞋底厚）
  for (const m of meshes) {
    const g = m.geometry, P = g.attributes.position, I = g.index, keep = [];
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      if (y > 0.125) continue;
      const k = 1 - sm(0.095, 0.125, y), cx = Math.sign(x) * 0.089;
      const toe = sm(0.06, 0.17, z);
      P.setXYZ(i, cx + (x - cx) * (1 + 0.16 * k), y * (1 + 0.10 * k) + 0.012 * k * toe * sm(0.02, 0.05, y), z * (1 + 0.05 * k) + 0.003 * k);
    }
    P.needsUpdate = true;
    const wrist = /Joints/.test(m.name) ? 0.748 : 0.700;      // 手腕的關節球拿掉（手臂曲面會延伸過來接上手掌）
    const ok = i => Math.abs(P.getX(i)) > wrist || P.getY(i) < 0.112;
    for (let t = 0; t < I.count; t += 3) { const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2); if (ok(a) && ok(b) && ok(c)) keep.push(a, b, c); }
    g.setIndex(keep);
  }
  return geo;
}
