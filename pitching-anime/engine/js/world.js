// 場景：一座完整的棒球場（見 stadium.js）、有雲的藍天、柔和的日光與影子
// 座標：+X 朝本壘（18.44 m）、Y 向上、+Z 是三壘側；投手板前緣在原點
import * as THREE from 'three';
import { makeDust } from './fx3d.js';
import { moundHeight, RUBBER_HEIGHT } from './terrain.js';
import { buildStadium, grassBlades, FIELD, loadField } from './stadium.js';
import { sunUniforms } from './shade.js';
export { loadField };

// ── 攝影機後製：依實際鏡頭（焦距、光圈、對焦距離）算出景深，再做一點暗角 ──
// 每個不透明的材質把「離鏡頭多遠」寫進透明度通道（對數刻度 0.2～1600 公尺），後製時用來判斷哪裡失焦
THREE.ShaderChunk.dithering_fragment += `
#if defined( OPAQUE ) || defined( DEPTH_ALPHA )
  gl_FragColor.a = clamp(log2(1.0 / gl_FragCoord.w / 0.2) / 13.0, 0.0, 1.0);
#endif
`;
// 透明材質不要動到距離；depth=true 的（例如水袋）則連同自己的距離一起寫進去
export function keepDepth(m, depth = false) {
  m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation;
  if (depth) { m.defines = { ...(m.defines || {}), DEPTH_ALPHA: '' }; m.blendSrc = THREE.ConstantAlphaFactor; m.blendDst = THREE.OneMinusConstantAlphaFactor; m.blendAlpha = m.opacity; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.ZeroFactor; }
  else { m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; }
}
// 軟體算圖時 if 不會真的跳過，迴圈才會：把「不在影子範圍內」的地方改用迴圈跳過，省下整段陰影取樣
{ const k = 'shadowmap_pars_fragment', c = THREE.ShaderChunk[k], n = c.replace(/if\s*\(\s*frustumTest\s*\)\s*\{/, 'for ( int sk = int( frustumTest ); sk > 0; sk -- ) {'); if (n === c) console.error('shadow chunk changed'); THREE.ShaderChunk[k] = n; }
// 清楚的地方直接照抄；失焦的地方只取「同樣在後面」的像素，人的邊緣不會糊掉
function makeLens(renderer, W, H) {
  const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  rt.texture.colorSpace = THREE.SRGBColorSpace; rt.texture.internalFormat = 'RGBA8'; rt.isXRRenderTarget = true;      // 當成螢幕：色調映射與 sRGB 在著色器裡就做完
  // 模糊得重的地方用半解析度算（本來就糊，看不出差別，速度快好幾倍）；只有輕微失焦的地方用原尺寸算
  const hw = Math.ceil(W / 2), hh = Math.ceil(H / 2), half = new THREE.WebGLRenderTarget(hw, hh, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false });
  const U = { tC: { value: rt.texture }, tH: { value: half.texture }, uPx: { value: new THREE.Vector2(1 / W, 1 / H) }, uR: { value: new THREE.Vector4() }, uF: { value: 4 }, uA: { value: 0 }, uMax: { value: 15 * H / 1080 }, uW: { value: 0 }, tS: { value: null }, tB: { value: null }, uV: { value: new THREE.Vector4() }, uDir: { value: new THREE.Vector2() } };
  // 亮部的光暈：真的鏡頭對著太陽下的白球衣，光會往外暈開一點點。縮到 1/8 再模糊，幾乎不花時間
  const bw = Math.ceil(W / 8), bh = Math.ceil(H / 8), bo = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false }, b0 = new THREE.WebGLRenderTarget(bw, bh, bo), b1 = new THREE.WebGLRenderTarget(bw, bh, bo);
  const head = `uniform sampler2D tC, tH; uniform vec2 uPx; uniform vec4 uR; uniform float uF, uA, uMax, uW; uniform sampler2D tS, tB; uniform vec4 uV; uniform vec2 uDir;
      float coc(float a) { float z = 0.2 * exp2(a * 13.0); return clamp(uA * (z - uF) / z, -uMax * 0.6, uMax); }`, vs = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', mk = fragmentShader => new THREE.ShaderMaterial({ uniforms: U, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, vertexShader: vs, fragmentShader: head + fragmentShader });
  // 半解析度：每一點只收「同樣失焦」的樣本；整塊都清楚的地方輸出 0（合成時不會被人物的顏色污染）
  const mHalf = mk(`void main() {
        vec2 p = gl_FragCoord.xy * 2.0; vec4 a = texture2D(tC, clamp(p + vec2(-0.5, -0.5), uR.xy + 0.5, uR.zw - 0.5) * uPx), b = texture2D(tC, clamp(p + vec2(0.5, 0.5), uR.xy + 0.5, uR.zw - 0.5) * uPx), d = texture2D(tC, clamp(p + vec2(0.5, -0.5), uR.xy + 0.5, uR.zw - 0.5) * uPx), e = texture2D(tC, clamp(p + vec2(-0.5, 0.5), uR.xy + 0.5, uR.zw - 0.5) * uPx);
        float r = max(max(coc(a.a), coc(b.a)), max(coc(d.a), coc(e.a)));
        if (r < 2.0) { gl_FragColor = vec4(0.0); return; }
        vec3 s = vec3(0.0); float n = 0.0001; int N = r < 7.0 ? 16 : 28;
        for (int i = 0; i < 28; i++) { if (i >= N) break; float g = float(i) * 2.39996, q = sqrt((float(i) + 0.4) / float(N)) * r; vec4 k = texture2D(tC, clamp(p + vec2(cos(g), sin(g)) * q, uR.xy + 0.5, uR.zw - 0.5) * uPx); float w = smoothstep(q * 0.45, q * 0.75 + 0.05, coc(k.a)) * step(0.55, coc(k.a)); vec3 t = k.rgb * k.rgb; w *= 1.0 + 0.8 * t.g; s += t * w; n += w; }
        gl_FragColor = n > 0.01 ? vec4(sqrt(s / n), 1.0) : vec4(0.0); }`);
  const m = mk(`void main() {
        vec4 c0 = texture2D(tC, gl_FragCoord.xy * uPx); vec3 c = c0.rgb; float r = coc(c0.a);
        if (r > 0.55) {
          vec4 h = texture2D(tH, gl_FragCoord.xy * uPx); float kH = h.a > 0.05 ? smoothstep(2.4, 4.0, r) : 0.0;
          if (kH < 1.0) { vec3 s = c * c * 0.35; float n = 0.35; float rr = min(r, 4.0);
            for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996, q = sqrt((float(i) + 0.6) / 12.0) * rr; vec4 k = texture2D(tC, clamp(gl_FragCoord.xy + vec2(cos(a), sin(a)) * q, uR.xy + 0.5, uR.zw - 0.5) * uPx); float w = smoothstep(q * 0.45, q * 0.75 + 0.05, coc(k.a)); vec3 t = k.rgb * k.rgb; w *= 1.0 + 0.8 * t.g; s += t * w; n += w; }
            c = sqrt(s / n); }
          if (kH > 0.0) c = mix(c, h.rgb / h.a, kH); }
        vec2 v = (gl_FragCoord.xy - uR.xy) / (uR.zw - uR.xy) - 0.5; c *= 1.0 - 0.22 * dot(v, v);
        c = 1.0 - (1.0 - c) * (1.0 - min(texture2D(tB, gl_FragCoord.xy * uPx).rgb, 1.0) * 0.30);                                  // 光暈
        if (uV.z > 0.0) { vec2 q = (v - uV.xy) * vec2((uR.z - uR.x) / (uR.w - uR.y), 1.0); c += (1.0 - c) * vec3(1.0, 0.86, 0.64) * uV.z * exp(-1.25 * length(q)); }      // 逆光：鏡頭裡的一層薄光，從太陽那一側散開
        { float l = dot(c, vec3(0.3, 0.59, 0.11)); c *= mix(vec3(0.955, 0.995, 1.055), vec3(1.022, 1.004, 0.962), smoothstep(0.10, 0.75, l)); }      // 亮部偏暖、暗部偏冷
        gl_FragColor = uW > 0.0 ? vec4(c * c * uW, uW) : vec4(c, 1.0); }`);
  const mBr = mk(`void main() { vec2 p = gl_FragCoord.xy * 8.0; vec3 s = vec3(0.0); for (int i = 0; i < 9; i++) { vec2 o = vec2(float(i % 3) - 1.0, float(i / 3) - 1.0) * 2.7; vec3 c = texture2D(tC, clamp(p + o, uR.xy + 0.5, uR.zw - 0.5) * uPx).rgb; float m = max(c.r, max(c.g, c.b)); s += c * c * smoothstep(0.80, 1.0, m); } gl_FragColor = vec4(s / 9.0, 1.0); }`);
  const mBl = mk(`void main() { vec2 p = gl_FragCoord.xy * 8.0; vec3 s = vec3(0.0); float n = 0.0; for (int i = -5; i <= 5; i++) { float w = exp(-float(i * i) / 9.0); s += w * texture2D(tS, clamp(p + uDir * float(i) * 10.0, uR.xy + 4.0, uR.zw - 4.0) * uPx).rgb; n += w; } gl_FragColor = vec4(s / n, 1.0); }`);
  // 動態模糊：快門打開的期間畫 N 次，光線相加（平方＝接近線性的亮度）再還原
  let sum = null, on = false; const mSum = mk('void main() { gl_FragColor = vec4(sqrt(max(texture2D(tS, gl_FragCoord.xy * uPx).rgb, 0.0)), 1.0); }');
  const full = r => { renderer.setRenderTarget(null); q.material = mSum; renderer.render(sc, cam); q.material = m; };
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; const sc = new THREE.Scene(); sc.add(q); const cam = new THREE.Camera();
  // rect：[x, y, 寬, 高]（像素，由左下算起），分割畫面用
  const _f = new THREE.Vector3(), _s = new THREE.Vector3();
  const pass = (mat, to, X, Y, X1, Y1) => { to.viewport.set(X, Y, X1 - X, Y1 - Y); to.scissor.copy(to.viewport); to.scissorTest = true; q.material = mat; renderer.setRenderTarget(to); renderer.render(sc, cam); q.material = m; };
  const lens = (scene, camera, dist, fstop, rect = [0, 0, W, H]) => {
    const f = 12 / Math.tan(camera.fov * Math.PI / 360) / 1000, z = Math.max(0.35, dist), [x, y, w, h] = rect;          // 全片幅：感光元件高 24 mm
    U.uF.value = z; U.uA.value = f * f / (fstop * Math.max(0.05, z - f)) / 0.024 * h / 2; U.uR.value.set(x, y, x + w, y + h);
    rt.viewport.set(x, y, w, h); rt.scissor.set(x, y, w, h); rt.scissorTest = true;
    renderer.setRenderTarget(rt); renderer.render(scene, camera);
    if (U.uA.value > 2.0) { const X = Math.floor(x / 2), Y = Math.floor(y / 2), X1 = Math.ceil((x + w) / 2), Y1 = Math.ceil((y + h) / 2); half.viewport.set(X, Y, X1 - X, Y1 - Y); half.scissor.copy(half.viewport); half.scissorTest = true; q.material = mHalf; renderer.setRenderTarget(half); renderer.render(sc, cam); q.material = m; }
    { const X = Math.floor(x / 8), Y = Math.floor(y / 8), X1 = Math.ceil((x + w) / 8), Y1 = Math.ceil((y + h) / 8), S0 = U.tS.value; pass(mBr, b0, X, Y, X1, Y1); U.tS.value = b0.texture; U.uDir.value.set(1, 0); pass(mBl, b1, X, Y, X1, Y1); U.tS.value = b1.texture; U.uDir.value.set(0, 1); pass(mBl, b0, X, Y, X1, Y1); U.tS.value = S0; U.tB.value = b0.texture; }
    // 太陽在鏡頭前方：算出它在畫面上（或畫面外）的位置
    { camera.getWorldDirection(_f); const k = _f.dot(sunUniforms.uSunD.value); if (k > 0.05) { _s.copy(camera.position).addScaledVector(sunUniforms.uSunD.value, 500).project(camera); U.uV.value.set(Math.max(-2, Math.min(2, _s.x / 2)), Math.max(-2, Math.min(2, _s.y / 2)), 0.30 * Math.min(1, k * 1.3), 0); } else U.uV.value.z = 0; }
    if (on) { sum.viewport.set(x, y, w, h); sum.scissor.set(x, y, w, h); sum.scissorTest = true; } renderer.setRenderTarget(on ? sum : null); renderer.autoClear = !on; renderer.render(sc, cam); renderer.autoClear = true;
  };
  lens.begin = n => {
    if (!sum) { sum = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false }); U.tS.value = sum.texture; }
    sum.scissorTest = false; sum.viewport.set(0, 0, W, H); const c = renderer.getClearColor(new THREE.Color()).clone(), al = renderer.getClearAlpha(); renderer.setRenderTarget(sum); renderer.setClearColor('#000000', 0); renderer.clear(true, false, false); renderer.setClearColor(c, al); renderer.setRenderTarget(null);
    on = true; U.uW.value = 1 / n; m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = m.blendDst = m.blendSrcAlpha = m.blendDstAlpha = THREE.OneFactor;
  };
  lens.end = () => { on = false; U.uW.value = 0; m.blending = THREE.NoBlending; };
  lens.resolve = full;                                                        // 把加總的結果畫到螢幕（分割畫面時由外面先設好範圍）
  return lens;
}

export const PALETTE = { navy: '#28314f', orange: '#f47a22', cream: '#fff8ea', ink: '#1b2236', grass: '#4c8a44', grassDark: '#3d7739', dirt: '#96623f', dirtDark: '#7a4d31', sky: '#6fa5d6' };

export function createWorld(W = 1920, H = 1080, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, alpha: false })      /* 反鋸齒在鏡頭的畫布上做，螢幕本身不用再做一次 */;
  renderer.setPixelRatio(1); renderer.setSize(W, H);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene();
  const HORIZON = '#d3e3f0';
  scene.fog = new THREE.Fog(HORIZON, 34, 620);
  // 環境光：實拍球場的天空與地面反射（太陽另外用有影子的主光）
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromEquirectangular(FIELD.env).texture; scene.environmentIntensity = 0.54; scene.environmentRotation.set(0, -86 * Math.PI / 180, 0);
  pm.dispose();
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.05, 900);

  // ── 自然光：只有一個太陽（下午的斜陽，暖色、有影子），其他都是它的反射：天空（冷色）與被曬亮的地面（紅土暖、草地偏綠）──
  const amb = new THREE.HemisphereLight('#a9c8ff', '#cf8f60', 0.62);
  const sun = new THREE.DirectionalLight('#ffd9a6', 5.7);
  const SUN_DIR = new THREE.Vector3(-0.60, 0.61, 0.48).normalize();
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.028; sun.shadow.radius = 5;
  const sc = sun.shadow.camera; sc.left = -3.6; sc.right = 3.6; sc.top = 3.6; sc.bottom = -3.6; sc.near = 1; sc.far = 40;
  scene.add(amb, sun, sun.target); sunUniforms.uSunD.value.copy(SUN_DIR); sunUniforms.uSunC.value.copy(sun.color).multiplyScalar(sun.intensity);
  const focus = new THREE.Vector3(0.6, 0.9, 0);
  const setFocus = p => {
    focus.copy(p);
    sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(SUN_DIR, 18); sun.target.updateMatrixWorld(); sun.updateMatrixWorld(); sunUniforms.uFt.value.copy(p);
    if (world) world.blades.userData.center(p.x - world.field.position.x, p.z - world.field.position.z);
  };
  let world = null; const lens = makeLens(renderer, W, H);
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
  const plate = new THREE.Mesh(new THREE.ShapeGeometry(plateShape), white); plate.rotation.x = -Math.PI / 2; plate.position.set(18.44 - 0.432, 0.006, 0); plate.receiveShadow = true; field.add(plate);
  const target = new THREE.Group(); scene.add(target);
  const zone = new THREE.Mesh(new THREE.PlaneGeometry(0.43, 0.62), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })); zone.rotation.y = Math.PI / 2; zone.position.set(18.3, 0.82, 0);
  const zl = new THREE.LineSegments(new THREE.EdgesGeometry(zone.geometry), new THREE.LineBasicMaterial({ color: '#ffffff', toneMapped: false })); zl.rotation.y = Math.PI / 2; zl.position.copy(zone.position);
  target.add(zone, zl);

  const dust = makeDust(); scene.add(dust);

  // 平地練習的位置：右中外野的草地（面向本壘，背後是全壘打牆與記分板）
  const PRACTICE = new THREE.Vector3(46, 0, 17);
  world = {
    fstop: 2.4, focusDist: 0, blades, dust: dust.userData.set, renderer, scene, camera, env, field, mound, rubber, plate: { visible: true }, target, sun, amb, SUN_DIR, sunU: sunUniforms, setFocus, W, H,
    clearColor: HORIZON,
    // 'field'＝站在投手丘上；沒有投手丘的場景與 'studio'（講觀念、做訓練動作）＝整座球場平移，人站在外野草地上
    setStage(mode) {
      const onMound = mode !== 'studio' && world._mound !== false;
      field.position.copy(onMound ? new THREE.Vector3(0, 0, 0) : PRACTICE); field.updateMatrixWorld(true);
      target.visible = onMound; amb.groundColor.set(onMound ? '#cf8f60' : '#9caf62');
      world.stage = mode === 'studio' ? 'studio' : 'field';
    },
    // 透明的材質（眼睛、睫毛、好球帶…）不要蓋掉距離資訊
    prepare() { scene.traverse(o => { if (!o.isMesh && !o.isLine) return; for (const m of [].concat(o.material)) if (m.transparent && m.blending === THREE.NormalBlending) keepDepth(m, !!m.userData.solid); }); },
    sync() { renderer.getContext().finish(); }, blurBegin: n => lens.begin(n), blurEnd: () => lens.end(), blurResolve: () => lens.resolve(),
    renderRect(cam, dist, rect) { lens(scene, cam, dist, world.fstop, rect); },
    render(cam = camera) {
      renderer.info.render.frame++;                              // 避免軀幹幾何沿用上一格
      world.prepare(); const d = world.focusDist || cam.position.distanceTo(focus); lens(scene, cam, d, world.fstop); },
  };
  renderer.setClearColor(world.clearColor);
  return world;
}
