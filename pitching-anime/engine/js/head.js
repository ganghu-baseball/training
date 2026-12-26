// 頭：頭型、臉（表情畫在貼圖上）、耳朵、一撮一撮的頭髮（港湖 3D 人物模組「小朋友人物」的樣子）
// 區域座標：公尺，+Z 朝前、+X 是角色的左邊，原點在頭骨底部的關節
import * as THREE from 'three';
import { softMat } from './toon.js';

const lerp = (a, b, s) => a + (b - a) * s;
const sm = (a, b, x) => { const s = Math.min(1, Math.max(0, (x - a) / (b - a))); return s * s * (3 - 2 * s); };
const Y_TOP = 0.236, Y_BROW = 0.128, ZC = 0.004;
// 下半臉輪廓：[高度, 半寬, 前, 後]
const FACE = [[-0.012, 0.022, 0.064, 0.032], [0.000, 0.047, 0.083, 0.047], [0.014, 0.067, 0.093, 0.063], [0.034, 0.085, 0.100, 0.081],
  [0.060, 0.0955, 0.104, 0.096], [0.090, 0.0985, 0.105, 0.105], [Y_BROW, 0.0985, 0.103, 0.109]];
function profile(y) {
  if (y >= Y_BROW) {
    const e = Math.min(1, (y - Y_BROW) / (Y_TOP - Y_BROW)), k = Math.sqrt(Math.max(0, 1 - e * e));
    return [0.0985 * Math.pow(k, 0.92), 0.103 * Math.pow(k, 0.95), 0.109 * Math.pow(k, 0.95)];
  }
  if (y <= FACE[0][0]) return FACE[0].slice(1);
  for (let i = 1; i < FACE.length; i++) if (y <= FACE[i][0]) {
    const s = (y - FACE[i - 1][0]) / (FACE[i][0] - FACE[i - 1][0]);
    // Catmull-Rom：臉頰到下巴的線條比較順
    const g = k => FACE[Math.max(0, Math.min(FACE.length - 1, k))];
    const p0 = g(i - 2), p1 = g(i - 1), p2 = g(i), p3 = g(i + 1);
    return [1, 2, 3].map(j => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * s + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * s * s + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * s * s * s));
  }
  return FACE[FACE.length - 1].slice(1);
}
// 頭型表面上的一點：a = 0 是正前方、π/2 是角色左側；inflate = 往外加厚
export function skullPoint(y, a, inflate = 0, out = new THREE.Vector3()) {
  const [wx, zf, zb] = profile(y), s = Math.sin(a), c = Math.cos(a);
  // 鼻子：正前方一個小小的隆起（側臉才有輪廓）；只加在皮膚那一層
  let nose = 0;
  if (inflate === 0 && c > 0.85) { const da = Math.atan2(s, c) / 0.155, dy = (y - 0.054) / (y > 0.054 ? 0.021 : 0.013); nose = 0.0150 * Math.exp(-da * da) * Math.exp(-dy * dy); }
  return out.set((wx + inflate) * s, y, ZC + ((c >= 0 ? zf : zb) + inflate + nose) * c);
}
// 由 (列, 欄) 函式做出平滑曲面；closed：欄方向首尾相接
function loft(rows, cols, fn, closed = true) {
  const pos = [], idx = [], nc = closed ? cols : cols + 1, v = new THREE.Vector3();
  for (let i = 0; i <= rows; i++) for (let j = 0; j < nc; j++) { fn(i / rows, j / cols, v); pos.push(v.x, v.y, v.z); }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const a = i * nc + j, b = i * nc + (j + 1) % nc, c = (i + 1) * nc + j, d = (i + 1) * nc + (j + 1) % nc;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ── 臉：畫在畫布上，從正面投影到頭型 ──
const FACE_SPAN = 0.24, FACE_Y0 = -0.005, PX = 512 / FACE_SPAN;
export const FACES = {
  calm: { brow: 0.04, browY: 0, open: 1, mouth: 'smile' },
  focus: { brow: 0.26, browY: -0.002, open: 0.94, mouth: 'line' },
  grit: { brow: 0.46, browY: -0.004, open: 0.86, mouth: 'grit' },
  shout: { brow: 0.42, browY: -0.003, open: 0.92, mouth: 'open' },
  smile: { brow: 0.0, browY: 0.002, open: 0.96, mouth: 'grin' },
  closed: { brow: 0.04, browY: 0, open: 0, mouth: 'smile' },
  ouch: { brow: -0.30, browY: 0.004, open: 0.35, mouth: 'ouch' },
  think: { brow: -0.10, browY: 0.004, open: 1, mouth: 'o' },
};
function drawFace(pal, F) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  const X = x => 256 + x * PX, Y = y => 512 - (y - FACE_Y0) * PX;
  const INK = '#2b1d18', TAU = Math.PI * 2;
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const s of [-1, 1]) {
    const ex = s * 0.0405, ey = 0.0880, ew = 0.0152, eh = 0.0108 * Math.max(0.08, F.open);
    g.save(); g.translate(X(ex), Y(ey)); g.scale(s, 1);          // s = +1：畫面右邊（角色的左眼），外眼角在 +x
    const w = ew * PX, h = eh * PX;
    const lid = () => { g.beginPath(); g.moveTo(-w, h * 0.18); g.quadraticCurveTo(-w * 0.05, -h * 2.05, w, -h * 0.02); };
    if (F.open > 0.15) {
      // 杏仁形的眼睛：眼白 → 虹膜 → 瞳孔 → 高光
      lid(); g.quadraticCurveTo(w * 0.1, h * 1.75, -w, h * 0.18); g.closePath(); g.fillStyle = '#fbfaf6'; g.fill();
      g.save(); g.clip();
      g.fillStyle = 'rgba(90,74,86,0.22)'; g.fillRect(-w * 1.2, -h * 1.3, w * 2.4, h * 0.75);       // 上眼皮的影子
      const ir = Math.min(h * 1.02, 0.0102 * PX), ix = -w * 0.02, iy = -h * 0.06;
      const gr = g.createRadialGradient(ix, iy + ir * 0.3, ir * 0.1, ix, iy, ir);
      gr.addColorStop(0, '#8a6a52'); gr.addColorStop(0.65, pal.eye || '#5b3a22'); gr.addColorStop(1, '#2a1a12');
      g.beginPath(); g.arc(ix, iy, ir, 0, TAU); g.fillStyle = gr; g.fill();
      g.beginPath(); g.arc(ix, iy, ir * 0.46, 0, TAU); g.fillStyle = '#17100c'; g.fill();
      g.beginPath(); g.arc(ix - ir * 0.34 * s, iy - ir * 0.36, ir * 0.24, 0, TAU); g.fillStyle = '#ffffff'; g.fill();
      g.restore();
      lid(); g.lineWidth = 6; g.strokeStyle = INK; g.stroke();                                       // 上眼線
      g.beginPath(); g.moveTo(w, -h * 0.02); g.quadraticCurveTo(w * 0.1, h * 1.75, -w, h * 0.18); g.lineWidth = 1.8; g.strokeStyle = 'rgba(110,68,52,0.45)'; g.stroke();
    } else {
      // 閉眼：一道微微往下彎的線
      g.beginPath(); g.moveTo(-w * 1.02, -h * 0.3); g.quadraticCurveTo(0, w * 0.30, w * 1.06, -h * 0.5); g.lineWidth = 5; g.strokeStyle = INK; g.stroke();
    }
    // 眉毛：粗、短；內側低、外側高 = 專注，反過來 = 擔心
    const by = -(0.0212 + F.browY) * PX, bw = 0.0190 * PX, tilt = F.brow;
    g.beginPath(); g.moveTo(-bw * 0.90, by + tilt * bw * 0.50 + 2); g.quadraticCurveTo(bw * 0.05, by - 5 - tilt * 2, bw * 1.0, by - tilt * bw * 0.55 + 2);
    g.lineWidth = 13.5; g.strokeStyle = pal.hair; g.stroke();
    g.restore();
  }
  // 鼻子：鼻頭下面一小道柔和的影子
  g.beginPath(); g.moveTo(X(-0.0060), Y(0.0450)); g.quadraticCurveTo(X(0), Y(0.0424), X(0.0060), Y(0.0450)); g.lineWidth = 3; g.strokeStyle = 'rgba(160,96,70,0.40)'; g.stroke();
  // 嘴
  const mx = X(0), my = Y(0.0238), mw = 0.0150 * PX;
  g.strokeStyle = '#7a3b30'; g.lineWidth = 3.6;
  if (F.mouth === 'smile') { g.beginPath(); g.moveTo(mx - mw, my - 3); g.quadraticCurveTo(mx, my + 8, mx + mw, my - 3); g.stroke(); }
  else if (F.mouth === 'line') { g.beginPath(); g.moveTo(mx - mw * 0.82, my); g.quadraticCurveTo(mx, my + 2.5, mx + mw * 0.82, my); g.stroke(); }
  else if (F.mouth === 'grin') {
    g.beginPath(); g.moveTo(mx - mw * 1.2, my - 6); g.quadraticCurveTo(mx, my - 2, mx + mw * 1.2, my - 6); g.quadraticCurveTo(mx, my + 26, mx - mw * 1.2, my - 6); g.closePath();
    g.fillStyle = '#fff'; g.fill(); g.stroke();
  } else if (F.mouth === 'grit') {
    g.beginPath(); g.moveTo(mx - mw * 1.1, my - 7); g.quadraticCurveTo(mx, my - 11, mx + mw * 1.1, my - 7); g.quadraticCurveTo(mx + mw * 1.15, my + 6, mx + mw * 0.92, my + 10);
    g.quadraticCurveTo(mx, my + 14, mx - mw * 0.92, my + 10); g.quadraticCurveTo(mx - mw * 1.15, my + 6, mx - mw * 1.1, my - 7); g.closePath();
    g.fillStyle = '#fff'; g.fill(); g.stroke();
    g.lineWidth = 2; g.beginPath(); g.moveTo(mx - mw * 1.0, my + 2); g.lineTo(mx + mw * 1.0, my + 2); g.stroke();
  } else if (F.mouth === 'open') {
    g.beginPath(); g.ellipse(mx, my + 6, mw * 0.92, 19, 0, 0, TAU); g.fillStyle = '#7a2f2a'; g.fill(); g.stroke();
    g.save(); g.clip(); g.fillStyle = '#fff'; g.fillRect(mx - mw, my - 15, mw * 2, 9); g.fillStyle = '#e88a80'; g.beginPath(); g.ellipse(mx, my + 23, mw * 0.6, 10, 0, 0, TAU); g.fill(); g.restore();
  } else if (F.mouth === 'ouch') { g.beginPath(); g.moveTo(mx - mw, my + 4); g.quadraticCurveTo(mx - mw * 0.4, my - 8, mx, my + 2); g.quadraticCurveTo(mx + mw * 0.4, my + 10, mx + mw, my - 2); g.stroke(); }
  else if (F.mouth === 'o') { g.beginPath(); g.ellipse(mx, my + 2, 7, 8, 0, 0, TAU); g.fillStyle = '#7a2f2a'; g.fill(); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// ── 頭髮：圓圓厚厚的一整塊（像黏土捏的），從頭頂往下一束一束，瀏海的下緣是波浪形 ──
const HC = new THREE.Vector3(0, 0.105, 0.0);
const _hn = new THREE.Vector3();
// 頭型表面往外（以頭的中心為準）加厚 t 的一點
function hairPoint(y, a, t, out = new THREE.Vector3()) {
  const [wx, zf, zb] = profile(y), sn = Math.sin(a), cs = Math.cos(a);
  out.set(wx * sn, y, ZC + (cs >= 0 ? zf : zb) * cs);
  const n = _hn.copy(out).sub(HC).normalize();
  return out.addScaledVector(n, t);
}
// 一撮頭髮：沿著 P0→P1→P2 的曲線，截面是扁的橢圓（N：頭皮朝外的方向）；point 越小尾端越圓
function tuft(parts, P0, P1, P2, r0, flat, N, seg = 10, rad = 12, point = 0.8) {
  const pos = [], idx = [], p = new THREE.Vector3(), T = new THREE.Vector3(), S = new THREE.Vector3(), B = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, k = 1 - t;
    p.set(0, 0, 0).addScaledVector(P0, k * k).addScaledVector(P1, 2 * k * t).addScaledVector(P2, t * t);
    T.set(0, 0, 0).addScaledVector(P0, -2 * k).addScaledVector(P1, 2 * k - 2 * t).addScaledVector(P2, 2 * t).normalize();
    S.crossVectors(T, N).normalize(); B.crossVectors(S, T).normalize();
    const r = r0 * (0.62 + 0.38 * sm(0, 0.28, t)) * Math.pow(Math.max(0, 1 - t * t), point);
    for (let j = 0; j < rad; j++) { const a = j / rad * Math.PI * 2, cs = Math.cos(a) * r, sn = Math.sin(a) * r * flat; pos.push(p.x + S.x * cs + B.x * sn, p.y + S.y * cs + B.y * sn, p.z + S.z * cs + B.z * sn); }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * rad + j, b = i * rad + (j + 1) % rad, c2 = a + rad, d = b + rad; idx.push(a, b, c2, b, d, c2); }
  parts.push({ pos, idx });
}
function merge(parts) {
  const pos = [], idx = [];
  for (const q of parts) { const base = pos.length / 3; for (const v of q.pos) pos.push(v); for (const i of q.idx) idx.push(base + i); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// 髮束：圓圓的一束一束，束與束之間是溝（0 = 溝、1 = 束的中間）；寬度不完全一樣才自然
const strand = a => { const w = a + 0.10 * Math.sin(2 * a + 0.7) + 0.045 * Math.sin(5 * a + 0.3); return Math.pow(Math.abs(Math.sin(w * 7.5 + 0.35)), 0.6); };
// 髮際線的高度（a：0 是正前方，±π 是正後方）
function hairLow(a) {
  const d = Math.abs(a) / Math.PI, st = strand(a);
  if (d < 0.30) return 0.151 - 0.015 * st;                                       // 瀏海：波浪形的下緣
  if (d < 0.385) return lerp(0.151 - 0.015 * st, 0.090, sm(0.30, 0.385, d));    // 鬢角往下
  if (d < 0.46) return lerp(0.090, 0.116, sm(0.395, 0.455, d));                 // 繞過耳朵上緣
  if (d < 0.61) return 0.116;
  return lerp(0.116, 0.040 - 0.010 * st, sm(0.61, 0.74, d));                    // 後腦到後頸
}
function hairGeometry(withCap) {
  const parts = [];
  const ROWS = 30, COLS = 180, pos = [], idx = [], v = new THREE.Vector3();
  for (let i = 0; i <= ROWS; i++) for (let j = 0; j < COLS; j++) {
    const a = (j / COLS) * Math.PI * 2 - Math.PI, u = i / ROWS, st = strand(a);
    const y = lerp(hairLow(a), Y_TOP - 0.001, Math.pow(u, 0.80));
    const rim = Math.sqrt(1 - Math.pow(1 - Math.min(1, u / 0.15), 2));           // 邊緣收成圓的
    const front = Math.max(0, Math.cos(a)), top = sm(0.35, 0.95, u);
    let t = withCap ? 0.011 : (0.0195 + 0.0085 * top + 0.008 * top * front);     // 頭頂、額頭上方比較蓬
    t *= (0.70 + 0.30 * st * (1 - 0.55 * sm(0.80, 1.0, u)));                      // 髮束的起伏（到頭頂收掉）
    hairPoint(y, a, 0.0008 + t * rim, v); pos.push(v.x, v.y, v.z);
  }
  for (let i = 0; i < ROWS; i++) for (let j = 0; j < COLS; j++) { const a = i * COLS + j, b = i * COLS + (j + 1) % COLS, c2 = a + COLS, d2 = b + COLS; idx.push(a, b, c2, b, d2, c2); }
  parts.push({ pos, idx });
  if (withCap) return merge(parts);
  // 頭頂微微翹起來的兩小撮（圓圓的，不是尖的）
  const N = (y, a) => hairPoint(y, a, 1).sub(hairPoint(y, a, 0)).normalize();
  for (const [a, len, r] of [[0.60, 0.022, 0.019], [-0.30, 0.019, 0.017]]) {
    const root = hairPoint(0.222, a, 0.014), n = N(0.222, a), fwd = new THREE.Vector3(Math.sin(a) * 0.3, 0.10, 0.95).normalize();
    tuft(parts, root, root.clone().addScaledVector(n, len * 0.62).addScaledVector(fwd, len * 0.25), root.clone().addScaledVector(n, len * 0.50).addScaledVector(fwd, len * 1.15), r, 0.78, new THREE.Vector3(1, 0, 0), 9, 12, 0.42);
  }
  return merge(parts);
}

export function buildHead(pal, opts = {}) {
  const group = new THREE.Group();
  group.scale.setScalar(opts.headScale || 1.20);
  group.position.set(0, -0.040, 0.004);
  const withCap = opts.cap === true;
  const mats = [];
  const reg = m => { mats.push(m); return m; };
  const mesh = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; group.add(m); return m; };

  // ── 頭型與臉 ──
  const texs = {}; for (const k of Object.keys(FACES)) texs[k] = drawFace(pal, FACES[k]);
  const skin = reg(softMat({ color: pal.skin }, { rough: 0.56 }));
  const faceU = { value: texs.focus };
  skin.onBeforeCompile = sh => {
    sh.uniforms.faceTex = faceU;
    sh.vertexShader = 'varying vec3 vL;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vL = position;');
    sh.fragmentShader = 'uniform sampler2D faceTex; varying vec3 vL;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { // 臉頰一點紅潤
        float bl = smoothstep(0.030, 0.0, length(vec2(abs(vL.x) - 0.060, (vL.y - 0.052) * 1.5))) * step(0.03, vL.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.58, 0.50), bl * 0.16);
        if (vL.z > 0.02) { vec2 uv = vec2(0.5 + vL.x / ${FACE_SPAN.toFixed(3)}, (vL.y - (${FACE_Y0.toFixed(3)})) / ${FACE_SPAN.toFixed(3)});
          vec4 k = texture2D(faceTex, uv); diffuseColor.rgb = mix(diffuseColor.rgb, k.rgb, k.a); } }`);
  };
  skin.customProgramCacheKey = () => 'face';
  const skull = loft(84, 144, (u, v, out) => { const a = v * Math.PI * 2 - Math.PI, a2 = a - 0.45 * Math.sin(a); return skullPoint(lerp(-0.012, Y_TOP, Math.pow(u, 0.9)), a2 + Math.PI, 0, out); });
  mesh(skull, skin);
  // 耳朵
  const earG = new THREE.SphereGeometry(1, 20, 16);
  for (const s of [-1, 1]) {
    const e = mesh(earG, skin); e.position.set(s * 0.0985, 0.074, -0.008); e.scale.set(0.0130, 0.0290, 0.0205); e.rotation.set(0, s * -0.42, s * -0.10);
  }

  // ── 頭髮 ──
  const hairM = reg(softMat({ color: pal.hair }, { rough: 0.66 }));
  mesh(hairGeometry(withCap), hairM);

  // ── 球帽（預設不戴；opts.cap === true 才有）──
  const cap = new THREE.Group(); group.add(cap);
  if (withCap) {
    const capM = reg(softMat({ color: pal.cap }, { rough: 0.8 }));
    const capLine = a => lerp(0.110, 0.137, 0.5 + 0.5 * Math.cos(a));          // 帽緣：前高後低
    const dome = loft(22, 56, (u, v, out) => {
      const a = v * Math.PI * 2, y = lerp(capLine(a), Y_TOP - 0.0005, Math.pow(u, 0.8));
      const front = Math.pow(Math.max(0, Math.cos(a)), 1.5);
      skullPoint(y, a, 0.0145 + 0.006 * front * Math.sin(Math.PI * Math.min(1, u * 1.15)), out);
      out.y += 0.012 * sm(0.0, 1.0, u);
      return out;
    });
    const dm = new THREE.Mesh(dome, capM); dm.castShadow = true; cap.add(dm);
    const brimPt = (s, t, side, out) => {
      const a = s * 0.92, inner = skullPoint(0.137, a, 0.010, new THREE.Vector3());
      const len = 0.086 * (1 - 0.22 * s * s - 0.40 * Math.pow(Math.abs(s), 4));
      const dir = new THREE.Vector3(Math.sin(a * 0.45), 0, Math.cos(a * 0.45));
      out.copy(inner).addScaledVector(dir, len * t);
      out.y = 0.1375 - 0.019 * t * (0.7 + 0.3 * t) - 0.011 * Math.pow(Math.abs(s), 2.0) * (0.3 + 0.7 * t) - (side < 0 ? 0.0055 : 0);
      return out;
    };
    const brimG = loft(24, 28, (u, v, out) => { const s = lerp(-1, 1, u), w = v < 0.5 ? v * 2 : (1 - v) * 2; return brimPt(s, w, v < 0.5 ? 1 : -1, out); });
    const brim = new THREE.Mesh(brimG, capM); brim.castShadow = true; cap.add(brim);
  }

  return {
    group, cap,
    setFace(name) { faceU.value = texs[name] || texs.focus; },
    setCap(on) { cap.visible = on; },
    setOpacity(a) { for (const m of mats) { m.transparent = a < 1; m.opacity = a; } },
    tint(color, amount) {
      for (const m of mats) { if (!m.userData.base) m.userData.base = m.color.clone(); m.color.copy(m.userData.base).lerp(new THREE.Color(color), amount * 0.7); }
    },
  };
}
