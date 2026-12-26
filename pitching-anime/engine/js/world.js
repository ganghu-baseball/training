// 場景（港湖 3D 人物模組「小朋友人物」影片的樣子）：藍色漸層背景、紅土球場、遠處一圈草地、柔和的光與影子
// 座標：+X 朝本壘（18.44 m）、Y 向上、+Z 是三壘側；投手板前緣在原點
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { moundHeight, RUBBER_HEIGHT } from './terrain.js';

export const PALETTE = { navy: '#28314f', orange: '#f47a22', cream: '#fff8ea', ink: '#1b2236', grass: '#4c8a44', grassDark: '#3d7739', dirt: '#96623f', dirtDark: '#7a4d31', sky: '#6fa5d6' };

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const tex = (c, tile) => {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (tile) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
};

// 背景：由上到下的漸層（畫在一個大球的內側）。stops：[位置 0~1（0 是天頂、0.893 是地平線）, 顏色]
function gradientTexture(stops) {
  const c = document.createElement('canvas'); c.width = 8; c.height = 1024; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 1024); for (const [p, col] of stops) gr.addColorStop(p, col);
  g.fillStyle = gr; g.fillRect(0, 0, 8, 1024);
  return tex(c);
}
// 紅土：細細的顆粒感（可以無縫重複）
function dirtTexture() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = rng(7);
  g.fillStyle = '#6b4731'; g.fillRect(0, 0, S, S);
  const wrap = (x, y, fn) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) if (x + dx > -80 && x + dx < S + 80 && y + dy > -80 && y + dy < S + 80) fn(x + dx, y + dy); };
  for (let i = 0; i < 46; i++) {            // 大塊的深淺
    const x = r() * S, y = r() * S, rad = 60 + r() * 130, col = r() < 0.5 ? '80,52,34' : '132,94,66';
    wrap(x, y, (px, py) => { const gr = g.createRadialGradient(px, py, 0, px, py, rad); gr.addColorStop(0, `rgba(${col},0.16)`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(px - rad, py - rad, rad * 2, rad * 2); });
  }
  for (let i = 0; i < 52000; i++) {         // 細細的顆粒
    const x = r() * S, y = r() * S, k = r(), rad = 0.45 + r() * r() * 1.5;
    g.fillStyle = k < 0.48 ? `rgba(60,38,24,${0.16 + r() * 0.28})` : k < 0.94 ? `rgba(150,108,78,${0.12 + r() * 0.24})` : `rgba(196,160,126,${0.2 + r() * 0.3})`;
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  return tex(c, true);
}
function grassTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = rng(19);
  g.fillStyle = '#2a4d2e'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 5200; i++) {
    const x = r() * S, y = r() * S, k = r();
    g.fillStyle = k < 0.5 ? `rgba(24,60,30,${0.2 + r() * 0.3})` : `rgba(78,120,66,${0.12 + r() * 0.22})`;
    g.beginPath(); g.ellipse(x, y, 1 + r() * 3, 0.8 + r() * 2, r() * 3, 0, Math.PI * 2); g.fill();
  }
  return tex(c, true);
}
// 木地板（室內的訓練動作用）
function woodTexture() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = rng(31);
  const PW = S / 8;                                         // 一片木板的寬度
  for (let row = 0; row < 8; row++) {
    let x = -r() * S * 0.5;
    while (x < S) {
      const len = S * (0.42 + r() * 0.30), l = 40 + r() * 9, col = `hsl(${23 + r() * 5}, ${40 + r() * 8}%, ${l * 0.50}%)`;
      g.fillStyle = col; g.fillRect(x, row * PW, len, PW);
      for (let k = 0; k < 16; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '60,34,18' : '190,140,96'},${0.05 + r() * 0.08})`; g.fillRect(x + r() * len, row * PW + r() * PW, 30 + r() * 160, 1 + r() * 2); }
      g.fillStyle = 'rgba(30,18,10,0.75)'; g.fillRect(x + len - 2, row * PW, 3, PW);
      x += len;
    }
    g.fillStyle = 'rgba(30,18,10,0.8)'; g.fillRect(0, row * PW - 1.5, S, 3);
  }
  return tex(c, true);
}
// 依世界座標貼圖（tile：幾公尺重複一次）
function worldUV(geo, tile) {
  const p = geo.attributes.position, uv = [];
  for (let i = 0; i < p.count; i++) uv.push(p.getX(i) / tile, p.getZ(i) / tile);
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}
const flat = geo => { geo.rotateX(-Math.PI / 2); return geo; };

export function createWorld(W = 1920, H = 1080, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false });
  renderer.setPixelRatio(1); renderer.setSize(W, H);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.98;
  const scene = new THREE.Scene();
  const HORIZON = { field: '#6c98c4', studio: '#34507c' };
  scene.fog = new THREE.Fog(HORIZON.field, 60, 240);
  // 柔和的環境反射（讓皮膚、球鞋、手套有一點光澤）
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.5;
  pm.dispose();
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.05, 900);

  // ── 光：半球光＋主光（有影子）＋補光＋背光（數值沿用港湖 3D 人物模組）──
  const amb = new THREE.HemisphereLight('#ffffff', '#cfc7bb', 0.58);
  const sun = new THREE.DirectionalLight('#ffffff', 2.2);
  const SUN_DIR = new THREE.Vector3(-0.40, 1.0, 0.64).normalize();
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 5;
  const sc = sun.shadow.camera; sc.left = -3.6; sc.right = 3.6; sc.top = 3.6; sc.bottom = -3.6; sc.near = 1; sc.far = 40;
  const fill = new THREE.DirectionalLight('#dfe8ff', 0.6), back = new THREE.DirectionalLight('#ffffff', 0.9);
  const FILL_DIR = new THREE.Vector3(0.80, 0.55, 0.45).normalize(), BACK_DIR = new THREE.Vector3(0.10, 0.60, -0.85).normalize();
  scene.add(amb, sun, sun.target, fill, fill.target, back, back.target);
  const focus = new THREE.Vector3(0.6, 0.9, 0);
  const setFocus = p => {
    focus.copy(p);
    for (const [l, d] of [[sun, SUN_DIR], [fill, FILL_DIR], [back, BACK_DIR]]) { l.target.position.copy(focus); l.position.copy(focus).addScaledVector(d, 18); l.target.updateMatrixWorld(); l.updateMatrixWorld(); }
  };
  setFocus(focus);

  // ── 背景：藍色漸層（地平線附近亮、往上漸深）；室內是深藍色 ──
  const SKY = {
    field: gradientTexture([[0, '#1d3c66'], [0.45, '#2b5488'], [0.72, '#4577ac'], [0.893, '#6c98c4'], [1, '#6c98c4']]),
    studio: gradientTexture([[0, '#182a47'], [0.55, '#22395f'], [0.80, '#2c4870'], [0.893, '#34507c'], [1, '#34507c']]),
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.56), new THREE.MeshBasicMaterial({ map: SKY.field, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
  sky.renderOrder = -10; scene.add(sky);

  // ── 球場：整片紅土內野，外面一圈草地 ──
  const env = new THREE.Group(); scene.add(env);
  const DT = dirtTexture(), TILE = 2.6;
  const dirtM = new THREE.MeshStandardMaterial({ map: DT, roughness: 1, metalness: 0 });
  const dirt = new THREE.Mesh(worldUV(flat(new THREE.CircleGeometry(34, 96)), TILE), dirtM); dirt.position.set(9, -0.002, 0); dirt.receiveShadow = true; env.add(dirt);
  { const p = dirt.geometry.attributes.position, uv = dirt.geometry.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + 9) / TILE, p.getZ(i) / TILE); }
  const GT = grassTexture(); GT.repeat.set(1, 1);
  const grass = new THREE.Mesh(worldUV(flat(new THREE.RingGeometry(33.5, 700, 96, 1)), 5), new THREE.MeshStandardMaterial({ map: GT, roughness: 1, metalness: 0 }));
  grass.position.set(9, -0.006, 0); env.add(grass);
  // ── 室內：木地板 ──
  const studio = new THREE.Group(); studio.visible = false; scene.add(studio);
  const floor = new THREE.Mesh(worldUV(flat(new THREE.CircleGeometry(60, 64)), 2.2), new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.62, metalness: 0 }));
  floor.position.y = -0.002; floor.receiveShadow = true; studio.add(floor);

  // ── 投手丘（依正式規格的高度）──
  const mound = new THREE.Group(); scene.add(mound);
  const mg = new THREE.PlaneGeometry(6.4, 6.4, 96, 96); mg.rotateX(-Math.PI / 2); mg.translate(0.46, 0, 0);
  const mp = mg.attributes.position;
  for (let i = 0; i < mp.count; i++) mp.setY(i, moundHeight(mp.getX(i), mp.getZ(i)) + 0.001);
  mg.computeVertexNormals(); worldUV(mg, TILE);
  const mm = new THREE.Mesh(mg, dirtM); mm.receiveShadow = true; mound.add(mm);
  const white = new THREE.MeshStandardMaterial({ color: '#f6f4ee', roughness: 0.85 });
  const rubber = new THREE.Mesh(new THREE.BoxGeometry(0.152, 0.03, 0.61), white);
  rubber.position.set(-0.076, RUBBER_HEIGHT - 0.008, 0); rubber.receiveShadow = true; scene.add(rubber);
  // 本壘板與好球帶目標
  const plateShape = new THREE.Shape(); plateShape.moveTo(0, -0.216); plateShape.lineTo(0, 0.216); plateShape.lineTo(0.216, 0.216); plateShape.lineTo(0.432, 0); plateShape.lineTo(0.216, -0.216); plateShape.closePath();
  const plate = new THREE.Mesh(new THREE.ShapeGeometry(plateShape), white); plate.rotation.x = -Math.PI / 2; plate.position.set(18.44 - 0.216, 0.004, 0); plate.receiveShadow = true; scene.add(plate);
  const target = new THREE.Group(); scene.add(target);
  const zone = new THREE.Mesh(new THREE.PlaneGeometry(0.43, 0.62), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })); zone.rotation.y = Math.PI / 2; zone.position.set(18.3, 0.82, 0);
  const zl = new THREE.LineSegments(new THREE.EdgesGeometry(zone.geometry), new THREE.LineBasicMaterial({ color: '#ffffff', toneMapped: false })); zl.rotation.y = Math.PI / 2; zl.position.copy(zone.position);
  target.add(zone, zl);

  const world = {
    renderer, scene, camera, env, mound, rubber, plate, target, sun, amb, fill, back, SUN_DIR, setFocus, W, H, studio,
    clearColor: HORIZON.field,
    // 室內（講解觀念、做訓練動作時用）：木地板＋深藍背景，把球場收起來
    setStage(mode) {
      const field = mode !== 'studio';
      env.visible = field; studio.visible = !field; mound.visible = field && world._mound !== false; rubber.visible = mound.visible; plate.visible = field; target.visible = field;
      sky.material.map = field ? SKY.field : SKY.studio;
      const col = field ? HORIZON.field : HORIZON.studio;
      renderer.setClearColor(col); scene.fog.color.set(col);
      scene.fog.near = field ? 60 : 16; scene.fog.far = field ? 240 : 60;
      world.stage = field ? 'field' : 'studio';
    },
    render(cam = camera) { renderer.info.render.frame++; renderer.render(scene, cam); },
  };
  renderer.setClearColor(world.clearColor);
  return world;
}
