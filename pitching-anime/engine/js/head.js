// 動漫風的頭：頭型、臉（表情畫在貼圖上）、耳朵、頭髮、球帽
// 區域座標：公尺，+Z 朝前、+X 是角色的左邊，原點在頭骨底部的關節
import * as THREE from 'three';
import { toonify, toonMat, addOutline, outlineMaterial } from './toon.js';

const lerp = (a, b, s) => a + (b - a) * s;
const sm = (a, b, x) => { const s = Math.min(1, Math.max(0, (x - a) / (b - a))); return s * s * (3 - 2 * s); };
const Y_TOP = 0.236, Y_BROW = 0.128, ZC = 0.004;
// 下半臉輪廓：[高度, 半寬, 前, 後]
const FACE = [[-0.012, 0.006, 0.058, 0.026], [0.000, 0.025, 0.078, 0.040], [0.014, 0.046, 0.089, 0.058], [0.034, 0.070, 0.097, 0.078],
  [0.060, 0.090, 0.102, 0.095], [0.090, 0.0965, 0.104, 0.105], [Y_BROW, 0.0985, 0.103, 0.109]];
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
  if (inflate === 0 && c > 0.9) { const da = Math.atan2(s, c) / 0.15, dy = (y - 0.056) / (y > 0.056 ? 0.024 : 0.012); nose = 0.0125 * Math.exp(-da * da) * Math.exp(-dy * dy); }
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
  calm: { brow: 0.10, browY: 0, open: 1, mouth: 'smile' },
  focus: { brow: 0.30, browY: -0.002, open: 0.92, mouth: 'line' },
  grit: { brow: 0.48, browY: -0.004, open: 0.84, mouth: 'grit' },
  shout: { brow: 0.46, browY: -0.003, open: 0.9, mouth: 'open' },
  smile: { brow: 0.02, browY: 0.002, open: 0.95, mouth: 'grin' },
  closed: { brow: 0.06, browY: 0, open: 0, mouth: 'line' },
  ouch: { brow: -0.30, browY: 0.004, open: 0.35, mouth: 'ouch' },
  think: { brow: -0.10, browY: 0.004, open: 1, mouth: 'o' },
};
function drawFace(pal, F) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  const X = x => 256 + x * PX, Y = y => 512 - (y - FACE_Y0) * PX;
  const INK = '#2a1a14';
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const s of [-1, 1]) {
    const ex = s * 0.0405, ey = 0.0885, ew = 0.0205, eh = 0.0150 * Math.max(0.08, F.open);
    g.save(); g.translate(X(ex), Y(ey)); g.scale(s, 1);          // s = +1：畫面右邊（角色的左眼），外眼角在 +x
    const w = ew * PX, h = eh * PX;
    if (F.open > 0.15) {
      // 眼白
      g.beginPath(); g.moveTo(-w, h * 0.25); g.quadraticCurveTo(-w * 0.35, -h * 1.25, w * 0.55, -h * 1.02); g.quadraticCurveTo(w * 1.02, -h * 0.55, w * 1.04, h * 0.12);
      g.quadraticCurveTo(w * 0.45, h * 1.12, -w * 0.5, h * 0.98); g.quadraticCurveTo(-w * 0.95, h * 0.8, -w, h * 0.25); g.closePath();
      g.fillStyle = '#fdfbf7'; g.fill(); g.save(); g.clip();
      // 眼白上緣的陰影
      g.fillStyle = 'rgba(120,110,140,0.28)'; g.fillRect(-w * 1.2, -h * 1.4, w * 2.4, h * 0.62);
      // 虹膜、瞳孔、高光
      const ir = Math.min(w * 0.66, 0.0118 * PX), ix = -w * 0.02, iy = -h * 0.04;
      const gr = g.createLinearGradient(0, iy - ir, 0, iy + ir); gr.addColorStop(0, '#2a1810'); gr.addColorStop(0.55, pal.eye || '#5a3a22'); gr.addColorStop(1, '#a8703c');
      g.beginPath(); g.ellipse(ix, iy, ir * 0.86, ir * 1.04, 0, 0, Math.PI * 2); g.fillStyle = gr; g.fill();
      g.lineWidth = 3; g.strokeStyle = '#1c100b'; g.stroke();
      g.beginPath(); g.ellipse(ix, iy + ir * 0.05, ir * 0.36, ir * 0.46, 0, 0, Math.PI * 2); g.fillStyle = '#120907'; g.fill();
      g.beginPath(); g.ellipse(ix - ir * 0.34 * s, iy - ir * 0.42, ir * 0.26, ir * 0.2, -0.4 * s, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
      g.beginPath(); g.ellipse(ix + ir * 0.34 * s, iy + ir * 0.5, ir * 0.11, ir * 0.09, 0, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.85)'; g.fill();
      g.restore();
      // 上眼線（外眼角上揚）、下眼線
      g.beginPath(); g.moveTo(-w * 1.06, h * 0.34); g.quadraticCurveTo(-w * 0.35, -h * 1.42, w * 0.58, -h * 1.12); g.quadraticCurveTo(w * 1.06, -h * 0.72, w * 1.22, -h * 0.5);
      g.quadraticCurveTo(w * 1.02, -h * 0.2, w * 1.0, h * 0.2); g.quadraticCurveTo(w * 0.9, -h * 0.72, w * 0.5, -h * 0.84); g.quadraticCurveTo(-w * 0.3, -h * 1.02, -w * 1.06, h * 0.34); g.closePath();
      g.fillStyle = INK; g.fill();
      g.beginPath(); g.moveTo(w * 0.72, h * 0.86); g.quadraticCurveTo(w * 0.2, h * 1.16, -w * 0.42, h * 1.04); g.lineWidth = 2.6; g.strokeStyle = INK; g.stroke();
    } else {
      // 閉眼：一道往下彎的弧
      g.beginPath(); g.moveTo(-w, -h * 0.5); g.quadraticCurveTo(0, w * 0.42, w * 1.08, -h * 0.8); g.lineWidth = 6; g.strokeStyle = INK; g.stroke();
    }
    // 眉毛：內側低、外側高 = 專注；反過來 = 擔心
    const by = (ey + 0.0245 + F.browY) - ey, bw = 0.0235 * PX, tilt = F.brow;
    g.beginPath();
    g.moveTo(-bw * 0.95, -by * PX + tilt * bw * 0.55 + 4); g.quadraticCurveTo(-bw * 0.1, -by * PX - 9 - tilt * 2, bw * 1.05, -by * PX - tilt * bw * 0.6 - 2);
    g.quadraticCurveTo(-bw * 0.1, -by * PX + 3 - tilt * 2, -bw * 0.95, -by * PX + tilt * bw * 0.55 + 4 + 9); g.closePath();
    g.fillStyle = pal.hair; g.fill(); g.lineWidth = 2; g.strokeStyle = pal.hair; g.stroke();
    g.restore();
  }
  // 鼻子：一小道陰影線
  g.beginPath(); g.moveTo(X(0.0035), Y(0.058)); g.quadraticCurveTo(X(0.0075), Y(0.050), X(0.002), Y(0.0475)); g.lineWidth = 3.2; g.strokeStyle = 'rgba(150,84,60,0.85)'; g.stroke();
  // 嘴
  const mx = X(0), my = Y(0.0265), mw = 0.0165 * PX;
  g.strokeStyle = INK; g.lineWidth = 4;
  if (F.mouth === 'smile') { g.beginPath(); g.moveTo(mx - mw, my - 2); g.quadraticCurveTo(mx, my + 7, mx + mw, my - 2); g.stroke(); }
  else if (F.mouth === 'line') { g.beginPath(); g.moveTo(mx - mw * 0.85, my + 1); g.quadraticCurveTo(mx, my - 2, mx + mw * 0.85, my + 1); g.stroke(); }
  else if (F.mouth === 'grin') {
    g.beginPath(); g.moveTo(mx - mw * 1.2, my - 6); g.quadraticCurveTo(mx, my - 2, mx + mw * 1.2, my - 6); g.quadraticCurveTo(mx, my + 26, mx - mw * 1.2, my - 6); g.closePath();
    g.fillStyle = '#fff'; g.fill(); g.stroke();
  } else if (F.mouth === 'grit') {
    g.beginPath(); g.moveTo(mx - mw * 1.15, my - 7); g.quadraticCurveTo(mx, my - 12, mx + mw * 1.15, my - 7); g.quadraticCurveTo(mx + mw * 1.2, my + 6, mx + mw * 0.95, my + 11);
    g.quadraticCurveTo(mx, my + 15, mx - mw * 0.95, my + 11); g.quadraticCurveTo(mx - mw * 1.2, my + 6, mx - mw * 1.15, my - 7); g.closePath();
    g.fillStyle = '#fff'; g.fill(); g.stroke();
    g.lineWidth = 2.2; g.beginPath(); g.moveTo(mx - mw * 1.05, my + 2); g.lineTo(mx + mw * 1.05, my + 2); g.stroke();
  } else if (F.mouth === 'open') {
    g.beginPath(); g.ellipse(mx, my + 6, mw * 0.95, 20, 0, 0, Math.PI * 2); g.fillStyle = '#7a2f2a'; g.fill(); g.stroke();
    g.save(); g.clip(); g.fillStyle = '#fff'; g.fillRect(mx - mw, my - 16, mw * 2, 9); g.fillStyle = '#e88a80'; g.beginPath(); g.ellipse(mx, my + 24, mw * 0.6, 10, 0, 0, Math.PI * 2); g.fill(); g.restore();
  } else if (F.mouth === 'ouch') { g.beginPath(); g.moveTo(mx - mw, my + 4); g.quadraticCurveTo(mx - mw * 0.4, my - 8, mx, my + 2); g.quadraticCurveTo(mx + mw * 0.4, my + 10, mx + mw, my - 2); g.stroke(); }
  else if (F.mouth === 'o') { g.beginPath(); g.ellipse(mx, my + 2, 7, 8, 0, 0, Math.PI * 2); g.fillStyle = '#7a2f2a'; g.fill(); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function logoTexture(pal) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.font = "900 200px 'Noto Sans TC','PingFang TC',sans-serif";
  g.lineWidth = 26; g.strokeStyle = pal.trim; g.strokeText('港', 128, 138); g.fillStyle = '#ffffff'; g.fillText('港', 128, 138);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function buildHead(pal, opts = {}) {
  const group = new THREE.Group();
  group.scale.setScalar(opts.headScale || 1.11);
  group.position.set(0, -0.026, 0.004);
  const mats = [];
  const reg = m => { mats.push(m); return m; };
  const mesh = (geo, mat, line = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; group.add(m); if (line && opts.outline !== false) addOutline(m, pal.line, 1); return m; };

  // ── 頭型與臉 ──
  const texs = {}; for (const k of Object.keys(FACES)) texs[k] = drawFace(pal, FACES[k]);
  const skin = reg(new THREE.MeshToonMaterial({ color: pal.skin }));
  toonify(skin, { rim: 0.12 });
  const prev = skin.onBeforeCompile; let shader = null;
  const faceU = { value: texs.focus }, capU = { value: opts.cap === false ? 0 : 1 };
  skin.onBeforeCompile = (sh, r) => {
    prev(sh, r); shader = sh;
    sh.uniforms.faceTex = faceU; sh.uniforms.uCap = capU;
    sh.vertexShader = 'varying vec3 vL;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vL = position;');
    sh.fragmentShader = 'uniform sampler2D faceTex; uniform float uCap; varying vec3 vL;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { // 帽簷的影子：額頭到眉毛上方一道較深的膚色
        float sh0 = smoothstep(0.1205, 0.1225, vL.y + 0.010 * (vL.x * vL.x) / 0.0064) * step(0.0, vL.z) * uCap;
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.80, 0.69, 0.70), sh0);
        // 臉頰一點紅潤
        float bl = smoothstep(0.030, 0.0, length(vec2(abs(vL.x) - 0.058, (vL.y - 0.055) * 1.5))) * step(0.03, vL.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.96, 0.60, 0.52), bl * 0.22);
        if (vL.z > 0.02) { vec2 uv = vec2(0.5 + vL.x / ${FACE_SPAN.toFixed(3)}, (vL.y - (${FACE_Y0.toFixed(3)})) / ${FACE_SPAN.toFixed(3)});
          vec4 k = texture2D(faceTex, uv); diffuseColor.rgb = mix(diffuseColor.rgb, k.rgb, k.a); } }`);
  };
  skin.customProgramCacheKey = () => 'face';
  const skull = loft(84, 144, (u, v, out) => { const a = v * Math.PI * 2 - Math.PI, a2 = a - 0.45 * Math.sin(a) ; return skullPoint(lerp(-0.012, Y_TOP, Math.pow(u, 0.9)), a2 + Math.PI, 0, out); });
  { // 頭型的描邊：下巴底面和後頸那一圈藏在脖子裡，不畫（不然會在脖子上露出小黑線）
    const m = mesh(skull, skin, false);
    if (opts.outline !== false) {
      const og = skull.clone(), P = og.attributes.position, I = og.index, keep = [];
      const hid = i => P.getY(i) < 0.018 && P.getZ(i) < 0.062;
      for (let t = 0; t < I.count; t += 3) { const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2); if (!(hid(a) && hid(b) && hid(c))) keep.push(a, b, c); }
      og.setIndex(keep);
      const o = new THREE.Mesh(og, outlineMaterial(pal.line, 1)); o.renderOrder = -1; m.add(o);
    }
  }
  // 耳朵
  const earG = new THREE.SphereGeometry(1, 18, 14);
  for (const s of [-1, 1]) { const e = mesh(earG, skin); e.position.set(s * 0.0985, 0.078, -0.004); e.scale.set(0.011, 0.027, 0.018); e.rotation.set(0, s * -0.35, s * -0.12); }

  // ── 頭髮：兩側與後腦（帽子下面露出來的部分），下緣是鋸齒狀的髮尾；額頭有幾撮瀏海 ──
  const hairM = reg(toonMat(pal.hair, { rim: 0.35 }));
  const A0 = 0.33 * Math.PI;                                        // 鬢角從耳朵前面開始
  const tri = x => Math.abs(((x % 1) + 1) % 1 - 0.5) * 2;
  const hairLow = k => 0.066 + 0.034 * Math.pow(Math.abs(Math.cos(k * Math.PI)), 2.2) + 0.014 * tri(k * 11);
  const hair = loft(12, 66, (u, v, out) => {
    const a = lerp(A0, 2 * Math.PI - A0, v), y = lerp(hairLow(v), 0.165, u);
    return skullPoint(y, a, 0.0068 + 0.002 * (1 - u) * tri(v * 11), out);
  }, false);
  mesh(hair, hairM);
  const fringe = loft(6, 30, (u, v, out) => {
    const a = lerp(-0.34 * Math.PI, 0.34 * Math.PI, v), y = lerp(0.112 + 0.022 * tri(v * 5 + 0.25), 0.150, u);
    return skullPoint(y, a, 0.0045 + 0.004 * (1 - u), out);
  }, false);
  mesh(fringe, hairM);

  // ── 球帽 ──
  const cap = new THREE.Group(); group.add(cap);
  const capM = reg(new THREE.MeshToonMaterial({ color: pal.cap })); toonify(capM, { rim: 0.25 });
  const prevC = capM.onBeforeCompile; const logoU = { value: logoTexture(pal) };
  capM.onBeforeCompile = (sh, r) => {
    prevC(sh, r); sh.uniforms.logoTex = logoU;
    sh.vertexShader = 'varying vec3 vL;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vL = position;');
    sh.fragmentShader = 'uniform sampler2D logoTex; varying vec3 vL;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      if (vL.z > 0.05 && abs(vL.x) < 0.036 && vL.y > 0.150 && vL.y < 0.222) { vec4 k = texture2D(logoTex, vec2(0.5 + vL.x / 0.072, (vL.y - 0.150) / 0.072)); diffuseColor.rgb = mix(diffuseColor.rgb, k.rgb, k.a); }`);
  };
  capM.customProgramCacheKey = () => 'cap' + pal.cap;
  const capLine = a => lerp(0.110, 0.137, 0.5 + 0.5 * Math.cos(a));          // 帽緣：前高後低
  const dome = loft(22, 56, (u, v, out) => {
    const a = v * Math.PI * 2, y = lerp(capLine(a), Y_TOP - 0.0005, Math.pow(u, 0.8));
    const front = Math.pow(Math.max(0, Math.cos(a)), 1.5);
    skullPoint(y, a, 0.0095 + 0.006 * front * Math.sin(Math.PI * Math.min(1, u * 1.15)), out);
    out.y += 0.010 * sm(0.0, 1.0, u);
    return out;
  });
  const dm = new THREE.Mesh(dome, capM); dm.castShadow = true; cap.add(dm); if (opts.outline !== false) addOutline(dm, pal.line, 1);
  // 帽簷：有厚度的弧形薄片，微微下彎、往前下方傾
  const brimPt = (s, t, side, out) => {
    const a = s * 0.92, inner = skullPoint(0.137, a, 0.006, new THREE.Vector3());
    const len = 0.086 * (1 - 0.22 * s * s - 0.40 * Math.pow(Math.abs(s), 4));
    const dir = new THREE.Vector3(Math.sin(a * 0.45), 0, Math.cos(a * 0.45));
    out.copy(inner).addScaledVector(dir, len * t);
    out.y = 0.1375 - 0.019 * t * (0.7 + 0.3 * t) - 0.011 * Math.pow(Math.abs(s), 2.0) * (0.3 + 0.7 * t) - (side < 0 ? 0.0055 : 0);
    return out;
  };
  const brimG = loft(24, 28, (u, v, out) => {
    // v 繞一圈：上表面（往外）→ 下表面（往回）；u：左到右
    const s = lerp(-1, 1, u), w = v < 0.5 ? v * 2 : (1 - v) * 2;
    return brimPt(s, w, v < 0.5 ? 1 : -1, out);
  });
  const brimM = reg(toonMat(pal.cap, { rim: 0.2 }));
  const brim = new THREE.Mesh(brimG, brimM); brim.castShadow = true; cap.add(brim); if (opts.outline !== false) addOutline(brim, pal.line, 1);
  const btn = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 12, 8), capM); btn.position.set(0, Y_TOP + 0.0115, ZC); btn.scale.y = 0.6; cap.add(btn);
  cap.visible = opts.cap !== false;

  return {
    group, cap,
    setFace(name) { faceU.value = texs[name] || texs.focus; },
    setCap(on) { cap.visible = on; capU.value = on ? 1 : 0; },
    setOpacity(a) { for (const m of mats) { m.transparent = a < 1; m.opacity = a; } },
    tint(color, amount) {
      for (const m of mats) { if (!m.userData.base) m.userData.base = m.color.clone(); m.color.copy(m.userData.base).lerp(new THREE.Color(color), amount * 0.7); }
    },
  };
}
