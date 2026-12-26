// 動漫風著色：兩階色調＋邊緣光、反面外擴描邊、依靜止姿勢座標上色的球衣
import * as THREE from 'three';

export const PALETTES = {
  // 港湖配色（沿用港湖 3D 人物模組的主色）
  home: { shirt: '#ffffff', sleeve: '#f47a22', pants: '#2c3444', sock: '#f47a22', shoe: '#20242c', sole: '#f4f1ea', skin: '#f3c3a0', cap: '#f47a22', capDark: '#c85d12',
    hair: '#2b211c', text: '#f47a22', trim: '#2c3444', belt: '#15171d', line: '#2b1c16', glove: '#b9743a', gloveDark: '#8a5226', lace: '#5a3215', eye: '#5a3a22' },
  // 對照用（錯誤示範）：灰藍色系
  away: { shirt: '#e9edf2', sleeve: '#5d7186', pants: '#4a5563', sock: '#5d7186', shoe: '#2a2f38', sole: '#eeeeee', skin: '#f3c3a0', cap: '#5d7186', capDark: '#45566a',
    hair: '#2b211c', text: '#5d7186', trim: '#3a4553', belt: '#15171d', line: '#2b1c16', glove: '#9a8f84', gloveDark: '#6f665d', lace: '#4b443d', eye: '#4a3a2a' },
};

let GRAD = null;
export function toonGradient() {
  if (GRAD) return GRAD;
  const n = 256, d = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    // 暗部 → 亮部：交界落在 N·L ≈ 0.12，交界線只留一點點柔邊（不要鋸齒）
    const s = Math.min(1, Math.max(0, (x - 0.553) / 0.012));
    const v = Math.round(255 * (s * s * (3 - 2 * s)));
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255;
  }
  GRAD = new THREE.DataTexture(d, n, 1, THREE.RGBAFormat);
  GRAD.minFilter = GRAD.magFilter = THREE.LinearFilter; GRAD.generateMipmaps = false; GRAD.needsUpdate = true;
  return GRAD;
}

const glsl = c => { const k = new THREE.Color(c); return `vec3(${k.r.toFixed(4)},${k.g.toFixed(4)},${k.b.toFixed(4)})`; };

// 邊緣光：受光側的輪廓亮一圈（動畫常見的逆光感）
const RIM = `
  { vec3 rN = normalize(normal); vec3 rV = normalize(vViewPosition);
    float fr = 1.0 - max(dot(rN, rV), 0.0);
    float rim = smoothstep(0.66, 0.70, fr) * smoothstep(-0.1, 0.25, rN.y * 0.6 + rN.x * 0.5);
    outgoingLight += diffuseColor.rgb * rim * uRim; }
`;
export function toonify(mat, opts = {}) {
  mat.gradientMap = toonGradient();
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uRim = { value: opts.rim ?? 0.22 };
    sh.fragmentShader = 'uniform float uRim;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', RIM + '#include <opaque_fragment>');
  };
  return mat;
}
export function toonMat(color, opts = {}) {
  return toonify(new THREE.MeshToonMaterial({ color, side: opts.side ?? THREE.FrontSide }), opts);
}

// 球衣上的字（胸前「港湖」、背號）
const TEXTS = {};
function jerseyTexture(pal) {
  const key = pal.text + pal.trim;
  if (TEXTS[key]) return TEXTS[key];
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  // 左半：胸前字樣（描深色邊）
  g.font = "900 200px 'Noto Sans TC','PingFang TC',sans-serif";
  g.lineWidth = 22; g.strokeStyle = pal.trim; g.strokeText('港湖', 256, 200);
  g.fillStyle = pal.text; g.fillText('港湖', 256, 200);
  // 右半：背號
  g.font = "900 400px 'Barlow Condensed','Helvetica Neue',Arial,sans-serif";
  g.lineWidth = 26; g.strokeStyle = pal.trim; g.strokeText('7', 768, 270);
  g.fillStyle = pal.text; g.fillText('7', 768, 270);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  TEXTS[key] = t; return t;
}

// 身體：依「靜止姿勢」的座標決定每個位置是球衣、袖子、褲子、襪子、球鞋還是皮膚
export function bodyMaterial(pal, opts = {}) {
  const m = new THREE.MeshToonMaterial({ color: '#ffffff' });
  toonify(m, opts);
  const prev = m.onBeforeCompile;
  // 教學用的身體分區發光：[右腿, 左腿, 骨盆, 軀幹, 右臂, 左臂]；整體染色（錯誤示範）
  const U = m.userData.u = { uHL: { value: [0, 0, 0, 0, 0, 0] }, uHLc: { value: new THREE.Color('#ffd23f') }, uTint: { value: new THREE.Vector4(1, 1, 1, 0) } };
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.uniforms.jt = { value: jerseyTexture(pal) };
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vB; varying vec3 vBN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vB = position; vBN = normal;');
    sh.fragmentShader = `uniform sampler2D jt; varying vec3 vB; varying vec3 vBN; uniform float uHL[6]; uniform vec3 uHLc; uniform vec4 uTint;
      float region(vec3 p) {
        float ax = abs(p.x), w = 0.0;
        if (p.y < 0.93) w = p.x < 0.0 ? uHL[0] : uHL[1];
        else if (ax > 0.20 && p.y > 1.28) w = p.x < 0.0 ? uHL[4] : uHL[5];
        else if (p.y < 1.07) w = max(uHL[2], (p.y < 0.99 ? (p.x < 0.0 ? uHL[0] : uHL[1]) * 0.6 : 0.0));
        else w = uHL[3];
        return w;
      }
      vec3 kit(vec3 p, vec3 n) {
        float ax = abs(p.x);
        vec3 SKIN = ${glsl(pal.skin)}, SHIRT = ${glsl(pal.shirt)}, SLV = ${glsl(pal.sleeve)}, PANTS = ${glsl(pal.pants)}, TRIM = ${glsl(pal.trim)};
        vec3 SOCK = ${glsl(pal.sock)}, SHOE = ${glsl(pal.shoe)}, SOLE = ${glsl(pal.sole)}, BELT = ${glsl(pal.belt)}, LINE = ${glsl(pal.line)};
        vec3 c = SHIRT;
        if (p.y > 1.03) {
          // ── 上半身 ──
          float vneck = n.z < 0.0 ? 1.515 : 1.452 + ax * 0.85;                // V 領（背面領口較高）
          if (ax > 0.398) return SKIN;                                         // 前臂、手
          if (p.y > vneck && ax < 0.115) return SKIN;                          // 脖子
          float rag = p.y - (1.615 - ax * 1.42);                              // 斜肩袖接縫
          if (ax > 0.375) c = TRIM;                                            // 袖口滾邊
          else if (rag > 0.0 || ax > 0.205) c = SLV;
          if (abs(rag) < 0.0035 && ax < 0.205 && ax > 0.06) c = mix(c, LINE, 0.55);   // 接縫線
          if (p.y > vneck - 0.016 && ax < 0.125 && p.y < 1.60) c = TRIM;        // 領口滾邊
          if (n.z > 0.0 && ax < 0.205) {
            if (ax < 0.0028 && p.y < vneck - 0.016) c = mix(c, LINE, 0.35);    // 門襟
            if (ax < 0.150 && p.y > 1.255 && p.y < 1.405) { vec4 k = texture2D(jt, vec2(0.25 + p.x / 0.30 * 0.5, 0.2 + (p.y - 1.255) / 0.15 * 0.6)); c = mix(c, k.rgb, k.a); }
          }
          if (n.z < 0.0 && ax < 0.11 && p.y > 1.13 && p.y < 1.41) { vec4 k = texture2D(jt, vec2(0.75 - p.x / 0.22 * 0.5, (p.y - 1.13) / 0.28)); c = mix(c, k.rgb, k.a); }
          return c;
        }
        if (p.y > 0.992) {                                                     // 皮帶
          if (n.z > 0.0 && ax < 0.022) return vec3(0.78, 0.74, 0.62);          // 皮帶扣
          return BELT;
        }
        if (p.y > 0.365) {                                                     // 球褲
          c = PANTS;
          if (ax > 0.10 && abs(p.z - 0.004) < 0.0085) c = SLV;                 // 側邊線
          if (p.y < 0.378) c = mix(c, LINE, 0.4);                              // 褲腳收口
          return c;
        }
        if (p.y > 0.118) {                                                     // 長襪
          c = SOCK;
          if ((p.y > 0.300 && p.y < 0.312) || (p.y > 0.322 && p.y < 0.334)) c = SHIRT;
          return c;
        }
        c = SHOE;                                                              // 球鞋
        if (p.y < 0.024) c = SOLE;
        else if (p.y < 0.030) c = LINE;
        else if (p.y > 0.106) c = mix(SHOE, LINE, 0.5);
        else if (abs(p.y - (0.052 + (p.z + 0.02) * 0.28)) < 0.006 && p.z < 0.10 && p.z > -0.04) c = SLV;   // 鞋側飾條
        return c;
      }
      ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        if (vB.y > 1.597) discard;
        diffuseColor.rgb = kit(vB, vBN);
        diffuseColor.rgb = mix(diffuseColor.rgb, uTint.rgb, uTint.a);
        float hlw = region(vB);
        diffuseColor.rgb = mix(diffuseColor.rgb, uHLc, hlw * 0.62);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uHLc * region(vB) * 0.30;');
  };
  m.customProgramCacheKey = () => 'body' + JSON.stringify(pal);
  return m;
}

// 描邊：把網格沿法線往外推一點、只畫背面
export function outlineMaterial(color = '#2b1c16', width = 1, clipY = null) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = sh => {
    sh.uniforms.uW = { value: width };
    // clipY：靜止姿勢高度超過這裡的部分不畫（身體在脖子頂端截斷，描邊也要跟著截斷，不然會在脖子上露出一小段黑線）
    if (clipY !== null) sh.fragmentShader = 'varying float vBy;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n if (vBy > ${clipY.toFixed(4)}) discard;`);
    sh.vertexShader = 'uniform float uW;\n' + (clipY !== null ? 'varying float vBy;\n' : '') + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (clipY !== null ? ' vBy = position.y;' : ''))
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
        #ifdef USE_SKINNING
          vec3 oN = normalize(objectNormal);
        #else
          vec3 oN = normalize(normal);
        #endif
        { vec4 mv0 = modelViewMatrix * vec4(transformed, 1.0);
          float d = clamp(-mv0.z, 0.8, 30.0);
          // 線寬大致固定在畫面上的粗細：遠景細一點、特寫略粗
          float wpx = 0.00115 * d * (0.75 + 0.9 / (1.0 + d * 0.35));
          float ms = length(modelMatrix[0].xyz);
          transformed += oN * (wpx * uW / max(ms, 1e-5)); }`);
  };
  m.customProgramCacheKey = () => 'outline' + width + '_' + clipY;
  return m;
}
// 一般（非蒙皮）網格的描邊
export function addOutline(mesh, color, width = 1) {
  const o = new THREE.Mesh(mesh.geometry, outlineMaterial(color, width));
  o.renderOrder = -1; mesh.add(o); return o;
}
