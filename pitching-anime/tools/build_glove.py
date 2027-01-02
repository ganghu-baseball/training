#!/usr/bin/env python3
"""棒球手套建模：一般手套（投手、內外野）、一壘手套、捕手手套。

做法：先把手套「攤平」來做（x = 手指方向、y = 掌心口袋那一面、z = 小指側；原點在掌心，單位公尺），
用距離場把厚厚的指套、掌根護墊、放手的洞融合成一整塊有厚度的皮革，再加上網子、滾邊、皮繩、車縫線、腕帶。
播放時才把攤平的手套沿著「掌根到網子」那條折線彎成碗狀（engine/js/glove.js 的 bend），所以可以張開、也可以夾住球。

用法：python3 tools/build_glove.py            → assets/glove/{glove,first,mitt}.bin + glove.json
"""
import json, os, sys
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
from scipy.interpolate import PchipInterpolator, CubicSpline
from skimage.measure import marching_cubes
import fast_simplification

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'glove')
LEATHER, WEB, LACE, WELT, LINING, THREAD, PATCH, STRAP = range(8)
rng = np.random.default_rng(7)

# ───────────── 距離場的小工具 ─────────────
class Grid:
    def __init__(s, x, y, z, h):
        s.h = h; s.x = np.arange(x[0], x[1] + h, h); s.y = np.arange(y[0], y[1] + h, h); s.z = np.arange(z[0], z[1] + h, h)
        s.X, s.Z = np.meshgrid(s.x, s.z, indexing='ij'); s.o = np.array([s.x[0], s.y[0], s.z[0]])
    def ex(s, a):            # (x, z) → (x, y, z)
        return np.broadcast_to(a[:, None, :], (len(s.x), len(s.y), len(s.z)))
    @property
    def Y(s): return s.y[None, :, None]

def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)

def curve(pts, n=60):
    p = np.asarray(pts, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p[:, :2], axis=0), axis=1))]; d /= d[-1]
    t = np.linspace(0, 1, n); f = CubicSpline(d, p) if len(p) > 2 else None
    return t, (f(t) if f is not None else p[0] + (p[1] - p[0]) * t[:, None])

def nearest(G, q):           # 平面上每一格到折線的距離與參數
    best = np.full(G.X.shape, 1e9); bt = np.zeros(G.X.shape); side = np.zeros(G.X.shape); n = len(q)
    for i in range(n - 1):
        a, b = q[i], q[i + 1]; ab = b - a; L2 = (ab ** 2).sum()
        t = np.clip(((G.X - a[0]) * ab[0] + (G.Z - a[1]) * ab[1]) / L2, 0, 1); dx = G.X - a[0] - t * ab[0]; dz = G.Z - a[1] - t * ab[1]; d = np.hypot(dx, dz)
        m = d < best; best = np.where(m, d, best); bt = np.where(m, (i + t) / (n - 1), bt); side = np.where(m, np.sign(ab[0] * dz - ab[1] * dx), side)
    return best, bt, side

def stall(G, pts, hw, yF, yB, n=2.5):
    """皮指套：沿中心線的胖橢圓管。hw 半寬、yF 掌心面、yB 背面（沿長度變化的 [位置, 值] 表）"""
    _, q = curve(pts); d, t, _ = nearest(G, q)
    f = lambda tab: PchipInterpolator(*np.array(tab, float).T)(np.clip(t, 0, 1))
    w, a, b = f(hw), f(yF), f(yB); yc, ht = (a + b) / 2, (a - b) / 2
    g = ((G.ex(d) / G.ex(w)) ** n + (np.abs(G.Y - G.ex(yc)) / G.ex(ht)) ** n) ** (1 / n) - 1
    return g * G.ex(np.minimum(w, ht))

def poly_sdf(G, P):
    P = np.asarray(P, float); d = np.full(G.X.shape, 1e9); s = np.ones(G.X.shape); n = len(P)
    for i in range(n):
        a, b = P[i], P[i - 1]; e = b - a; wx, wz = G.X - a[0], G.Z - a[1]
        t = np.clip((wx * e[0] + wz * e[1]) / (e ** 2).sum(), 0, 1); d = np.minimum(d, np.hypot(wx - e[0] * t, wz - e[1] * t))
        c1, c2, c3 = G.Z >= a[1], G.Z < b[1], e[0] * wz > e[1] * wx; f = (c1 & c2 & c3) | (~c1 & ~c2 & ~c3); s = np.where(f, -s, s)
    return d * s
def closed(P, n=200):        # 圓滑的封閉輪廓
    P = np.asarray(P + [P[0]], float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1) ** 0.7)]
    return CubicSpline(d, P, bc_type='periodic')(np.linspace(0, d[-1], n, endpoint=False))

def slab(G, d2, F, B, r):    # 輪廓 d2 的板子，上下表面 F、B（可以隨位置變化），邊緣圓角 r
    yc, h = (F + B) / 2, (F - B) / 2
    w1, w2 = G.ex(d2) + r, np.abs(G.Y - G.ex(yc)) - G.ex(h) + r
    return np.minimum(np.maximum(w1, w2), 0) + np.hypot(np.maximum(w1, 0), np.maximum(w2, 0)) - r

def noise(G, scale, seed, zy=1.0):
    r = np.random.default_rng(seed); g = r.random((int((G.x[-1] - G.x[0]) / scale) + 4, int((G.z[-1] - G.z[0]) / scale) + 4))
    return map_coordinates(g, [(G.X - G.x[0]) / scale + 1, (G.Z - G.z[0]) / scale + 1], order=3) - 0.5
gauss = lambda G, x, z, a, b=None, ang=0: np.exp(-(((G.X - x) * np.cos(ang) - (G.Z - z) * np.sin(ang)) / a) ** 2 - (((G.X - x) * np.sin(ang) + (G.Z - z) * np.cos(ang)) / (b or a)) ** 2)

class Field:                 # 距離場：查值、法線、表面高度、遮蔽
    def __init__(s, G, v): s.G, s.v = G, v.astype(np.float32)
    def at(s, p): p = np.asarray(p); q = (p - s.G.o) / s.G.h; return map_coordinates(s.v, q.T, order=1, mode='nearest')
    def grad(s, p, e=0.0012):
        g = np.stack([s.at(p + np.eye(3)[i] * e) - s.at(p - np.eye(3)[i] * e) for i in range(3)], 1); return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
    def surf(s, x, z, side=1, y0=None):   # 從掌心面（side=1）或背面（-1）往下看，碰到的第一層表面
        ys = np.linspace(0.066 if side > 0 else -0.062, -0.062 if side > 0 else 0.066, 520); v = s.at(np.stack([np.full(520, x), ys, np.full(520, z)], 1)); k = np.argmax(v < 0)
        return ys[k] if v[k] < 0 else None
    def ao(s, p, n):
        o = np.zeros(len(p)); w = 0
        for d, a in [(0.003, 1.0), (0.007, 0.8), (0.015, 0.6), (0.028, 0.4)]: o += a * np.clip(s.at(p + n * d) / d, 0, 1); w += a
        return o / w

def mesh(F, faces, smooth=0):
    v, f, _, _ = marching_cubes(F.v, 0.0, spacing=(F.G.h,) * 3); v = v + F.G.o; f = f[:, ::-1]
    if len(f) > faces: v, f = fast_simplification.simplify(v.astype(np.float32), f.astype(np.uint32), 1 - faces / len(f), agg=3)
    v = v.astype(float)
    for _ in range(3): v -= (F.at(v) / 1.0)[:, None] * F.grad(v)
    n = F.grad(v, 0.0016); a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    if (np.cross(b - a, c - a) * n[f[:, 0]]).sum() < 0: f = f[:, ::-1]
    return v, n, f

# ───────────── 掃出來的細件：皮繩、滾邊、縫線、腕帶 ─────────────
class Parts:
    def __init__(s): s.v, s.n, s.f, s.p, s.c = [], [], [], [], 0
    def add(s, v, n, f, part, ao=None, wear=None):
        k = len(v); s.v.append(v); s.n.append(n); s.f.append(np.asarray(f, np.int64) + s.c); s.c += k
        s.p.append(np.stack([np.full(k, part, float), np.ones(k) if ao is None else ao, np.zeros(k) if wear is None else wear], 1))
    def sweep(s, path, up, w, th, part, seg=8, sq=1.0, cap=True, taper=0, wear=None):
        """沿 path 掃出截面（寬 w、厚 th，sq < 1 越方）；up：厚度方向"""
        P = np.asarray(path, float); m = len(P); U = np.broadcast_to(np.asarray(up, float), P.shape); T = np.gradient(P, axis=0); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
        N = U - (U * T).sum(1, keepdims=True) * T; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); B = np.cross(T, N)
        a = np.arange(seg) / seg * 2 * np.pi + np.pi / seg; pw = lambda x: np.sign(x) * np.abs(x) ** sq; k = np.ones(m)
        if taper: q = np.minimum(np.arange(m), np.arange(m)[::-1]) / max(1, taper); k = np.sqrt(np.clip(1 - (1 - np.clip(q, 0, 1)) ** 2, 0.02, 1))
        ca, sa = pw(np.cos(a)), pw(np.sin(a)); W = np.broadcast_to(np.asarray(w, float), (m,)) / 2 * k; H = np.broadcast_to(np.asarray(th, float), (m,)) / 2 * k
        V = P[:, None] + B[:, None] * (W[:, None, None] * ca[None, :, None]) + N[:, None] * (H[:, None, None] * sa[None, :, None])
        nn = B[:, None] * (np.cos(a)[None, :, None] / np.maximum(W, 1e-6)[:, None, None]) + N[:, None] * (np.sin(a)[None, :, None] / np.maximum(H, 1e-6)[:, None, None]); nn /= np.linalg.norm(nn, axis=2, keepdims=True)
        F = []
        for i in range(m - 1):
            for j in range(seg):
                p, q, r, t = i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + j, (i + 1) * seg + (j + 1) % seg; F += [[p, r, q], [q, r, t]]
        V = V.reshape(-1, 3); nn = nn.reshape(-1, 3)
        if cap:
            for i, sg in ((0, -1), (m - 1, 1)):
                c = len(V); V = np.r_[V, P[i:i + 1]]; nn = np.r_[nn, T[i:i + 1] * sg]
                for j in range(seg): p, q = i * seg + j, i * seg + (j + 1) % seg; F.append([c, p, q] if sg < 0 else [c, q, p])
        a0, b0, c0 = (V[np.array(F)[:, k]] for k in range(3)); 
        if (np.cross(b0 - a0, c0 - a0) * nn[np.array(F)[:, 0]]).sum() < 0: F = [f[::-1] for f in F]
        s.add(V, nn, F, part, wear=None if wear is None else np.full(len(V), wear))

def smooth(p, n):
    p = np.asarray(p, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; return CubicSpline(d, p)(np.linspace(0, d[-1], n)) if len(p) > 2 else p[0] + (p[1] - p[0]) * np.linspace(0, 1, n)[:, None]

class Trim:                  # 貼在皮革表面上的細件
    def __init__(s, F, parts): s.F, s.P = F, parts
    def on(s, x, z, side=1, lift=0.0, dflt=0.0):
        y = s.F.surf(x, z, side); y = dflt if y is None else y; return np.array([x, y + side * lift, z])
    def lace(s, a, b, side=1, w=0.0050, th=0.0024, arch=0.0022, dive=0.006, part=LACE):
        """一段露在外面的皮繩：從洞裡鑽出來、貼著表面走、再鑽回去"""
        a, b = np.array(a, float), np.array(b, float); A, B = (s.on(*a, side), s.on(*b, side)); d = B - A; L = np.linalg.norm(d); u = d / L; n = np.array([0, side, 0.])
        mid = [A + u * L * k + n * (arch * np.sin(np.pi * k) ** 0.5 + th * 0.35) for k in (0.08, 0.3, 0.5, 0.7, 0.92)]
        for q in mid[1:4]:
            y = s.F.surf(q[0], q[2], side)
            if y is not None: q[1] = side * max(side * q[1], side * y + th * 0.45)
        path = smooth([A - n * dive + u * 0.0006, A - n * 0.0008, *mid, B - n * 0.0008, B - n * dive - u * 0.0006], 20)
        up = np.repeat(n[None], 20, 0) + np.outer(np.linspace(-1, 1, 20) ** 5, u) * 1.6
        s.P.sweep(path, up, w, th, part, seg=8, sq=0.62, wear=rng.random() * 0.4); s.hole(A, n); s.hole(B, n)
    def hole(s, p, n):       # 皮繩洞：一圈壓下去的邊
        a = np.linspace(0, 2 * np.pi, 11); ring = np.stack([p[0] + 0.0034 * np.cos(a), np.full(11, p[1]) + n[1] * 0.0002, p[2] + 0.0034 * np.sin(a)], 1)
        for q in ring:
            y = s.F.surf(q[0], q[2], n[1]); q[1] = y if y is not None else q[1]
        s.P.sweep(ring, n, 0.0014, 0.0010, WELT, seg=5, cap=False)
    def tail(s, a, dir, L=0.045, side=1, droop=0.012, w=0.0046):    # 打結後留下的繩尾
        A = s.on(*a, side); n = np.array([0, side, 0.]); d = np.array([dir[0], 0, dir[1]], float); d /= np.linalg.norm(d); b = np.cross(n, d)
        P = [A - n * 0.004, A + n * 0.002, A + n * 0.005 + d * 0.006] + [A + d * L * k + n * (0.006 - droop * k * k) + b * 0.006 * np.sin(k * 3.4) for k in (0.3, 0.55, 0.8, 1.0)]
        s.P.sweep(smooth(P, 22), n, w, 0.0021, LACE, seg=8, sq=0.62, wear=0.3)
        k = np.linspace(0, 2 * np.pi, 15); s.P.sweep(np.stack([A[0] + d[0] * 0.001 + 0.0042 * np.cos(k) * d[0] + 0.0036 * np.sin(k) * b[0], A[1] + n[1] * (0.0030 + 0.0014 * np.sin(2 * k)), A[2] + d[2] * 0.001 + 0.0042 * np.cos(k) * d[2] + 0.0036 * np.sin(k) * b[2]], 1), n, 0.0044, 0.0026, LACE, seg=8, sq=0.7, cap=False, wear=0.2)
    def line(s, pts, side=1, n=60, lift=0.0, flat=None):
        q = smooth([[x, 0, z] for x, z in pts], n); out = np.array([s.on(p[0], p[2], side, lift, 0.0) for p in q])
        y = out[:, 1]; y = np.convolve(np.pad(y, 2, 'edge'), np.ones(5) / 5, 'valid'); out[:, 1] = side * np.maximum(side * y, side * out[:, 1] - 0.001); return out
    def welt(s, pts, side=1, r=0.0019, n=60, part=WELT, sink=0.35): s.P.sweep(s.line(pts, side, n, r * (1 - sink)), [0, side, 0], r * 2, r * 2, part, seg=7, taper=2)
    def stitch(s, pts, side=1, pitch=0.0052, L=0.0036, part=THREAD, r=0.00052):
        q = smooth([[x, 0, z] for x, z in pts], 200); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
        for u in np.arange(pitch, d[-1] - pitch, pitch):
            a, b = (np.array([np.interp(u + k, d, q[:, i]) for i in (0, 2)]) for k in (-L / 2, L / 2)); A, B = s.on(*a, side), s.on(*b, side)
            if abs(A[1] - B[1]) > 0.004: continue
            m = (A + B) / 2 + np.array([0, side * r * 1.1, 0]); s.P.sweep([A - [0, side * r, 0], m, B - [0, side * r, 0]], [0, side, 0], r * 2.4, r * 2, part, seg=5)

# ───────────── 共用：放手的洞、腕帶 ─────────────
def hand_hole(G, x1=0.014, zc=0.004):
    d2 = poly_sdf(G, closed([[-0.17, -0.044 + zc], [-0.09, -0.042 + zc], [-0.035, -0.049 + zc], [0.004, -0.043 + zc], [x1, zc], [0.002, 0.046 + zc], [-0.04, 0.050 + zc], [-0.09, 0.044 + zc], [-0.17, 0.044 + zc]]))
    yb = -0.001 - 0.004 * np.clip((G.X + 0.10) / 0.10, 0, 1); return slab(G, d2, yb, np.full(G.X.shape, -0.12), 0.010)
def strap(T, z0, z1, x=-0.069, w=0.034, top=-0.0405, patch=True):
    zs = np.linspace(z0, z1, 34); u = (zs - z0) / (z1 - z0); arch = np.sin(np.pi * u) ** 0.55; base = np.array([(T.F.surf(x, z, -1) if T.F.surf(x, z, -1) is not None else -0.02) + 0.007 for z in (z0, z1)])
    y = (base[0] * (1 - u) + base[1] * u) * (1 - arch) + top * arch; xc = x + 0.006 * (u - 0.5); w = w * (0.80 + 0.20 * np.clip(np.sin(np.pi * u) / 0.45, 0, 1))
    P = np.stack([xc, y, zs], 1); up = np.gradient(P, axis=0); up = np.cross(up, [1., 0, 0]); up /= np.linalg.norm(up, axis=1, keepdims=True); up *= np.sign(-up[:, 1:2].mean())
    T.P.sweep(P + up * 0.0026, up, w, 0.0030, STRAP, seg=20, sq=0.32); T.P.sweep((P - up * 0.0012)[2:-2], up[2:-2], (w - 0.003)[2:-2], 0.0052, LINING, seg=16, sq=0.5)
    for s in (-1, 1):        # 滾邊與縫線
        q = P + up * 0.0030; q = q + np.array([1., 0, 0]) * s * (w / 2 - 0.0008)[:, None]; T.P.sweep(q, up, 0.0046, 0.0046, WELT, seg=8)
        q = P + up * 0.0043 + np.array([1., 0, 0]) * s * (w / 2 - 0.0060)[:, None]
        for i in range(1, 32): T.P.sweep([q[i] - (q[i + 1] - q[i]) * 0.34, q[i] + up[i] * 0.0005, q[i] + (q[i + 1] - q[i]) * 0.34], up[i], 0.0011, 0.0009, THREAD, seg=5)
    if patch:
        m = 17; T.P.sweep(P[m - 5:m + 6] + up[m - 5:m + 6] * 0.0048, up[m - 5:m + 6], 0.021, 0.0016, PATCH, seg=20, sq=0.55, taper=2)

HANDLE = {}
def finish(name, F, W, P, crease, faces=(34000, 9000), G=None, wearf=None):
    """皮革本體＋網子＋細件 → 一個網格"""
    allF = Field(F.G, np.minimum(F.v, W.v) if W is not None else F.v)
    for fld, n, part in ((F, faces[0], LEATHER), (W, faces[1], WEB)):
        if fld is None: continue
        v, nn, f = mesh(fld, n); ao = allF.ao(v, nn); wear = wearf(v, nn) if wearf else None
        P.v.insert(0, v); P.n.insert(0, nn); P.p.insert(0, np.stack([np.full(len(v), part, float), ao, wear if wear is not None else np.zeros(len(v))], 1))
        P.f = [f] + [q + len(v) for q in P.f]
        if part == LEATHER and HANDLE.get('hole') is not None:      # 放手的洞裡面是內襯
            inn = (np.abs(HANDLE['hole'].at(v)) < 0.0012) & (nn[:, 1] < 0.55); P.p[0][inn, 0] = LINING
    v, n, f, p = np.concatenate(P.v), np.concatenate(P.n), np.concatenate(P.f), np.concatenate(P.p)
    for i in range(len(P.v)):                                       # 細件的遮蔽
        pass
    q = np.arange(len(v)); small = p[:, 0] >= 2; ns = small & (p[:, 0] != LINING); a = allF.ao(v[ns] + n[ns] * 0.001, n[ns]); p[ns, 1] = 0.35 + 0.65 * a
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name + '.bin'), 'wb') as h:
        np.array([len(v), f.size], np.uint32).tofile(h); v.astype(np.float32).tofile(h); n.astype(np.float32).tofile(h); p.astype(np.float32).tofile(h); f.astype(np.uint32).tofile(h)
    print(name, '頂點', len(v), '三角形', len(f)); return dict(crease=crease)

# ───────────── 一般手套（11.75 吋左右）─────────────
CREASE = dict(o=[-0.100, 0.0], ang=22.8)
def crease_xy(r, s=0.0, C=CREASE):
    a = np.radians(C['ang']); u = np.array([np.cos(a), -np.sin(a)]); w = np.array([np.sin(a), np.cos(a)]); return np.array(C['o']) + u * r + w * s
def offs(q, d):              # 平面曲線往右手邊（+z）平移 d
    t = np.gradient(q, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); return q + np.stack([-t[:, 1], t[:, 0]], 1) * np.asarray(d).reshape(-1, 1)

def build_glove(name='glove', web='closed', h=0.0014):
    G = Grid((-0.118, 0.232), (-0.056, 0.048), (-0.200, 0.122), h)
    ST = dict(index=[(0.026, -0.0335), (0.10, -0.0355), (0.183, -0.0365)], middle=[(0.030, 0.0030), (0.11, 0.0030), (0.194, 0.0030)],
              ring=[(0.026, 0.0390), (0.10, 0.0412), (0.184, 0.0425)], pinky=[(0.008, 0.0700), (0.08, 0.0780), (0.158, 0.0815)], thumb=[(-0.052, -0.052), (0.030, -0.110), (0.110, -0.150)])
    HW = dict(index=0.0186, middle=0.0186, ring=0.0184, pinky=0.0180, thumb=0.0205)
    fing = None
    for k in ('index', 'middle', 'ring', 'pinky'):
        w = HW[k]; s = stall(G, ST[k], [(0, w * 0.97), (0.5, w * 1.05), (0.85, w * 1.02), (1, w * 1.0)], [(0, 0.0165), (0.45, 0.0180), (0.8, 0.0160), (1, 0.0125)], [(0, -0.0300), (0.4, -0.0262), (0.8, -0.0190), (1, -0.0135)], 3.4)
        fing = s if fing is None else smin(fing, s, 0.0042)
    w = HW['thumb']; th = stall(G, ST['thumb'], [(0, w * 1.05), (0.5, w * 1.1), (1, w * 0.96)], [(0, 0.0185), (0.4, 0.0205), (0.8, 0.0175), (1, 0.0130)], [(0, -0.0290), (0.4, -0.0240), (0.8, -0.0170), (1, -0.0115)], 2.6)
    d2 = poly_sdf(G, closed([[-0.0945, 0.002], [-0.1035, 0.032], [-0.090, 0.064], [-0.045, 0.0815], [0.010, 0.0885], [0.050, 0.0900], [0.070, 0.060], [0.074, 0.020], [0.072, -0.030], [0.046, -0.062], [0.002, -0.0900], [-0.048, -0.0840], [-0.088, -0.0620], [-0.1035, -0.034]]))
    a = np.radians(CREASE['ang']); rr = (G.X + 0.10) * np.cos(a) - G.Z * np.sin(a); ss = (G.X + 0.10) * np.sin(a) + G.Z * np.cos(a)
    F_ = 0.0125 + 0.0135 * gauss(G, -0.066, 0.046, 0.036, 0.026) + 0.0125 * gauss(G, -0.062, -0.047, 0.036, 0.024) - 0.0070 * gauss(G, 0.048, -0.028, 0.040) - 0.0030 * np.exp(-(ss / 0.0065) ** 2) * (1 - np.clip((rr - 0.05) / 0.09, 0, 1)) + 0.0085 * gauss(G, -0.034, -0.024, 0.030, 0.024) + 0.0035 * gauss(G, 0.00, 0.074, 0.06, 0.016)
    F_ += 0.0016 * noise(G, 0.020, 1) + 0.0008 * noise(G, 0.009, 2)
    B_ = np.where(G.X < 0.0, -0.0335, -0.0335 + 0.004 * np.clip(G.X / 0.06, 0, 1))
    body = smin(slab(G, d2, F_, B_, 0.0115), fing, 0.0075); body = smin(body, th, 0.0100)
    # 用久了的皮：大片起伏、折線旁邊的摺痕
    body = body + G.ex(0.0011 * noise(G, 0.016, 3) + 0.0006 * noise(G, 0.0065, 4))
    for r0, s0, s1, dep in ((0.095, -0.05, 0.10, 0.0011), (0.118, -0.03, 0.11, 0.0014), (0.142, 0.03, 0.12, 0.0011), (0.215, 0.02, 0.17, 0.0010), (0.238, 0.03, 0.16, 0.0008)):
        g = np.exp(-((rr + 0.004 * np.sin(ss * 70 + r0 * 40) - r0) / 0.0021) ** 2) * np.clip((ss - s0) / 0.02, 0, 1) * np.clip((s1 - ss) / 0.02, 0, 1); body = body + G.ex(dep * g) * (G.Y > 0)
    hole = hand_hole(G); HANDLE['hole'] = Field(G, -hole); body = smax(body, -hole, 0.0030); F = Field(G, body)

    # ── 網子 ──
    edge = closed([[0.034, -0.068], [0.066, -0.050], [0.120, -0.0475], [0.166, -0.0480], [0.180, -0.0620], [0.176, -0.090], [0.160, -0.1130], [0.134, -0.1300], [0.108, -0.1360], [0.076, -0.1200], [0.048, -0.0960]])
    e2 = poly_sdf(G, edge); sag = -0.0015 - 0.0070 * np.clip(-e2 / 0.030, 0, 1); T_ = 0.0024 + 0.0016 * np.clip(1 + e2 / 0.0085, 0, 1) ** 0.5
    mid = np.exp(-(ss / 0.0085) ** 4); T_ = T_ + 0.0013 * mid
    if web == 'closed':
        for k in (-1, 1): T_ = T_ + 0.0010 * np.exp(-((ss - k * 0.022) / 0.0060) ** 4)
        web2 = e2
    else:                    # H 型網：兩條直帶、一條橫帶，中間看得穿
        win = np.full(G.X.shape, 1e9)
        for (r0, r1, s0, s1) in ((0.178, 0.206, -0.0115, 0.0105), (0.220, 0.252, -0.0150, 0.0125)):
            A = [crease_xy(r0, s0), crease_xy(r1, s0 * 1.15), crease_xy(r1, s1 * 1.15), crease_xy(r0, s1)]; win = np.minimum(win, poly_sdf(G, np.array(A)) - 0.003)
        for (r0, r1, k) in ((0.170, 0.196, 1), (0.206, 0.236, 1), (0.176, 0.202, -1), (0.212, 0.240, -1)):
            f = lambda r: 0.022 + (r - 0.17) * 0.10; g_ = lambda r: 0.0235 + (r - 0.17) * 0.34
            A = [crease_xy(r0, k * f(r0)), crease_xy(r1, k * f(r1)), crease_xy(r1, k * g_(r1)), crease_xy(r0, k * g_(r0))]; win = np.minimum(win, poly_sdf(G, np.array(A)) - 0.0022)
        web2 = smax(e2, -win, 0.002)
    W = Field(G, slab(G, web2, sag + T_, sag - T_, 0.0022))

    P = Parts(); both = Field(G, np.minimum(F.v, W.v)); T = Trim(both, P); TB = Trim(F, P)
    # ── 背面：每根手指兩道滾邊、車縫線；開口一圈滾邊 ──
    for k, pts in ST.items():
        _, q = curve(pts, 40); w = HW[k]; q0, q1 = (0.36, 0.985) if k != 'thumb' else (0.10, 0.985); q = q[int(q0 * 39):int(q1 * 39) + 1]
        for s in (-1, 1):
            p = offs(q, s * w * 0.60); T.welt(p, -1, 0.0017, 46)
            for e in (-0.0036, 0.0036): T.stitch(offs(q, s * w * 0.60 + e), -1, 0.0050, 0.0032)
    rim = [(-0.047, -0.0500), (-0.020, -0.0500), (0.005, -0.0420), (0.0185, 0.004), (0.005, 0.0510), (-0.020, 0.0580), (-0.047, 0.0585)]
    TB.welt(rim, -1, 0.0026, 90, sink=0.2); TB.stitch(offs(smooth([[a, 0, b] for a, b in rim], 90)[:, [0, 2]], -0.0065), -1)
    # ── 掌心面：掌根、拇指、小指外緣的車縫線 ──
    T.stitch([(-0.030, 0.0755), (-0.074, 0.0665), (-0.0930, 0.045), (-0.0930, 0.018), (-0.080, 0.006)], 1, 0.0055, 0.0040)
    T.stitch([(-0.080, -0.006), (-0.0925, -0.018), (-0.0915, -0.042), (-0.068, -0.0650), (-0.030, -0.0800)], 1, 0.0055, 0.0040)
    _, q = curve(ST['thumb'], 40); T.stitch(offs(q[4:38], -HW['thumb'] * 0.62), 1, 0.0055, 0.0040); T.stitch(offs(q[14:36], HW['thumb'] * 0.70), 1, 0.0055, 0.0040)
    _, q = curve(ST['pinky'], 40); T.stitch(offs(q[2:38], HW['pinky'] * 0.62), 1, 0.0055, 0.0040)
    _, q = curve(ST['index'], 40); T.stitch(offs(q[16:37], -HW['index'] * 0.66), 1, 0.0055, 0.0040)
    # ── 皮繩：指尖一排、網子兩側與中線、掌根、拇指與小指外側 ──
    tips = [(0.162, -0.036), (0.171, 0.003), (0.163, 0.0420), (0.140, 0.0805)]
    for (a0, b0) in zip(tips[:-1], tips[1:]):
        for sd in (1, -1): T.lace((a0[0], a0[1] + 0.0085), (b0[0], b0[1] - 0.0085), sd)
    for sd in (1, -1): T.lace((tips[0][0], tips[0][1] - 0.0120), (tips[0][0] + 0.001, tips[0][1] + 0.0010), sd); T.lace((tips[3][0], tips[3][1] - 0.0010), (tips[3][0] - 0.002, tips[3][1] + 0.0120), sd)
    n = 7
    for i in range(n):       # 網子跟食指、拇指串在一起
        u = i / (n - 1); x = 0.062 + u * 0.106
        c0, c1 = (-0.0475, -0.0600) if web == 'closed' else (-0.0440, -0.0620)
        for sd in (1, -1): T.lace((x, c0 + 0.0015 * u), (x + 0.004, c1), sd, w=0.0046 if web == 'closed' else 0.0050)
        t = 0.44 + 0.50 * u; _, q = curve(ST['thumb'], 101); c = q[int(t * 100)]; d = np.array([0.485, 0.874])
        for sd in (1, -1): T.lace(tuple(c + d * (0.0135 if web == 'closed' else 0.0110)), tuple(c + d * (0.0262 if web == 'closed' else 0.0290) + np.array([0.003, 0])), sd, w=0.0046 if web == 'closed' else 0.0050)
    if web == 'closed':
        # 投手手套的封閉網：左右兩片實心皮，中間一條縫條壓住，兩側雙車線，打者看不到裡面的握法
        cl = lambda k, r0=0.152, r1=0.262: [tuple(crease_xy(r, k)) for r in np.linspace(r0, r1, 14)]
        for sd in (1, -1):
            for k in (-1, 1):
                T.welt(cl(k * 0.0068), sd, 0.0013, 60, sink=0.45); T.stitch(cl(k * 0.0040), sd, 0.0046, 0.0031); T.stitch(cl(k * 0.0098), sd, 0.0046, 0.0031)
                T.stitch([tuple(crease_xy(r, k * (0.0205 + (r - 0.165) * 0.16))) for r in np.linspace(0.165, 0.248, 12)], sd, 0.0046, 0.0031)
            for r in (0.176, 0.207, 0.238): T.lace(tuple(crease_xy(r, -0.0062)), tuple(crease_xy(r + 0.002, 0.0062)), sd, w=0.0046, arch=0.0010)
    else:
        for r in (0.166, 0.213, 0.260):
            for k in (-1, 1):
                for sd in (1, -1): T.lace(tuple(crease_xy(r, k * 0.0125)), tuple(crease_xy(r, k * 0.0250)), sd)
    top = [(0.170, -0.056), (0.171, -0.074), (0.166, -0.092), (0.154, -0.109), (0.136, -0.122), (0.119, -0.129)]
    for a0, b0 in zip(top[:-1], top[1:]):
        m = np.array(b0) - np.array(a0); T.lace(tuple(np.array(a0) + m * 0.12), tuple(np.array(b0) - m * 0.12), 1); T.lace(tuple(np.array(a0) + m * 0.12), tuple(np.array(b0) - m * 0.12), -1)
    for z0 in (-0.050, -0.032, -0.014, 0.012, 0.030, 0.048): T.lace((-0.0885 + 0.006 * (abs(z0) > 0.045), z0 - 0.005), (-0.0885 + 0.006 * (abs(z0) > 0.045), z0 + 0.007), 1, w=0.0056)
    for x in (-0.036, -0.018, 0.000): T.lace((x, 0.0700), (x + 0.010, 0.0800), 1); T.lace((x - 0.004, -0.0660), (x + 0.002, -0.0790), 1)
    T.tail((0.140, 0.0860), (0.25, 1), 0.050, -1); T.tail((0.158, -0.0440), (0.9, -0.55), 0.040, -1); T.tail((0.120, -0.1330), (0.7, -0.9), 0.046, -1)
    strap(Trim(F, P), -0.064, 0.064)
    TS = Trim(F, P); TS.tail((-0.050, 0.0665), (0.4, 1), 0.038, -1)

    def wear(v, nn):         # 磨亮、變深的地方：口袋、折線、指尖
        r = (v[:, 0] + 0.10) * np.cos(a) - v[:, 2] * np.sin(a); s = (v[:, 0] + 0.10) * np.sin(a) + v[:, 2] * np.cos(a); f = np.clip(nn[:, 1] * 1.5, 0, 1)
        return np.clip(f * (0.85 * np.exp(-((r - 0.165) / 0.055) ** 2 - ((s - 0.012) / 0.045) ** 2) + 0.35 * np.exp(-(s / 0.010) ** 2) * (r < 0.17)), 0, 1)
    meta = finish(name, F, W, P, CREASE, wearf=wear)
    meta.update(bend=dict(lo=0.060, hi0=-0.004, hi1=0.055, r0=0.060, r1=0.170, open=78, shut=119, curl0=0.115, curl1=0.310, cf=[40, 58], cp=[0, 0.58], cw=[18, 46], ct=[30, 48], side=[24, 64], s1=0.055, sw=0.090,
                          sq=dict(shut=119, side=120, s1=0.035, sw=0.100, cf=28, cp=-0.6, cw=26, ct=36)),        # sq：空手套整個捏緊
                stalls={k: v for k, v in ST.items()}, pocket=[0.082, -0.0365])
    return meta

# ───────────── 捕手手套、一壘手套：手指那一側是一整片厚墊 ─────────────
MITT = dict(
    mitt=dict(fin=[[-0.098, 0.004], [-0.106, 0.036], [-0.088, 0.074], [-0.030, 0.1010], [0.040, 0.1110], [0.108, 0.1050], [0.158, 0.0820], [0.184, 0.0440], [0.186, 0.0020], [0.172, -0.0280], [0.126, -0.0400], [0.070, -0.0420], [-0.02, -0.03]],
              thb=[[0.060, -0.0580], [0.098, -0.0880], [0.128, -0.1160], [0.130, -0.1420], [0.100, -0.1560], [0.030, -0.1440], [-0.040, -0.1180], [-0.090, -0.0760], [-0.107, -0.0340], [-0.098, -0.0040], [-0.02, -0.01]],
              web=[[0.040, -0.058], [0.074, -0.035], [0.128, -0.0320], [0.166, -0.0300], [0.174, -0.0460], [0.166, -0.0760], [0.148, -0.1000], [0.126, -0.1180], [0.104, -0.1120], [0.074, -0.0860]],
              base=0.0125, rim=0.0265, rw=0.062, r=0.0175, groove=0, top=[(0.160, -0.0370), (0.160, -0.0550), (0.153, -0.0740), (0.140, -0.0920), (0.124, -0.1060)], webr=(0.150, 6), ew=0.0320, hw=0.046,
              bend=dict(lo=0.070, hi0=-0.004, hi1=0.050, r0=0.060, r1=0.170, open=64, shut=112, curl0=0.120, curl1=0.310, cf=[34, 44], cw=[14, 20], ct=[26, 36], side=[24, 36], s1=0.050, sw=0.095), pocket=[0.066, -0.026]),
    first=dict(fin=[[-0.098, 0.004], [-0.105, 0.034], [-0.088, 0.066], [-0.030, 0.0850], [0.050, 0.0940], [0.126, 0.0950], [0.178, 0.0800], [0.212, 0.0460], [0.220, 0.0100], [0.208, -0.0200], [0.160, -0.0310], [0.090, -0.0380], [-0.02, -0.03]],
               thb=[[0.054, -0.0640], [0.096, -0.0930], [0.142, -0.1250], [0.165, -0.1480], [0.155, -0.1720], [0.118, -0.1740], [0.046, -0.1460], [-0.024, -0.1130], [-0.084, -0.0740], [-0.106, -0.0340], [-0.098, -0.0040], [-0.02, -0.01]],
               web=[[0.036, -0.062], [0.074, -0.036], [0.130, -0.0290], [0.190, -0.0220], [0.204, -0.0420], [0.198, -0.0760], [0.180, -0.1070], [0.154, -0.1290], [0.122, -0.1180], [0.078, -0.0920]],
               base=0.0125, rim=0.0120, rw=0.040, r=0.0125, groove=0.0032, top=[(0.189, -0.0300), (0.191, -0.0500), (0.186, -0.0740), (0.174, -0.0960), (0.156, -0.1160)], webr=(0.155, 8), ew=0.0290, hw=0.044,
               bend=dict(lo=0.062, hi0=-0.004, hi1=0.052, r0=0.060, r1=0.170, open=68, shut=120, curl0=0.130, curl1=0.330, cf=[42, 54], cw=[14, 20], ct=[30, 42], side=[20, 32], s1=0.052, sw=0.090), pocket=[0.084, -0.0350]))
def build_mitt(name, h=0.0015):
    C = MITT[name]; G = Grid((-0.122, 0.236), (-0.056, 0.066), (-0.196, 0.128), h)
    ST = dict(index=[(0.026, -0.0290), (0.10, -0.0230), (0.170, -0.0140)], middle=[(0.030, 0.0060), (0.10, 0.0120), (0.172, 0.0180)], ring=[(0.026, 0.0360), (0.09, 0.0440), (0.160, 0.0500)], pinky=[(0.008, 0.0640), (0.07, 0.0740), (0.130, 0.0800)], thumb=[(-0.052, -0.052), (0.020, -0.104), (0.100, -0.138)])
    fin, thb = poly_sdf(G, closed(C['fin'])), poly_sdf(G, closed(C['thb'])); edge = closed(C['web']); e2 = poly_sdf(G, edge); d2 = smin(fin, thb, 0.010); env = smin(smin(d2, e2, 0.02), poly_sdf(G, np.array([[0.0, -0.06], [0.08, 0.0], [0.13, -0.05], [0.08, -0.10]])), 0.02)
    a = np.radians(CREASE['ang']); rr = (G.X + 0.10) * np.cos(a) - G.Z * np.sin(a); ss = (G.X + 0.10) * np.sin(a) + G.Z * np.cos(a)
    e = np.clip(-env, 0, None); k = np.clip(1 - (e - 0.012) / C['rw'], 0, 1); k = k * k * (3 - 2 * k); opn = 1 - np.exp(-(ss / 0.030) ** 2) * np.clip((rr - 0.08) / 0.05, 0, 1)      # 網子那一側沒有厚邊，球才進得去
    F_ = C['base'] + C['rim'] * k * opn - 0.004 * gauss(G, *C['pocket'], 0.040) - 0.0040 * np.exp(-(ss / 0.0085) ** 2) * (rr < 0.12) + 0.0050 * gauss(G, -0.034, -0.024, 0.030, 0.024) + 0.0016 * noise(G, 0.022, 11)
    if C['groove']:
        for f0, f1 in (('index', 'middle'), ('middle', 'ring'), ('ring', 'pinky')):
            q = (np.array(ST[f0]) + np.array(ST[f1])) / 2; q = np.r_[q, q[-1:] + (q[-1:] - q[-2:-1]) * 0.5]; d, t, _ = nearest(G, curve(q)[1]); F_ = F_ - C['groove'] * np.exp(-(d / 0.0040) ** 2) * np.clip((t - 0.25) / 0.2, 0, 1)
    B_ = np.where(G.X < 0.0, -0.0335, -0.0335 + 0.012 * np.clip(G.X / 0.18, 0, 1))
    body = slab(G, d2, F_, B_, C['r']) + G.ex(0.0011 * noise(G, 0.017, 13) + 0.0006 * noise(G, 0.0065, 14))
    for r0, s0, s1, dep in ((0.100, -0.06, 0.10, 0.0012), (0.150, 0.03, 0.12, 0.0010), (0.205, 0.03, 0.14, 0.0009)):
        body = body + G.ex(dep * np.exp(-((rr + 0.005 * np.sin(ss * 60 + r0 * 40) - r0) / 0.0023) ** 2) * np.clip((ss - s0) / 0.02, 0, 1) * np.clip((s1 - ss) / 0.02, 0, 1)) * (G.Y > 0)
    hole = hand_hole(G); HANDLE['hole'] = Field(G, -hole); body = smax(body, -hole, 0.0030); F = Field(G, body)
    T_ = 0.0026 + 0.0016 * np.clip(1 + e2 / 0.0085, 0, 1) ** 0.5 + 0.0014 * np.exp(-(ss / 0.0085) ** 4); sag = -0.0015 - 0.0060 * np.clip(-e2 / 0.030, 0, 1)
    for j in (-1, 1): T_ = T_ + 0.0010 * np.exp(-((ss - j * 0.022) / 0.0060) ** 4)
    W = Field(G, slab(G, e2, sag + T_, sag - T_, 0.0022)); P = Parts(); both = Field(G, np.minimum(F.v, W.v)); T = Trim(both, P); TB = Trim(F, P)
    # 外緣：滾邊一圈、皮繩一段一段把前後兩片串起來
    out = np.concatenate([np.array(C['fin'])[1:10], ]); rimF = smooth([[x, 0, z] for x, z in C['fin'][0:10]], 150)[:, [0, 2]]; rimT = smooth([[x, 0, z] for x, z in C['thb'][2:10]], 130)[:, [0, 2]]
    for q in (rimF, rimT):
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; t = np.gradient(q, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); nrm = np.stack([-t[:, 1], t[:, 0]], 1); nrm *= np.sign(((np.array([0.03, -0.01]) - q) * nrm).sum(1).mean())
        T.P.sweep(np.stack([q[:, 0] - nrm[:, 0] * 0.0004, np.full(len(q), -0.010), q[:, 1] - nrm[:, 1] * 0.0004], 1), [0, 1, 0], 0.0050, 0.0058, WELT, seg=8, taper=2)
        for u in np.arange(0.012, d[-1] - 0.010, 0.0205):
            i = int(np.searchsorted(d, u)); j = min(len(q) - 1, int(np.searchsorted(d, u + 0.0075))); T.lace(tuple(q[i] + nrm[i] * 0.0085), tuple(q[j] + nrm[j] * 0.0195), 1, w=0.0056); T.lace(tuple(q[i] + nrm[i] * 0.0070), tuple(q[j] + nrm[j] * 0.0170), -1, w=0.0056)
        T.stitch(q + nrm * 0.0270, 1, 0.0056, 0.0040)
    for f in ('index', 'middle', 'ring', 'pinky', 'thumb'):
        _, q = curve(ST[f], 40); q = q[8 if f != 'thumb' else 5:39]
        for j in (-1, 1): T.welt(offs(q, j * 0.0115), -1, 0.0017, 46); T.stitch(offs(q, j * 0.0115 - 0.0036), -1, 0.0050, 0.0032)
    rim = [(-0.047, -0.0500), (-0.020, -0.0500), (0.005, -0.0420), (0.0185, 0.004), (0.005, 0.0510), (-0.020, 0.0580), (-0.047, 0.0585)]
    TB.welt(rim, -1, 0.0026, 90, sink=0.2); TB.stitch(offs(smooth([[x, 0, z] for x, z in rim], 90)[:, [0, 2]], -0.0065), -1)
    r0, m = C['webr']
    for i in range(m):
        r = r0 + i * 0.0130; hw = 0.0125 + 0.003 * i / m
        for sd in (1, -1):
            T.lace(tuple(crease_xy(r, -hw)), tuple(crease_xy(r + 0.003, hw)), sd, w=0.0052, arch=0.0016)
            g = C['ew'] + 0.0025 * i; T.lace(tuple(crease_xy(r, g - 0.006)), tuple(crease_xy(r + 0.002, g + 0.010)), sd); T.lace(tuple(crease_xy(r, -g + 0.006)), tuple(crease_xy(r + 0.002, -g - 0.010)), sd)
    for a0, b0 in zip(C['top'][:-1], C['top'][1:]):
        q = np.array(b0) - np.array(a0); T.lace(tuple(np.array(a0) + q * 0.12), tuple(np.array(b0) - q * 0.12), 1); T.lace(tuple(np.array(a0) + q * 0.12), tuple(np.array(b0) - q * 0.12), -1)
    k = C['fin'][8]; T.tail((k[0] - 0.016, k[1]), (0.9, -0.4), 0.044, -1); k = C['thb'][3]; T.tail((k[0] - 0.014, k[1] + 0.010), (0.8, -0.8), 0.048, -1); strap(Trim(F, P), -0.066, 0.068); Trim(F, P).tail((-0.050, 0.0705), (0.4, 1), 0.040, -1)
    def wear(v, nn):
        r = (v[:, 0] + 0.10) * np.cos(a) - v[:, 2] * np.sin(a); s = (v[:, 0] + 0.10) * np.sin(a) + v[:, 2] * np.cos(a); f = np.clip(nn[:, 1] * 1.5, 0, 1); pr = (C['pocket'][0] + 0.10) * np.cos(a) - C['pocket'][1] * np.sin(a)
        return np.clip(f * (0.95 * np.exp(-((r - pr) / 0.052) ** 2 - ((s - 0.012) / 0.046) ** 2) + 0.30 * np.exp(-(s / 0.010) ** 2) * (r < 0.17)), 0, 1)
    meta = finish(name, F, W, P, CREASE, G=G, wearf=wear); meta.update(bend=C['bend'], stalls=ST, pocket=C['pocket']); return meta

if __name__ == '__main__':
    which = sys.argv[1:] or ['glove', 'field', 'first', 'mitt']; pj = os.path.join(OUT, 'glove.json'); M = json.load(open(pj)) if os.path.exists(pj) else {}
    B = dict(glove=lambda: build_glove('glove', 'closed'), field=lambda: build_glove('field', 'H'), first=lambda: build_mitt('first'), mitt=lambda: build_mitt('mitt'))
    for k in which:
        if k in B: M[k] = B[k]()
    json.dump(M, open(pj, 'w'), ensure_ascii=False)
