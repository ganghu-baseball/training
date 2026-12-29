// 棒球場：依正式尺寸做出內外野、全壘打牆、看台與觀眾、記分板、燈柱、遠方的樹
// 座標跟引擎一樣：投手板前緣在原點、+X 朝本壘（18.44 m）、+Z 是三壘側
import * as THREE from 'three';
import { occUniforms, occFrag, sunUniforms, texNoiseGLSL } from './shade.js';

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
  if (o.flipY === false) { t.flipY = false; t.anisotropy = 4; }
  return t;
}

// ── 場地的顏色地圖（由上往下看）：草的修剪花紋、紅土、警戒區 ──
function fieldMap() {
  const { x0, z0, size, N } = MAP, c = canvas(N, N), g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
  const G1 = [88, 108, 56], G2 = [68, 88, 42], DIRT = [146, 98, 71], TRACK = [138, 94, 71], OUT = [112, 118, 122];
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
// ── 實拍素材（assets/field/，由 tools/build_field.py 產生，Poly Haven CC0）──
export const FIELD = {};
export async function loadField(base = '../assets/field/') {
  if (FIELD.ready) return FIELD;
  const L = new THREE.TextureLoader(), t = async (f, o = {}) => { const x = await L.loadAsync(base + f); x.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; x.anisotropy = o.tile ? 4 : 1; x.wrapS = o.half ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; x.wrapT = o.tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; return x; };
  const env = fetch(base + 'env.bin').then(r => r.arrayBuffer());
  [FIELD.standsA, FIELD.standsB, FIELD.sky, FIELD.grass, FIELD.dirt, FIELD.dirtN] = await Promise.all([t('stands_a.jpg', { srgb: true, half: true }), t('stands_b.jpg', { srgb: true, half: true }), t('sky.jpg', { srgb: true }), t('grass.jpg', { tile: true }), t('dirt.jpg', { tile: true }), t('dirt_n.jpg', { tile: true })]);
  const e = new THREE.DataTexture(new Uint16Array(await env), 256, 128, THREE.RGBAFormat, THREE.HalfFloatType); e.mapping = THREE.EquirectangularReflectionMapping; e.colorSpace = THREE.LinearSRGBColorSpace; e.minFilter = e.magFilter = THREE.LinearFilter; e.wrapS = THREE.RepeatWrapping; e.needsUpdate = true; FIELD.env = e;
  FIELD.map = fieldMap(); FIELD.ready = true; return FIELD;
}
const MAPGLSL = `vec2((P.x - (${MAP.x0.toFixed(1)})) / ${MAP.size.toFixed(1)}, (P.y - (${MAP.z0.toFixed(1)})) / ${MAP.size.toFixed(1)})`;
// 投手丘上的新痕跡：前腳的腳印、後腳腳尖拖出來的溝（m＝actor.marks()；null 就是沒有）
const markU = { uFp: { value: new THREE.Vector4() }, uDg: { value: Array.from({ length: 6 }, () => new THREE.Vector2()) }, uDw: { value: 0 } };
export function setMarks(m) { if (!m) { markU.uFp.value.w = 0; markU.uDw.value = 0; return; } markU.uFp.value.set(m.foot[0], m.foot[1], m.foot[2], m.w); m.drag.forEach((p, i) => markU.uDg.value[i].set(p[0], p[1])); markU.uDw.value = m.dw; }
const MARK = `uniform vec4 uFp; uniform vec2 uDg[6]; uniform float uDw;
  float markH(vec2 P) { float n = texNoise(vec3(P * 95.0, 2.0)) - 0.5, h = 0.0; vec2 q = P - uFp.xy; float c = cos(uFp.z), s = sin(uFp.z); q = vec2(q.x * c + q.y * s, -q.x * s + q.y * c);
    float w = mix(0.036, 0.049, smoothstep(-0.16, -0.03, q.x)), d = max(length(vec2(max(0.0, max(q.x - 0.030, -0.185 - q.x)), q.y)) - w, -0.02) + n * 0.010;
    h += uFp.w * (-0.011 * smoothstep(0.004, -0.010, d) + 0.0085 * exp(-pow((d - 0.010) / 0.010, 2.0)) * (0.55 + 0.9 * smoothstep(-0.05, 0.08, q.x)) * (0.7 + 1.2 * (n + 0.5)));
    float r = 9.0; for (int i = 0; i < 5; i++) { vec2 a = uDg[i], b = uDg[i + 1] - a; float k = clamp(dot(P - a, b) / max(dot(b, b), 1e-7), 0.0, 1.0); r = min(r, length(P - a - b * k)); } r += n * 0.012;
    return h + uDw * (-0.013 * smoothstep(0.034, 0.012, r) + 0.0070 * exp(-pow((r - 0.043) / 0.012, 2.0)) * (0.5 + 1.3 * (n + 0.5))); }`;
// 地面材質：場地顏色地圖 × 實拍的草皮／紅土（近看有草葉、土粒；遠看自然變平均），再加上人腳邊的接觸陰影
export function groundMaterial() {
  const U = { fMap: { value: FIELD.map }, dGrass: { value: FIELD.grass }, dDirt: { value: FIELD.dirt }, dDirtN: { value: FIELD.dirtN }, ...occUniforms, ...sunUniforms, ...markU };
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec2 vF; varying vec3 vWPg;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vF = position.xz; vWPg = (modelMatrix * vec4(position, 1.0)).xyz;');
    // 草與土分開算：純草地不抓土的貼圖，純土不抓草的（省掉一半以上的時間）
    sh.fragmentShader = `uniform sampler2D fMap, dGrass, dDirt, dDirtN; varying vec2 vF; varying vec3 vWPg; float gK, gL; vec2 gQ; uniform vec3 uSunD, uFt; uniform float uTm; ${occFrag} ${texNoiseGLSL} ${MARK}
      // 場上的光影：外野有看台投下來的長影子（左外野最深），遠處有雲影慢慢飄過；主角附近永遠是晴的
      float fieldSun(vec2 P) { vec2 d = vec2(P.x - 18.44, P.y); float r = length(d), th = atan(P.y, -d.x), sh = length(uSunD.xz), k = 1.0; vec2 sH = uSunD.xz / sh;
        float dep = 27.0 * sh / uSunD.y * 0.80 * max(0.0, dot(vec2(-cos(th), sin(th)), sH)), e = 100.0 + 22.0 * cos(2.0 * th) - r;
        if (e < 60.0 && abs(th) < 0.80) k = smoothstep(dep - 0.7, dep + 0.7, e + 1.6 * sin(th * 11.0) + 0.5 * step(0.5, fract(th * 14.0)));
        float ds = distance(vWPg.xz, uFt.xz); if (ds > 9.0) k *= 1.0 - 0.52 * smoothstep(0.50, 0.68, texNoise(vec3((P + uTm * vec2(1.5, 0.6)) / 30.0, 3.0 + uTm * 0.012))) * smoothstep(9.0, 26.0, ds);
        return k; }
      vec3 fieldAt(vec2 P) { return textureLod(fMap, ${MAPGLSL}, 0.0).rgb; }
      #define TX(t, u, s) texture2D(t, (u) / (s))
      #define TL(t, u, s) textureLod(t, (u) / (s), max(0.0, gL - log2(s)))      // 大片的深淺與近看的第二層：不用斜角過濾，省時間\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { mat2 R = mat2(0.80, 0.60, -0.60, 0.80); vec2 rF = R * vF, gx = dFdx(vF), gy = dFdy(vF); vec3 base = texture2D(fMap, ${MAPGLSL.replaceAll('P.', 'vF.')}).rgb; gQ = vec2(0.0);
        float md = min(length(vF - vec2(0.457, 0.0)) - 2.74, length(vF - vec2(18.44, 0.0)) - 3.96), k0 = base.r - base.g;
        bool nearM = md < 0.6, isG = nearM ? md > -0.25 : k0 < 0.13, isD = nearM ? md < 0.25 : k0 > -0.02;
        float lx = length(gx), ly = length(gy), px = max(lx, ly); gL = 10.0 + log2(max(sqrt(lx * ly), px * 0.25));       // 一個像素多大（公尺）：遠處不用細節
        vec3 gd = vec3(0.5), g3 = vec3(0.0), dc = vec3(0.0); float dg = 0.5, k = isD ? 1.0 : 0.0;
        if (isG) { float n2 = TL(dGrass, rF, 23.0).g * 2.0 - 1.0; gd = TX(dGrass, vF, 1.45).rgb; if (px < 0.02) gd = mix(gd, TL(dGrass, rF, 2.1).rgb, smoothstep(-0.25, 0.25, n2)); g3 = pow(max(gd * 2.0, 0.02), vec3(1.9)) * (1.0 + 0.35 * n2); }
        if (isD) { float n1 = TL(dDirt, vF, 11.0).g * 2.0 - 1.0; vec3 d1 = TX(dDirt, vF, 1.9).rgb, d2 = vec3(0.5); dg = d1.g;
          if (px < 0.02) { d2 = TL(dDirt, rF, 0.62).rgb; gQ = (TL(dDirtN, vF, 1.9).xy * 2.0 - 1.0) * 0.9 + (TL(dDirtN, rF, 0.62).xy * 2.0 - 1.0) * 0.8; }
          // 投手板前面與落腳的地方踩得比較深、土比較濕
          vec2 w1 = (vF - vec2(0.18, 0.05)) * vec2(2.6, 1.9), w2 = (vF - vec2(1.62, -0.12)) * vec2(1.7, 2.6); float worn = exp(-dot(w1, w1)) + exp(-dot(w2, w2));
          dc = pow(max(d1 * 2.0, 0.02), vec3(1.7)) * pow(max(d2 * 2.0, 0.05), vec3(1.1)) * (1.0 + 0.55 * n1) * (1.0 - 0.24 * min(worn, 1.0));
          for (int mk = uFp.w + uDw > 0.0 && distance(vF, vec2(0.9, 0.05)) < 1.7 ? 1 : 0; mk > 0; mk--) { float h0 = markH(vF); gQ -= clamp(vec2(markH(vF + vec2(0.004, 0.0)) - h0, markH(vF + vec2(0.0, 0.004)) - h0) / 0.004, -1.6, 1.6); dc *= h0 < 0.0 ? mix(vec3(1.0), vec3(0.64, 0.60, 0.58), min(1.0, -h0 / 0.010)) : mix(vec3(1.0), vec3(0.90, 0.84, 0.80), min(1.0, h0 / 0.008)); } }
        // 投手丘與本壘區的邊緣用算的（近拍時才不會糊），草往土裡長、邊緣不規則
        if (isG && isD) k = nearM ? 1.0 - smoothstep(-0.02, 0.03, md + (gd.g - 0.5) * 0.16 + (dg - 0.5) * 0.10) : smoothstep(0.02, 0.10, k0 + (0.5 - gd.g) * 0.05);
        if (nearM) base = mix(fieldAt(vec2(3.6, 0.0)), fieldAt(vec2(0.457, 0.0)), k);
        gK = k; gQ *= k; diffuseColor.rgb = base * mix(g3, dc, k); }`)
      .replace('#include <shadowmap_pars_fragment>', `#include <shadowmap_pars_fragment>
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      // 太陽不是一個點：影子離腳越遠邊緣越柔。取樣半徑＝離腳的距離 × 太陽的張角
      float softShadow(sampler2D m, vec2 size, vec4 c, float b) { c.z += b; if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
        float r = clamp((distance(vWPg.xz, uFt.xz) - 0.25) * 0.0105, 0.0035, 0.034) / 7.2, a = 6.2831 * hash3(vec3(gl_FragCoord.xy, 1.0)), s = 0.0; vec2 e = vec2(cos(a), sin(a));
        for (int i = 0; i < 14; i++) { float g = float(i) * 2.39996, q = sqrt((float(i) + 0.5) / 14.0) * r; vec2 o = vec2(cos(g), sin(g)) * q; o = vec2(o.x * e.x - o.y * e.y, o.x * e.y + o.y * e.x); s += texture2DCompare(m, c.xy + o, c.z); } return s / 14.0; }
      #endif`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )', 'softShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, vDirectionalShadowCoord[ i ], directionalLightShadow.shadowBias )'))
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gQ.x, 0.0, gQ.y, 0.0)).xyz);')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      { float oc = capsuleOcc(vWPg, vec3(0.0, 1.0, 0.0)); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.175, 0.205, 0.225); reflectedLight.indirectDiffuse *= oc; reflectedLight.directDiffuse *= mix(1.0, oc, 0.30) * fieldSun(vF);
        // 草葉會透光：往太陽的方向看過去，草變亮、變黃綠；背著太陽看比較深
        vec2 vh = normalize(vWPg.xz - cameraPosition.xz), sH = normalize(uSunD.xz); float bl = dot(vh, sH); reflectedLight.directDiffuse *= mix(vec3(1.0), mix(vec3(0.90, 0.92, 0.88), vec3(1.46, 1.30, 0.86), smoothstep(-0.7, 1.0, bl)), 1.0 - gK); }`);
  };
  m.customProgramCacheKey = () => 'field-ground-sun2';
  return m;
}
// ── 草葉：鏡頭附近一片一片真的草（只長在草地上，邊緣漸漸變短，不會突然冒出來）──
export function grassBlades(R = 4, perM2 = 520) {
  const r = rng(77), pos = [], nor = [], col = [], root = [], idx = [];
  for (let i = 0; i < perM2; i++) {                                           // 一公尺見方的草，鋪滿整片
    const x = r(), z = r(), h = 0.014 + r() * 0.018, w = 0.0016 + r() * 0.0014, a = r() * 6.283, lx = (r() - 0.5) * 0.022, lz = (r() - 0.5) * 0.022, v = 0.82 + r() * 0.40, yl = r() < 0.12 ? 1 : 0, n = pos.length / 3;
    pos.push(x - Math.cos(a) * w, 0, z - Math.sin(a) * w, x + Math.cos(a) * w, 0, z + Math.sin(a) * w, x + lx, h, z + lz);
    for (let q = 0; q < 3; q++) { nor.push(0, 1, 0); root.push(x, z); const s = q === 2 ? 1.12 : 0.74; col.push(v * s * (yl ? 1.35 : 1), v * s * (yl ? 1.12 : 1), v * s); } idx.push(n, n + 1, n + 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('gRoot', new THREE.Float32BufferAttribute(root, 2)); g.setIndex(idx);
  const U = { fMap: { value: FIELD.map }, uC: { value: new THREE.Vector2() }, uR: { value: R }, ...sunUniforms };
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = `uniform sampler2D fMap; uniform vec2 uC; uniform float uR, uTm; uniform vec3 uSunD; attribute vec2 gRoot; varying vec3 vBase; varying float vBl;\n` + sh.vertexShader
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `vec2 P = gRoot + instanceMatrix[3].xz; vec3 fb = texture2D(fMap, ${MAPGLSL}).rgb; float gk = 1.0 - smoothstep(-0.01, 0.03, fb.r - fb.g); if (length(P - vec2(0.457, 0.0)) < 2.72 || length(P - vec2(18.44, 0.0)) < 3.94) gk = 0.0;
        float fd = 1.0 - smoothstep(uR * 0.55, uR, length(P - uC)); vec3 transformed = position; transformed.y = position.y * gk * fd - 0.004; if (gk * fd < 0.02) transformed.xz = gRoot; vBase = fb;
        // 風：一陣一陣吹過去，草尖彎得最多
        { float gu = 0.5 + 0.5 * sin(dot(P, vec2(0.9, 0.4)) - uTm * 1.9), w = position.y / 0.03; transformed.xz += vec2(0.8, 0.45) * w * w * (0.0050 * gu + 0.0022 * sin(uTm * 7.0 + P.x * 9.0 + P.y * 13.0) * (0.3 + gu)); }
        vBl = dot(normalize((modelMatrix * vec4(P.x, 0.0, P.y, 1.0)).xz - cameraPosition.xz), normalize(uSunD.xz));`);
    sh.fragmentShader = 'varying vec3 vBase; varying float vBl;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= vBase * 1.05 * mix(vec3(0.92, 0.94, 0.90), vec3(1.62, 1.42, 0.84), smoothstep(-0.7, 1.0, vBl));').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  m.customProgramCacheKey = () => 'grass-blades-sun';
  const n = Math.ceil(R) * 2 + 1, im = new THREE.InstancedMesh(g, m, n * n), M = new THREE.Matrix4(); im.receiveShadow = true; im.frustumCulled = false;
  im.userData.center = (x, z) => { U.uC.value.set(x, z); const cx = Math.floor(x), cz = Math.floor(z), h = Math.ceil(R); let i = 0; for (let a = -h; a <= h; a++) for (let b = -h; b <= h; b++) im.setMatrixAt(i++, M.makeTranslation(cx + a, 0, cz + b)); im.instanceMatrix.needsUpdate = true; };
  im.userData.center(0, 0); return im;
}

// ── 貼圖：觀眾席、牆、記分板、燈、樹 ──
// 護墊牆：marks = [[x, 字, 大小]]
function wallTexture(marks, top = true) {
  const W = 4096, Hh = 256, c = canvas(W, Hh), g = c.getContext('2d'), r = rng(5);
  g.fillStyle = '#1d4634'; g.fillRect(0, 0, W, Hh);
  for (let i = 0; i < 32; i++) { const x = i * 128; g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.02 + r() * 0.05})`; g.fillRect(x, 0, 128, Hh); const e = g.createLinearGradient(x - 5, 0, x + 7, 0); e.addColorStop(0, 'rgba(0,0,0,0)'); e.addColorStop(0.45, 'rgba(0,0,0,0.55)'); e.addColorStop(1, 'rgba(255,255,255,0.05)'); g.fillStyle = e; g.fillRect(x - 5, 0, 12, Hh); }
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${r() < 0.6 ? '190,150,110' : '10,20,15'},${r() * 0.07})`; g.beginPath(); g.ellipse(r() * W, Hh * (0.55 + r() * 0.45), 6 + r() * 60, 3 + r() * 14, 0, 0, 6.3); g.fill(); }      // 球印與泥土
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [x, text, size = 120, col = '#f2efe6'] of marks) { g.fillStyle = col; g.font = `900 ${size}px 'Barlow Condensed','Noto Sans TC',sans-serif`; g.save(); g.translate(x, Hh / 2 + 8); g.scale(0.30, 1); g.fillText(text, 0, 0); g.restore(); }
  if (top) { g.fillStyle = '#e6bd2c'; g.fillRect(0, 0, W, 13); }
  return tex(c, { repeat: true });
}
function scoreboardTexture() {
  const W = 1024, Hh = 400, c = canvas(W, Hh), g = c.getContext('2d');
  g.fillStyle = '#141c33'; g.fillRect(0, 0, W, Hh);
  g.fillStyle = '#f47a22'; g.fillRect(0, 0, W, 74);
  g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = "900 50px 'Noto Sans TC',sans-serif"; g.fillText('投球教室', W / 2, 39);
  g.font = "700 40px 'Barlow Condensed','Noto Sans TC',sans-serif";
  const x0 = 250, cw = 66;
  for (let i = 0; i < 9; i++) { g.fillStyle = '#9fb0cc'; g.fillText(String(i + 1), x0 + i * cw, 112); }
  for (const [k, t] of [[9.6, 'R'], [10.6, 'H'], [11.6, 'E']]) { g.fillStyle = '#f7c53a'; g.fillText(t, x0 + k * cw - 20, 112); }
  const rows = [['客隊', '0 0 1 0 0 0 2 0', '3 7 1'], ['主隊', '1 0 0 2 0 1 0', '4 9 0']];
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
  const white = new THREE.MeshStandardMaterial({ color: '#ece9e0', roughness: 0.9, side: THREE.DoubleSide });
  const chalk = new THREE.MeshStandardMaterial({ color: '#f3f1ea', roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  chalk.onBeforeCompile = sh => { sh.uniforms.dDirt = { value: FIELD.dirt }; sh.vertexShader = 'varying vec2 vF;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vF = position.xz;');
    sh.fragmentShader = 'uniform sampler2D dDirt; varying vec2 vF;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n { float a = texture2D(dDirt, vF / 0.8).g + 0.6 * (texture2D(dDirt, vF / 0.23).g - 0.5); float w = 0.42 + 0.10 * (texture2D(dDirt, vF / 4.3).g - 0.5) * 4.0; if (a < w) discard; diffuseColor.rgb = mix(vec3(0.44, 0.27, 0.18), diffuseColor.rgb, smoothstep(w, w + 0.16, a)) * (0.82 + 0.36 * a); }'); };

  // 地面：場內一大片（依顏色地圖），場外再鋪一圈
  const gm = groundMaterial();
  const gg = new THREE.PlaneGeometry(MAP.size, MAP.size, 1, 1); gg.rotateX(-Math.PI / 2); gg.translate(MAP.x0 + MAP.size / 2, 0, MAP.z0 + MAP.size / 2);
  const ground = new THREE.Mesh(gg, gm); ground.position.y = -0.002; ground.receiveShadow = true; ground.renderOrder = 3; root.add(ground);      // 最後才畫地面：被人和牆擋住的地方就不用算
  

  // 白線：邊線、打擊區；壘包
  for (const [D] of [[D1], [D3]]) line([HX + D[0] * 1.66, D[1] * 1.66], [HX + D[0] * 100, D[1] * 100], 0.10, chalk, root);
  const bc = HX - 0.216, bx1 = bc - 0.914, bx2 = bc + 0.914;                    // 打擊區 122×183 公分，離本壘板 15 公分
  for (const s of [1, -1]) {
    const z1 = s * (0.216 + 0.152 + 0.05), z2 = s * (0.216 + 0.152 + 1.22 - 0.05);
    for (const [a, b] of [[[bx1, z1], [bx2, z1]], [[bx1, z2], [bx2, z2]], [[bx1 + 0.05, z1], [bx1 + 0.05, z2]], [[bx2 - 0.05, z1], [bx2 - 0.05, z2]]]) line(a, b, 0.10, chalk, root);
    line([bx2, s * 0.596], [HX + 2.44, s * 0.596], 0.10, chalk, root);          // 捕手區
  }
  line([HX + 2.44, -0.646], [HX + 2.44, 0.646], 0.10, chalk, root);
  for (const [bx, bz] of [[HX + D1[0] * BASE, D1[1] * BASE], [HX + D3[0] * BASE, D3[1] * BASE], [HX - BASE * Math.SQRT2, 0]]) box(0.457, 0.076, 0.457, white, bx, 0.035, bz, 45 * DEG, root).receiveShadow = true;

  // 全壘打牆：一張貼圖貼滿整圈（-45° ~ +45°，約 175 公尺）
  const ofPts = []; for (let a = -45; a <= 45; a += 2.5) { const th = a * DEG, R = wallR(th); ofPts.push({ x: HX - Math.cos(th) * R, z: Math.sin(th) * R, th: a }); }
  const ofPath = withNormals(ofPts, HX, 0); let len = 0; ofPath.forEach((p, i) => { if (i) len += Math.hypot(p.x - ofPath[i - 1].x, p.z - ofPath[i - 1].z); });
  const S_ = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, side: THREE.DoubleSide, ...o });
  const wallT = wallTexture([[150, '330'], [1000, '375'], [1500, '棒球教室', 120], [2048, '400'], [2600, '一起練棒球', 120], [3096, '375'], [3946, '330']]);
  strip(ofPath, () => [0, 0], () => [0, 2.75], S_('#ffffff', { map: wallT, roughness: 0.6 }), len, 1, root, true);
  strip(ofPath, () => [0, 2.75], () => [0.22, 2.75], S_('#c9a227'), 10, 1, root);
  strip(ofPath, () => [0.22, 2.75], () => [0.22, 0], S_('#2a2f35'), 10, 1, root);
  const concrete = L('#aab0b6'), dark = L('#20262e'), navy = S_('#1b2a44');
  // 打者之眼：中外野正後方一片深綠色，讓打者看得清楚球
  strip(ofPath.filter(p => Math.abs(p.th) <= 8), () => [2, 0], () => [2, 12], S_('#1f5236', { roughness: 0.95, emissive: '#0b2417', emissiveIntensity: 0.5 }), 10, 1, root);
  // 記分板（中外野後方）
  const sb = new THREE.Mesh(new THREE.PlaneGeometry(40, 15.6), new THREE.MeshBasicMaterial({ map: scoreboardTexture(), fog: true }));
  sb.position.set(HX - wallR(0) - 26, 24.5, 0); sb.rotation.y = Math.PI / 2; root.add(sb);
  box(1.6, 17, 42, dark, sb.position.x - 0.9, 24.5, 0, 0, root);
  for (const z of [-14, 14]) box(1.8, 17, 1.8, concrete, sb.position.x - 1.2, 8.5, z, 0, root);
  // 界外標竿
  const yellow = L('#f2c230');
  for (const D of [D1, D3]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 14, 10), yellow); m.position.set(HX + D[0] * 100, 7, D[1] * 100); root.add(m); }

  // 內野界外的護墊牆（上面一道水泥矮牆）
  const ifPts = [];
  for (let t = 100; t >= 0; t -= 4) ifPts.push({ x: HX + D1[0] * t + O1[0] * standD(t), z: D1[1] * t + O1[1] * standD(t), t });
  for (let a = -39; a <= 39; a += 6) ifPts.push({ x: HX + 18 * Math.cos(a * DEG), z: 18 * Math.sin(a * DEG), t: 0 });
  for (let t = 0; t <= 100; t += 4) ifPts.push({ x: HX + D3[0] * t + O3[0] * standD(t), z: D3[1] * t + O3[1] * standD(t), t });
  const ifPath = withNormals(ifPts, -10, 0), padT = wallTexture([], false);
  strip(ifPath, () => [0, 0], () => [0, 1.35], S_('#ffffff', { map: padT, roughness: 0.6 }), 52, 1, root);
  strip(ifPath, () => [0, 1.35], () => [0.25, 1.35], concrete, 10, 1, root); strip(ifPath, () => [0.25, 1.35], () => [0.25, 2.15], S_('#8f9296', { roughness: 0.95 }), 10, 1, root); strip(ifPath, () => [0.25, 2.15], () => [0.55, 2.15], S_('#a9acb0', { roughness: 0.95 }), 10, 1, root);
  for (let i = 0; i < ifPath.length; i += 2) { const p = ifPath[i]; box(0.05, 0.55, 0.05, S_('#5c636b'), p.x + p.nx * 0.3, 2.42, p.z + p.nz * 0.3, 0, root); }
  for (const y of [2.42, 2.68]) strip(ifPath, () => [0.28, y], () => [0.32, y + 0.03], S_('#5c636b'), 10, 1, root);
  // 看台與天空：實拍的一整圈全景（球面，半徑 150 公尺），太陽方位跟主光一致
  const dome = new THREE.Group(); dome.position.set(-35, 1.6, 0); dome.rotation.y = 94 * DEG; root.add(dome);
  for (const [map, e0, e1, p0 = 0, pl = 2] of [[FIELD.standsA, -5, 31, 0, 1], [FIELD.standsB, -5, 31, 1, 1], [FIELD.sky, 31, 90]]) {
    const g = new THREE.SphereGeometry(150, 64 * pl, 24, p0 * Math.PI, pl * Math.PI, (90 - e1) * DEG, (e1 - e0) * DEG); g.scale(-1, 1, 1);
    const bm = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, fog: false, toneMapped: false }); bm.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb * vec3(1.10, 1.02, 0.91), vec3(0.64, 0.66, 0.67), 0.085);'); };
    const mm = new THREE.Mesh(g, bm); mm.renderOrder = -10; mm.frustumCulled = false; dome.add(mm);
  }
  // 休息區：兩側各一個（屋頂＋暗色的內部）
  for (const [D, O] of [[D1, O1], [D3, O3]]) {
    const t = 21, dd = standD(t), ry = Math.atan2(-D[1], D[0]);
    box(17, 0.25, 3.4, S_('#2b3a55'), HX + D[0] * t + O[0] * (dd - 1.5), 2.3, D[1] * t + O[1] * (dd - 1.5), ry, root);
    box(17, 2.3, 0.3, S_('#141a26'), HX + D[0] * t + O[0] * (dd - 0.1), 1.15, D[1] * t + O[1] * (dd - 0.1), ry, root);
    box(17, 0.95, 0.12, navy, HX + D[0] * t + O[0] * (dd - 3.1), 0.48, D[1] * t + O[1] * (dd - 3.1), ry, root);
  }
  root.traverse(o => { if (o.isMesh && o !== ground) { o.castShadow = false; } });
  return { root, ground };
}
