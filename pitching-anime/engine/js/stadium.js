// 棒球場：依正式尺寸做出內外野、全壘打牆、看台與觀眾、記分板、燈柱、遠方的樹
// 座標跟引擎一樣：投手板前緣在原點、+X 朝本壘（18.44 m）、+Z 是三壘側
import * as THREE from 'three';

const DEG = Math.PI / 180, S2 = Math.SQRT1_2;
const HX = 18.44;                                                    // 本壘
const D1 = [-S2, -S2], D3 = [-S2, S2];                               // 本壘往一壘、三壘的方向（x, z）
const O1 = [S2, -S2], O3 = [S2, S2];                                 // 兩條邊線的界外側
const BASE = 27.43;
export const wallR = th => 100 + 22 * Math.cos(2 * th);              // 全壘打牆離本壘的距離（th：離中外野方向的角度）
const standD = t => 18 - 13.5 * Math.pow(Math.min(1, Math.max(0, t) / 100), 1.3);     // 內野看台前緣離邊線多遠
const MAP = { x0: -130, z0: -90, size: 180, N: 2048 };

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const sstep = (a, b, x) => { const s = Math.min(1, Math.max(0, (x - a) / (b - a))); return s * s * (3 - 2 * s); };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function tex(c, o = {}) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (o.flipY === false) t.flipY = false;
  return t;
}

// ── 場地的顏色地圖（由上往下看）：草的修剪花紋、紅土、警戒區 ──
function fieldMap() {
  const { x0, z0, size, N } = MAP, c = canvas(N, N), g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
  const G1 = [74, 143, 64], G2 = [62, 126, 56], DIRT = [158, 104, 68], TRACK = [150, 100, 66], OUT = [112, 118, 122];
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    const x = x0 + (px + 0.5) / N * size, z = z0 + (py + 0.5) / N * size, dx = x - HX, r = Math.hypot(dx, z), th = Math.atan2(z, -dx);
    const t1 = dx * D1[0] + z * D1[1], o1 = dx * O1[0] + z * O1[1], t3 = dx * D3[0] + z * D3[1], o3 = dx * O3[0] + z * O3[1];
    const fair = o1 <= 0 && o3 <= 0;
    // 草的花紋：內野細條紋、外野大格子
    const diamond = Math.abs(x + 0.96) + Math.abs(z) < 17.0;
    let k;
    if (diamond) k = 0.5 + 0.5 * Math.sin((x - z) * Math.PI / 2.4) > 0.5 ? 1 : 0;
    else k = (Math.floor((x + z + 400) / 7) + Math.floor((x - z + 400) / 7)) % 2;
    let col = mix(G1, G2, k * (diamond ? 0.8 : 0.6));
    // 紅土：投手丘、本壘區、壘間跑道、內野紅土區
    const margin = 0.9 + 2.4 * sstep(20, 27, Math.max(t1, t3));
    const skin = Math.hypot(x, z) < 28.96 && o1 < margin && o3 < margin && !diamond && Math.max(t1, t3) > 0;
    const path = (t1 > 0 && t1 < 30 && o1 > -1.7 && o1 < 0.9) || (t3 > 0 && t3 < 30 && o3 > -1.7 && o3 < 0.9);
    if (Math.hypot(x - 0.457, z) < 2.74 || r < 3.96 || skin || path) col = DIRT;
    // 警戒區與場外
    let edge = 99;                                                  // 離牆（或看台前緣）多遠，負的是在外面
    if (fair) edge = wallR(Math.max(-45 * DEG, Math.min(45 * DEG, th))) - r;
    else if (t1 <= 0 && t3 <= 0) edge = 18 - r;
    else edge = o1 > 0 ? standD(t1) - o1 : standD(t3) - o3;
    if (!fair && Math.max(t1, t3) > 100) edge = Math.min(edge, 100 - Math.max(t1, t3));
    if (edge < 4.2) col = TRACK;
    if (edge < -0.3) col = OUT;
    const i = (py * N + px) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const c2 = canvas(N, N), g2 = c2.getContext('2d'); g2.filter = 'blur(1.2px)'; g2.drawImage(c, 0, 0);      // 邊緣柔一點
  return tex(c2, { flipY: false });
}
// 近看的細節（灰階，乘在顏色地圖上）：草葉、紅土顆粒
function detailTexture(kind) {
  const S = 512, c = canvas(S, S), g = c.getContext('2d'), r = rng(kind === 'grass' ? 19 : 7);
  g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
  if (kind === 'grass') {
    for (let i = 0; i < 60; i++) { const x = r() * S, y = r() * S, rad = 40 + r() * 90, v = r() < 0.5 ? 60 : 200, gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(${v},${v},${v},0.14)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`); for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { g.fillStyle = gr; g.setTransform(1, 0, 0, 1, dx, dy); g.fillRect(x - rad, y - rad, rad * 2, rad * 2); } }
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = 0; i < 16000; i++) {
      const x = r() * S, y = r() * S, k = r();
      g.strokeStyle = k < 0.5 ? `rgba(30,30,30,${0.16 + r() * 0.30})` : `rgba(232,232,232,${0.12 + r() * 0.26})`; g.lineWidth = 0.9 + r() * 1.3;
      const a = r() * 6.28, l = 2.5 + r() * 6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  } else {
    for (let i = 0; i < 40; i++) { const x = r() * S, y = r() * S, rad = 50 + r() * 110, gr = g.createRadialGradient(x, y, 0, x, y, rad); const v = r() < 0.5 ? 70 : 190; gr.addColorStop(0, `rgba(${v},${v},${v},0.16)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    for (let i = 0; i < 30000; i++) {
      const x = r() * S, y = r() * S, k = r(), rad = 0.4 + r() * r() * 1.4;
      g.fillStyle = k < 0.5 ? `rgba(50,50,50,${0.14 + r() * 0.26})` : `rgba(225,225,225,${0.10 + r() * 0.24})`;
      g.beginPath(); g.arc(x, y, rad, 0, 6.283); g.fill();
    }
  }
  const t = tex(c, { repeat: true }); t.colorSpace = THREE.NoColorSpace; return t;
}
// 地面材質：顏色地圖 × 近看細節（依場地座標取樣，草和紅土用不同的細節）
export function groundMaterial() {
  const U = { fMap: { value: fieldMap() }, dGrass: { value: detailTexture('grass') }, dDirt: { value: detailTexture('dirt') } };
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec2 vF;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vF = position.xz;');
    sh.fragmentShader = 'uniform sampler2D fMap; uniform sampler2D dGrass; uniform sampler2D dDirt; varying vec2 vF;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 base = texture2D(fMap, (vF - vec2(${MAP.x0.toFixed(1)}, ${MAP.z0.toFixed(1)})) / ${MAP.size.toFixed(1)}).rgb;
        float gd = texture2D(dGrass, vF / 1.7).g, dd = texture2D(dDirt, vF / 2.6).g;
        // 投手丘與本壘區的邊緣用算的（近拍時才不會糊），邊緣帶一點不規則
        float md = min(length(vF - vec2(0.457, 0.0)) - 2.74, length(vF - vec2(18.44, 0.0)) - 3.96) + (dd - 0.5) * 0.10;
        float nearK = 1.0 - smoothstep(-0.02, 0.03, md);
        float k = smoothstep(0.02, 0.10, base.r - base.g);
        if (md < 0.6) { k = nearK; base = mix(texture2D(fMap, (vec2(3.6, 0.0) - vec2(${MAP.x0.toFixed(1)}, ${MAP.z0.toFixed(1)})) / ${MAP.size.toFixed(1)}).rgb, texture2D(fMap, (vec2(0.457, 0.0) - vec2(${MAP.x0.toFixed(1)}, ${MAP.z0.toFixed(1)})) / ${MAP.size.toFixed(1)}).rgb, k); }
        float dt = mix(gd, dd, k);
        float far = mix(texture2D(dGrass, vF / 9.0).g, 0.5, k);
        diffuseColor.rgb = base * (0.58 + 0.84 * dt) * (0.88 + 0.24 * far); }`);
  };
  m.customProgramCacheKey = () => 'field-ground';
  return m;
}

// ── 貼圖：觀眾席、牆、記分板、燈、樹 ──
function crowdTexture(seatA, seatB, fill = 0.62, seed = 3) {
  const W = 512, Hh = 512, COLS = 32, ROWS = 16, cw = W / COLS, ch = Hh / ROWS, c = canvas(W, Hh), g = c.getContext('2d'), r = rng(seed);
  const SHIRT = ['#f47a22', '#f47a22', '#f6f4ee', '#f6f4ee', '#28314f', '#c9d2dc', '#e8b23a', '#7fa4c9', '#d85a4a', '#5f6f84'], SKIN = ['#e8b592', '#d9a17c', '#f0c6a4', '#c68e68'], HAIR = ['#2a211c', '#3a2e29', '#1c1814', '#5b4636'];
  for (let row = 0; row < ROWS; row++) {
    const y = row * ch;
    g.fillStyle = '#878d95'; g.fillRect(0, y, W, ch); g.fillStyle = '#6d737b'; g.fillRect(0, y + ch - 3, W, 3);
    for (let col = 0; col < COLS; col++) {
      const x = col * cw;
      if (col < 2) { g.fillStyle = '#a3a9b0'; g.fillRect(x, y, cw, ch); continue; }                      // 走道
      g.fillStyle = row >= 8 ? seatB : seatA; g.fillRect(x + 2, y + 8, cw - 4, ch - 12);
      if (r() > fill) continue;
      const ox = (r() - 0.5) * 2, sh = SHIRT[Math.floor(r() * SHIRT.length)];
      g.fillStyle = sh; g.fillRect(x + 1.5 + ox, y + 13, cw - 3, ch - 14);
      g.fillStyle = SKIN[Math.floor(r() * SKIN.length)]; g.beginPath(); g.arc(x + cw / 2 + ox, y + 9, 4.6, 0, 6.283); g.fill();
      g.fillStyle = r() < 0.3 ? '#f47a22' : HAIR[Math.floor(r() * HAIR.length)]; g.beginPath(); g.arc(x + cw / 2 + ox, y + 7.2, 4.6, Math.PI, 0); g.fill();
    }
  }
  // 觀眾是背景：柔焦、降一點彩度，再罩一層淡淡的空氣感，免得搶走主角
  const c2 = canvas(W, Hh), g2 = c2.getContext('2d'); g2.filter = 'blur(1.4px) saturate(0.72)';
  for (const dx of [-W, 0, W]) for (const dy of [-Hh, 0, Hh]) g2.drawImage(c, dx, dy);
  g2.filter = 'none'; g2.fillStyle = 'rgba(188,204,222,0.20)'; g2.fillRect(0, 0, W, Hh);
  return tex(c2, { repeat: true });
}
function wallTexture(ads) {
  const W = 2048, Hh = 128, c = canvas(W, Hh), g = c.getContext('2d');
  g.fillStyle = '#22305a'; g.fillRect(0, 0, W, Hh);
  for (let i = 0; i < 16; i++) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(i * 128, 0, 3, Hh); g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(i * 128 + 3, 0, 60, Hh); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  ads.forEach(([x, w, bg, fg, text], i) => {
    g.fillStyle = bg; g.fillRect(x, 14, w, Hh - 28);
    g.fillStyle = fg; g.font = `900 ${text.length > 5 ? 58 : 66}px 'Noto Sans TC','Barlow Condensed',sans-serif`; g.fillText(text, x + w / 2, Hh / 2 + 3);
  });
  g.fillStyle = '#f2c230'; g.fillRect(0, 0, W, 7);
  return tex(c, { repeat: true });
}
function facadeTexture() {
  const W = 512, Hh = 128, c = canvas(W, Hh), g = c.getContext('2d'), r = rng(11);
  g.fillStyle = '#39445c'; g.fillRect(0, 0, W, Hh);
  for (let i = 0; i < 16; i++) { g.fillStyle = r() < 0.75 ? '#a9c4dc' : '#f3e6c0'; g.fillRect(i * 32 + 3, 30, 26, 58); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(i * 32 + 3, 30, 26, 14); }
  g.fillStyle = '#f47a22'; g.fillRect(0, 104, W, 10); g.fillStyle = '#e9edf2'; g.fillRect(0, 0, W, 12);
  return tex(c, { repeat: true });
}
function ribbonTexture() {
  const W = 1024, Hh = 64, c = canvas(W, Hh), g = c.getContext('2d');
  g.fillStyle = '#1b2440'; g.fillRect(0, 0, W, Hh);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = "900 40px 'Noto Sans TC',sans-serif";
  ['港湖特訓班', '投球教室', '一起練投球', '港湖特訓班'].forEach((t, i) => { g.fillStyle = i % 2 ? '#ffffff' : '#f79a45'; g.fillText(t, 128 + i * 256, 34); });
  return tex(c, { repeat: true });
}
function scoreboardTexture() {
  const W = 1024, Hh = 400, c = canvas(W, Hh), g = c.getContext('2d');
  g.fillStyle = '#141c33'; g.fillRect(0, 0, W, Hh);
  g.fillStyle = '#f47a22'; g.fillRect(0, 0, W, 74);
  g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = "900 50px 'Noto Sans TC',sans-serif"; g.fillText('港湖特訓班　投球教室', W / 2, 39);
  g.font = "700 40px 'Barlow Condensed','Noto Sans TC',sans-serif";
  const x0 = 250, cw = 66;
  for (let i = 0; i < 9; i++) { g.fillStyle = '#9fb0cc'; g.fillText(String(i + 1), x0 + i * cw, 112); }
  for (const [k, t] of [[9.6, 'R'], [10.6, 'H'], [11.6, 'E']]) { g.fillStyle = '#f7c53a'; g.fillText(t, x0 + k * cw - 20, 112); }
  const rows = [['客隊', '0 0 1 0 0 0 2 0', '3 7 1'], ['港湖', '1 0 0 2 0 1 0', '4 9 0']];
  rows.forEach(([name, inn, tot], j) => {
    const y = 172 + j * 66;
    g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(30, y - 28, W - 60, 56);
    g.fillStyle = j ? '#f79a45' : '#e9edf2'; g.font = "900 40px 'Noto Sans TC',sans-serif"; g.fillText(name, 120, y + 2);
    g.font = "700 44px 'Barlow Condensed',sans-serif"; g.fillStyle = '#ffffff';
    inn.split(' ').forEach((v, i) => g.fillText(v, x0 + i * cw, y + 2));
    g.fillStyle = '#f7c53a'; tot.split(' ').forEach((v, i) => g.fillText(v, x0 + (9.6 + i) * cw - 20, y + 2));
  });
  g.font = "900 34px 'Noto Sans TC',sans-serif";
  [['好球', 2, '#f7c53a'], ['壞球', 3, '#59c36a'], ['出局', 2, '#ef5b4c']].forEach(([t, n, colr], i) => {
    const x = 110 + i * 320, y = 338; g.fillStyle = '#9fb0cc'; g.fillText(t, x, y);
    for (let k = 0; k < n; k++) { g.fillStyle = k < (i === 1 ? 1 : i === 0 ? 2 : 1) ? colr : '#2c3653'; g.beginPath(); g.arc(x + 70 + k * 44, y - 2, 15, 0, 6.283); g.fill(); }
  });
  return tex(c);
}
function lampTexture() {
  const c = canvas(256, 128), g = c.getContext('2d'); g.fillStyle = '#4a515c'; g.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) { const gr = g.createRadialGradient(16 + x * 32, 16 + y * 32, 1, 16 + x * 32, 16 + y * 32, 14); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.6, '#fff6d8'); gr.addColorStop(1, 'rgba(255,246,216,0)'); g.fillStyle = gr; g.fillRect(x * 32, y * 32, 32, 32); }
  return tex(c);
}
function treeTexture() {
  const W = 2048, Hh = 256, c = canvas(W, Hh), g = c.getContext('2d'), r = rng(23);
  for (let layer = 0; layer < 3; layer++) {
    const base = 150 - layer * 34, col = ['#3d6b4a', '#34603f', '#2c5437'][layer];
    g.fillStyle = col; g.fillRect(0, base + 40, W, Hh);
    for (let i = 0; i < 150; i++) { const x = r() * W, rad = 26 + r() * 46, y = base + 44 - r() * 20; for (const dx of [-W, 0, W]) { g.beginPath(); g.arc(x + dx, y, rad, 0, 6.283); g.fill(); } }
  }
  const gr = g.createLinearGradient(0, 60, 0, Hh); gr.addColorStop(0, 'rgba(180,205,225,0.28)'); gr.addColorStop(1, 'rgba(180,205,225,0)'); g.globalCompositeOperation = 'source-atop'; g.fillStyle = gr; g.fillRect(0, 0, W, Hh);
  return tex(c, { repeat: true });
}
// 天空：上深下淺的藍，地平線上方有幾團雲（v = 0 是天頂、0.893 是地平線）
export function skyTexture() {
  const W = 2048, Hh = 1024, c = canvas(W, Hh), g = c.getContext('2d'), r = rng(41);
  const gr = g.createLinearGradient(0, 0, 0, Hh);
  for (const [p, col] of [[0, '#2f6fb8'], [0.40, '#4a8fd2'], [0.70, '#84b9e6'], [0.86, '#c3def2'], [0.893, '#dcebf6'], [1, '#dcebf6']]) gr.addColorStop(p, col);
  g.fillStyle = gr; g.fillRect(0, 0, W, Hh);
  const puff = (x, y, rad, a) => { for (const dx of [-W, 0, W]) { const q = g.createRadialGradient(x + dx, y, 0, x + dx, y, rad); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(0.55, `rgba(255,255,255,${a * 0.55})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x + dx - rad, y - rad, rad * 2, rad * 2); } };
  for (let i = 0; i < 22; i++) {
    const cx = r() * W, cy = Hh * (0.58 + r() * 0.25), sc = 0.5 + r() * 0.9, n = 7 + Math.floor(r() * 7);
    for (let k = 0; k < n; k++) puff(cx + (r() - 0.5) * 220 * sc, cy + (r() - 0.5) * 34 * sc - Math.abs(r() - 0.5) * 30, (28 + r() * 46) * sc, 0.50 + r() * 0.3);
    puff(cx, cy + 20 * sc, 120 * sc, 0.16);                                             // 雲底淡淡的一層
  }
  for (let i = 0; i < 14; i++) puff(r() * W, Hh * (0.30 + r() * 0.2), 90 + r() * 130, 0.07);       // 高處的薄雲
  return tex(c);
}

// ── 幾何 ──
// 沿著路徑掃出一條帶子：a(p)、b(p) 回傳 [往外距離, 高度]
function strip(path, a, b, mat, uTile = 1, vRep = 1, parent, flip = false) {
  const pos = [], uv = [], idx = []; let L = 0; const sg = flip ? -1 : 1;
  path.forEach((p, i) => {
    if (i) L += Math.hypot(p.x - path[i - 1].x, p.z - path[i - 1].z);
    const A = a(p), B = b(p);
    pos.push(p.x + p.nx * A[0], A[1], p.z + p.nz * A[0], p.x + p.nx * B[0], B[1], p.z + p.nz * B[0]);
    uv.push(sg * L / uTile, 0, sg * L / uTile, vRep);
    if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; parent.add(m); return m;
}
// 路徑的每一點補上朝外的法線（遠離場地中心的那一邊）
function withNormals(pts, cx = -30, cz = 0) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let nx = b.z - a.z, nz = -(b.x - a.x); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    if (nx * (p.x - cx) + nz * (p.z - cz) < 0) { nx = -nx; nz = -nz; }
    return { ...p, nx, nz };
  });
}
function box(w, h, d, mat, x, y, z, ry = 0, parent) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.y = ry; m.updateMatrix(); m.matrixAutoUpdate = false; parent.add(m); return m; }
function quadXZ(pts, mat, y, parent) {         // 貼在地上的四邊形（白線）
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(p => [p[0], y, p[1]]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.receiveShadow = true; parent.add(m); return m;
}
function line(a, b, w, mat, parent, y = 0.004) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), nx = -dz / l * w / 2, nz = dx / l * w / 2;
  return quadXZ([[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]], mat, y, parent);
}

export function buildStadium() {
  const root = new THREE.Group();
  const L = (color, o = {}) => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, ...o });
  const white = new THREE.MeshStandardMaterial({ color: '#f4f2ec', roughness: 0.9, side: THREE.DoubleSide });

  // 地面：場內一大片（依顏色地圖），場外再鋪一圈
  const gm = groundMaterial();
  const gg = new THREE.PlaneGeometry(MAP.size, MAP.size, 1, 1); gg.rotateX(-Math.PI / 2); gg.translate(MAP.x0 + MAP.size / 2, 0, MAP.z0 + MAP.size / 2);
  const ground = new THREE.Mesh(gg, gm); ground.position.y = -0.002; ground.receiveShadow = true; root.add(ground);
  const og = new THREE.RingGeometry(88, 900, 64, 1); og.rotateX(-Math.PI / 2);
  const outer = new THREE.Mesh(og, L('#7f8a80', { side: THREE.FrontSide })); outer.position.set(-40, -0.05, 0); root.add(outer);

  // 白線：邊線、打擊區；壘包
  for (const [D] of [[D1], [D3]]) line([HX + D[0] * 1.0, D[1] * 1.0], [HX + D[0] * 100, D[1] * 100], 0.10, white, root);
  for (const s of [1, -1]) {
    const zc = s * 0.75, x1 = HX - 0.2 - 0.91, x2 = HX - 0.2 + 0.91, za = zc - s * 0.61 + s * 0.61, z1 = s * 0.14 + s * 0.0, z2 = s * (0.14 + 1.22);
    for (const [a, b] of [[[x1, z1], [x2, z1]], [[x1, z2], [x2, z2]], [[x1, z1], [x1, z2]], [[x2, z1], [x2, z2]]]) line(a, b, 0.07, white, root);
  }
  for (const [bx, bz] of [[HX + D1[0] * BASE, D1[1] * BASE], [HX + D3[0] * BASE, D3[1] * BASE], [HX - BASE * Math.SQRT2, 0]]) box(0.38, 0.07, 0.38, white, bx, 0.035, bz, 45 * DEG, root).receiveShadow = true;

  // 全壘打牆（深藍色護墊、黃色上緣、廣告看板）與外野看台
  const ofPts = []; for (let a = -45; a <= 45; a += 2.5) { const th = a * DEG, R = wallR(th); ofPts.push({ x: HX - Math.cos(th) * R, z: Math.sin(th) * R, th: a }); }
  const ofPath = withNormals(ofPts, HX, 0);
  const wallT = wallTexture([[70, 300, '#f47a22', '#ffffff', '港湖特訓班'], [560, 260, '#f4f2ec', '#22305a', '投球教室'], [1010, 330, '#2f8f5b', '#ffffff', '一起練投球'], [1540, 300, '#f4f2ec', '#f47a22', '全身接力']]);
  strip(ofPath, () => [0, 0], () => [0, 2.8], L('#ffffff', { map: wallT }), 40, 1, root, true);
  const seatsOF = L('#d3d9e4', { map: crowdTexture('#27406e', '#2f4b80', 0.66, 5) });
  const seatsIF = L('#d3d9e4', { map: crowdTexture('#2b4474', '#27406e', 0.62, 9) });
  const concrete = L('#aab0b6'), dark = L('#2a3348'), navy = L('#22305a');
  const eye = p => Math.abs(p.th) < 8;                                                // 中外野正後方留給打者之眼
  for (const part of [ofPath.filter(p => p.th <= -8), ofPath.filter(p => p.th >= 8)]) {
    strip(part, () => [0, 2.8], () => [1.6, 2.8], concrete, 10, 1, root);
    strip(part, () => [1.6, 3.2], () => [21, 13.0], seatsOF, 16, 1.5, root);
    strip(part, () => [1.6, 2.8], () => [1.6, 3.2], navy, 10, 1, root);
    strip(part, () => [21, 13.0], () => [21, 16.2], L('#ffffff', { map: ribbonTexture() }), 60, 1, root, true);
    strip(part, () => [21, 16.2], () => [15, 17.4], L('#e9edf2'), 10, 1, root);            // 小遮棚
  }
  const eyeMat = L('#173a2a');
  strip(ofPath.filter(p => Math.abs(p.th) <= 8), () => [2, 0], () => [2, 13.5], eyeMat, 10, 1, root);
  // 記分板（中外野後方）
  const sb = new THREE.Mesh(new THREE.PlaneGeometry(40, 15.6), new THREE.MeshBasicMaterial({ map: scoreboardTexture(), fog: true }));
  sb.position.set(HX - wallR(0) - 26, 24.5, 0); sb.rotation.y = Math.PI / 2; root.add(sb);
  box(1.6, 17, 42, dark, sb.position.x - 0.9, 24.5, 0, 0, root);
  for (const z of [-14, 14]) box(1.8, 17, 1.8, concrete, sb.position.x - 1.2, 8.5, z, 0, root);
  // 界外標竿
  const yellow = L('#f2c230');
  for (const D of [D1, D3]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 14, 10), yellow); m.position.set(HX + D[0] * 100, 7, D[1] * 100); root.add(m); }

  // 內野看台：一壘側外野端 → 本壘後方 → 三壘側外野端
  const ifPts = [];
  for (let t = 100; t >= 0; t -= 4) ifPts.push({ x: HX + D1[0] * t + O1[0] * standD(t), z: D1[1] * t + O1[1] * standD(t), t });
  for (let a = -39; a <= 39; a += 6) ifPts.push({ x: HX + 18 * Math.cos(a * DEG), z: 18 * Math.sin(a * DEG), t: 0 });
  for (let t = 0; t <= 100; t += 4) ifPts.push({ x: HX + D3[0] * t + O3[0] * standD(t), z: D3[1] * t + O3[1] * standD(t), t });
  const ifPath = withNormals(ifPts, -10, 0);
  const k = p => 1 - 0.42 * sstep(40, 100, p.t);                                       // 往外野方向看台漸漸變矮
  const padT = wallTexture([[120, 280, '#f47a22', '#ffffff', '港湖特訓班'], [700, 260, '#f4f2ec', '#22305a', '投球教室'], [1250, 330, '#f4f2ec', '#f47a22', '一起練投球']]);
  strip(ifPath, () => [0, 0], () => [0, 1.25], L('#ffffff', { map: padT }), 36, 1, root);
  strip(ifPath, () => [0, 1.25], () => [0.9, 1.25], concrete, 10, 1, root);
  strip(ifPath, () => [0.9, 1.45], p => [0.9 + 17 * k(p), 1.45 + 8.6 * k(p)], seatsIF, 16, 1.4, root);
  strip(ifPath, p => [0.9 + 17 * k(p), 1.45 + 8.6 * k(p)], p => [0.9 + 17 * k(p), 1.45 + 8.6 * k(p) + 3.4], L('#ffffff', { map: facadeTexture() }), 24, 1, root);
  // 上層看台（只到邊線中段，兩端收窄）＋屋頂
  const up = ifPath.filter(p => p.t <= 66), e = p => 1 - sstep(44, 66, p.t);
  const u0 = p => [13.5, 13.6], u1 = p => [13.5 + 17.5 * e(p), 13.6 + 12.4 * e(p)];
  strip(up, p => [13.5, 12.2], u0, L('#ffffff', { map: ribbonTexture() }), 60, 1, root);
  strip(up, u0, u1, seatsIF, 16, 1.5, root);
  strip(up, u1, p => [u1(p)[0] + 0.6, u1(p)[1] + 3.0 * e(p)], concrete, 10, 1, root);
  strip(up, p => [u1(p)[0] + 0.6, u1(p)[1] + 3.0 * e(p)], p => [u1(p)[0] - 11 * e(p), u1(p)[1] + 4.6 * e(p)], L('#eef1f4'), 10, 1, root);
  // 休息區：兩側各一個（屋頂＋暗色的內部）
  for (const [D, O] of [[D1, O1], [D3, O3]]) {
    const t = 21, dd = standD(t), ry = Math.atan2(-D[1], D[0]);
    box(17, 0.25, 3.4, L('#3a4a72'), HX + D[0] * t + O[0] * (dd - 1.5), 2.3, D[1] * t + O[1] * (dd - 1.5), ry, root);
    box(17, 2.3, 0.3, L('#1b2338'), HX + D[0] * t + O[0] * (dd - 0.1), 1.15, D[1] * t + O[1] * (dd - 0.1), ry, root);
    box(17, 0.95, 0.12, navy, HX + D[0] * t + O[0] * (dd - 3.1), 0.48, D[1] * t + O[1] * (dd - 3.1), ry, root);
  }
  // 燈柱：場地四周六座
  const lampM = new THREE.MeshBasicMaterial({ map: lampTexture(), fog: true });
  for (const [x, z] of [[62, 34], [62, -34], [-18, 96], [-18, -96], [-96, 82], [-96, -82]]) {
    box(1.3, 44, 1.3, L('#8c949c'), x, 22, z, 0, root);
    const lp = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), lampM); lp.position.set(x, 46, z); lp.lookAt(-25, 0, 0); root.add(lp);
    const bk = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 6.6), L('#59616b')); bk.position.copy(lp.position); bk.lookAt(-25, 0, 0); bk.translateZ(-0.2); root.add(bk);
  }
  // 屋頂上的旗子
  const flagG = new THREE.BufferGeometry(); flagG.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1.6, 0, 2.8, 0.9, 0], 3)); flagG.computeVertexNormals();
  up.filter((p, i) => i % 3 === 1).forEach((p, i) => {
    const d = u1(p), x = p.x + p.nx * (d[0] - 10 * e(p)), z = p.z + p.nz * (d[0] - 10 * e(p)), y = d[1] + 4.6 * e(p);
    if (e(p) < 0.5) return;
    box(0.12, 5, 0.12, L('#d9dde2'), x, y + 2.5, z, 0, root);
    const f = new THREE.Mesh(flagG, L(['#f47a22', '#ffffff', '#22305a'][i % 3])); f.position.set(x, y + 3.3, z); f.rotation.y = 0.6; root.add(f);
  });
  // 遠方的樹
  const tr = new THREE.Mesh(new THREE.CylinderGeometry(330, 330, 46, 64, 1, true), new THREE.MeshBasicMaterial({ map: treeTexture(), transparent: true, side: THREE.BackSide, fog: true, depthWrite: false }));
  tr.material.map.repeat.set(5, 1); tr.position.set(-35, 21, 0); tr.renderOrder = -5; root.add(tr);
  root.traverse(o => { if (o.isMesh && o !== ground) { o.castShadow = false; } });
  return { root, ground };
}
