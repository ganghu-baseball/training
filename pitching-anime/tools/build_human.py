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
# 短褲：牛仔褲在膝蓋上方裁掉
knee_y = (J['LeftLeg'][1] + J['RightLeg'][1]) / 2; hip_y = (J['LeftUpLeg'][1] + J['RightUpLeg'][1]) / 2
HEM_Y = knee_y + 0.30 * (hip_y - knee_y)
PP, PUV, PWD, short_faces = clip_mesh(SP, suit['uv'], SWD, pants_faces, lambda x: x[1] - HEM_Y)
# T 恤與短褲都往外放鬆一點（原本是貼身剪裁），肌肉撐起來的地方才不會穿出來
def loosen(P, faces, amount):
    tv = []
    for vs, _ in faces:
        for k in range(1, len(vs) - 1): tv.append([vs[0], vs[k], vs[k + 1]])
    n = vertex_normals(np.asarray(P), tv); used = np.unique(np.array(tv)); Q = np.array(P, float); Q[used] += amount * n[used]
    return Q
SP = loosen(SP, shirt_faces, 0.035); PP = loosen(PP, short_faces, 0.05)
# 下襬蓋住褲腰：下襬再鬆一點，褲腰往裡收
used = np.unique(np.array([v for vs, _ in shirt_faces for v in vs])); SHIRT_HEM = SP[used, 1].min()
k = 1 - sm(SHIRT_HEM, SHIRT_HEM + 1.6, SP[:, 1]); SP = loosen(SP * 1.0, shirt_faces, 0.0) ; 
tv = [[vs[0], vs[i], vs[i + 1]] for vs, _ in shirt_faces for i in range(1, len(vs) - 1)]; nn = vertex_normals(SP, tv); SP[used] += (0.07 * k[:, None] * nn)[used]
used = np.unique(np.array([v for vs, _ in short_faces for v in vs]))
tv = [[vs[0], vs[i], vs[i + 1]] for vs, _ in short_faces for i in range(1, len(vs) - 1)]; nn = vertex_normals(PP, tv)
k = sm(SHIRT_HEM - 0.2, SHIRT_HEM + 0.5, PP[:, 1]); PP[used] -= (0.09 * k[:, None] * nn)[used]

shoes = load_proxy('clothes/shoes05/shoes05.json'); HP, HWD = fit(shoes)
GROUND = HP[:, 1].min()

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
covered[body_idx] |= flag & interior(body_idx, PP, short_faces, 0.30, lambda x: x[:, 1] > HEM_Y + 0.28)
covered[body_idx] |= shoes['delv'][body_idx] & (V[body_idx, 1] < J['LeftFoot'][1] - 0.05)
SOCK_TOP = J['LeftFoot'][1] + 0.36 * (J['LeftLeg'][1] - J['LeftFoot'][1])
def fore_t(v):
    S = 'Left' if V[v, 0] > 0 else 'Right'; a, b = J[S + 'ForeArm'], J[S + 'Hand']
    return float((V[v] - a) @ (b - a) / ((b - a) @ (b - a)))
arm_w = lambda v: sum(w for n, w in W[v].items() if 'ForeArm' in n or 'Hand' in n) > 0.6
leg_w = lambda v: sum(w for n, w in W[v].items() if 'Leg' in n or 'Foot' in n or 'Toe' in n) > 0.6
for v in body_idx:
    if leg_w(v) and V[v, 1] < SOCK_TOP - 0.22: covered[v] = True
    if arm_w(v) and 0.745 < fore_t(v) < 0.885: covered[v] = True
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

proxy_mesh('shirt', SP, suit['uv'], SWD, shirt_faces)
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
# 球鞋本來附一截灰襪子（另一塊獨立的網格）：拿掉，改用自己的白襪
scomp = components(len(HP), shoes['faces']); big = {c for c in np.unique(scomp) if (scomp == c).sum() > 300}
proxy_mesh('shoes', HP, shoes['uv'], HWD, [f for f in shoes['faces'] if scomp[f[0][0]] in big])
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
proxy_mesh('shoes', SHP, SHUV, SHWD, shoe_faces)

# 襪子、護腕：身體表面往外推一點的薄殼
def shell(name, keep, thick, uvfn):
    faces = [f for f in body_faces if all(keep(v) for v, _ in f)]
    P2 = V + NV * thick
    vp, vn, vuv, vw, tris = faces_to_mesh(faces, P2, NV, W, VT)
    vuv = [uvfn(np.array(p)) for p in vp]
    add_mesh(name, vp, vn, vuv, vw, tris)
shell('socks', lambda v: leg_w(v) and V[v, 1] < SOCK_TOP and V[v, 1] > GROUND + 0.25, 0.032, lambda p: ((p[1] - GROUND) / (SOCK_TOP - GROUND), 0.5))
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
    return np.radians(RIM_SIDE + (8.5 * c if c > 0 else 7.0 * c))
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
            if layer: q[1] -= 0.042 * (1 - t ** 5) * (1 - abs(s_) ** 5)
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
tex('proxies/clothes/male_casualsuit06/textures/male_casualsuit06_normal.png', 'suit_normal.png'); tex('proxies/clothes/male_casualsuit06/textures/male_casualsuit06_ao.png', 'suit_ao.jpg', rgb=True)
tex('proxies/clothes/shoes05/textures/shoes05_diffuse.png', 'shoes.png')
print('wrote', OUT, len(buf), 'bytes')
