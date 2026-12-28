// 柔和立體風：PBR 材質、柔光、沒有描邊
// 服裝依「靜止姿勢」的座標上色：白色 T 恤（橘色領口、袖口、側邊條）、深藍短褲、條紋襪、球鞋、護腕
import * as THREE from 'three';

export const PALETTES = {
  // 主場：白色球衣、深藍配件，滾邊帶一點磚橘色
  home: { shirt: '#f1efe9', trim: '#18233f', trim2: '#c9561c', sleeve: '#18233f', pants: '#efede6', sock: '#18233f', shoe: '#161c2e', sole: '#e9e7e1', skin: '#eeb086', cap: '#17213c', capDark: '#0d1428',
    hair: '#3a2e29', text: '#18233f', belt: '#12182a', line: '#2b1c16', glove: '#96592c', gloveWeb: '#8d5228', gloveDark: '#4a2614', gloveThread: '#ecd9b4', lace: '#d8b27c', eye: '#5b3a22', band: '#f1efe9' },
  // 客場（錯誤示範、對手）：灰色球衣、炭黑配件
  away: { shirt: '#a9adb1', trim: '#2b2f36', trim2: '#6d747d', sleeve: '#2b2f36', pants: '#a6aaae', sock: '#2b2f36', shoe: '#22252b', sole: '#d8d8d6', skin: '#e6b596', cap: '#30353d', capDark: '#1d2026',
    hair: '#39322e', text: '#2b2f36', belt: '#1c1e23', line: '#2b1c16', glove: '#3b2f2a', gloveWeb: '#3b2f2a', gloveDark: '#171210', gloveThread: '#c9b48c', lace: '#c39a64', eye: '#4a3a2a', band: '#a9adb1' },
};

// 一般材質：color、rough（粗糙度）、side
export function softMat(params = {}, opts = {}) {
  return new THREE.MeshStandardMaterial({ roughness: opts.rough ?? 0.74, metalness: 0, ...params });
}
// 沿用舊名稱（道具、場景都用這兩個）
export function toonMat(color, opts = {}) { return softMat({ color, side: opts.side ?? THREE.FrontSide }, opts); }
export function toonify(mat) { return mat; }
// 這個風格沒有描邊
export function addOutline() { return null; }

const glsl = c => { const k = new THREE.Color(c); return `vec3(${k.r.toFixed(4)},${k.g.toFixed(4)},${k.b.toFixed(4)})`; };

// 胸前的字
const TEXTS = {};
function jerseyTexture(pal) {
  if (TEXTS[pal.text]) return TEXTS[pal.text];
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = "700 176px 'Noto Sans TC','PingFang TC',sans-serif";
  g.fillStyle = pal.text; g.fillText('投球', 256, 132);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  TEXTS[pal.text] = t; return t;
}

// 服裝的幾個分界（靜止姿勢座標，公尺）
export const KIT = { sleeve: 0.318, hem: 0.560, sockTop: 0.262, belt0: 0.992, belt1: 1.03, band0: 0.646, band1: 0.692 };

// 身體：依「靜止姿勢」的座標決定每個位置是 T 恤、短褲、皮膚、襪子、球鞋還是護腕
export function bodyMaterial(pal, opts = {}) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, metalness: 0 });
  // 教學用的身體分區發光：[右腿, 左腿, 骨盆, 軀幹, 右臂, 左臂]；整體染色（錯誤示範）
  const U = m.userData.u = { uHL: { value: [0, 0, 0, 0, 0, 0] }, uHLc: { value: new THREE.Color('#ffd23f') }, uTint: { value: new THREE.Vector4(1, 1, 1, 0) } };
  m.onBeforeCompile = sh => {
    sh.uniforms.jt = { value: jerseyTexture(pal) };
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vB; varying vec3 vBN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vB = position; vBN = normal;');
    sh.fragmentShader = `uniform sampler2D jt; varying vec3 vB; varying vec3 vBN; uniform float uHL[6]; uniform vec3 uHLc; uniform vec4 uTint;
      float kitRough = 0.8;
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
        vec3 SKIN = ${glsl(pal.skin)}, SHIRT = ${glsl(pal.shirt)}, OR = ${glsl(pal.sleeve)}, PANTS = ${glsl(pal.pants)}, NAVY = ${glsl(pal.trim)};
        vec3 SOCK = ${glsl(pal.sock)}, SHOE = ${glsl(pal.shoe)}, SOLE = ${glsl(pal.sole)}, BELT = ${glsl(pal.belt)}, BAND = ${glsl(pal.band)};
        vec3 c = SHIRT;
        kitRough = 0.86;
        if (p.y > ${KIT.belt1.toFixed(3)}) {
          // ── 上半身 ──
          if (ax > ${(KIT.sleeve + 0.0025).toFixed(3)}) {
            // 露出來的手臂、護腕、手掌
            if (ax > ${KIT.band0.toFixed(3)} && ax < ${KIT.band1.toFixed(3)}) { kitRough = 0.92; return abs(ax - ${((KIT.band0 + KIT.band1) / 2).toFixed(3)}) < 0.0065 ? OR : BAND; }
            kitRough = 0.56; return SKIN;
          }
          // 圓領：前面低、後面高
          float front = smoothstep(-0.25, 0.25, n.z);
          float yc = mix(1.520 + 1.0 * ax * ax, 1.493 + 5.0 * ax * ax, front);
          if (ax < 0.125) {
            if (p.y > yc) { kitRough = 0.56; return SKIN; }
            if (p.y > yc - 0.019) return OR;                                    // 領口滾邊
          }
          if (ax > ${(KIT.sleeve - 0.019).toFixed(3)}) return OR;                // 袖口滾邊
          // 兩側的直條（橘、深藍、橘）
          if (ax > 0.105 && ax < 0.20 && p.y < 1.375) {
            float dz = abs(p.z + 0.004);
            if (dz < 0.0042) return NAVY;
            if (dz > 0.0085 && dz < 0.0150) return OR;
          }
          // 胸前的字
          if (n.z > 0.0 && ax < 0.094 && p.y > 1.286 && p.y < 1.380) {
            vec4 k = texture2D(jt, vec2(0.5 + p.x / 0.188, (p.y - 1.286) / 0.094));
            c = mix(c, k.rgb, k.a);
          }
          return c;
        }
        if (p.y > ${KIT.belt0.toFixed(3)}) {                                    // 皮帶
          kitRough = 0.42;
          if (n.z > 0.0 && ax < 0.021) { kitRough = 0.3; return vec3(0.80, 0.80, 0.82); }   // 皮帶扣
          return BELT;
        }
        if (p.y > ${(KIT.hem - 0.0025).toFixed(3)}) {                                      // 短褲
          c = PANTS; kitRough = 0.84;
          if (p.y < ${(KIT.hem + 0.017).toFixed(3)}) return OR;                  // 褲腳滾邊
          if (ax > 0.118 && abs(p.z - 0.004) < 0.0062) return OR;               // 外側線
          return c;
        }
        if (p.y > ${(KIT.sockTop + 0.0025).toFixed(3)}) { kitRough = 0.56; return SKIN; }   // 膝蓋、小腿
        if (p.y > 0.113) {                                                      // 襪子
          kitRough = 0.92; c = SOCK;
          if (p.y > 0.222 && p.y < 0.238) c = NAVY;
          else if (p.y > 0.196 && p.y < 0.212) c = OR;
          return c;
        }
        // ── 球鞋 ──
        kitRough = 0.5; c = SHOE;
        float fx = ax - 0.089;                                                  // 腳的中線
        if (p.y < 0.027) { kitRough = 0.62; return SOLE; }                      // 鞋底
        if (p.y < 0.033) return mix(SHOE, vec3(0.0), 0.35);
        if (p.z > 0.132 && p.y < 0.047) { kitRough = 0.62; return SOLE; }        // 鞋頭的護條
        if (n.y > 0.42 && abs(fx) < 0.020 && p.z > 0.022 && p.z < 0.122) {      // 鞋帶
          kitRough = 0.8;
          return fract((p.z - 0.022) / 0.0165) < 0.46 ? SOLE : mix(SHOE, vec3(0.0), 0.25);
        }
        if (p.y > 0.100) return mix(SHOE, SOLE, 0.9);                           // 鞋口的白邊
        // 側邊的斜條（白、橘）
        float d = p.y - (0.040 + (p.z - 0.01) * 0.50);
        if (abs(fx) > 0.020 && p.z > -0.035 && p.z < 0.095) {
          if (abs(d) < 0.0050) return SOLE;
          if (abs(d - 0.014) < 0.0042) return OR;
        }
        return c;
      }
      ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        if (vB.y > 1.597) discard;
        diffuseColor.rgb = kit(vB, vBN);
        diffuseColor.rgb = mix(diffuseColor.rgb, uTint.rgb, uTint.a);
        float hlw = region(vB);
        diffuseColor.rgb = mix(diffuseColor.rgb, uHLc, hlw * 0.62);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = kitRough;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uHLc * region(vB) * 0.30;');
  };
  m.customProgramCacheKey = () => 'body' + JSON.stringify(pal);
  return m;
}
// 陰影用的深度材質：身體在脖子頂端截斷（頭是另外的網格）
export function outlineMaterial() { return null; }
