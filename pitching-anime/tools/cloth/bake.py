#!/usr/bin/env python3
"""把球衣、球褲的布料模擬好，存成 assets/cloth/<動作>.bin（引擎照動作時間播放）。
用法：python3 tools/cloth/bake.py jobs.json [只做這些名稱...]
jobs.json：[{"key": "pitch:{}", "spec": {"kind": "pitch", "o": {}}, "s0": -1.7, "t0": -1.5, "t1": 1.15, "out": 120}, ...]
s0＝從哪裡開始模擬、t0～t1＝存下來的範圍、out＝存檔幀率、pre＝從站姿擺到第一格姿勢的秒數
"""
import json, os, re, struct, subprocess, sys, tempfile, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(HERE + '/../..'); AS = ROOT + '/assets/human/'; OUT = ROOT + '/assets/cloth/'; os.makedirs(OUT, exist_ok=True)
TMP = os.environ.get('CLOTH_TMP', tempfile.gettempdir() + '/cloth'); os.makedirs(TMP, exist_ok=True)
EXE = TMP + '/cloth'
if not os.path.exists(EXE) or os.path.getmtime(EXE) < os.path.getmtime(HERE + '/cloth.cpp'): subprocess.check_call(['g++', '-O3', '-march=native', '-ffast-math', '-o', EXE, HERE + '/cloth.cpp'])
M = json.load(open(AS + 'cloth.json')); BUF = open(AS + 'cloth.bin', 'rb').read()
def arr(o, dt, w=1): a = np.frombuffer(BUF, dt, o[1], o[0]); return a.reshape(-1, w) if w > 1 else a
def sm(a, b, x): s = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return s * s * (3 - 2 * s)
def part(n): m = M[n]; return dict(P=arr(m['position'], '<f4', 3).astype(float), I=arr(m['skinIndex'], '<u2', 4).astype(int), W=arr(m['skinWeight'], '<f4', 4), T=arr(m['index'], '<u4', 3).astype(int), **{k: arr(m[k], '<f4') for k in m if k.startswith('e')}, **({'R': arr(m['region'], '<f4', 6)} if 'region' in m else {}))
BODY = part('body'); J = {k: np.array(v) for k, v in M['joints'].items()}; BY = M['beltY']
def tree_index(nv, T):
    e = np.unique(np.sort(np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0); a = np.vstack([e, e[:, ::-1]]); a = a[np.argsort(a[:, 0], kind='stable')]
    ao = np.searchsorted(a[:, 0], np.arange(nv + 1)); t = np.repeat(np.arange(len(T)), 3); v = T.ravel(); o = np.argsort(v, kind='stable'); return e, ao, a[:, 1], np.searchsorted(v[o], np.arange(nv + 1)), t[o]
def garment(name, par):
    g = part(name); P, T = g['P'], g['T']; n = len(P); e, *_ = tree_index(n, T)
    # 布的真正大小：比身體寬鬆；沿著身體各段的軸（par）與繞著身體的方向（perp）分別放大
    y = P[:, 1]; ax = np.tile([0., 1., 0.], (n, 1)); sp = np.ones(n); st = np.ones(n)
    PR = P                                                # 打版用的姿勢
    if name == 'shirt':
        # 打版：手臂比量身的姿勢再放低一些（真的球衣是照手臂自然下垂裁的），放下手臂時袖子才不會膨起來
        PR = P.copy()
        for S, sg in (('Left', 1), ('Right', -1)):
            ids = [i for i, b in enumerate(M['bones']) if b.startswith(S) and ('Arm' in b or 'Hand' in b)]; wa = (g['W'] * np.isin(g['I'], ids)).sum(1); th = -sg * np.radians(DROP) * wa; q = P - J[S + 'Arm']; c_, s_ = np.cos(th), np.sin(th)
            PR[:, 0] += q[:, 0] * c_ - q[:, 1] * s_ - q[:, 0]; PR[:, 1] += q[:, 0] * s_ + q[:, 1] * c_ - q[:, 1]
        arm = np.clip(g['R'][:, 4] + g['R'][:, 5], 0, 1)
        for S, s in (('Left', 1), ('Right', -1)):
            a, b = J[S + 'Arm'], J[S + 'ForeArm']; u = (b - a) / np.linalg.norm(b - a); t = (P - a) @ u / np.linalg.norm(b - a); w = sm(-0.05, 0.40, t) * (P[:, 0] * s > 0); ax = ax * (1 - w[:, None]) + u * w[:, None]
        w = sm(0.05, 0.5, np.maximum(*[((P - J[S + 'Arm']) @ (J[S + 'ForeArm'] - J[S + 'Arm'])) / np.sum((J[S + 'ForeArm'] - J[S + 'Arm']) ** 2) * (P[:, 0] * s > 0) for S, s in (('Left', 1), ('Right', -1))]))
        top = sm(1.36, 1.44, y)
        sp = (1.13 * (1 - top) + 1.02 * top) * (1 - w) + 1.13 * w                                              # 胸圍 +13%、袖子 +17%、肩膀合身
        st = (1 + 0.13 * (1 - sm(BY + 0.10, BY + 0.30, y)) + 0.05 * (1 - top)) * (1 - w) + 1.03 * w            # 腰上面多出來的布會堆在皮帶上
        pin = np.where(y < BY - 0.010, 1.0, 0.0); pin = np.maximum(pin, 0.30 * (g['eCollar'] < 0.004)); front = (np.abs(P[:, 0]) < 0.022) & (P[:, 2] > 0) & (y < 1.44)
        stiff = 1 - 0.85 * (front | (g['eCollar'] < 0.018) | (g['eCuff'] < 0.018)); lock = (g['eCollar'] < 0.020) | (g['eCuff'] < 0.012)
        thick = 0.0050 + 0.0 * y
    else:
        w = np.zeros(n)
        for S, s in (('Left', 1), ('Right', -1)):
            a, b = J[S + 'UpLeg'], J[S + 'Leg']; u = (b - a) / np.linalg.norm(b - a); k = sm(0.02, 0.22, (P - a) @ u / np.linalg.norm(b - a)) * (P[:, 0] * s > 0); w = np.maximum(w, k)
        kn = J['LeftLeg'][1]; hem = y.min(); low = 1 - sm(hem + 0.03, hem + 0.10, y)
        sp = 1.07 * (1 - w) + w * (1.12 + 0.05 * (1 - sm(kn - 0.02, kn + 0.12, y)) - 0.02 * low); st = 1.04 * (1 - w) + w * (1.04 + 0.09 * (1 - sm(kn - 0.05, kn + 0.06, y)))      # 褲管寬鬆，膝蓋以下多一截堆在褲腳
        pin = np.where(y > BY - 0.045, 1.0, 0.0); pin = np.where(g['eCuff'] < 0.010, 1.0, pin); stiff = 1 - 0.8 * ((g['eCuff'] < 0.02) | (y > BY - 0.05)); lock = np.zeros(n, bool); thick = 0.0050 + 0.0030 * (1 - sm(hem + 0.05, hem + 0.12, y))
    ax /= np.linalg.norm(ax, axis=1, keepdims=True)
    def rest(i, j):
        d = PR[i] - PR[j]; a = ax[i] + ax[j]; a /= np.linalg.norm(a, axis=1, keepdims=True); p = np.sum(d * a, 1); q = np.linalg.norm(d - a * p[:, None], axis=1); s1, s2 = (sp[i] + sp[j]) / 2, (st[i] + st[j]) / 2
        lk = lock[i] & lock[j]; s1 = np.where(lk, 1 + (s1 - 1) * (0.25 if name == 'shirt' else 1), s1); return np.hypot(p * s2, q * s1)
    # 彎曲：共用一條邊的兩個三角形，對面兩點的距離
    ek = {}
    for t in T:
        for k in range(3): a, b, c = int(t[k]), int(t[(k + 1) % 3]), int(t[(k + 2) % 3]); ek.setdefault((min(a, b), max(a, b)), []).append(c)
    opp = np.array([v for v in ek.values() if len(v) == 2 and v[0] != v[1]])
    ci = np.vstack([e, opp]); l0 = np.concatenate([rest(e[:, 0], e[:, 1]), rest(opp[:, 0], opp[:, 1])])
    cc = np.concatenate([np.full(len(e), par['stretch']), par['bend'] * np.minimum(stiff[opp[:, 0]], stiff[opp[:, 1]])]); cp = np.concatenate([np.full(len(e), par['press']), cc[len(e):]])
    # 開口的滾邊（袖口、領口）：車縫過，比較挺，邊緣沿著圈再加幾道支撐
    bd = {}
    for (a, b), v in ek.items():
        if len(v) == 1: bd.setdefault(a, []).append(b); bd.setdefault(b, []).append(a)
    hop = []
    for a, nb in bd.items():
        for b in nb:
            pa, c = a, b
            for h in range(2, 5):
                q = [z for z in bd[c] if z != pa]
                if not q: break
                pa, c = c, q[0]
                if a < c: hop.append((a, c, h))
    hop = np.array(sorted(set(hop))); L = rest(hop[:, 0], hop[:, 1]); ci = np.vstack([ci, hop[:, :2]]); l0 = np.concatenate([l0, L]); cc = np.concatenate([cc, 0.35 * par['bend'] * hop[:, 2]]); cp = np.concatenate([cp, 0.35 * par['bend'] * hop[:, 2]])
    r = np.random.RandomState(1); # 打散次序，拉力才不會偏一邊（分塊打散，記憶體讀取仍然連續）
    o = np.argsort(np.minimum(ci[:, 0], ci[:, 1]) // 64 * 1000 + r.rand(len(ci)) * 4000); ci, l0, cc, cp = ci[o], l0[o], cc[o], cp[o]
    b = dict(BODY)
    if name == 'shirt':                               # 皮帶有厚度：球衣垂下來時會搭在皮帶外面
        yb = b['P'][:, 1]; N = np.zeros_like(b['P']); t = b['T']; fn = np.cross(b['P'][t[:, 1]] - b['P'][t[:, 0]], b['P'][t[:, 2]] - b['P'][t[:, 0]]); [np.add.at(N, t[:, k], fn) for k in range(3)]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        b['P'] = b['P'] + N * (0.014 * sm(BY - 0.050, BY - 0.035, yb) * (1 - sm(BY + 0.007, BY + 0.020, yb)) * (np.abs(b['P'][:, 0]) < 0.24))[:, None]
    be, ao, ad, io, inc = tree_index(len(b['P']), b['T']); near = cKDTree(b['P']).query(P)[1]
    f = TMP + '/' + name + '.garment'
    with open(f, 'wb') as h:
        h.write(np.array([len(b['P']), len(b['T']), n, len(T), len(ci), len(ad), len(inc), 0], '<i4').tobytes()); p = np.zeros(16, '<f4'); p[:8] = [par['sub'], 9.8, par['mu'][name], par['drag'], par['damp'], par['settle'], 0, par['reach'][name]]; h.write(p.tobytes())
        for x, d in ((b['P'], '<f4'), (b['I'], '<i4'), (b['W'], '<f4'), (b['T'], '<i4'), (ao, '<i4'), (ad, '<i4'), (io, '<i4'), (inc, '<i4'), (P, '<f4'), (g['I'], '<i4'), (g['W'], '<f4'), (T, '<i4'), (pin, '<f4'), (thick, '<f4'), (np.ones(n), '<f4'), (near, '<i4'), (ci, '<i4'), (l0, '<f4'), (cc, '<f4'), (cp, '<f4')): h.write(np.ascontiguousarray(x, d).tobytes())
    return f
DROP = float(os.environ.get('DROP', 26))
PAR = dict(stretch=2e-9, press=6e-8, bend=2.2e-7, sub=8, mu=dict(shirt=0.10, pants=0.35), drag=3.0, damp=2.5, settle=1.0, reach=dict(shirt=0.13, pants=0.095))
FPS, OUTFPS = 240, 120
def smooth(b, nv, O, fps, sec=0.017):
    # 時間上的輕微平滑（17 毫秒）：摩擦造成的細微抖動在慢動作裡很明顯，位移是相對於身體的，所以不會拖慢
    s = sec * fps; r = max(1, int(np.ceil(3 * s))); k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum(); D = np.frombuffer(b, '<i2').reshape(O, nv * 3).astype(np.float32); E = np.pad(D, ((r, r), (0, 0)), 'edge'); R = np.zeros_like(D)
    for i, w in enumerate(k): R += w * E[i:i + O]
    return np.round(R).astype('<i2').tobytes()
def name_of(key): return re.sub(r'[^A-Za-z0-9.-]+', '_', key).strip('_')
if __name__ == '__main__':
    jobs = json.load(open(sys.argv[1])); only = set(sys.argv[2:]); GS = os.environ.get('GARMENTS', 'shirt,pants').split(',')      # GARMENTS=shirt：只重算球衣，球褲沿用上次的結果
    for j in jobs: j['name'] = name_of(j['key']); j['fps'] = FPS; j.setdefault('s0', j['t0']); j.setdefault('pre', 0.7); j.setdefault('out', OUTFPS)
    if only: jobs = [j for j in jobs if j['name'] in only]
    t = time.time(); gf = {g: garment(g, PAR) for g in ('shirt', 'pants')}; nw = min(4, len(jobs)); parts = [[] for _ in range(nw)]
    for j in sorted(jobs, key=lambda j: j['s0'] - j['t1']): min(parts, key=lambda q: sum(x['t1'] - x['s0'] + 1 for x in q)).append(j)
    ps = []
    for i, q in enumerate(parts): json.dump(q, open(f'{TMP}/jobs{i}.json', 'w')); ps.append(subprocess.Popen(['node', 'tools/cloth/anim.mjs', f'{TMP}/jobs{i}.json', TMP], cwd=ROOT))
    assert not any(p.wait() for p in ps); print('prep %.1fs' % (time.time() - t), flush=True)
    def run(a):
        j, g = a; m = json.load(open(f"{TMP}/{j['name']}.json")); step = FPS // j['out']; of = np.arange(round((j['pre'] + j['t0'] - j['s0']) * FPS), m['F'], step, dtype='<f4'); af = f"{TMP}/{j['name']}.{g}.in"; order = [m['names'].index(b) for b in M['bones']]
        mat = np.fromfile(f"{TMP}/{j['name']}.anim", '<f4').reshape(m['F'], m['B'], 12)[:, order]
        with open(af, 'wb') as h: h.write(np.array([m['F'], m['B'], len(of), 0], '<i4').tobytes()); h.write(np.array([1 / FPS], '<f4').tobytes()); h.write(mat.tobytes()); h.write(of.tobytes())
        t1 = time.time(); r = subprocess.run([EXE, gf[g], af, f"{TMP}/{j['name']}.{g}.out"], capture_output=True, text=True); os.remove(af); print(j['name'], g, r.stdout.strip(), r.stderr.strip(), '%.0fs' % (time.time() - t1), flush=True); return r.returncode
    with ThreadPoolExecutor(int(os.environ.get('JOBS', 4))) as ex: rc = list(ex.map(run, [(j, g) for j in sorted(jobs, key=lambda j: j['s0'] - j['t1']) for g in GS]))
    idx = json.load(open(OUT + 'index.json')) if os.path.exists(OUT + 'index.json') else {}
    for j in jobs:                                   # 一個動作一個檔：標頭（影格數、球衣點數、球褲點數、幀率、起始時間）＋兩件的位移（int16，1/20000 公尺）
        d = []
        for g in ('shirt', 'pants'): b = open(f"{TMP}/{j['name']}.{g}.out", 'rb').read(); O, nv = struct.unpack('<ii', b[:8]); d.append((nv, smooth(b[16 + 4 * O:], nv, O, j['out'])))
        open(OUT + j['name'] + '.bin', 'wb').write(struct.pack('<iiiiff', O, d[0][0], d[1][0], 0, j['out'], j['t0']) + d[0][1] + d[1][1]); idx[j['key']] = {'file': j['name'] + '.bin', 't0': j['t0'], 't1': j['t1']}
    json.dump(idx, open(OUT + 'index.json', 'w'), ensure_ascii=False, indent=0); print('done %.0fs' % (time.time() - t), 'errors', sum(1 for x in rc if x))
