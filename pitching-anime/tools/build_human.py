#!/usr/bin/env python3
# 寫實人物：由 MakeHuman 的基礎人體（CC0）做出運動員體型的身體、臉、頭髮、球衣、短褲、襪子、球鞋、球帽，
# 連同骨架與蒙皮權重輸出成引擎讀的 assets/human/human.json + human.bin + 貼圖。
#
# 來源（都放在 MH_SRC 底下，見 assets/human/LICENSE.md）：
#   mpfb2/            https://github.com/makehumancommunity/mpfb2          基礎網格、體型變形、骨架與權重
#   dl/               https://github.com/makehuman-js/makehuman-data       皮膚貼圖、眼睛、眉毛、睫毛、頭髮、T 恤、球鞋
# 用法：python3 tools/build_human.py
import gzip, json, os, struct, sys
import numpy as np
from PIL import Image, ImageFilter

SRC = os.environ.get('MH_SRC', os.path.expanduser('~/mh-src'))    # 內含 mpfb2/ 與 dl/ 兩個資料夾
MP = SRC + '/mpfb2/src/mpfb/data'
DL = SRC + '/dl'
OUT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'human'))
os.makedirs(OUT, exist_ok=True)

# ── 體型：年輕男性、運動員的肌肉量、標準體重、理想比例 ──
MUSCLE, WEIGHT, HEIGHT, PROP = 0.86, 0.47, 0.62, 0.92
DETAIL = {           # 局部再加強的肌肉線條
    'arms/{s}-upperarm-muscle-incr': 0.45, 'arms/{s}-lowerarm-muscle-incr': 0.55, 'arms/{s}-upperarm-shoulder-muscle-incr': 0.35,
    'legs/{s}-upperleg-muscle-incr': 0.40, 'legs/{s}-lowerleg-muscle-incr': 0.50,
}
LEG_LEN = 0.9724     # 髖關節離地高度（公尺）：跟原本的骨架一樣，所有動作資料才能直接沿用

def sm(a, b, x):
    s = np.clip((np.asarray(x, dtype=float) - a) / (b - a), 0, 1)
    return s * s * (3 - 2 * s)

# ───────── 讀檔 ─────────
def load_obj(path):
    V, VT, F, G, g = [], [], [], [], None
    for line in open(path):
        if line.startswith('v '): V.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('vt '): VT.append([float(x) for x in line.split()[1:3]])
        elif line.startswith('g '): g = line.split()[1]
        elif line.startswith('f '):
            F.append([tuple(int(a) - 1 for a in tok.split('/')[:2]) for tok in line.split()[1:]]); G.append(g)
    return np.array(V), np.array(VT), F, G

def load_target(name):
    idx, d = [], []
    with gzip.open(f'{MP}/targets/{name}.target.gz', 'rt') as f:
        for line in f:
            a = line.split()
            if len(a) < 4 or a[0].startswith('#'): continue
            idx.append(int(a[0])); d.append([float(a[1]), float(a[2]), float(a[3])])
    return np.array(idx, dtype=int), np.array(d).reshape(-1, 3)

def split3(x):
    mx, mn = max(0.0, 2 * x - 1), max(0.0, 1 - 2 * x)
    return mn, 1 - mx - mn, mx

def load_proxy(rel):
    d = json.load(open(f'{DL}/proxies/{rel}'))
    P = np.array(d['vertices']).reshape(-1, 3); uv = np.array(d['uvs'][0]).reshape(-1, 2)
    faces, f, i = [], d['faces'], 0
    while i < len(f):
        t = f[i]; i += 1; n = 4 if t & 1 else 3
        vs = f[i:i + n]; i += n
        if t & 2: i += 1
        if t & 4: i += 1
        us = None
        if t & 8: us = f[i:i + n]; i += n
        if t & 16: i += 1
        if t & 32: i += n
        if t & 64: i += 1
        if t & 128: i += n
        faces.append((vs, us))
    dv = np.array(d['metadata'].get('deleteVerts', []), dtype=bool)
    return dict(P=P, uv=uv, faces=faces, ref=np.array(d['ref_vIdxs']), bw=np.array(d['weights']), off=np.array(d['offsets']), delv=dv)

# ───────── 基礎人體 + 體型 ─────────
V0, VT, F, G = load_obj(f'{MP}/3dobjs/base.obj')
V = V0.copy()
groups = {}
for f, g in zip(F, G):
    groups.setdefault(g, set()).update(v for v, _ in f)
def apply(name, w):
    if w <= 0: return
    idx, d = load_target(name)
    if len(idx): V[idx] += w * d
apply('macrodetails/asian-male-young', 1.0)
mus = dict(zip(['minmuscle', 'averagemuscle', 'maxmuscle'], split3(MUSCLE)))
wei = dict(zip(['minweight', 'averageweight', 'maxweight'], split3(WEIGHT)))
hmn, _, hmx = split3(HEIGHT); pun, _, pid = split3(PROP)
for m, mw in mus.items():
    for w, ww in wei.items():
        k = mw * ww
        if k <= 0: continue
        apply(f'macrodetails/universal-male-young-{m}-{w}', k)
        apply(f'macrodetails/height/male-young-{m}-{w}-maxheight', k * hmx)
        apply(f'macrodetails/height/male-young-{m}-{w}-minheight', k * hmn)
        apply(f'macrodetails/proportions/male-young-{m}-{w}-idealproportions', k * pid)
        apply(f'macrodetails/proportions/male-young-{m}-{w}-uncommonproportions', k * pun)
for name, w in DETAIL.items():
    for s in ('l', 'r'): apply(name.format(s=s), w)
# 臉：嘴唇薄一點、嘴巴窄一點、臉頰收、顴骨與下巴線條清楚、眼睛張開一點（運動員的臉，不是娃娃臉）
FACE = {'mouth/mouth-scale-horiz-decr': 0.45, 'mouth/mouth-upperlip-volume-decr': 0.75, 'mouth/mouth-lowerlip-volume-decr': 0.75, 'mouth/mouth-upperlip-height-decr': 0.50, 'mouth/mouth-lowerlip-height-decr': 0.55,
        'cheek/{s}-cheek-volume-decr': 0.45, 'cheek/{s}-cheek-bones-incr': 0.30, 'head/head-fat-decr': 0.35, 'chin/chin-prominent-incr': 0.20, 'chin/chin-bones-incr': 0.25, 'eyes/{s}-eye-height2-incr': 0.35, 'eyes/{s}-eye-scale-incr': 0.20}
for _n, _w in FACE.items():
    for _s in (('l', 'r') if '{s}' in _n else ('',)): apply(_n.format(s=_s), _w)
for _n, _w in (('neck/neck-scale-horiz-incr', 0.45), ('neck/neck-scale-depth-incr', 0.30)):
    if os.path.exists(f'{MP}/targets/{_n}.target.gz'): apply(_n, _w)
# 頭身比：原本接近八頭身、頭偏小，放大一點點（以頸根為中心，往上漸漸放大）
HEAD_K = 1.075
_rg = {b.replace('mixamorig:', ''): v for b, v in json.load(open(f'{MP}/rigs/standard/rig.mixamo.json'))['bones'].items()}
_hj = V[sorted(groups[_rg['Head']['head']['cube_name']])].mean(0) if _rg['Head']['head']['strategy'] == 'CUBE' else V[_rg['Head']['head']['vertex_indices']].mean(0)
_k = sm(-0.45, 0.25, (V[:, 1] - _hj[1]) + 0.25 * (V[:, 2] - _hj[2])) * (np.abs(V[:, 0]) < 1.3)
V += (HEAD_K - 1) * (V - _hj) * _k[:, None]
V[:, 1] -= 0.17 * _k                                    # 脖子短一點，運動員的脖子看起來比較粗
# 下巴與脖子的交界：放大、下移之後擠在一起的皮膚抹平
_E = np.array(sorted({(min(a, b), max(a, b)) for _f in F for a, b in zip([q[0] for q in _f], [q[0] for q in _f[1:] + _f[:1]])})); _w = np.clip(2.2 * _k * (1 - _k) * 2, 0, 1) * 0.6
for _ in range(10):
    _s = np.zeros_like(V); _c = np.zeros(len(V))
    for a, b in ((0, 1), (1, 0)): np.add.at(_s, _E[:, a], V[_E[:, b]]); np.add.at(_c, _E[:, a], 1)
    V += (_s / np.maximum(_c, 1)[:, None] - V) * (_w * (_c > 0))[:, None]

# ───────── 骨架（Mixamo 命名） ─────────
rig = json.load(open(f'{MP}/rigs/standard/rig.mixamo.json'))['bones']
def jpos(spec, VV):
    if spec['strategy'] == 'CUBE': return VV[sorted(groups[spec['cube_name']])].mean(0)
    return VV[spec['vertex_indices']].mean(0)
nm = lambda n: n.replace('mixamorig:', '')
J = {nm(n): jpos(b['head'], V) for n, b in rig.items()}
JT = {nm(n): jpos(b['tail'], V) for n, b in rig.items()}
PARENT = {nm(n): (nm(b['parent']) if b['parent'] else None) for n, b in rig.items()}

W = [dict() for _ in range(len(V))]
for bn, lst in json.load(open(f'{MP}/rigs/standard/weights.mixamo.json'))['weights'].items():
    for v, w in lst:
        if w > 0: W[v][nm(bn)] = W[v].get(nm(bn), 0) + w

# 扭轉骨：上臂、前臂、大腿的扭轉沿著整段分散，關節才不會像擰毛巾
EXTRA = {}       # 新骨頭 → (父骨頭, 位置跟哪根骨頭一樣)
def chain_split(src, a, b, chain, lo, hi):
    ax = b - a; L2 = float(ax @ ax)
    for v in range(len(V)):
        w = W[v].pop(src, None)
        if not w: continue
        t = float(sm(lo, hi, np.clip((V[v] - a) @ ax / L2, 0, 1))) * (len(chain) - 1)
        i = min(int(t), len(chain) - 2); u = t - i
        for n, ww in ((chain[i], w * (1 - u)), (chain[i + 1], w * u)):
            if ww > 1e-5: W[v][n] = W[v].get(n, 0) + ww
for S in ('Left', 'Right'):
    EXTRA[S + 'ArmSwing'] = (S + 'Shoulder', S + 'Arm')
    for k in (1, 2, 3): EXTRA[f'{S}ArmTw{k}'] = (S + 'Shoulder', S + 'Arm')
    EXTRA[S + 'ForeArmTw1'] = (S + 'ForeArm', S + 'ForeArm'); EXTRA[S + 'ForeArmRoll'] = (S + 'ForeArm', S + 'ForeArm')
    EXTRA[S + 'UpLegSwing'] = ('Hips', S + 'UpLeg'); EXTRA[S + 'UpLegTw1'] = ('Hips', S + 'UpLeg')
    chain_split(S + 'Arm', J[S + 'Arm'], J[S + 'ForeArm'], [S + 'ArmSwing', S + 'ArmTw1', S + 'ArmTw2', S + 'ArmTw3', S + 'Arm'], 0.0, 0.92)
    chain_split(S + 'ForeArm', J[S + 'ForeArm'], J[S + 'Hand'], [S + 'ForeArm', S + 'ForeArmTw1', S + 'ForeArmRoll'], 0.10, 0.95)
    chain_split(S + 'UpLeg', J[S + 'UpLeg'], J[S + 'Leg'], [S + 'UpLegSwing', S + 'UpLegTw1', S + 'UpLeg'], 0.04, 0.80)
for n, (par, like) in EXTRA.items():
    J[n] = J[like].copy(); PARENT[n] = par
BONES = [n for n in J]                       # 順序：父在前
def depth(n): return 0 if PARENT[n] is None else 1 + depth(PARENT[n])
BONES.sort(key=depth)
BI = {n: i for i, n in enumerate(BONES)}


from scipy.spatial import cKDTree

# 每個頂點最多四根骨頭
def top4(wd):
    it = sorted(wd.items(), key=lambda kv: -kv[1])[:4]; tot = sum(w for _, w in it) or 1.0
    idx = [BI[n] for n, _ in it] + [0] * (4 - len(it)); ww = [w / tot for _, w in it] + [0.0] * (4 - len(it))
    return idx, ww
REGION = {}
for n in BONES:
    side = 'R' if n.startswith('Right') else 'L' if n.startswith('Left') else ''
    if any(k in n for k in ('UpLeg', 'Leg', 'Foot', 'Toe')): REGION[n] = 0 if side == 'R' else 1
    elif any(k in n for k in ('Arm', 'Hand')): REGION[n] = 4 if side == 'R' else 5
    elif n == 'Hips': REGION[n] = 2
    else: REGION[n] = 3
def region6(wd):
    r = [0.0] * 6; tot = sum(wd.values()) or 1.0
    for n, w in wd.items(): r[REGION[n]] += w / tot
    return r

# 頂點法線（面積加權）
def vertex_normals(P, tris):
    N = np.zeros_like(P); T = np.asarray(tris)
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for k in range(3): np.add.at(N, T[:, k], fn)
    L = np.linalg.norm(N, axis=1, keepdims=True); L[L < 1e-12] = 1
    return N / L

body_faces = [f for f, g in zip(F, G) if g == 'body']
body_tris_v = []
for f in body_faces:
    for k in range(1, len(f) - 1): body_tris_v.append([f[0][0], f[k][0], f[k + 1][0]])
NV = vertex_normals(V, body_tris_v)          # 整個身體（還沒挖掉衣服底下的部分）

MESHES = []       # {name, P, N, UV, SI, SW, RG, idx}
def add_mesh(name, P, N, UV, WD, tris, extra=None):
    si, sw, rg = [], [], []
    for wd in WD:
        i, w = top4(wd); si.append(i); sw.append(w); rg.append(region6(wd))
    MESHES.append(dict(name=name, P=np.asarray(P, float), N=np.asarray(N, float), UV=np.asarray(UV, float), SI=np.array(si), SW=np.array(sw), RG=np.array(rg), idx=np.asarray(tris, dtype=np.uint32),
                       ED=np.full((len(P), 3), 9.0), **(extra or {})))

LAST = {}
def faces_to_mesh(faces, P, NN, WD, uv_src):
    """faces：[[(v, t), ...]]；回傳依 (v, t) 拆開後的頂點與三角形"""
    key, vp, vn, vuv, vw, tris = {}, [], [], [], [], []
    def vid(v, t):
        k = (v, t)
        if k not in key:
            key[k] = len(vp); vp.append(P[v]); vn.append(NN[v]); vuv.append(uv_src[t] if t >= 0 else (0, 0)); vw.append(WD[v])
        return key[k]
    for f in faces:
        ids = [vid(v, t) for v, t in f]
        for k in range(1, len(ids) - 1): tris.append([ids[0], ids[k], ids[k + 1]])
    LAST['src'] = np.array([k[0] for k in key], dtype=int)      # 每個輸出頂點來自哪個原始頂點
    return vp, vn, vuv, vw, tris

# ───────── 衣服（把 MakeHuman 的衣服貼合到這個體型上） ─────────
def fit(p):
    r = p['ref']
    base = (p['bw'][:, :, None] * V[r]).sum(1)
    used = np.unique(r)
    sc = (V[used].max(0) - V[used].min(0)) / np.maximum(V0[used].max(0) - V0[used].min(0), 1e-6)
    P = base + p['off'] * sc
    WD = []
    for (a, b, c), (wa, wb, wc) in zip(r, p['bw']):
        d = {}
        for v, w in ((a, wa), (b, wb), (c, wc)):
            w = max(w, 0.0)
            for n, x in W[v].items(): d[n] = d.get(n, 0) + w * x
        WD.append(d)
    return P, WD
def components(nv, faces):
    par = list(range(nv))
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for vs, _ in faces:
        for k in range(1, len(vs)): par[find(vs[k])] = find(vs[0])
    return np.array([find(i) for i in range(nv)])
def boundary_verts(faces):
    cnt = {}
    for vs, _ in faces:
        for k in range(len(vs)):
            e = tuple(sorted((vs[k], vs[(k + 1) % len(vs)]))); cnt[e] = cnt.get(e, 0) + 1
    out = set()
    for (a, b), c in cnt.items():
        if c == 1: out.update((a, b))
    return sorted(out)

# 裁切：只留 keep(P) > 0 的那一側；跨過邊界的三角形切齊，邊緣才是乾淨的
def clip_mesh(P, UV, WD, faces, fn):
    P = [np.array(x) for x in P]; UV = [np.array(x) for x in UV]; WD = list(WD)
    val = [fn(x) for x in P]; cache = {}; out = []
    def cut(a, ua, b, ub):
        k = (a, ua, b, ub) if a < b else (b, ub, a, ua)
        if k in cache: return cache[k]
        t = val[a] / (val[a] - val[b]); P.append(P[a] + t * (P[b] - P[a])); val.append(0.0)
        UV.append(UV[ua] + t * (UV[ub] - UV[ua]))
        d = {n: w * (1 - t) for n, w in WD[a].items()}
        for n, w in WD[b].items(): d[n] = d.get(n, 0) + w * t
        WD.append(d); cache[k] = (len(P) - 1, len(UV) - 1)
        return cache[k]
    for vs, us in faces:
        poly = list(zip(vs, us)); res = []
        for i in range(len(poly)):
            (a, ua), (b, ub) = poly[i], poly[(i + 1) % len(poly)]
            if val[a] >= 0: res.append((a, ua))
            if (val[a] >= 0) != (val[b] >= 0): res.append(cut(a, ua, b, ub))
        if len(res) >= 3: out.append(([r[0] for r in res], [r[1] for r in res]))
    return np.array(P), np.array(UV), WD, out

def proxy_mesh(name, P, UV, WD, faces, flip=False, extra=None):
    tv = []
    for vs, _ in faces:
        for k in range(1, len(vs) - 1): tv.append([vs[0], vs[k], vs[k + 1]])
    NN = vertex_normals(np.asarray(P), tv)
    fl = [[(v, u) for v, u in zip(vs, us)] for vs, us in faces]
    vp, vn, vuv, vw, tris = faces_to_mesh(fl, P, NN, WD, UV)
    add_mesh(name, vp, vn, vuv, vw, tris, extra)

suit = load_proxy('clothes/male_casualsuit06/male_casualsuit06.json')
SP, SWD = fit(suit)
comp = components(len(SP), suit['faces'])
cy = {c: SP[comp == c, 1].mean() for c in np.unique(comp)}
waist = J['Spine'][1]
shirt_faces = [f for f in suit['faces'] if cy[comp[f[0][0]]] > waist - 1.0]
pants_faces = [f for f in suit['faces'] if cy[comp[f[0][0]]] <= waist - 1.0]
print('suit components', {int(c): (int((comp == c).sum()), round(float(y), 2)) for c, y in cy.items()})

# 細分一次（Catmull–Clark）：布料的表面才圓滑，不會看到一塊一塊的三角形
def subdivide(P, UV, WD, faces):
    P = np.asarray(P, float); UV = np.asarray(UV, float); NP = [None] * len(P); newP = list(P); newUV = list(UV); newWD = list(WD)
    mixw = lambda ws: (lambda d: d)({n: sum(w.get(n, 0) for w in ws) / len(ws) for n in set().union(*ws)})
    fc = [P[vs].mean(0) for vs, _ in faces]; ef = {}; vf = {}; ve = {}
    for i, (vs, _) in enumerate(faces):
        for k in range(len(vs)):
            a, b = vs[k], vs[(k + 1) % len(vs)]; e = (min(a, b), max(a, b)); ef.setdefault(e, []).append(i); vf.setdefault(a, []).append(i)
            ve.setdefault(a, set()).add(e); ve.setdefault(b, set()).add(e)
    epi, euv, out = {}, {}, []
    for e, fs in ef.items():
        m = (P[e[0]] + P[e[1]]) / 2
        epi[e] = len(newP); newP.append((P[e[0]] + P[e[1]] + fc[fs[0]] + fc[fs[1]]) / 4 if len(fs) == 2 else m); newWD.append(mixw([WD[e[0]], WD[e[1]]]))
    for v, es in ve.items():
        bd = [e for e in es if len(ef[e]) == 1]
        if bd: newP[v] = 0.75 * P[v] + 0.25 * np.mean([P[e[0]] + P[e[1]] - P[v] for e in bd], 0) if len(bd) == 2 else P[v]
        else:
            n = len(es); Fm = np.mean([fc[i] for i in vf[v]], 0); Rm = np.mean([(P[e[0]] + P[e[1]]) / 2 for e in es], 0)
            newP[v] = (Fm + 2 * Rm + (n - 3) * P[v]) / n
    for i, (vs, us) in enumerate(faces):
        ci = len(newP); newP.append(fc[i]); newWD.append(mixw([WD[v] for v in vs])); cu = len(newUV); newUV.append(UV[us].mean(0)); n = len(vs); eu = []
        for k in range(n):
            a, b = us[k], us[(k + 1) % n]; e = (min(a, b), max(a, b))
            if e not in euv: euv[e] = len(newUV); newUV.append((UV[a] + UV[b]) / 2)
            eu.append(euv[e])
        ei = [epi[(min(vs[k], vs[(k + 1) % n]), max(vs[k], vs[(k + 1) % n]))] for k in range(n)]
        for k in range(n): out.append(([vs[k], ei[k], ci, ei[k - 1]], [us[k], eu[k], cu, eu[k - 1]]))
    return np.array(newP), np.array(newUV), newWD, out
def loosen(P, faces, amount):
    tv = [[vs[0], vs[k], vs[k + 1]] for vs, _ in faces for k in range(1, len(vs) - 1)]
    n = vertex_normals(np.asarray(P), tv); used = np.unique(np.array(tv)); Q = np.array(P, float); Q[used] += (np.broadcast_to(np.asarray(amount, float).reshape(-1, 1), (len(Q), 1)) * n)[used]
    return Q
SUV = suit['uv']
knee_y = (J['LeftLeg'][1] + J['RightLeg'][1]) / 2; hip_y = (J['LeftUpLeg'][1] + J['RightUpLeg'][1]) / 2; ank_y = (J['LeftFoot'][1] + J['RightFoot'][1]) / 2
used_s = np.unique(np.array([v for vs, _ in shirt_faces for v in vs])); used_p = np.unique(np.array([v for vs, _ in pants_faces for v in vs]))
BELT_Y = SP[used_p, 1].max() - 0.05                    # 褲腰（皮帶）的高度

# ── 棒球褲：長度到小腿中段，褲腳束起來蓋住長襪（膝蓋附近最寬鬆、褲腳貼著小腿）──
HEM_Y = knee_y - 0.40 * (knee_y - ank_y)
PP, PUV, PWD, short_faces = clip_mesh(SP, SUV, SWD, pants_faces, lambda x: x[1] - HEM_Y)
PP, PUV, PWD, short_faces = subdivide(PP, PUV, PWD, short_faces)
y = PP[:, 1]; calf = sm(HEM_Y, HEM_Y + 0.55, y)
ease = 0.05 + 0.045 * sm(knee_y + 2.6, knee_y + 0.4, y) * calf + 0.055 * np.exp(-((y - (HEM_Y + 0.75)) / 0.55) ** 2)
PP = loosen(PP, short_faces, ease)
for S in ('Left', 'Right'):                            # 褲腳：往小腿收攏
    side = PP[:, 0] > 0 if S == 'Left' else PP[:, 0] <= 0
    a, b = J[S + 'Leg'], J[S + 'Foot']; t = np.clip((y - a[1]) / (b[1] - a[1]), 0, 1); cx = a[None] + (b - a)[None] * t[:, None]
    k = (1 - sm(HEM_Y - 0.05, HEM_Y + 0.40, y)) * side
    body_leg = np.array([v for v in sorted(groups['body']) if (V[v, 0] > 0) == (S == 'Left') and HEM_Y - 0.4 < V[v, 1] < HEM_Y + 0.8])
    d, i = cKDTree(V[body_leg]).query(PP); target = V[body_leg][i] + NV[body_leg][i] * 0.055
    PP = PP * (1 - k[:, None]) + (target * np.array([1, 0, 1]) + PP * np.array([0, 1, 0])) * k[:, None]

# ── 球衣：袖子加長到手肘上緣（從原本的袖口沿著手臂往下接），下襬塞進褲子裡 ──
SF = [(list(vs), list(us)) for vs, us in shirt_faces]
def boundary_chain(faces):
    nxt = {}
    cnt = {}
    for vs, us in faces:
        for k in range(len(vs)):
            a, b = vs[k], vs[(k + 1) % len(vs)]; cnt[(min(a, b), max(a, b))] = cnt.get((min(a, b), max(a, b)), 0) + 1
    for vs, us in faces:
        for k in range(len(vs)):
            a, b = vs[k], vs[(k + 1) % len(vs)]
            if cnt[(min(a, b), max(a, b))] == 1: nxt[a] = (b, us[k], us[(k + 1) % len(vs)])
    out, seen = [], set()
    for a in nxt:
        if a in seen: continue
        c, x = [], a
        while x in nxt and x not in seen: seen.add(x); c.append((x, nxt[x][1])); x = nxt[x][0]
        out.append(c)
    return out
SPl, SUVl, SWDl = [np.array(p) for p in SP], [np.array(p) for p in SUV], list(SWD)
btree = cKDTree(V[sorted(groups['body'])]); bidx = np.array(sorted(groups['body']))
for c in boundary_chain(shirt_faces):
    P0c = np.array([SPl[v] for v, _ in c]); cen0 = P0c.mean(0)
    if abs(cen0[0]) < 0.8 * J['LeftArm'][0]: continue
    S = 'Left' if cen0[0] > 0 else 'Right'; a, b = J[S + 'Arm'], J[S + 'ForeArm']; ax = (b - a) / np.linalg.norm(b - a); La = np.linalg.norm(b - a)
    t0 = (P0c - a) @ ax; tgt = 0.86 * La; prev = [(v, u) for v, u in c]; rad = P0c - (a + np.outer(t0, ax)); N_ = 5
    print('sleeve', S, 'cuff at', round(float(t0.mean() / La), 2), 'of upper arm')
    for r in range(1, N_ + 1):
        s_ = r / N_; cur = []
        for k, (v, u) in enumerate(c):
            tt = t0[k] + (tgt - t0[k]) * s_; cenp = a + ax * tt; rr = rad[k] * (1.0 - 0.10 * s_); p = cenp + rr
            # 袖子是垂著的寬管子：離手臂表面至少 0.16，下緣多垂一點
            dd, ii = btree.query(p); n_ = NV[bidx[ii]]; out_ = float((p - V[bidx[ii]]) @ n_)
            u_ = rr / max(np.linalg.norm(rr), 1e-6); p = p + u_ * max(0.0, 0.13 + 0.04 * s_ - out_) + np.array([0, -0.05 * s_ * max(0, -u_[1]), 0])
            wv = {}
            dq, iq = btree.query(cenp + u_ * 0.5, k=3)
            for q_ in bidx[iq]:
                for n__, w__ in W[q_].items(): wv[n__] = wv.get(n__, 0) + w__ / 3
            wv = {n__: w__ for n__, w__ in wv.items() if 'ForeArm' not in n__} or {S + 'Arm': 1.0}
            SPl.append(p); SWDl.append(wv); SUVl.append(SUVl[u] + np.array([0.0, 0.0])); cur.append((len(SPl) - 1, len(SUVl) - 1))
        m = len(c)
        for k in range(m):
            k2 = (k + 1) % m; SF.append(([prev[k2][0], prev[k][0], cur[k][0], cur[k2][0]], [prev[k2][1], prev[k][1], cur[k][1], cur[k2][1]]))
        prev = cur
SP, SUV, SWD, shirt_faces = subdivide(np.array(SPl), np.array(SUVl), SWDl, SF)
y = SP[:, 1]
# 腰上面鼓出來一點（塞進褲子的球衣會有的樣子），皮帶以下收進褲子裡
# 真的球衣是寬鬆的：胸口撐開、從胸往下垂到腰，在皮帶上面堆出一圈
torso_ = 1 - sm(1.55, 2.05, np.abs(SP[:, 0]))
ease = 0.06 + torso_ * (0.055 + 0.085 * np.exp(-((y - (BELT_Y + 0.6)) / 0.6) ** 2)) + (1 - torso_) * 0.05
SP = loosen(SP, shirt_faces, ease * sm(0.0, 0.5, 14.95 - y))
def smooth(P, faces, mask, it=6, lam=0.5):              # 局部磨平（邊界不動）
    P = np.array(P, float); nb = {}
    for vs, _ in faces:
        for k in range(len(vs)): a, b = vs[k], vs[(k + 1) % len(vs)]; nb.setdefault(a, set()).add(b); nb.setdefault(b, set()).add(a)
    bd = set(boundary_verts(faces)); ids = [v for v in nb if mask[v] > 0.01 and v not in bd]
    for _ in range(it):
        Q = P.copy()
        for v in ids: Q[v] = P[v] + lam * mask[v] * (P[list(nb[v])].mean(0) - P[v])
        P = Q
    return P
mk = np.zeros(len(SP))
for S in ('Left', 'Right'):
    a, b = J[S + 'Arm'], J[S + 'ForeArm']; La = np.linalg.norm(b - a); t = (SP - a) @ (b - a) / La / La
    mk = np.maximum(mk, np.where((SP[:, 0] > 0) == (S == 'Left'), sm(0.30, 0.45, t) * (1 - sm(0.70, 0.84, t)), 0))
SP = smooth(SP, shirt_faces, mk, 14, 0.6)
SP = smooth(SP, shirt_faces, (1 - sm(1.45, 1.95, np.abs(SP[:, 0]))) * (1 - sm(14.0, 14.5, SP[:, 1])), 16, 0.55)      # 布不會貼著肌肉的溝走
# 腋下與肩膀：衣服是一整片布，手臂抬起來時由一大片布一起分擔，不會在腋下撕開
def smooth_weights(WD, faces, mask, it=20, lam=0.6):
    from scipy.sparse import coo_matrix
    names = sorted(set().union(*WD)); ix = {n: i for i, n in enumerate(names)}; M = np.zeros((len(WD), len(names)))
    for i, w in enumerate(WD):
        t = sum(w.values()) or 1.0
        for n, x in w.items(): M[i, ix[n]] = x / t
    e = {(vs[k], vs[(k + 1) % len(vs)]) for vs, _ in faces for k in range(len(vs))}; e |= {(b, a) for a, b in e}; e = np.array(sorted(e))
    A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(WD), len(WD))).tocsr(); dg = np.maximum(np.asarray(A.sum(1)).ravel(), 1); m = (mask * (np.asarray(A.sum(1)).ravel() > 0) * lam)[:, None]
    for _ in range(it): M = M * (1 - m) + (A @ M / dg[:, None]) * m
    return [{names[j]: float(r[j]) for j in np.argsort(r)[-4:] if r[j] > 0.004} for r in M]
arm_k = np.zeros(len(SP))
for S in ('Left', 'Right'):
    a, b = J[S + 'Arm'], J[S + 'ForeArm']; u = (b - a) / np.linalg.norm(b - a); c_ = a + u * 0.35 + np.array([0, -0.55, 0])
    arm_k = np.maximum(arm_k, np.exp(-(np.linalg.norm(SP - c_, axis=1) / 1.35) ** 4))
SWD = smooth_weights(SWD, shirt_faces, arm_k, 34, 0.7)
SP = smooth(SP, shirt_faces, arm_k * 0.8, 10, 0.5)
SP, SUV, SWD, shirt_faces = clip_mesh(SP, SUV, SWD, shirt_faces, lambda x: x[1] - (BELT_Y - 0.30))
k = 1 - sm(BELT_Y - 0.10, BELT_Y + 0.22, SP[:, 1]); SP = loosen(SP, shirt_faces, -0.26 * k)
SHIRT_HEM = BELT_Y

shoes = load_proxy('clothes/shoes05/shoes05.json'); HP, HWD = fit(shoes)
GROUND = HP[:, 1].min()
# 腳踝以下的權重自己算：鞋底是硬的，只在前掌（趾根）彎，不能被小腿拉著變形
def foot_wd(p, old=None):
    S = 'Left' if p[0] > 0 else 'Right'; ft, tb = J[S + 'Foot'], J[S + 'ToeBase']
    u = (p[1] - ft[1]) - 0.55 * (p[2] - ft[2]); leg = float(sm(-0.02, 0.62, u)); toe = float(sm(tb[2] - 0.10, tb[2] + 0.42, p[2])) * (1 - leg)
    n = {S + 'Leg': leg, S + 'ToeBase': toe, S + 'Foot': 1 - leg - toe}
    if old is not None:                                      # 往上慢慢接回原本的權重
        k = float(sm(ft[1] + 0.55, ft[1] + 1.15, p[1])); t = sum(old.values()) or 1.0; n = {q: n.get(q, 0) * (1 - k) + old.get(q, 0) / t * k for q in set(n) | set(old)}
    return {q: w for q, w in n.items() if w > 0.004}
HWD = [foot_wd(p) for p in HP]
for v in range(len(V)):
    if V[v, 1] < J['LeftFoot'][1] + 1.2 and W[v] and sum(w for n, w in W[v].items() if 'Leg' in n or 'Foot' in n or 'Toe' in n) > 0.5 * sum(W[v].values()): W[v] = foot_wd(V[v], W[v])

# 被衣服蓋住的皮膚先挖掉（動起來才不會穿出來）
def interior(vidx, P, faces, margin, extra=None, reach=0.9):
    used = np.unique(np.array([v for vs, _ in faces for v in vs])); bd = boundary_verts(faces)
    d_in, _ = cKDTree(P[used]).query(V[vidx]); d_bd, _ = cKDTree(P[bd]).query(V[vidx]) if len(bd) else (np.full(len(vidx), 9.0), None)
    ok = (d_in < reach) & (d_bd > margin)
    if extra is not None: ok &= extra(V[vidx])
    return ok
body_idx = np.array(sorted(groups['body']))
covered = np.zeros(len(V), bool)
flag = suit['delv'][body_idx]
covered[body_idx] |= flag & interior(body_idx, SP, shirt_faces, 0.30)
covered[body_idx] |= flag & interior(body_idx, PP, short_faces, 0.30, lambda x: x[:, 1] > HEM_Y + 0.20)
covered[body_idx] |= shoes['delv'][body_idx] & (V[body_idx, 1] < J['LeftFoot'][1] - 0.05)
SOCK_TOP = HEM_Y + 0.55                                 # 長襪：一路拉進褲腳裡
def fore_t(v):
    S = 'Left' if V[v, 0] > 0 else 'Right'; a, b = J[S + 'ForeArm'], J[S + 'Hand']
    return float((V[v] - a) @ (b - a) / ((b - a) @ (b - a)))
arm_w = lambda v: sum(w for n, w in W[v].items() if 'ForeArm' in n or 'Hand' in n) > 0.6
leg_w = lambda v: (lambda a: a > 0.6 * max(1e-6, sum(W[v].values())))(sum(w for n, w in W[v].items() if 'Leg' in n or 'Foot' in n or 'Toe' in n))
for v in body_idx:
    if leg_w(v) and V[v, 1] < SOCK_TOP - 0.22: covered[v] = True
    if abs(V[v, 0]) < 2.4 and HEM_Y + 0.35 < V[v, 1] < BELT_Y + 0.9 and not any('Arm' in n or 'Hand' in n for n in W[v]): covered[v] = True
skin_faces = [f for f in body_faces if not all(covered[v] for v, _ in f)]
# 留下來但還在衣服底下的皮膚（袖口、領口、褲腳裡面）：往裡縮一點，動起來才不會從衣服穿出來
VS = V.copy()
def tuck(P, faces, depth=0.075):
    used = np.unique(np.array([v for vs, _ in faces for v in vs])); bd = boundary_verts(faces)
    d, i = cKDTree(P[used]).query(V[body_idx]); db, _ = cKDTree(P[bd]).query(V[body_idx])
    out = ((P[used][i] - V[body_idx]) * NV[body_idx]).sum(1)            # 衣服在皮膚外面多遠
    k = sm(0.10, 0.45, db) * (d < 0.5) * (out > -0.03)
    VS[body_idx] -= NV[body_idx] * (depth * k)[:, None]
tuck(SP, shirt_faces); tuck(PP, short_faces)
vp, vn, vuv, vw, tris = faces_to_mesh(skin_faces, VS, NV, W, VT)
add_mesh('skin', vp, vn, vuv, vw, tris, {'src': LAST['src']})

proxy_mesh('shirt', SP, SUV, SWD, shirt_faces)
proxy_mesh('shorts', PP, PUV, PWD, short_faces)
# 衣服的開口（領口、袖口、下襬、褲腰、褲腳）：每個頂點記下離各開口的距離，滾邊就照這個距離上色
def loops(faces):
    cnt = {}
    for vs, _ in faces:
        for k in range(len(vs)):
            e = tuple(sorted((vs[k], vs[(k + 1) % len(vs)]))); cnt[e] = cnt.get(e, 0) + 1
    adj = {}
    for (a, b), c in cnt.items():
        if c == 1: adj.setdefault(a, []).append(b); adj.setdefault(b, []).append(a)
    seen, out = set(), []
    for v in adj:
        if v in seen: continue
        st, lp = [v], []
        while st:
            x = st.pop()
            if x in seen: continue
            seen.add(x); lp.append(x); st += adj[x]
        out.append(lp)
    return out
def edge_dist(mesh, sets):
    for k, pts in enumerate(sets):
        if len(pts): mesh['ED'][:, k] = cKDTree(np.asarray(pts)).query(mesh['P'])[0]
ms = {m['name']: m for m in MESHES}
lp = loops(shirt_faces); cen = [SP[l].mean(0) for l in lp]; shx = J['LeftArm'][0]
collar = [SP[v] for l, c in zip(lp, cen) if abs(c[0]) < 0.5 * shx and c[1] > J['Spine2'][1] for v in l]
sleeve = [SP[v] for l, c in zip(lp, cen) if abs(c[0]) > 0.8 * shx for v in l]
hem = [SP[v] for l, c in zip(lp, cen) if abs(c[0]) < 0.5 * shx and c[1] < J['Spine2'][1] for v in l]
print('shirt loops', [(len(l), np.round(c, 2).tolist()) for l, c in zip(lp, cen)])
edge_dist(ms['shirt'], [collar, sleeve, hem])
lp = loops(short_faces); cen = [PP[l].mean(0) for l in lp]
print('shorts loops', [(len(l), np.round(c, 2).tolist()) for l, c in zip(lp, cen)])
edge_dist(ms['shorts'], [[PP[v] for l, c in zip(lp, cen) if c[1] < HEM_Y + 0.5 for v in l], [PP[v] for l, c in zip(lp, cen) if c[1] >= HEM_Y + 0.5 for v in l], []])
# 球鞋本來附一截灰襪子：切掉，改用自己的白襪
SHP, SHUV, SHWD, shoe_faces = clip_mesh(HP, shoes['uv'], HWD, shoes['faces'], lambda x: (J['LeftFoot'][1] + 0.22) - x[1])
# 真實球鞋模型（Khronos glTF 範例，© 2021 Shopify，CC BY 4.0；顏色改成球隊配色、加上鞋釘）：右腳一只，左腳鏡射
def load_glb(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); o = 20 + n + 8
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; w = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
        return np.frombuffer(b, {5126: '<f4', 5123: '<u2', 5125: '<u4'}[a['componentType']], a['count'] * w, o + v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w)
    img = {}
    for im in j['images']: v = j['bufferViews'][im['bufferView']]; img[im['name']] = b[o + v.get('byteOffset', 0):][:v['byteLength']]
    p = j['meshes'][0]['primitives'][0]; at = p['attributes']
    return acc(at['POSITION']).astype(float), acc(at['NORMAL']).astype(float), acc(at['TEXCOORD_0']).astype(float), acc(p['indices']).reshape(-1, 3).astype(int), img
_sp, _sn, _su, _si, SHOE_IMG = load_glb(SRC + '/shoe/MaterialsVariantsShoe.glb')
SHOE_LEN = 2.86                                         # 鞋長（公寸，縮放前後差不多）
shP, shN, shU, shI, shW = [], [], [], [], []
for S, sg in (('Left', 1), ('Right', -1)):
    h_ = HP[HP[:, 0] * sg > 0]; k_ = SHOE_LEN / 2; heel = h_[h_[:, 2] < h_[:, 2].min() + 0.7]; fore = h_[(h_[:, 2] > h_[:, 2].max() - 1.1) & (h_[:, 2] < h_[:, 2].max() - 0.4)]
    c0 = np.array([(heel[:, 0].min() + heel[:, 0].max()) / 2, 0, h_[:, 2].min()]); c1 = np.array([(fore[:, 0].min() + fore[:, 0].max()) / 2, 0, h_[:, 2].max()]); f_ = c1 - c0; f_ /= np.linalg.norm(f_); r_ = np.array([-f_[2], 0, f_[0]])   # 右邊
    o_ = c0 - f_ * 0.06; mr = -1 if S == 'Left' else 1       # 左腳：左右鏡射
    P_ = o_ + np.outer((_sp[:, 0] + 1) * k_, f_) + np.outer(_sp[:, 2] * k_ * mr + 0.012 * k_ * mr, r_); P_[:, 1] = GROUND + (_sp[:, 1] + 0.514) * k_
    N_ = np.outer(_sn[:, 0], f_) + np.outer(_sn[:, 2] * mr, r_); N_[:, 1] = _sn[:, 1]
    b_ = len(shP) and sum(len(q) for q in shP); shP.append(P_); shN.append(N_); shU.append(np.c_[_su[:, 0], 1 - _su[:, 1]]); shI.append((_si if mr > 0 else _si[:, ::-1]) + b_); shW += [foot_wd(q) for q in P_]
shP, shN, shU, shI = np.vstack(shP), np.vstack(shN), np.vstack(shU), np.vstack(shI)
_fn = np.cross(shP[shI[:, 1]] - shP[shI[:, 0]], shP[shI[:, 2]] - shP[shI[:, 0]]); print('shoe winding ok', float(((_fn * shN[shI[:, 0]]).sum(1) > 0).mean()))
add_mesh('shoes', shP, shN, shU, shW, shI)

# 皮帶：沿著褲腰外面一圈，厚 4 mm、寬 40 mm（uv.x：繞一圈 0~1，0 在正前方；uv.y：0 下緣、1 上緣）
_u = np.unique(np.array([v for vs, _ in short_faces for v in vs])); _w = _u[PP[_u, 1] > BELT_Y - 1.3]; _pt = cKDTree(PP[_w]); _c = PP[_w].mean(0)
bn, NB = 96, 4; rad_ = np.zeros((NB + 1, bn))
_pp = PP[_w]; _ang = np.arctan2(_pp[:, 0] - _c[0], _pp[:, 2] - _c[2]); _rr = np.hypot(_pp[:, 0] - _c[0], _pp[:, 2] - _c[2])
for i in range(NB + 1):
    yy = BELT_Y - 0.36 + 0.40 * i / NB
    for j in range(bn):
        a_ = 2 * np.pi * j / bn; da = np.abs((_ang - a_ + np.pi) % (2 * np.pi) - np.pi); w_ = np.exp(-(da / 0.10) ** 2 - ((_pp[:, 1] - min(yy, _pp[:, 1].max() - 0.04)) / 0.16) ** 2); rad_[i, j] = (w_ @ _rr) / w_.sum()
for _ in range(4): rad_ = (rad_ + np.roll(rad_, 1, 1) + np.roll(rad_, -1, 1)) / 3
bp, buv, bwd, btr = [], [], [], []
prof = [(0, 0.015)] + [(i / NB, 0.055 if 0 < i < NB else 0.048) for i in range(NB + 1)] + [(1, 0.0)]
for (h_, o_) in prof:
    yy = BELT_Y - 0.36 + 0.40 * h_
    _q = np.array([[_c[0] + np.sin(2 * np.pi * j / bn) * rad_[int(round(h_ * NB)), j % bn], BELT_Y - 0.16, _c[2] + np.cos(2 * np.pi * j / bn) * rad_[int(round(h_ * NB)), j % bn]] for j in range(bn)]); _nw = [PWD[_w[i]] for i in _pt.query(_q)[1]]
    for j in range(bn + 1):
        a_ = 2 * np.pi * j / bn; r_ = rad_[int(round(h_ * NB)), j % bn] + o_ + 0.018
        p = np.array([_c[0] + np.sin(a_) * r_, yy, _c[2] + np.cos(a_) * r_]); bp.append(p); buv.append((j / bn, h_)); _d = {}
        for dj in range(-5, 6):                          # 權重沿著腰圍平均：皮帶是一整條硬的，不會一格一格扭
            for n_, x_ in _nw[(j + dj) % bn].items(): _d[n_] = _d.get(n_, 0) + x_
        bwd.append(_d)
for i in range(len(prof) - 1):
    for j in range(bn):
        a_, b_, c_, d_ = i * (bn + 1) + j, i * (bn + 1) + j + 1, (i + 1) * (bn + 1) + j, (i + 1) * (bn + 1) + j + 1; btr += [[a_, b_, c_], [b_, d_, c_]]
bp = np.array(bp); add_mesh('belt', bp, vertex_normals(bp, btr), buv, bwd, btr)

# 釘鞋的鞋釘：前掌六顆、後跟三顆（站著的時候會吃進土裡）
sp_, suv_, sw_, st_ = [], [], [], []
for S, sg in (('Left', 1), ('Right', -1)):
    tb, ft = J[S + 'ToeBase'], J[S + 'Foot']; sole = shP[(shP[:, 0] * sg > 0)]
    x0 = (sole[:, 0].min() + sole[:, 0].max()) / 2; zmax, zmin = sole[:, 2].max(), sole[:, 2].min()
    for (dx, dz, bone) in [(0.0, zmax - 0.42, 'ToeBase'), (-0.24, zmax - 0.72, 'ToeBase'), (0.24, zmax - 0.76, 'ToeBase'), (-0.27, zmax - 1.12, 'ToeBase'), (0.27, zmax - 1.18, 'ToeBase'), (0.0, zmax - 1.02, 'ToeBase'),
                           (-0.19, zmin + 0.62, 'Foot'), (0.19, zmin + 0.62, 'Foot'), (0.0, zmin + 0.30, 'Foot')]:
        cx_, cz_ = x0 + dx, dz; near = sole[(np.abs(sole[:, 0] - cx_) < 0.16) & (np.abs(sole[:, 2] - cz_) < 0.16)]
        y0 = near[:, 1].min() + 0.03 if len(near) else GROUND + 0.03; o = len(sp_)
        for (yy, wx, wz) in ((y0, 0.095, 0.040), (y0 - 0.10, 0.075, 0.022), (y0 - 0.10, 0.0, 0.0)):
            for q in range(8): a_ = 2 * np.pi * q / 8; sp_.append(np.array([cx_ + np.cos(a_) * wx, yy, cz_ + np.sin(a_) * wz])); suv_.append((0, 0)); sw_.append({S + bone: 1.0})
        for r_ in range(2):
            for q in range(8): a_, b_, c_, d_ = o + r_ * 8 + q, o + r_ * 8 + (q + 1) % 8, o + (r_ + 1) * 8 + q, o + (r_ + 1) * 8 + (q + 1) % 8; st_ += [[a_, b_, c_], [b_, d_, c_]]
sp_ = np.array(sp_); add_mesh('studs', sp_, vertex_normals(sp_, st_), suv_, sw_, st_)

def tube(pts, r, seg=8, wd=None):                     # 沿著一串點掃出圓管
    pts = [np.asarray(p, float) for p in pts]; P_, T_ = [], []; up = np.array([0.0, 1.0, 0.0]); n0 = None
    for i, p in enumerate(pts):
        t = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]; t /= np.linalg.norm(t)
        n = np.cross(t, up if n0 is None else np.cross(n0, t)) if n0 is None else n0 - t * (n0 @ t); n /= max(np.linalg.norm(n), 1e-9); n0 = n; b = np.cross(t, n)
        for q in range(seg): a = 2 * np.pi * q / seg; P_.append(p + (n * np.cos(a) + b * np.sin(a)) * r)
    for i in range(len(pts) - 1):
        for q in range(seg): a, b_, c, d = i * seg + q, i * seg + (q + 1) % seg, (i + 1) * seg + q, (i + 1) * seg + (q + 1) % seg; T_ += [[a, b_, c], [b_, d, c]]
    return P_, T_
# 襪子、護腕：身體表面往外推一點的薄殼
def shell(name, keep, thick, uvfn):
    faces = [f for f in body_faces if all(keep(v) for v, _ in f)]
    P2 = V + NV * (thick if np.isscalar(thick) else np.asarray(thick)[:, None])
    vp, vn, vuv, vw, tris = faces_to_mesh(faces, P2, NV, W, VT)
    vuv = [uvfn(np.array(p)) for p in vp]
    add_mesh(name, vp, vn, vuv, vw, tris)
shell('socks', lambda v: (leg_w(v) or any('Foot' in n for n in W[v])) and V[v, 1] < SOCK_TOP and V[v, 1] > GROUND + 0.12 and V[v, 2] < J['LeftFoot'][2] + 0.95, 0.032 - 0.13 * (1 - sm(J['LeftFoot'][1] - 0.12, J['LeftFoot'][1] + 0.16, V[:, 1])), lambda p: ((p[1] - GROUND) / (SOCK_TOP - GROUND), 0.5))
shell('bands', lambda v: arm_w(v) and 0.70 < fore_t(v) < 0.93, 0.032, lambda p: (0.5, 0.5))

# ───────── 臉：眼睛、眉毛、睫毛、頭髮 ─────────
for name, rel in (('eyes', 'eyes/HighPolyEyes/HighPolyEyes.json'), ('brows', 'eyebrows/eyebrow001/eyebrow001.json'), ('lashes', 'eyelashes/eyelashes02/eyelashes02.json')):
    pr = load_proxy(rel); P, WD = fit(pr); proxy_mesh(name, P, pr['uv'], WD, pr['faces']); MESHES[-1]['src'] = LAST['src']; MESHES[-1]['proxy'] = pr
hair = load_proxy('hair/short01/short01.json'); HAP, HAWD = fit(hair)
proxy_mesh('hair', HAP, hair['uv'], HAWD, hair['faces'])

# ───────── 球帽（依這顆頭的形狀做） ─────────
head_idx = np.array([v for v in body_idx if W[v].get('Head', 0) > 0.6])
HV = V[head_idx]; top = HV[:, 1].max()
upper = HV[(HV[:, 1] > top - 1.0) & (HV[:, 1] < top - 0.5)]
C = np.array([0.0, top - 1.00, (upper[:, 2].min() + upper[:, 2].max()) / 2])  # 頭蓋的中心（前後取中點，不能用平均：臉的頂點比較密）
rel = HV - C
hw = np.abs(upper[:, 0]).max()                                             # 頭蓋最寬的地方（耳朵以上）
ear = (np.abs(rel[:, 0]) > 1.02 * hw) & (rel[:, 1] < 0.08)                 # 比頭蓋還寬的就是耳朵，不算頭型
EAR_TOP = np.degrees(np.arctan2(rel[ear, 1].max(), hw)) if ear.any() else 0.0
rel = rel[~ear & (rel[:, 1] > -0.6)]; rl = np.linalg.norm(rel, axis=1); ru = rel / rl[:, None]
def skull_r(d, cone=0.975):
    m = ru @ d > cone
    return float(rl[m].max()) if m.any() else float(rl.max())
RIM_SIDE = EAR_TOP + 4.0
def cap_rim(a):                       # 帽緣的仰角：前面在額頭中間，兩側剛好在耳朵上面，後面壓低到後腦
    c = np.cos(a)
    return np.radians(RIM_SIDE + (12.5 * c if c > 0 else 7.0 * c))
adir = lambda a, e: np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)])
ROWS, COLS = 22, 72
AZ = [-np.pi + 2 * np.pi * j / COLS for j in range(COLS + 1)]              # 接縫放在後面
elev = lambda a, u: cap_rim(a) + (np.pi / 2 - cap_rim(a)) * u ** 0.9
RF = np.array([[skull_r(adir(a, elev(a, i / ROWS))) for a in AZ[:-1]] for i in range(ROWS + 1)])
for _ in range(5):                    # 帽子是布，不會跟著頭皮的小起伏
    RF = (RF + np.roll(RF, 1, 1) + np.roll(RF, -1, 1)) / 3
    RF[1:-1] = (RF[:-2] + RF[1:-1] * 2 + RF[2:]) / 4
RF[-1] = RF[-1].mean()
def cap_r(i, j):
    u = i / ROWS; a = AZ[j]; front = max(0.0, np.cos(a)) ** 2
    return RF[i, j % COLS] + 0.045 + 0.035 * np.sin(np.pi * u) ** 0.7 + 0.075 * front * np.sin(np.pi * min(1.0, u * 1.45))
cp, cuv, ctr = [], [], []
for i in range(ROWS + 1):
    for j in range(COLS + 1):
        cp.append(C + adir(AZ[j], elev(AZ[j], i / ROWS)) * cap_r(i, j)); cuv.append((j / COLS, i / ROWS))
for i in range(ROWS):
    for j in range(COLS):
        a, b, c, d = i * (COLS + 1) + j, i * (COLS + 1) + j + 1, (i + 1) * (COLS + 1) + j, (i + 1) * (COLS + 1) + j + 1
        ctr += [[a, b, c], [b, d, c]]
print('cap: ear top elev %.1f°, skull r front/side/back %.2f %.2f %.2f dm' % (EAR_TOP, RF[0, COLS // 2], RF[0, COLS // 4], RF[0, 0]))
# 帽舌：上下兩層，邊緣收在一起
BR, BC, A_BR = 24, 10, np.radians(60)
rim_r = lambda a: float(np.interp((a + np.pi) / (2 * np.pi) * COLS, np.arange(COLS + 1), np.append(RF[0], RF[0, 0]))) + 0.045
for layer in (0, 1):
    o = len(cp)
    for i in range(BR + 1):
        s_ = -1 + 2 * i / BR; a = s_ * A_BR
        inner = C + adir(a, cap_rim(a)) * (rim_r(a) - 0.01)
        ln = 0.80 * (1 - abs(s_) ** 2.4); fw = np.array([np.sin(a * 0.30), 0, np.cos(a * 0.30)])
        for k in range(BC + 1):
            t = k / BC; q = inner + fw * ln * t
            q[1] -= (0.17 * t + 0.05 * t * t) * ln / 0.80 + 0.05 * s_ * s_ * t
            if layer: q[1] -= 0.045 * (1 - t ** 9) * (1 - abs(s_) ** 9)
            cp.append(q); cuv.append((0.5 + 0.5 * s_, 2 + layer + 0.999 * t))
    for i in range(BR):
        for k in range(BC):
            a, b, c, d = o + i * (BC + 1) + k, o + (i + 1) * (BC + 1) + k, o + i * (BC + 1) + k + 1, o + (i + 1) * (BC + 1) + k + 1
            ctr += ([[a, c, b], [b, c, d]] if layer == 0 else [[a, b, c], [b, d, c]])
# 帽頂的扣子
o = len(cp); tp = C + np.array([0, cap_r(ROWS, 0), 0])
for i in range(7):
    e = np.pi / 2 * i / 6
    for j in range(12):
        a = 2 * np.pi * j / 12
        cp.append(tp + np.array([0.075 * np.sin(e) * np.sin(a), 0.04 * np.cos(e) - 0.004, 0.075 * np.sin(e) * np.cos(a)])); cuv.append((0.5, 4.5))
for i in range(6):
    for j in range(12):
        a, b, c, d = o + i * 12 + j, o + i * 12 + (j + 1) % 12, o + (i + 1) * 12 + j, o + (i + 1) * 12 + (j + 1) % 12
        ctr += [[a, c, b], [b, c, d]]
cp = np.array(cp); cn = vertex_normals(cp, ctr)
add_mesh('cap', cp, cn, cuv, [{'Head': 1.0}] * len(cp), ctr)
# ───────── 護具：打擊頭盔、捕手頭盔與面罩、護胸、護膝 ─────────
def shell_mesh(name, rim, off, thick, rows=26, cols=96, vents=None, uvk=0):      # 依頭型做硬殼：rim(方位角) = 下緣的仰角（度）
    P_, U_, T_ = [], [], []; az = [-np.pi + 2 * np.pi * j / cols for j in range(cols + 1)]
    Rm = np.zeros((rows + 1, cols))
    for i in range(rows + 1):
        for j in range(cols):
            e0 = np.radians(rim(az[j])); e = e0 + (np.pi / 2 - e0) * (i / rows) ** 0.9; d = adir(az[j], max(e, np.radians(-20)))
            Rm[i, j] = max(skull_r(d), 0.86 + 0.10 * abs(np.cos(az[j])))
    for _ in range(7):
        Rm = (Rm + np.roll(Rm, 1, 1) + np.roll(Rm, -1, 1)) / 3; Rm[1:-1] = (Rm[:-2] + 2 * Rm[1:-1] + Rm[2:]) / 4
    Rm[-1] = Rm[-1].mean()
    for layer in (0, 1):
        o = len(P_)
        for i in range(rows + 1):
            for j in range(cols + 1):
                e0 = np.radians(rim(az[j])); e = e0 + (np.pi / 2 - e0) * (i / rows) ** 0.9
                P_.append(C + adir(az[j], e) * (Rm[i, j % cols] + off - layer * thick)); U_.append((j / cols, i / rows + layer * 2 + uvk))
        for i in range(rows):
            for j in range(cols):
                a, b, c, d = o + i * (cols + 1) + j, o + i * (cols + 1) + j + 1, o + (i + 1) * (cols + 1) + j, o + (i + 1) * (cols + 1) + j + 1
                T_ += [[a, b, c], [b, d, c]] if layer == 0 else [[a, c, b], [b, c, d]]
    n = (rows + 1) * (cols + 1)
    for j in range(cols): T_ += [[j, n + j, j + 1], [j + 1, n + j, n + j + 1]]                         # 下緣封起來
    return P_, U_, T_, Rm, az
def angd(a, b): return abs((a - b + 180) % 360 - 180)
def put_head(name, parts):
    P_, U_, T_ = [], [], []
    for (p, u, t) in parts: o = len(P_); P_ += list(p); U_ += list(u) if u is not None else [(0.5, 9.0)] * len(p); T_ += [[x + o for x in q] for q in t]
    P_ = np.array(P_); add_mesh(name, P_, vertex_normals(P_, T_), U_, [{'Head': 1.0}] * len(P_), T_)
def brim(off, ln0, drop, half, thick=0.05, wid=0.30):
    P_, U_, T_ = [], [], []
    for layer in (0, 1):
        o = len(P_)
        for i in range(BR + 1):
            s_ = -1 + 2 * i / BR; a = s_ * half; inner = C + adir(a, cap_rim(a)) * (rim_r(a) + off - 0.05); ln = ln0 * (1 - abs(s_) ** 2.6); fw = np.array([np.sin(a * wid), 0, np.cos(a * wid)])
            for k in range(BC + 1):
                t = k / BC; q = inner + fw * ln * t; q[1] -= (drop * t + 0.05 * t * t) * ln / ln0 + 0.05 * s_ * s_ * t
                if layer: q[1] -= thick * (1 - t ** 5) * (1 - abs(s_) ** 5)
                P_.append(q); U_.append((0.5 + 0.5 * s_, 5.0 + 0.5 * t))
        for i in range(BR):
            for k in range(BC):
                a, b, c, d = o + i * (BC + 1) + k, o + (i + 1) * (BC + 1) + k, o + i * (BC + 1) + k + 1, o + (i + 1) * (BC + 1) + k + 1
                T_ += ([[a, c, b], [b, c, d]] if layer == 0 else [[a, b, c], [b, d, c]])
    return P_, U_, T_
# 打擊頭盔：硬殼、左耳有護耳（右打者面向投手的那一側），前面有短短的帽舌
def helmet_rim(a):
    d = np.degrees(a); base = np.degrees(cap_rim(a)) - 3
    ear_l = np.exp(-(angd(d, 86) / 34) ** 4); back = np.exp(-(angd(d, 180) / 60) ** 4)
    return base - 40 * ear_l - 16 * back
hp, hu, ht, _, _ = shell_mesh('helmet', helmet_rim, 0.20, 0.10)
put_head('helmet', [(hp, hu, ht), brim(0.20, 0.52, 0.10, np.radians(52))])
# 捕手頭盔（曲棍球式）：後腦、兩側到下巴都包住，前面開口裝鐵面罩
def cm_rim(a):
    d = np.degrees(a); f = angd(d, 0)
    return float(np.interp(f, [0, 38, 52, 62, 75, 120, 180], [27, 25, 8, -34, -44, -40, -30]))
hp, hu, ht, _, _ = shell_mesh('cmask', cm_rim, 0.24, 0.12)
bars = []
def cage_pt(az_, y_):                                 # 面罩表面：往前凸的橢球
    a = np.radians(az_); k = np.sqrt(max(0.0, 1 - ((y_ + 0.42) / 1.35) ** 2)); return C + np.array([np.sin(a) * 1.06 * (0.55 + 0.45 * k), y_, 0.18 + np.cos(a) * 1.42 * (0.62 + 0.38 * k)])
for y_, az_ in ((0.40, 50), (0.16, 60), (-0.30, 62), (-0.56, 60), (-0.82, 56), (-1.08, 50)): bars.append(tube([cage_pt(q, y_) for q in np.linspace(-az_, az_, 25)], 0.026))
for az_ in (-54, -27, 27, 54): bars.append(tube([cage_pt(az_ * (1 - 0.10 * abs(k_ - 0.4)), y_) for k_, y_ in enumerate(np.linspace(0.40, -1.08, 15) / 1.0)] if False else [cage_pt(az_, y_) for y_ in np.linspace(0.40, -1.08, 17)], 0.026))
bars.append(tube([cage_pt(0, y_) for y_ in np.linspace(-0.30, -1.08, 11)], 0.026))
rimp = [cage_pt(q, 0.46) for q in np.linspace(-56, 56, 21)] + [cage_pt(62, y_) for y_ in np.linspace(0.30, -1.0, 13)] + [cage_pt(q, -1.16) for q in np.linspace(54, -54, 21)] + [cage_pt(-62, y_) for y_ in np.linspace(-1.0, 0.30, 13)]
rimp.append(rimp[0]); bars.append(tube(rimp, 0.045))
chin = []                                             # 下巴墊、額頭墊
for (yy, zz, wx, hh) in ((-1.10, 1.06, 0.40, 0.13), (0.42, 1.24, 0.62, 0.12)): 
    pp_ = tube([C + np.array([x_, yy, zz - 0.45 * (x_ / max(wx, .1)) ** 2 * 0.5]) for x_ in np.linspace(-wx, wx, 13)], hh, 12); chin.append((pp_[0], [(0.5, 11.0)] * len(pp_[0]), pp_[1]))
put_head('cmask', [(hp, hu, ht)] + [(p_, [(0.5, 10.0)] * len(p_), t_) for p_, t_ in bars] + chin)

def pad_shell(name, src_faces, P_, N_, WD_, off_fn, back, wfix=None):          # 從一塊表面往外長出有厚度的護具；off_fn(頂點座標) = 厚度
    faces = [f for f in src_faces]; vids = sorted({v for f in faces for v in f}); ix = {v: i for i, v in enumerate(vids)}; n = len(vids)
    pp = np.array([P_[v] for v in vids]); nn_ = np.array([N_[v] for v in vids]); th = np.array([off_fn(p) for p in pp])
    outP = np.concatenate([pp + nn_ * th[:, None], pp + nn_ * back]); T_ = []; cnt = {}
    for f in faces:
        q = [ix[v] for v in f]
        for k in range(1, len(q) - 1): T_.append([q[0], q[k], q[k + 1]]); T_.append([n + q[0], n + q[k + 1], n + q[k]])
        for k in range(len(q)): e = (q[k], q[(k + 1) % len(q)]); cnt[(min(e), max(e))] = cnt.get((min(e), max(e)), []) + [e]
    bset = {}
    for e in cnt.values():
        if len(e) == 1: a, b = e[0]; T_ += [[a, n + a, b], [b, n + a, n + b]]; bset[a] = 1; bset[b] = 1
    wd = [dict(WD_[v]) for v in vids]
    if wfix: wd = [wfix(p, w) for p, w in zip(pp, wd)]
    uv = [(p[0], p[1]) for p in pp]
    add_mesh(name, outP, vertex_normals(outP, T_), uv + uv, wd + wd, T_)
    ed = np.array(sorted(bset)); MESHES[-1]['ED'][:n, 0] = cKDTree(outP[ed]).query(outP[:n])[0]; MESHES[-1]['ED'][n:, 0] = 0
# 護胸：蓋住胸口、肩膀前緣到皮帶上面
SN = vertex_normals(SP, [[vs[0], vs[i], vs[i + 1]] for vs, _ in shirt_faces for i in range(1, len(vs) - 1)])
SPs = smooth(SP, shirt_faces, np.ones(len(SP)), 10, 0.5); SNs = vertex_normals(SPs, [[vs[0], vs[i], vs[i + 1]] for vs, _ in shirt_faces for i in range(1, len(vs) - 1)])
CH0 = J['Spine2'][1]
def trunkw(p, w):
    w = {n: x for n, x in w.items() if 'Arm' not in n and 'Shoulder' not in n and 'Leg' not in n}; return w or {'Spine2': 1.0}
# 用規則的格子貼在胸口上，邊緣才會是乾淨的弧線：s 左右 -1~1、t 下 0 → 上 1
cr, cc = 64, 56; yb, yk = BELT_Y - 0.20, CH0 + 1.62
fr = [v for v in range(len(SPs)) if SNs[v][2] > 0.05 and abs(SPs[v][0]) < 2.2]; frP = SPs[fr]; frT = cKDTree(frP[:, :2])
def chest_half(t): return float(np.interp(t, [0, 0.10, 0.30, 0.55, 0.78, 0.90, 1.0], [0.62, 1.02, 1.20, 1.45, 1.66, 1.62, 1.42]))
def chest_top(s_): return yk + 0.40 * sm(0.30, 0.62, abs(s_)) - 0.34 * sm(0.80, 1.0, abs(s_)) - 0.10 * (1 - sm(0.0, 0.35, abs(s_)))
Cz = np.zeros((cr + 1, cc + 1)); Cx = np.zeros_like(Cz); Cy = np.zeros_like(Cz)
for i in range(cr + 1):
    for j in range(cc + 1):
        t_, s_ = i / cr, -1 + 2 * j / cc; yy = yb + 0.42 * abs(s_) ** 3 * (1 - t_) + (chest_top(s_) - yb) * t_; xx = s_ * chest_half(t_)
        d_, k_ = frT.query((xx, yy), k=14); w_ = np.exp(-(d_ / 0.16) ** 2) + 1e-9; Cx[i, j], Cy[i, j], Cz[i, j] = xx, yy, (w_ * frP[k_, 2]).sum() / w_.sum()
for _ in range(10): Cz[1:-1, 1:-1] = (4 * Cz[1:-1, 1:-1] + Cz[:-2, 1:-1] + Cz[2:, 1:-1] + Cz[1:-1, :-2] + Cz[1:-1, 2:]) / 8
CPg = np.stack([Cx, Cy, Cz], -1).reshape(-1, 3); CF = [[i * (cc + 1) + j, i * (cc + 1) + j + 1, (i + 1) * (cc + 1) + j + 1, (i + 1) * (cc + 1) + j] for i in range(cr) for j in range(cc)]
CN = vertex_normals(CPg, [[f[0], f[k], f[k + 1]] for f in CF for k in (1, 2)])
if CN[:, 2].mean() < 0: CF = [f[::-1] for f in CF]; CN = -CN
_st = cKDTree(SPs); CW = []
for p in CPg:
    d_, k_ = _st.query(p, k=8); acc = {}
    for dd_, kk in zip(d_, k_):
        for n_, x_ in trunkw(p, SWD[kk]).items(): acc[n_] = acc.get(n_, 0) + x_ / (dd_ + 0.05)
    q_ = sum(acc.values()); CW.append({n_: x_ / q_ for n_, x_ in acc.items()})
pad_shell('chestp', CF, CPg, CN, CW, lambda p: 0.34, 0.05)
# 護膝：膝蓋上緣到腳背，外面三片硬殼
for S, sg in (('Left', 1), ('Right', -1)):
    kn, an = J[S + 'Leg'], J[S + 'Foot']; shank = an - kn; Ls = np.linalg.norm(shank)
    lgP, lgN = [], []; cols, rows = 28, 40; T_ = []
    legv = np.array([v for v in sorted(groups['body']) if V[v, 0] * sg > 0 and V[v, 1] < kn[1] + 1.6 and V[v, 1] > an[1] - 0.4]); legP = np.concatenate([V[legv], PP[(PP[:, 0] * sg > 0) & (PP[:, 1] < kn[1] + 1.8)]])
    Pg = []; faces_ = []; Wg = []
    for i in range(rows + 1):
        yy = kn[1] + 0.86 - (0.86 + Ls + 0.10) * i / rows; t = np.clip((yy - kn[1]) / (an[1] - kn[1]), -0.4, 1); cen_ = kn + shank * t; half = np.radians(np.interp(yy - kn[1], [-Ls, -Ls * 0.45, -0.3, 0.25, 0.60, 0.86], [58, 76, 84, 74, 56, 30]))
        rel_ = legP - cen_; rr = np.hypot(rel_[:, 0], rel_[:, 2]); an_ = np.arctan2(rel_[:, 0], rel_[:, 2]); wy = np.exp(-((legP[:, 1] - yy) / 0.20) ** 2)
        for j in range(cols + 1):
            a_ = -half + 2 * half * j / cols; da = np.abs((an_ - a_ + np.pi) % (2 * np.pi) - np.pi); w_ = np.exp(-(da / 0.35) ** 2) * wy * np.exp(5 * rr) + 1e-12; r_ = float((w_ * rr).sum() / w_.sum())
            Pg.append(np.array([cen_[0] + np.sin(a_) * r_, yy, cen_[2] + np.cos(a_) * r_])); _u2 = 0.88 * float(sm(0.02, 0.50, yy - kn[1])); Wg.append({S + 'Leg': 1.0 - _u2, S + 'UpLeg': _u2} if _u2 > 0.01 else {S + 'Leg': 1.0})
    Pg = np.array(Pg)
    for i in range(rows):
        for j in range(cols): a, b, c, d = i * (cols + 1) + j, i * (cols + 1) + j + 1, (i + 1) * (cols + 1) + j, (i + 1) * (cols + 1) + j + 1; faces_.append([a, c, d, b])
    Ng = vertex_normals(Pg, [[f[0], f[k], f[k + 1]] for f in faces_ for k in (1, 2)])
    if (Ng[:, 2]).mean() < 0: faces_ = [f[::-1] for f in faces_]; Ng = -Ng
    def thick(p, kn=kn): 
        h = p[1] - kn[1]; return 0.24 + 0.16 * np.exp(-((h - 0.05) / 0.34) ** 2) + 0.05 * np.exp(-((h + 0.72) / 0.10) ** 2) * -1 + 0.05 * np.exp(-((h - 0.52) / 0.07) ** 2) * -1
    pad_shell('shin' + S[0], faces_, Pg, Ng, Wg, thick, 0.10)
    MESHES[-1]['UV'] = [((u_ - kn[0]) * 0.1, (v_ - kn[1]) / Ls) for u_, v_ in MESHES[-1]['UV']]
    MESHES[-1]['UV'] = np.array(MESHES[-1]['UV'])

# 戴帽子時的頭髮：帽子裡面的不要（只留鬢角和後頸），靠近帽緣的往頭皮貼，免得穿出帽子
def cap_pol(q):
    r = q - C; L = np.linalg.norm(r)
    return L, np.arctan2(r[0], r[2]), np.arcsin(np.clip(r[1] / L, -1, 1))
def under_cap(q):
    L, a, e = cap_pol(q)
    return e > cap_rim(a) - np.radians(1.5)
hf = [f for f in hair['faces'] if not all(under_cap(HAP[v]) for v in f[0])]
HAP2 = HAP.copy()
for v in {v for f in hf for v in f[0]}:
    L, a, e = cap_pol(HAP[v])
    if e > cap_rim(a) - np.radians(10):
        lim = rim_r(a) - 0.03
        if L > lim: HAP2[v] = C + (HAP[v] - C) * (lim / L)
proxy_mesh('hairCap', HAP2, hair['uv'], HAWD, hf)

# ───────── 表情（臉部的形變，疊在基本臉上） ─────────
EXPR = {'blink': ['eye-left-closure', 'eye-right-closure'], 'slit': ['eye-left-slit', 'eye-right-slit'],
        'browDown': ['eyebrows-left-down', 'eyebrows-right-down'], 'browIn': ['eyebrows-left-inner-up', 'eyebrows-right-inner-up'],
        'browUp': ['eyebrows-left-up', 'eyebrows-right-up'], 'smile': ['mouth-corner-puller'], 'compress': ['mouth-compression'],
        'retract': ['mouth-retraction'], 'depress': ['mouth-depression'], 'purse': ['mouth-pursing'], 'open': ['mouth-open'], 'elev': ['mouth-elevation']}
for m in MESHES: m['MORPH'] = {}
for en, units in EXPR.items():
    D = np.zeros_like(V)
    for un in units:
        ti, td = load_target('expression/units/asian/' + un)
        if len(ti): D[ti] += td
    for m in MESHES:
        if m['name'] == 'skin': dd = D[m['src']]
        elif m['name'] in ('brows', 'lashes'):
            pr = m['proxy']; dd = (pr['bw'][:, :, None] * D[pr['ref']]).sum(1)[m['src']]
        else: continue
        nz = np.where(np.abs(dd).max(1) > 1e-5)[0]
        m['MORPH'][en] = (nz.astype(np.uint32), dd[nz])

# ───────── 換成公尺、腳底貼地 ─────────
SCALE = LEG_LEN / ((J['LeftUpLeg'][1] + J['RightUpLeg'][1]) / 2 - GROUND) 
def tm(p): return (np.asarray(p, float) - np.array([0, GROUND, 0])) * SCALE
for m in MESHES:
    m['P'] = tm(m['P']); m['ED'] = m['ED'] * SCALE
    m['MORPH'] = {k: (i, d * SCALE) for k, (i, d) in m['MORPH'].items()}
Jm = {n: tm(p) for n, p in J.items()}; JTm = {n: tm(p) for n, p in JT.items()}
for n in list(Jm):                      # 左右對稱、中線的骨頭放在正中央
    if not n.startswith(('Left', 'Right')): Jm[n][0] = 0.0
for n in list(Jm):
    if n.startswith('Left'):
        r = 'Right' + n[4:]; a = (Jm[n] + Jm[r] * np.array([-1, 1, 1])) / 2; Jm[n] = a; Jm[r] = a * np.array([-1, 1, 1])
unit = lambda v: np.asarray(v, float) / np.linalg.norm(v)
perp = lambda v, d: unit(np.asarray(v, float) - np.dot(v, d) * np.asarray(d, float))
REST = {}
for S, sg in (('Left', 1), ('Right', -1)):
    sh, el, wr = Jm[S + 'Arm'], Jm[S + 'ForeArm'], Jm[S + 'Hand']
    h = unit(el - sh); f = unit(wr - el); p = perp(f, h); ef0 = np.arccos(np.clip(h @ f, -1, 1))
    front = unit(p * np.cos(ef0) - h * np.sin(ef0))
    hd = unit(Jm[S + 'HandMiddle1'] - wr); thumb = unit(Jm[S + 'HandIndex1'] - Jm[S + 'HandPinky1'])
    palm = unit(np.cross(hd, thumb) * sg); palm = perp(palm, hd)
    REST[S + 'Arm'] = {'d': h.tolist(), 'r': p.tolist()}
    REST[S + 'ForeArm'] = {'d': f.tolist(), 'r': front.tolist(), 'nf': perp(palm, f).tolist()}
    REST[S + 'Hand'] = {'d': hd.tolist(), 'r': palm.tolist()}
    hip, kn, an, tb = Jm[S + 'UpLeg'], Jm[S + 'Leg'], Jm[S + 'Foot'], Jm[S + 'ToeBase']
    fwd = np.array([0, 0, 1.0])
    REST[S + 'UpLeg'] = {'d': unit(kn - hip).tolist(), 'r': perp(fwd, unit(kn - hip)).tolist()}
    REST[S + 'Leg'] = {'d': unit(an - kn).tolist(), 'r': perp(fwd, unit(an - kn)).tolist()}
    ft = tb - an; ft[1] = 0
    REST[S + 'Foot'] = {'d': unit(ft).tolist(), 'r': [0, 1, 0]}
    REST[S + 'ToeBase'] = {'d': unit(ft).tolist(), 'r': [0, 1, 0]}
    for fn in ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky'):
        for k in (1, 2, 3):
            b = f'{S}Hand{fn}{k}'; a0 = Jm[b]; a1 = Jm[f'{S}Hand{fn}{k + 1}'] if k < 3 else JTm[b]
            REST[b] = {'d': unit(a1 - a0).tolist(), 'r': palm.tolist(), 'len': float(np.linalg.norm(a1 - a0))}

# 骨架解算用的量測值（rig.js 的 DIM）
L, Rr = 'Left', 'Right'
P0 = (Jm['LeftUpLeg'] + Jm['RightUpLeg']) / 2
fu = lambda a, b: [float(b[2] - a[2]), float(b[1] - a[1])]
shoe = next(m for m in MESHES if m['name'] == 'shoes'); lf = shoe['P'][shoe['P'][:, 0] > 0]
headtop = float(tm(np.array([0, top, 0]))[1])
DIM = {
    'hipHalf': float(Jm['LeftUpLeg'][0]), 'thigh': float(np.linalg.norm(Jm['LeftLeg'] - Jm['LeftUpLeg'])), 'shank': float(np.linalg.norm(Jm['LeftFoot'] - Jm['LeftLeg'])),
    'ankleH': float(Jm['LeftFoot'][1]), 'ballFwd': float(Jm['LeftToeBase'][2] - Jm['LeftFoot'][2]), 'heelBack': float(Jm['LeftFoot'][2] - lf[:, 2].min()),
    'toeLen': float(lf[:, 2].max() - Jm['LeftToeBase'][2]),
    'upperArm': float(np.linalg.norm(Jm['LeftForeArm'] - Jm['LeftArm'])), 'foreArm': float(np.linalg.norm(Jm['LeftHand'] - Jm['LeftForeArm'])),
    'hipsOff': fu(P0, Jm['Hips']), 'spine': fu(Jm['Hips'], Jm['Spine']), 'spine1': fu(Jm['Spine'], Jm['Spine1']), 'spine2': fu(Jm['Spine1'], Jm['Spine2']),
    'clav': fu(Jm['Spine2'], Jm['LeftShoulder']) + [float(Jm['LeftShoulder'][0])],
    'armOff': fu(Jm['LeftShoulder'], Jm['LeftArm']) + [float(Jm['LeftArm'][0] - Jm['LeftShoulder'][0])],
    'neck': fu(Jm['Spine2'], Jm['Neck']), 'headJ': fu(Jm['Neck'], Jm['Head']), 'headC': [0.012, float((headtop - Jm['Head'][1]) * 0.5)],
    'shHalf': float(Jm['LeftArm'][0]), 'shDrop': 0.04, 'height': headtop,
}
print('scale', round(SCALE, 5), 'height', round(headtop, 3), json.dumps({k: (round(v, 4) if isinstance(v, float) else [round(x, 4) for x in v]) for k, v in DIM.items()}))

# ───────── 輸出 ─────────
buf = bytearray(); meta = []
def put(arr, dt):
    a = np.ascontiguousarray(arr, dtype=dt); off = len(buf); buf.extend(a.tobytes())
    while len(buf) % 4: buf.append(0)
    return [off, int(a.size)]
MESHES = [m for m in MESHES if m['name'] not in ('shirt', 'shorts')]          # 球衣球褲改由布料模擬輸出
for m in MESHES:
    meta.append({'name': m['name'], 'count': int(len(m['P'])), 'position': put(m['P'], '<f4'), 'normal': put(m['N'], '<f4'), 'uv': put(m['UV'], '<f4'),
                 'skinIndex': put(m['SI'], '<u2'), 'skinWeight': put(m['SW'], '<f4'), 'region': put(m['RG'], '<f4'), 'edge': put(m['ED'], '<f4'), 'index': put(m['idx'], '<u4'),
                 'morphs': {k: {'idx': put(i, '<u4'), 'delta': put(d, '<f4')} for k, (i, d) in m['MORPH'].items() if len(i)}})
    print(f"  {m['name']:8s} verts {len(m['P']):6d} tris {len(m['idx']):6d}")
out = {'bones': [{'name': n, 'parent': PARENT[n], 'pos': [float(x) for x in Jm[n]]} for n in BONES], 'tails': {n: [float(x) for x in p] for n, p in JTm.items()},
       'rest': REST, 'dim': DIM, 'meshes': meta, 'capCenter': [float(x) for x in tm(C)]}
json.dump(out, open(OUT + '/human.json', 'w'))
open(OUT + '/human.bin', 'wb').write(bytes(buf))
open(os.path.join(OUT, '..', '..', 'engine', 'js', 'dim.js'), 'w').write('// 由 tools/build_human.py 產生：人物骨架的量測值（公尺）\nexport const DIM = ' + json.dumps({k: (round(v, 5) if isinstance(v, float) else [round(x, 5) for x in v]) for k, v in DIM.items()}, indent=2) + ';\n')

# ───────── 布料模擬用：整個身體的表面＋球衣、球褲（tools/cloth 會讀）─────────
_far = lambda wd: sum(w for n, w in wd.items() if any(k in n for k in ('Hand', 'Head', 'Foot', 'Toe'))) / (sum(wd.values()) or 1.0)
_bt = np.array(body_tris_v); _keep = np.array([_far(W[v]) < 0.5 if W[v] else False for v in range(len(V))]); _bt = _bt[_keep[_bt].all(1)]
_bu, _inv = np.unique(_bt, return_inverse=True); _bt = _inv.reshape(-1, 3)
cbuf = bytearray(); cmeta = {}
def cput(arr, dt):
    a = np.ascontiguousarray(arr, dtype=dt); off = len(cbuf); cbuf.extend(a.tobytes())
    while len(cbuf) % 4: cbuf.append(0)
    return [off, int(a.size)]
def weld_out(name, P, WD, faces, **ex):
    used = np.unique(np.array([v for vs, _ in faces for v in vs])); mp = -np.ones(len(P), int); mp[used] = np.arange(len(used)); tr = []
    for vs, _ in faces:
        q = [int(mp[v]) for v in vs]
        if len(q) == 4 and np.linalg.norm(P[vs[0]] - P[vs[2]]) > np.linalg.norm(P[vs[1]] - P[vs[3]]): tr += [[q[1], q[2], q[3]], [q[1], q[3], q[0]]]      # 沿短的對角線切
        else: tr += [[q[0], q[k], q[k + 1]] for k in range(1, len(q) - 1)]
    si, sw, rg = zip(*[(*top4(WD[v]), region6(WD[v])) for v in used]); Pm = tm(P[used])
    cmeta[name] = {'count': len(used), 'position': cput(Pm, '<f4'), 'skinIndex': cput(si, '<u2'), 'skinWeight': cput(sw, '<f4'), 'region': cput(rg, '<f4'), 'index': cput(tr, '<u4'), **{k: cput(np.asarray(v)[used] * SCALE, '<f4') for k, v in ex.items()}}
    print(f'  cloth {name}: verts {len(used)} tris {len(tr)}')
_bsi, _bsw = zip(*[top4(W[v]) for v in _bu])
cmeta['body'] = {'count': len(_bu), 'position': cput(tm(V[_bu]), '<f4'), 'skinIndex': cput(_bsi, '<u2'), 'skinWeight': cput(_bsw, '<f4'), 'index': cput(_bt, '<u4')}
def ring_dist(P, sets):
    o = np.full((len(P), len(sets)), 9.0)
    for k, q in enumerate(sets):
        if len(q): o[:, k] = cKDTree(np.asarray(q)).query(P)[0]
    return o
_rs = ring_dist(SP, [collar, sleeve, hem]); weld_out('shirt', SP, SWD, shirt_faces, eCollar=_rs[:, 0], eCuff=_rs[:, 1], eHem=_rs[:, 2])
PP2, PUV2, PWD2, sf2 = subdivide(PP, PUV, PWD, short_faces)
_lp = loops(sf2); _cen = [PP2[l].mean(0) for l in _lp]
_rp = ring_dist(PP2, [[PP2[v] for l, c in zip(_lp, _cen) if c[1] < HEM_Y + 0.5 for v in l], [PP2[v] for l, c in zip(_lp, _cen) if c[1] >= HEM_Y + 0.5 for v in l]])
weld_out('pants', PP2, PWD2, sf2, eCuff=_rp[:, 0], eWaist=_rp[:, 1])
cmeta['beltY'] = float((BELT_Y - GROUND) * SCALE); cmeta['bones'] = BONES; cmeta['joints'] = {n: [float(x) for x in Jm[n]] for n in BONES}
json.dump(cmeta, open(OUT + '/cloth.json', 'w')); open(OUT + '/cloth.bin', 'wb').write(bytes(cbuf))
print('cloth', len(cbuf), 'bytes, belt y', round(cmeta['beltY'], 3))

# 貼圖
def tex(src, dst, size=None, rgb=False, q=92):
    im = Image.open(f'{DL}/{src}')
    if size: im = im.resize((size, size), Image.LANCZOS)
    if rgb: im.convert('RGB').save(f'{OUT}/{dst}', quality=q)
    else: im.save(f'{OUT}/{dst}')
sk = Image.open(f'{DL}/skins/young_asian_male/textures/young_lightskinned_male_diffuse3.png').convert('RGB').resize((2048, 2048), Image.BICUBIC)
sk = sk.filter(ImageFilter.UnsharpMask(radius=3, percent=60, threshold=2)); sk.save(f'{OUT}/skin.jpg', quality=92)
tex('proxies/eyes/HighPolyEyes/textures/brown_eye.png', 'eye.png'); tex('proxies/eyebrows/eyebrow001/textures/eyebrow001.png', 'brow.png')
tex('proxies/eyelashes/eyelashes02/textures/eyelashes02.png', 'lash.png'); tex('proxies/hair/short01/textures/short01_diffuse.png', 'hair.png')
import io
_st = np.array(Image.open(io.BytesIO(SHOE_IMG['diffuseStreet.jpg'])).convert('RGB').resize((1024, 1024), Image.LANCZOS)).astype(float); _or = np.array(Image.open(io.BytesIO(SHOE_IMG['occlusionRougnessMetalness.jpg'])).convert('RGB').resize((1024, 1024), Image.LANCZOS)).astype(float)
_acc = np.clip((_st[..., 0] - _st[..., 1:].max(2) - 25) / 60, 0, 1); _wh = np.clip((_st.min(2) - 120) / 60, 0, 1); _lum = _st.mean(2); _det = np.where(_wh > 0.5, _lum / 225.0, _lum / 46.0) * 128
_lg = (slice(288, 368), slice(272, 324)); _acc = np.array(_acc, float); _acc[_lg] = 0; _det = np.array(_det, float); _det[_lg] = np.median(_det[_lg])      # 抹掉鞋舌上的標誌
Image.fromarray(np.clip(np.dstack([_det, _acc * 255, _wh * 255]), 0, 255).astype(np.uint8)).save(OUT + '/shoe_mask.jpg', quality=93)
Image.fromarray(np.clip(_or, 0, 255).astype(np.uint8)).save(OUT + '/shoe_orm.jpg', quality=90)
_nm = np.array(Image.open(io.BytesIO(SHOE_IMG['normal.jpg'])).convert('RGB').resize((1024, 1024), Image.LANCZOS)); _nm[_lg] = (128, 128, 255); _nm[366:516, 846:912] = (128, 128, 255)      # 標誌與鞋底側面的浮雕字
Image.fromarray(_nm).save(OUT + '/shoe_normal.jpg', quality=93)
print('wrote', OUT, len(buf), 'bytes')
