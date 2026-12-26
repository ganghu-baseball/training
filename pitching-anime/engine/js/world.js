// 場景：動畫風的校園球場（天空、雲、遠山、樹、圍網、草地、紅土、投手丘）＋光線與影子
// 座標：+X 朝本壘（18.44 m）、Y 向上、+Z 是三壘側；投手板前緣在原點
import * as THREE from 'three';
import { moundHeight, RUBBER_HEIGHT } from './terrain.js';
import { toonMat, addOutline } from './toon.js';

export const PALETTE = { navy: '#2c3444', orange: '#f47a22', cream: '#fff8ea', ink: '#2b1c16', grass: '#7fc46a', grassDark: '#6ab45a', dirt: '#d9a273', dirtDark: '#c48a5c', sky: '#5aa6e8' };

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const tex = (c, rep) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = THREE.RepeatWrapping; t.repeat.set(rep, 1); } return t; };

// 天空：上深下淺的藍，加上邊緣清楚的積雲（賽璐珞畫法：亮面、暗面兩階）
function skyTexture() {
  const W = 4096, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#2f7fd6'); gr.addColorStop(0.45, '#5aa9ea'); gr.addColorStop(0.78, '#a9d8f6'); gr.addColorStop(1, '#dff2fb');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  const r = rng(11);
  // 積雲：底部平、上面一球一球（很多小圓沿著底線排，中間的比較高）
  const cloud = (cx, cy, s, n) => {
    const blobs = [];
    for (let i = 0; i < n; i++) { const t = i / (n - 1) - 0.5, hgt = Math.cos(t * Math.PI); const rad = s * (0.34 + 0.5 * hgt * (0.7 + 0.3 * r())); blobs.push([cx + t * s * 3.4, cy - rad * 0.8 - hgt * s * 0.35 * r(), rad]); }
    for (let i = 0; i < n * 2; i++) { const t = i / (n * 2 - 1) - 0.5; blobs.push([cx + t * s * 3.6, cy - s * 0.16, s * 0.26]); }
    const draw = (col, dy, k) => { g.fillStyle = col; g.beginPath(); for (const [x, y, rad] of blobs) { g.moveTo(x + rad * k, y + dy); g.arc(x, y + dy, rad * k, 0, Math.PI * 2); } g.fill(); };
    for (const off of [0, W, -W]) { g.save(); g.translate(off, 0); g.beginPath(); g.rect(-W, 0, W * 3, cy + s * 0.08); g.clip(); draw('#bcd6f0', s * 0.14, 1.0); draw('#ffffff', 0, 0.97); draw('#fffdf6', -s * 0.06, 0.78); g.restore(); }
  };
  for (let i = 0; i < 13; i++) cloud(r() * W, H * (0.52 + r() * 0.30), 30 + r() * 46, 6 + Math.floor(r() * 4));
  for (let i = 0; i < 5; i++) cloud(r() * W, H * (0.30 + r() * 0.16), 60 + r() * 50, 8);
  // 地平線附近的霧氣
  const hz = g.createLinearGradient(0, H * 0.86, 0, H); hz.addColorStop(0, 'rgba(235,246,252,0)'); hz.addColorStop(1, 'rgba(240,248,252,0.95)');
  g.fillStyle = hz; g.fillRect(0, H * 0.86, W, H * 0.14);
  return tex(c);
}
// 一圈遠景（透明底）：fn 在畫布上畫出輪廓
function band(radius, y0, height, draw, W = 4096, Hpx = 512) {
  const c = document.createElement('canvas'); c.width = W; c.height = Hpx; draw(c.getContext('2d'), W, Hpx);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 96, 1, true), new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, side: THREE.BackSide, depthWrite: false, fog: false }));
  m.position.y = y0 + height / 2; return m;
}
function groundTexture() {
  // 240 m 見方，本壘朝 +X。畫布 x → 世界 +X、畫布 y → 世界 +Z
  const S = 4096, M = 240, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const px = v => (v / M + 0.5) * S, len = v => v / M * S;
  g.fillStyle = PALETTE.grass; g.fillRect(0, 0, S, S);
  // 割草紋：以本壘為圓心的同心環
  const HX = 18.44;
  for (let i = 0; i < 26; i++) { g.strokeStyle = i % 2 ? 'rgba(255,255,255,0.055)' : 'rgba(0,60,20,0.05)'; g.lineWidth = len(5); g.beginPath(); g.arc(px(HX), px(0), len(7.5 + i * 5), 0, Math.PI * 2); g.stroke(); }
  // 內野紅土：壘間的弧形區域、壘包跑道、本壘區、投手丘
  g.fillStyle = PALETTE.dirt;
  g.beginPath(); g.arc(px(0), px(0), len(29), 0, Math.PI * 2); g.fill();
  g.fillStyle = PALETTE.grass; g.beginPath();
  // 內野草皮（菱形，四角在壘包內側）
  const B = 27.43 / Math.SQRT2 * 2;       // 本壘到二壘的距離
  const dia = [[HX - 3.2, 0], [HX - B / 2, B / 2 - 3.2], [HX - B + 3.2, 0], [HX - B / 2, -B / 2 + 3.2]];
  g.moveTo(px(dia[0][0]), px(dia[0][1])); for (const p of dia.slice(1)) g.lineTo(px(p[0]), px(p[1])); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(0,60,20,0.05)'; g.lineWidth = len(2.4); g.save(); g.clip(); for (let i = -20; i < 20; i += 2) { g.beginPath(); g.moveTo(px(HX - 60), px(i * 2.4 - 60)); g.lineTo(px(HX + 60), px(i * 2.4 + 60)); g.stroke(); } g.restore();
  g.fillStyle = PALETTE.dirt;
  g.beginPath(); g.arc(px(0.46), px(0), len(2.9), 0, Math.PI * 2); g.fill();          // 投手丘
  g.beginPath(); g.arc(px(HX), px(0), len(4.0), 0, Math.PI * 2); g.fill();            // 本壘區
  // 界外草地：一、三壘邊線外
  // 邊線、打擊區（白線）
  g.strokeStyle = '#fbfaf2'; g.lineWidth = Math.max(2, len(0.10));
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(px(HX), px(0)); g.lineTo(px(HX - 110), px(s * 110)); g.stroke(); }
  for (const s of [-1, 1]) g.strokeRect(px(HX - 0.9), px(s * 0.75 - 0.6 + (s < 0 ? 0 : 0)), len(1.8), len(1.2));
  // 壘包
  g.fillStyle = '#ffffff'; for (const p of [[HX - B / 2, B / 2], [HX - B, 0], [HX - B / 2, -B / 2]]) g.fillRect(px(p[0]) - len(0.19), px(p[1]) - len(0.19), len(0.38), len(0.38));
  // 筆觸：深淺不一的小色塊，讓大片顏色不死板
  const r = rng(5);
  for (let i = 0; i < 2600; i++) { const x = r() * S, y = r() * S; g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,40,10,0.035)'; g.beginPath(); g.ellipse(x, y, 6 + r() * 26, 2 + r() * 5, r() * 3, 0, Math.PI * 2); g.fill(); }
  const t = tex(c); return t;
}

export function createWorld(W = 1920, H = 1080, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false });
  renderer.setPixelRatio(1); renderer.setSize(W, H);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#dff0fa', 70, 330);
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.05, 900);

  // ── 光：暖色主光（太陽）＋偏藍紫的環境光 → 亮面暖、暗面冷 ──
  const amb = new THREE.AmbientLight('#b9bfe8', Math.PI * 0.60);
  const sun = new THREE.DirectionalLight('#fff1d8', Math.PI * 0.50);
  const SUN_DIR = new THREE.Vector3(0.50, 1.0, 0.72).normalize();
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.01;
  const sc = sun.shadow.camera; sc.left = -3.2; sc.right = 3.2; sc.top = 3.2; sc.bottom = -3.2; sc.near = 1; sc.far = 40;
  scene.add(amb, sun, sun.target);
  const focus = new THREE.Vector3(0.6, 0.9, 0);
  const setFocus = p => { focus.copy(p); sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(SUN_DIR, 18); sun.target.updateMatrixWorld(); sun.updateMatrixWorld(); };
  setFocus(focus);

  // ── 天空與遠景 ──
  const env = new THREE.Group(); scene.add(env);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.56), new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -10; env.add(sky);
  const r = rng(23);
  env.add(band(520, -4, 78, (g, w, h) => {          // 遠山（兩層）
    for (const [col, base, amp] of [['#a9c6e2', 0.42, 0.28], ['#8fb4d2', 0.62, 0.22]]) {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, h);
      const ph = r() * 9; for (let x = 0; x <= w; x += 8) { const t = x / w * Math.PI * 2; g.lineTo(x, h * (base - amp * (0.5 + 0.28 * Math.sin(t * 3 + ph) + 0.16 * Math.sin(t * 7 + ph * 2) + 0.07 * Math.sin(t * 19 + ph)))); }
      g.lineTo(w, h); g.closePath(); g.fill();
    }
  }));
  env.add(band(205, -1, 30, (g, w, h) => {           // 樹林：一團一團的樹冠，亮暗兩階
    for (const [col, base, k] of [['#4f9a63', 0.30, 1], ['#69b672', 0.42, 0.78]]) {
      g.fillStyle = col; g.fillRect(0, h * (base + 0.22), w, h);
      for (let x = -40; x < w + 40; x += 26 + r() * 30) { const rad = (34 + r() * 44) * k; g.beginPath(); g.arc(x, h * (base + 0.24) + (r() - 0.5) * 14, rad, 0, Math.PI * 2); g.fill(); }
    }
    g.fillStyle = '#3f8455'; for (let x = 0; x < w; x += 40 + r() * 60) { g.beginPath(); g.ellipse(x, h * 0.78 + r() * 30, 30 + r() * 50, 16 + r() * 14, 0, 0, Math.PI * 2); g.fill(); }
  }));
  env.add(band(150, 0, 5.2, (g, w, h) => {           // 外野圍牆：深綠色＋上緣黃線
    g.fillStyle = '#2f6b52'; g.fillRect(0, h * 0.18, w, h); g.fillStyle = '#f2cf4a'; g.fillRect(0, h * 0.18, w, h * 0.06);
    g.fillStyle = 'rgba(255,255,255,0.10)'; for (let x = 0; x < w; x += 64) g.fillRect(x, h * 0.24, 3, h);
  }, 2048, 128));

  // ── 地面 ──
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshBasicMaterial({ map: groundTexture() }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.002; env.add(ground);
  const far = new THREE.Mesh(new THREE.RingGeometry(118, 700, 64), new THREE.MeshBasicMaterial({ color: '#78bd68' })); far.rotation.x = -Math.PI / 2; far.position.y = -0.01; env.add(far);
  const shadowFlat = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ color: '#1c2a55', opacity: 0.30 }));
  shadowFlat.rotation.x = -Math.PI / 2; shadowFlat.position.y = 0.002; shadowFlat.receiveShadow = true; scene.add(shadowFlat);

  // ── 投手丘（依正式規格的高度）──
  const mound = new THREE.Group(); scene.add(mound);
  const mg = new THREE.PlaneGeometry(6.4, 6.4, 96, 96); mg.rotateX(-Math.PI / 2); mg.translate(0.46, 0, 0);
  const mp = mg.attributes.position, col = [];
  const cDirt = new THREE.Color(PALETTE.dirt), cTop = new THREE.Color('#e6b488'), cShade = new THREE.Color(PALETTE.dirtDark), tmp = new THREE.Color();
  for (let i = 0; i < mp.count; i++) {
    const x = mp.getX(i), z = mp.getZ(i), h = moundHeight(x, z); mp.setY(i, h + 0.001);
    const dx = moundHeight(x + 0.04, z) - moundHeight(x - 0.04, z), dz = moundHeight(x, z + 0.04) - moundHeight(x, z - 0.04);
    const lit = Math.max(-1, Math.min(1, -(dx * SUN_DIR.x + dz * SUN_DIR.z) * 14));
    tmp.copy(cDirt).lerp(lit > 0 ? cTop : cShade, Math.min(1, Math.abs(lit)) * 0.8); col.push(tmp.r, tmp.g, tmp.b);
  }
  mg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mm = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ vertexColors: true })); mound.add(mm);
  const ms = new THREE.Mesh(mg, new THREE.ShadowMaterial({ color: '#1c2a55', opacity: 0.30 })); ms.position.y = 0.003; ms.receiveShadow = true; mound.add(ms);
  const rubber = new THREE.Mesh(new THREE.BoxGeometry(0.152, 0.03, 0.61), new THREE.MeshBasicMaterial({ color: '#fbfaf4' }));
  rubber.position.set(-0.076, RUBBER_HEIGHT - 0.008, 0); scene.add(rubber);
  // 本壘板與好球帶目標
  const plateShape = new THREE.Shape(); plateShape.moveTo(0, -0.216); plateShape.lineTo(0, 0.216); plateShape.lineTo(0.216, 0.216); plateShape.lineTo(0.432, 0); plateShape.lineTo(0.216, -0.216); plateShape.closePath();
  const plate = new THREE.Mesh(new THREE.ShapeGeometry(plateShape), new THREE.MeshBasicMaterial({ color: '#ffffff' })); plate.rotation.x = -Math.PI / 2; plate.position.set(18.44 - 0.216, 0.004, 0); scene.add(plate);
  const target = new THREE.Group(); scene.add(target);
  const zone = new THREE.Mesh(new THREE.PlaneGeometry(0.43, 0.62), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })); zone.rotation.y = Math.PI / 2; zone.position.set(18.3, 0.82, 0);
  const zl = new THREE.LineSegments(new THREE.EdgesGeometry(zone.geometry), new THREE.LineBasicMaterial({ color: '#ffffff' })); zl.rotation.y = Math.PI / 2; zl.position.copy(zone.position);
  target.add(zone, zl);

  const world = {
    renderer, scene, camera, env, mound, rubber, plate, target, sun, amb, SUN_DIR, setFocus, W, H,
    clearColor: '#8cc4ee',
    // 室內／純色背景（講解觀念、做訓練動作時用）：把球場收起來
    setStage(mode) {
      const field = mode !== 'studio';
      env.visible = field; mound.visible = field && world._mound !== false; rubber.visible = mound.visible; plate.visible = field; target.visible = field;
      shadowFlat.visible = true;
      renderer.setClearColor(mode === 'studio' ? (world.studioColor || '#f3ead8') : world.clearColor);
      scene.fog.color.set(mode === 'studio' ? (world.studioColor || '#f3ead8') : '#dff0fa');
    },
    render(cam = camera) { renderer.info.render.frame++; renderer.render(scene, cam); },
  };
  renderer.setClearColor(world.clearColor);
  return world;
}
