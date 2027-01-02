// 布料模擬（XPBD、小步長）：球衣與球褲穿在會動的身體上，被撐住、拉緊、垂下、甩動
// 用法：cloth <garment.bin> <anim.bin> <out.bin>；輸入由 bake.py 產生
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <cstring>
#include <cstdint>
#include <vector>
#include <algorithm>
using namespace std;
struct V3 { float x, y, z; };
static inline V3 operator+(V3 a, V3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V3 operator-(V3 a, V3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V3 operator*(V3 a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static inline float dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V3 cross(V3 a, V3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline float len(V3 a) { return sqrtf(dot(a, a)); }
static inline V3 norm(V3 a) { float l = len(a); return l > 1e-12f ? a * (1 / l) : V3{0, 1, 0}; }
template <class T> static vector<T> rd(FILE* f, size_t n) { vector<T> v(n); if (n && fread(v.data(), sizeof(T), n, f) != n) { fprintf(stderr, "short read\n"); exit(2); } return v; }

struct Skin { vector<V3> P; vector<int> I; vector<float> W; };
static void lbs(const Skin& s, const float* M, vector<V3>& out) {
  size_t n = s.P.size(); out.resize(n);
  for (size_t i = 0; i < n; i++) {
    float m[12] = {0};
    for (int k = 0; k < 4; k++) { float w = s.W[i * 4 + k]; if (w <= 0) continue; const float* b = M + 12 * s.I[i * 4 + k]; for (int j = 0; j < 12; j++) m[j] += w * b[j]; }
    V3 p = s.P[i]; out[i] = {m[0] * p.x + m[1] * p.y + m[2] * p.z + m[3], m[4] * p.x + m[5] * p.y + m[6] * p.z + m[7], m[8] * p.x + m[9] * p.y + m[10] * p.z + m[11]};
  }
}
// 點到三角形最近點，回傳重心座標
static V3 closestTri(V3 p, V3 a, V3 b, V3 c, float& u, float& v, float& w) {
  V3 ab = b - a, ac = c - a, ap = p - a; float d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) { u = 1; v = w = 0; return a; }
  V3 bp = p - b; float d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) { v = 1; u = w = 0; return b; }
  float vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { v = d1 / (d1 - d3); u = 1 - v; w = 0; return a + ab * v; }
  V3 cp = p - c; float d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) { w = 1; u = v = 0; return c; }
  float vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { w = d2 / (d2 - d6); u = 1 - w; v = 0; return a + ac * w; }
  float va = d3 * d6 - d5 * d4; if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) { w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); v = 1 - w; u = 0; return b + (c - b) * w; }
  float den = 1 / (va + vb + vc); v = vb * den; w = vc * den; u = 1 - v - w; return a + ab * v + ac * w;
}
int main(int argc, char** argv) {
  FILE* f = fopen(argv[1], "rb"); auto h = rd<int>(f, 8); int nb = h[0], nbt = h[1], nv = h[2], nt = h[3], nc = h[4], nadj = h[5], ninc = h[6];
  auto par = rd<float>(f, 16);          // 0 子步數, 1 重力, 2 摩擦, 3 空氣阻力, 4 阻尼, 5 整理秒數, 6 自碰半徑
  Skin body, cl; body.P = rd<V3>(f, nb); body.I = rd<int>(f, nb * 4); body.W = rd<float>(f, nb * 4);
  auto bt = rd<int>(f, nbt * 3); auto adjO = rd<int>(f, nb + 1); auto adj = rd<int>(f, nadj); auto incO = rd<int>(f, nb + 1); auto inc = rd<int>(f, ninc);
  cl.P = rd<V3>(f, nv); cl.I = rd<int>(f, nv * 4); cl.W = rd<float>(f, nv * 4); auto ct = rd<int>(f, nt * 3);
  auto pin = rd<float>(f, nv); auto thick = rd<float>(f, nv); auto invm = rd<float>(f, nv); auto near0 = rd<int>(f, nv);
  auto ci = rd<int>(f, nc * 2); auto cl0 = rd<float>(f, nc); auto cc = rd<float>(f, nc); auto cp = rd<float>(f, nc);      // 端點、原長、柔度、受壓柔度（布可以被壓皺）
  fclose(f);
  f = fopen(argv[2], "rb"); auto ah = rd<int>(f, 4); int F = ah[0], B = ah[1], O = ah[2]; auto fdt = rd<float>(f, 1); auto M = rd<float>(f, (size_t)F * B * 12); auto of = rd<float>(f, O); fclose(f);   // of：要輸出的影格位置（以動畫影格為單位）
  float dtF = fdt[0]; int sub = (int)par[0]; float dt = dtF / sub, g = par[1], mu = par[2];
  vector<V3> b0, b1, bx(nb), bv(nb), s0, s1, x, xp(nv), v(nv, V3{0, 0, 0}), bn(nb); vector<int> nr(near0);
  lbs(body, M.data(), b0); lbs(cl, M.data(), x); s0 = x; b1 = b0; s1 = s0;
  FILE* o = fopen(argv[3], "wb"); int oh[4] = {O, nv, 0, 0}; fwrite(oh, 4, 4, o); fwrite(of.data(), 4, O, o);
  vector<int16_t> q(nv * 3); int oi = 0; int settle = (int)(par[5] / dtF); float maxPen = 0, maxStretch = 0; int worst = 0, worstF = 0; long nbad = 0;
  vector<V3> prevOut = x; float R2 = par[7] * par[7];      // 每塊布只跟自己附近的身體碰撞（膝蓋、髖部、腋下夾緊時才不會認錯部位）
  auto okR = [&](int i, int b) { V3 d = cl.P[i] - body.P[b]; return dot(d, d) < R2; };
  for (int fr = -settle; fr < F; fr++) {
    int a = max(fr, 0), b = min(max(fr + 1, 0), F - 1); if (fr < 0) b = 0;
    lbs(body, &M[(size_t)a * B * 12], b0); lbs(body, &M[(size_t)b * B * 12], b1); lbs(cl, &M[(size_t)a * B * 12], s0); lbs(cl, &M[(size_t)b * B * 12], s1);
    // 輸出（這個影格開頭的狀態；落在兩格中間的用線性內插不夠準，所以 bake.py 只要求整數影格）
    while (oi < O && fr >= 0 && (int)lroundf(of[oi]) == fr) {
      for (int i = 0; i < nv; i++) { V3 d = x[i] - s0[i]; float c[3] = {d.x, d.y, d.z}; for (int k = 0; k < 3; k++) q[i * 3 + k] = (int16_t)max(-32767.f, min(32767.f, roundf(c[k] * 20000.f))); }
      fwrite(q.data(), 2, q.size(), o); oi++;
    }
    for (int i = 0; i < nb; i++) bv[i] = (b1[i] - b0[i]) * (1 / dtF);
    for (int ss = 0; ss < sub; ss++) {
      float k1 = (ss + 1.f) / sub, k0 = 1 - k1;
      for (int i = 0; i < nb; i++) { bx[i] = b0[i] * k0 + b1[i] * k1; bn[i] = {0, 0, 0}; }
      for (int t = 0; t < nbt; t++) { V3 n = cross(bx[bt[t * 3 + 1]] - bx[bt[t * 3]], bx[bt[t * 3 + 2]] - bx[bt[t * 3]]); for (int k = 0; k < 3; k++) { V3& m = bn[bt[t * 3 + k]]; m = m + n; } }
      // 空氣阻力：布面法線方向的風壓比較大
      static vector<V3> cn; cn.assign(nv, V3{0, 0, 0});
      for (int t = 0; t < nt; t++) { V3 n = cross(x[ct[t * 3 + 1]] - x[ct[t * 3]], x[ct[t * 3 + 2]] - x[ct[t * 3]]); for (int k = 0; k < 3; k++) { V3& m = cn[ct[t * 3 + k]]; m = m + n; } }
      float settleDamp = fr < 0 ? 6.0f : 0.f;
      for (int i = 0; i < nv; i++) {
        xp[i] = x[i]; if (pin[i] >= 1) { x[i] = s0[i] * k0 + s1[i] * k1; continue; }
        V3 n = norm(cn[i]); float vn = dot(v[i], n); v[i] = v[i] - n * (vn * min(0.5f, par[3] * fabsf(vn) * dt)); v[i] = v[i] + ((fr < 0 ? V3{0, 0, 0} : bv[nr[i]]) - v[i]) * min(1.f, (par[4] + settleDamp) * dt); v[i].y -= g * dt;     // 衣服裡的空氣跟著身體走
        float s = len(v[i]); if (s > 60) v[i] = v[i] * (60 / s);
        x[i] = x[i] + v[i] * dt;
      }
      float idt2 = 1 / (dt * dt);
      for (int c = 0; c < nc; c++) {
        int i = ci[c * 2], j = ci[c * 2 + 1]; float wi = pin[i] >= 1 ? 0 : invm[i], wj = pin[j] >= 1 ? 0 : invm[j]; if (wi + wj <= 0) continue;
        V3 d = x[i] - x[j]; float l = len(d); if (l < 1e-9f) continue; float C = l - cl0[c]; float al = (C > 0 ? cc[c] : cp[c]) * idt2; float lam = -C / (wi + wj + al); V3 p = d * (lam / l); x[i] = x[i] + p * wi; x[j] = x[j] - p * wj;
      }
      for (int i = 0; i < nv; i++) if (pin[i] > 0 && pin[i] < 1) { V3 t = s0[i] * k0 + s1[i] * k1; float k = 1 - powf(1 - pin[i], dt * 480.f); x[i] = x[i] + (t - x[i]) * k; }
      // 身體碰撞：沿著網格往更近的頂點走，再對周圍的三角形求最近點
      for (int i = 0; i < nv; i++) {
        if (pin[i] >= 1) continue; int c = nr[i]; float best = dot(x[i] - bx[c], x[i] - bx[c]);
        for (int it = 0; it < 12; it++) { int nx = c; for (int k = adjO[c]; k < adjO[c + 1]; k++) { V3 d = x[i] - bx[adj[k]]; float q2 = dot(d, d); if (q2 < best && okR(i, adj[k])) { best = q2; nx = adj[k]; } } if (nx == c) break; c = nx; }
        nr[i] = c; if (best > 0.09f * 0.09f && dot(x[i] - bx[c], bn[c]) > 0) continue;
        float bd = 1e9; V3 bp{0, 0, 0}, bnn{0, 1, 0}, bvel{0, 0, 0};
        for (int k = incO[c]; k < incO[c + 1]; k++) { int t = inc[k], A = bt[t * 3], Bb = bt[t * 3 + 1], Cc = bt[t * 3 + 2]; float u, vv, w; V3 p = closestTri(x[i], bx[A], bx[Bb], bx[Cc], u, vv, w); V3 d = x[i] - p; float q2 = dot(d, d);
          if (q2 < bd) { bd = q2; bp = p; bnn = norm(norm(bn[A]) * u + norm(bn[Bb]) * vv + norm(bn[Cc]) * w); bvel = bv[A] * u + bv[Bb] * vv + bv[Cc] * w; } }
        float sd = dot(x[i] - bp, bnn); float pen = thick[i] - sd;
        if (pen > 0) {
          if (fr > 0) maxPen = max(maxPen, pen);
          float mv = min(pen, 0.02f); x[i] = x[i] + bnn * mv;
          V3 rel = (x[i] - xp[i]) - bvel * dt; V3 tn = rel - bnn * dot(rel, bnn); float tl = len(tn), lim = mu * mv; if (tl > 1e-9f) x[i] = x[i] - tn * min(1.f, lim / tl);
        }
      }
      for (int i = 0; i < nv; i++) v[i] = (x[i] - xp[i]) * (1 / dt);
    }
    if (fr >= 0 && fr % 4 == 0) for (int c = 0; c < nc; c++) if (cc[c] < 1e-8f) { float q = len(x[ci[c * 2]] - x[ci[c * 2 + 1]]) / cl0[c]; if (q > 1.6f) nbad++; if (q > maxStretch) { maxStretch = q; worst = ci[c * 2]; worstF = fr; } }
  }
  while (oi < O) { fwrite(q.data(), 2, q.size(), o); oi++; }
  fclose(o); printf("ok frames %d verts %d cons %d maxPen %.4f maxStretch %.2f (rest %.3f %.3f %.3f frame %d) over1.6: %ld\n", F, nv, nc, maxPen, maxStretch, cl.P[worst].x, cl.P[worst].y, cl.P[worst].z, worstF, nbad); return 0;
}
