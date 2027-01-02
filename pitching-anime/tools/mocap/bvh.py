"""讀 BVH 動作捕捉檔並算出每一格每個關節的世界座標（公尺，Y 向上）。
資料來源：CMU Graphics Lab Motion Capture Database（mocap.cs.cmu.edu，經 cgspeed 轉成 BVH）。"""
import numpy as np
SCALE = 0.056444   # CMU（cgspeed 版）的單位 → 公尺

def rot(axis, d):
    a = np.radians(d); c, s = np.cos(a), np.sin(a); o, z = np.ones_like(a), np.zeros_like(a)
    m = {'X': [[o, z, z], [z, c, -s], [z, s, c]], 'Y': [[c, z, s], [z, o, z], [-s, z, c]], 'Z': [[c, -s, z], [s, c, z], [z, z, o]]}[axis]
    return np.moveaxis(np.array(m), -1, 0)

class BVH:
    def __init__(self, path):
        self.names, self.parent, self.offset, self.chan = [], [], [], []
        stack, tok, i = [], open(path).read().split(), 0
        while tok[i] != 'MOTION':
            w = tok[i]
            if w in ('ROOT', 'JOINT', 'End'):
                nm = tok[i + 1] if w != 'End' else self.names[stack[-1]] + '_end'
                self.names.append(nm); self.parent.append(stack[-1] if stack else -1); self.offset.append([0, 0, 0]); self.chan.append([]); cur = len(self.names) - 1; i += 2
            elif w == '{': stack.append(cur); i += 1
            elif w == '}': stack.pop(); i += 1
            elif w == 'OFFSET': self.offset[stack[-1]] = [float(x) for x in tok[i + 1:i + 4]]; i += 4
            elif w == 'CHANNELS': n = int(tok[i + 1]); self.chan[stack[-1]] = tok[i + 2:i + 2 + n]; i += 2 + n
            else: i += 1
        k = tok.index('Frames:', i); self.n = int(tok[k + 1]); self.dt = float(tok[k + 4])
        self.data = np.array(tok[k + 5:], dtype=float).reshape(self.n, -1); self.offset = np.array(self.offset)
    def fk(self, frames=None):
        """回傳 pos[格, 關節, 3]（公尺）與 R[格, 關節, 3, 3]。"""
        d = self.data if frames is None else self.data[frames]; F = len(d); J = len(self.names)
        P, R, c = np.zeros((F, J, 3)), np.zeros((F, J, 3, 3)), 0
        for j in range(J):
            r, t = np.tile(np.eye(3), (F, 1, 1)), np.tile(self.offset[j], (F, 1))
            for ch in self.chan[j]:
                v = d[:, c]; c += 1
                if ch.endswith('position'): t[:, 'XYZ'.index(ch[0])] = v if self.parent[j] < 0 else t[:, 'XYZ'.index(ch[0])] + v
                else: r = r @ rot(ch[0], v)
            p = self.parent[j]
            if p < 0: P[:, j], R[:, j] = t, r
            else: P[:, j] = P[:, p] + np.einsum('fij,fj->fi', R[:, p], t); R[:, j] = R[:, p] @ r
        return P * SCALE, R
