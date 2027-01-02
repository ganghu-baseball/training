// 寫實著色的共用零件：
//   布料皺褶（跟著扭轉、前彎、抬手、屈膝變化）、織紋與皮革的微小起伏、身體各部位互相擋光（膠囊遮蔽）
import * as THREE from 'three';

// 每個人 15 顆膠囊、各有一個外包圓（離太遠的像素不用算），最多 4 個人
export const PMAX = 4, PCAP = 15, OCC_MAX = PMAX * PCAP;
const arr = (n, w) => Array.from({ length: n }, () => new THREE.Vector4(0, -99, 0, w));
export const occUniforms = { oA: { value: arr(OCC_MAX, 0.01) }, oB: { value: arr(OCC_MAX, 0.01) }, oN: { value: 0 }, oS: { value: arr(PMAX, 0) } };
// 依解算好的骨架放膠囊；list = [S, S, …]（畫面上的每個人，球場座標）
export function setOccluders(list) {
  let n = 0; const A = occUniforms.oA.value, B = occUniforms.oB.value, O = occUniforms.oS.value;
  for (const S of list) {
    if (!S || n >= PMAX) continue; let k = n * PCAP, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const end = k + PCAP;
    const put = (a, b, r) => { if (k >= end || !a || !b) return; A[k].set(a.x, a.y, a.z, r); B[k].set(b.x, b.y, b.z, r); k++; for (const v of [a, b]) { x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); } };
    put(S.hips, S.P2, 0.135); put(S.P2, S.P3, 0.145); put(S.N1, S.head, 0.085);
    for (const L of [S.rLeg, S.lLeg]) { put(L.hip, L.knee, 0.078); put(L.knee, L.ankle, 0.052); put(L.heel, L.toe, 0.045); }
    for (const a of [S.rArm, S.lArm]) { put(a.sh, a.elbow, 0.050); put(a.elbow, a.wrist, 0.038); }
    if (S.glove) put(S.glove, S.glove, 0.095);
    for (; k < end; k++) { A[k].set(0, -99, 0, 0.01); B[k].set(0, -99, 0, 0.01); }
    O[n].set((x0 + x1) / 2, 0, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + 1.1); n++;
  }
  occUniforms.oN.value = n;
}
// 太陽與時間：uSunD 往太陽的方向、uSunC 陽光的顏色、uTm 影片時間（風、雲影）、uFt 主角站的地方（影子越遠越柔）
export const sunUniforms = { uSunD: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uTm: { value: 0 }, uFt: { value: new THREE.Vector3() } };
export const occFrag = `
uniform vec4 oA[${OCC_MAX}]; uniform vec4 oB[${OCC_MAX}]; uniform int oN; uniform vec4 oS[${PMAX}];
float capsuleOcc(vec3 p, vec3 n) {
  float k = 1.0;
  for (int q = 0; q < ${PMAX}; q++) { if (q >= oN) break; if (distance(p.xz, oS[q].xz) > oS[q].w) continue;
  for (int j = 0; j < ${PCAP}; j++) { int i = q * ${PCAP} + j;
    vec3 a = oA[i].xyz, ab = oB[i].xyz - a, ap = p - a; float r = oA[i].w;
    float t = clamp(dot(ap, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0); vec3 d = a + ab * t - p; float L2 = dot(d, d);
    if (L2 > 1.2) continue;
    float l = sqrt(L2), c = dot(n, d) / l; float s = min(1.0, r * r / L2);
    k *= 1.0 - clamp(c * 0.85 + 0.15, 0.0, 1.0) * s * smoothstep(1.02, 1.35, l / r) * 0.95;
  } }
  return k;
}
`;

export const clothUniforms = () => ({
  uTr: { value: new THREE.Vector3() },                 // 軀幹：扭轉、前彎、側彎（弧度）
  uSh: { value: new THREE.Vector2() },                 // 右、左手臂抬起的程度 0~1
  uKn: { value: new THREE.Vector4() },                 // 右膝、左膝、右髖、左髖彎曲（弧度）
});
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
export function setWrinkles(U, S) {
  _q.copy(S.qP).invert().multiply(S.qC); _e.setFromQuaternion(_q, 'YZX');
  U.uTr.value.set(_e.y, -_e.z, -_e.x);
  const el = a => { const c = -a.h.dot(S.U); return Math.min(1, Math.max(0, (Math.acos(Math.max(-1, Math.min(1, c))) - 0.5) / 1.3)); };
  U.uSh.value.set(el(S.rArm), el(S.lArm));
  const hip = L => Math.acos(Math.max(-1, Math.min(1, -L.knee.clone().sub(L.hip).normalize().dot(S.pU))));
  U.uKn.value.set(S.rLeg.kneeAng * Math.PI / 180, S.lLeg.kneeAng * Math.PI / 180, hip(S.rLeg), hip(S.lLeg));
}

export const texNoiseGLSL = `
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float texNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
export const clothFrag = `
uniform vec3 uTr; uniform vec2 uSh; uniform vec4 uKn;
${texNoiseGLSL}// 邊界柔化：d < 0 在裡面；寬度剛好一個螢幕像素
float inside(float d) { return clamp(0.5 - d / max(fwidth(d), 1e-6), 0.0, 1.0); }
float band(float x, float a, float b) { float w = max(fwidth(x), 1e-6); return clamp((x - a) / w + 0.5, 0.0, 1.0) * clamp((b - x) / w + 0.5, 0.0, 1.0); }
float knit(vec2 q) { float w = fwidth(q.x) + fwidth(q.y); return sin(q.x) * sin(q.y) * (1.0 - smoothstep(0.35, 0.95, w)); }
float ridge(float x) { x += 0.9 * sin(x * 0.37 + 1.3) + 0.6 * sin(x * 0.61); float s = 0.5 + 0.5 * sin(x); return s * s * (3.0 - 2.0 * s) * (0.62 + 0.38 * sin(x * 0.29 + 0.7)); }
// 由高度 h（公尺）的螢幕微分求出新的法線（p：觀察座標的位置）
vec3 bumpN(vec3 n, float h, vec3 p, float face) {
  vec3 px = dFdx(p), py = dFdy(p); vec2 dh = vec2(dFdx(h), dFdy(h)); vec3 r1 = cross(py, n), r2 = cross(n, px); float det = dot(px, r1) * face;
  vec3 g = sign(det) * (dh.x * r1 + dh.y * r2); return normalize(mix(n, normalize(abs(det) * n - g), smoothstep(0.10, 0.34, abs(dot(n, normalize(p)))) * smoothstep(0.35, 0.70, abs(det) / max(length(cross(px, py)), 1e-20))));      // 接近側面、或皮膚擠皺（面的方向跟法線差很多）的像素，螢幕微分不準，不加起伏
}
// 回傳（高度、谷底程度）
vec4 shirtFold(vec3 p, vec3 n) {
  float th = atan(p.x, abs(p.z) + 0.015), nz = texNoise(p * 9.0), nz2 = texNoise(p * 21.0 + 7.0), h = 0.0, v = 0.0;
  float torso = 1.0 - smoothstep(0.155, 0.215, abs(p.x)), low = 1.0 - smoothstep(1.06, 1.26, p.y);
  // 塞進褲子的布，腰上面自然垂出直向的褶
  float a = 0.0042 * low * torso * (0.4 + nz), r = ridge(th * 11.0 + nz * 5.0 + p.y * 9.0); h += a * r; v += (1.0 - r) * a;
  // 扭轉：從一側肩膀斜斜拉到另一側腰的長褶
  float k = clamp(abs(uTr.x) / 0.75, 0.0, 1.0); a = 0.0115 * k * torso * smoothstep(1.46, 1.30, p.y) * (0.35 + 0.9 * nz2);
  r = ridge(th * 9.0 - sign(uTr.x) * 58.0 * p.y + nz * 3.4); h += a * r; v += (1.0 - r) * a;
  // 前彎：肚子的布往前堆成橫褶；側彎：堆在彎的那一側
  float fr = smoothstep(-0.2, 0.5, n.z), f = clamp(uTr.y / 0.8, 0.0, 1.0) * fr + clamp(-uTr.y / 0.5, 0.0, 1.0) * (1.0 - fr) + clamp(abs(uTr.z) / 0.5, 0.0, 1.0) * smoothstep(0.2, 0.7, sign(uTr.z) * -n.x);
  a = 0.0085 * min(f, 1.2) * torso * smoothstep(1.27, 1.10, p.y); r = ridge(p.y * 118.0 + nz * 5.0 + th * 1.4); h += a * r; v += (1.0 - r) * a;
  // 抬手：從腋下往胸口、背後放射的拉褶
  float s = p.x > 0.0 ? uSh.y : uSh.x; vec2 d = vec2(abs(p.x) - 0.185, p.y - 1.315); float l = length(d);
  a = 0.0085 * s * exp(-l * l / 0.020) * (0.4 + 0.8 * nz2) * smoothstep(0.045, 0.10, l) * smoothstep(0.010, -0.030, d.x); r = ridge(atan(d.y, -d.x) * 8.5 + nz * 2.5); h += a * r; v += (1.0 - r) * a;
  // 袖子：鬆鬆的管子，幾道往下的褶
  float sl = smoothstep(0.20, 0.26, abs(p.x)); a = 0.0036 * sl; r = ridge((p.y + abs(p.x) * 0.7) * 85.0 + nz * 6.0); h += a * r; v += (1.0 - r) * a;
  // 鬆鬆的布本來就會有的大片起伏
  { float big = texNoise(p * vec3(13.0, 7.0, 13.0) + 31.0) + 0.45 * texNoise(p * vec3(29.0, 15.0, 29.0) + 5.0); h += 0.0075 * torso * (big - 0.72); v += 0.0030 * torso * smoothstep(0.62, 0.30, big); }
  return vec4(h, clamp(v / 0.0075, 0.0, 1.0), 0.0, 0.0);
}
const float HIPY = 0.972, KNY = 0.509;
vec3 legFrame(vec3 p) { float s = sign(p.x), cx = 0.108 + (0.972 - p.y) * 0.055; return vec3(p.x * s - cx, p.y, p.z + 0.004 + (0.972 - p.y) * 0.028); }
vec4 pantFold(vec3 p, vec3 n) {
  vec3 q = legFrame(p); float kn = p.x > 0.0 ? uKn.y : uKn.x, hp = p.x > 0.0 ? uKn.w : uKn.z;
  float nz = texNoise(p * 8.0), nz2 = texNoise(p * 19.0 + 3.0), th = atan(q.x, q.z), h = 0.0, v = 0.0, a, r;
  float leg = 1.0 - smoothstep(0.86, 0.94, p.y);
  // 寬鬆的褲管：直向長褶，膝蓋以下最明顯
  a = 0.0042 * leg * (0.35 + nz2) * (0.5 + 0.8 * smoothstep(0.62, 0.40, p.y)); r = ridge(th * 6.0 + nz * 6.0 + p.y * 7.0); h += a * r; v += (1.0 - r) * a;
  // 褲腳束起來的地方：細密的小褶
  a = 0.0030 * smoothstep(0.40, 0.35, p.y); r = ridge(th * 17.0 + nz * 5.0); h += a * r; v += (1.0 - r) * a;
  // 屈膝：膝窩橫褶、膝蓋兩側斜褶
  float kb = clamp(kn / 1.4, 0.0, 1.0), back = smoothstep(0.25, -0.5, n.z), kd = (p.y - KNY) / 0.085;
  a = 0.0115 * kb * back * exp(-kd * kd) * (0.5 + 0.7 * nz2); r = ridge(p.y * 135.0 + nz * 4.0); h += a * r; v += (1.0 - r) * a;
  kd = (p.y - KNY - 0.02) / 0.12; a = 0.0080 * kb * (1.0 - back) * smoothstep(0.15, 0.6, abs(n.x)) * exp(-kd * kd); r = ridge(p.y * 75.0 + abs(q.z) * 95.0 + nz * 4.0); h += a * r; v += (1.0 - r) * a;
  // 屈髖：大腿根部的斜褶；臀部則是被撐平
  float hb = clamp(hp / 1.3, 0.0, 1.0), front = smoothstep(-0.1, 0.5, n.z), hd = (p.y - 0.90) / 0.10;
  a = 0.0115 * hb * front * exp(-hd * hd) * (0.45 + 0.8 * nz2); r = ridge(p.y * 92.0 - abs(p.x) * 62.0 + nz * 4.5); h += a * r; v += (1.0 - r) * a;
  // 跨步時從胯下拉到膝蓋的長褶
  a = 0.0068 * hb * leg * smoothstep(0.56, 0.70, p.y) * smoothstep(0.02, -0.04, q.x); r = ridge(p.y * 52.0 + q.z * 60.0 + nz * 5.0); h += a * r; v += (1.0 - r) * a;
  // 腰頭下面一點點的碎褶
  a = 0.0016 * smoothstep(0.93, 1.0, p.y); r = ridge(atan(p.x, abs(p.z) + 0.015) * 19.0 + nz * 6.0); h += a * r; v += (1.0 - r) * a;
  { float big = texNoise(p * vec3(12.0, 6.0, 12.0) + 11.0) + 0.45 * texNoise(p * vec3(27.0, 13.0, 27.0) + 2.0); h += 0.0065 * (big - 0.72); v += 0.0026 * smoothstep(0.62, 0.30, big); }
  return vec4(h, clamp(v / 0.0080, 0.0, 1.0), 0.0, 0.0);
}
// 護胸的格子（uv 單位：分公尺）：x 欄號、y 離格線多遠（公尺）、z 是不是中間那一欄
vec3 padCell(vec2 uv) {
  float x = abs(uv.x), y = uv.y + 0.30 * x * x * 0.4, rw = 0.46, c1 = 0.62, c2 = 1.22; float ry = abs(fract(y / rw) - 0.5) * rw; ry = rw * 0.5 - ry;
  float cx = min(abs(x - c1), abs(x - c2)); return vec3(step(c1, x) + step(c2, x), min(ry, cx) * 0.1, 1.0 - step(c1, x)); }
`;
