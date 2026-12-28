// 場景：一座完整的棒球場（見 stadium.js）、有雲的藍天、柔和的日光與影子
// 座標：+X 朝本壘（18.44 m）、Y 向上、+Z 是三壘側；投手板前緣在原點
import * as THREE from 'three';
import { moundHeight, RUBBER_HEIGHT } from './terrain.js';
import { buildStadium, grassBlades, FIELD, loadField } from './stadium.js';
export { loadField };

export const PALETTE = { navy: '#28314f', orange: '#f47a22', cream: '#fff8ea', ink: '#1b2236', grass: '#4c8a44', grassDark: '#3d7739', dirt: '#96623f', dirtDark: '#7a4d31', sky: '#6fa5d6' };

export function createWorld(W = 1920, H = 1080, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false });
  renderer.setPixelRatio(1); renderer.setSize(W, H);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.86;
  const scene = new THREE.Scene();
  const HORIZON = '#d3e3f0';
  scene.fog = new THREE.Fog(HORIZON, 60, 900);
  // 環境光：實拍球場的天空與地面反射（太陽另外用有影子的主光）
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromEquirectangular(FIELD.env).texture; scene.environmentIntensity = 0.62; scene.environmentRotation.set(0, -86 * Math.PI / 180, 0);
  pm.dispose();
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.05, 900);

  // ── 光：半球光＋主光（有影子）＋補光＋背光──
  const amb = new THREE.HemisphereLight('#eaf3ff', '#c9a88c', 0.22);
  const sun = new THREE.DirectionalLight('#fff0dc', 3.7);
  const SUN_DIR = new THREE.Vector3(-0.40, 1.0, 0.64).normalize();
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.028; sun.shadow.radius = 5;
  const sc = sun.shadow.camera; sc.left = -3.6; sc.right = 3.6; sc.top = 3.6; sc.bottom = -3.6; sc.near = 1; sc.far = 40;
  const fill = new THREE.DirectionalLight('#dfe8ff', 0.30), back = new THREE.DirectionalLight('#ffffff', 0.45);
  const FILL_DIR = new THREE.Vector3(0.80, 0.55, 0.45).normalize(), BACK_DIR = new THREE.Vector3(0.10, 0.60, -0.85).normalize();
  scene.add(amb, sun, sun.target, fill, fill.target, back, back.target);
  const focus = new THREE.Vector3(0.6, 0.9, 0);
  const setFocus = p => {
    focus.copy(p);
    for (const [l, d] of [[sun, SUN_DIR], [fill, FILL_DIR], [back, BACK_DIR]]) { l.target.position.copy(focus); l.position.copy(focus).addScaledVector(d, 18); l.target.updateMatrixWorld(); l.updateMatrixWorld(); }
    if (world) world.blades.userData.center(p.x - world.field.position.x, p.z - world.field.position.z);
  };
  let world = null;
  setFocus(focus);

  // ── 球場：整座放在 field 裡，可以整個平移（平地的練習改到外野草地上做）──
  const field = new THREE.Group(); scene.add(field);
  const stadium = buildStadium(); field.add(stadium.root);
  const env = stadium.root;
  const blades = grassBlades(); field.add(blades);
  // 投手丘（依正式規格的高度），材質跟地面同一個
  const mound = new THREE.Group(); field.add(mound);
  const mg = new THREE.PlaneGeometry(6.4, 6.4, 96, 96); mg.rotateX(-Math.PI / 2); mg.translate(0.46, 0, 0);
  const mp = mg.attributes.position;
  for (let i = 0; i < mp.count; i++) mp.setY(i, moundHeight(mp.getX(i), mp.getZ(i)) + 0.001);
  mg.computeVertexNormals();
  const mm = new THREE.Mesh(mg, stadium.ground.material); mm.receiveShadow = true; mound.add(mm);
  const white = new THREE.MeshStandardMaterial({ color: '#f6f4ee', roughness: 0.85 });
  const rubber = new THREE.Mesh(new THREE.BoxGeometry(0.152, 0.03, 0.61), white);
  rubber.position.set(-0.076, RUBBER_HEIGHT - 0.008, 0); rubber.receiveShadow = true; field.add(rubber);
  // 本壘板與好球帶目標
  const plateShape = new THREE.Shape(); plateShape.moveTo(0, -0.216); plateShape.lineTo(0, 0.216); plateShape.lineTo(0.216, 0.216); plateShape.lineTo(0.432, 0); plateShape.lineTo(0.216, -0.216); plateShape.closePath();
  const plate = new THREE.Mesh(new THREE.ShapeGeometry(plateShape), white); plate.rotation.x = -Math.PI / 2; plate.position.set(18.44 - 0.216, 0.004, 0); plate.receiveShadow = true; field.add(plate);
  const target = new THREE.Group(); scene.add(target);
  const zone = new THREE.Mesh(new THREE.PlaneGeometry(0.43, 0.62), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })); zone.rotation.y = Math.PI / 2; zone.position.set(18.3, 0.82, 0);
  const zl = new THREE.LineSegments(new THREE.EdgesGeometry(zone.geometry), new THREE.LineBasicMaterial({ color: '#ffffff', toneMapped: false })); zl.rotation.y = Math.PI / 2; zl.position.copy(zone.position);
  target.add(zone, zl);

  // 平地練習的位置：右中外野的草地（面向本壘，背後是全壘打牆與記分板）
  const PRACTICE = new THREE.Vector3(46, 0, 17);
  world = {
    blades, renderer, scene, camera, env, field, mound, rubber, plate: { visible: true }, target, sun, amb, fill, back, SUN_DIR, setFocus, W, H,
    clearColor: HORIZON,
    // 'field'＝站在投手丘上；沒有投手丘的場景與 'studio'（講觀念、做訓練動作）＝整座球場平移，人站在外野草地上
    setStage(mode) {
      const onMound = mode !== 'studio' && world._mound !== false;
      field.position.copy(onMound ? new THREE.Vector3(0, 0, 0) : PRACTICE); field.updateMatrixWorld(true);
      target.visible = onMound;
      world.stage = mode === 'studio' ? 'studio' : 'field';
    },
    render(cam = camera) { renderer.info.render.frame++; renderer.render(scene, cam); },
  };
  renderer.setClearColor(world.clearColor);
  return world;
}
