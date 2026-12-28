#!/usr/bin/env python3
"""球場素材：把 Poly Haven（CC0）的實拍全景與材質，轉成引擎用的看台背景、天空、環境光、草皮、紅土。
用法：FIELD_SRC=<素材資料夾> python3 tools/build_field.py
  需要：pano/orlando.jpg、pano/st1.jpg（Tonemapped JPG 8k）、dl/orlando_stadium.hdr（2k）、dl/baseball_playground_{Diffuse,nor_gl}.jpg
"""
import os, numpy as np
from PIL import Image, ImageFilter, ImageDraw
Image.MAX_IMAGE_PIXELS = None
SRC = os.environ['FIELD_SRC']; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'field'); os.makedirs(OUT, exist_ok=True)
lin = lambda a: (np.asarray(a, np.float32) / 255) ** 2.2
srgb = lambda a: (np.clip(a, 0, 1) ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)

# ── 看台：仰角 -5 ~ 31 度的一整圈 ──
pano = Image.open(f'{SRC}/pano/orlando.jpg').convert('RGB'); W, H = pano.size; dg = H / 180
TOP, BOT = 31.0, -5.0
st = pano.crop((0, round((90 - TOP) * dg), W, round((90 - BOT) * dg))); d = ImageDraw.Draw(st)
oy = (TOP - 24) * dg; k = 2048 / 1730; q = W // 4                         # 下面的座標是在預覽圖（四段、每段寬 1730）上量的
def band(row, pts, col):                                                   # 沿著看台弧線的一條帶子，整條塗成同一個顏色（蓋掉廣告字）
    P = [((row * q) + x * k, oy + (a - row * 539) * k) for x, a, b in pts] + [((row * q) + x * k, oy + (b - row * 539) * k) for x, a, b in reversed(pts)]
    d.polygon(P, fill=col)
NAVY, STEEL, DARK = (27, 37, 66), (74, 80, 88), (40, 45, 54)
band(0, [(0, 259, 284), (100, 259, 287), (185, 260, 291), (370, 270, 301), (560, 283, 311), (700, 293, 317), (960, 306, 326), (1015, 312, 329), (1330, 306, 322), (1650, 297, 316)], NAVY)
band(1, [(1415, 862, 882), (1731, 861, 882)], DARK); band(2, [(0, 1400, 1422), (274, 1403, 1424)], DARK)
band(1, [(1372, 802, 815), (1731, 802, 815)], (52, 55, 60)); band(1, [(1500, 916, 930), (1731, 916, 930)], (45, 47, 52)); band(2, [(0, 1338, 1352), (314, 1344, 1358)], (52, 55, 60)); band(2, [(0, 1456, 1470), (196, 1458, 1472)], (45, 47, 52))
band(2, [(1170, 1391, 1408), (1480, 1384, 1401), (1731, 1382, 1399)], NAVY)
band(3, [(0, 1923, 1939), (680, 1932, 1950), (960, 1916, 1936), (1240, 1894, 1914), (1480, 1883, 1902), (1731, 1878, 1897)], NAVY)
def smear(row, x0, y0, x1, y1):                                            # 小標誌：用旁邊的顏色糊掉
    b = tuple(round(v) for v in (row * q + x0 * k, oy + (y0 - row * 539) * k, row * q + x1 * k, oy + (y1 - row * 539) * k)); r = st.crop(b); w, h = r.size
    a = np.asarray(r, float); e = np.concatenate([a[:, :2].reshape(-1, 3), a[:, -2:].reshape(-1, 3)]); st.paste(Image.fromarray((np.median(e, 0) + np.random.RandomState(1).randn(h, w, 1) * 3).clip(0, 255).astype(np.uint8)), b[:2])
for r_ in ((1, 1428, 938, 1500, 978), (1, 1604, 1014, 1652, 1046), (2, 226, 1482, 264, 1520), (2, 50, 1552, 84, 1588)): smear(*r_)
def heal(boxes, pad=5):                                                    # 足球門的柱子與橫桿：沿著短邊，用兩側的椅子／水泥補起來
    A = np.asarray(st, np.float32).copy(); rs = np.random.RandomState(4)
    for x0, y0, x1, y1 in boxes:
        x0, y0, x1, y1 = (round(v) for v in (x0, y0, x1, y1))
        if y1 - y0 > x1 - x0:                                               # 直的：左右各取一段，邊界漸層接起來
            w = x1 - x0; l, r = A[y0:y1, x0 - w:x0], A[y0:y1, x1:x1 + w]; u = np.linspace(0, 1, w)[None, :, None]; A[y0:y1, x0:x1] = l[:, ::-1] * (1 - u) + r[:, ::-1] * u
        else:                                                               # 橫的：上下各取一段
            h = y1 - y0; t, b = A[y0 - h:y0, x0:x1], A[y1:y1 + h, x0:x1]; u = np.linspace(0, 1, h)[:, None, None]; A[y0:y1, x0:x1] = t[::-1] * (1 - u) + b[::-1] * u
    st.paste(Image.fromarray(A.clip(0, 255).astype(np.uint8)))
heal([(1915.5, 672, 1921, 746), (2135.5, 672, 2142, 746), (1933, 681, 1943, 748), (2116, 681, 2126, 748), (1934, 680, 2125, 689),
      (6015, 682, 6024, 756), (6229, 682, 6240, 756), (6030, 686, 6041, 758), (6212, 686, 6223, 758), (6031, 687, 6222, 700)])
a = lin(st); a = a * np.array([1.06, 1.03, 0.98]) * 1.18; Image.fromarray(srgb(a / (1 + 0.10 * a))).save(f'{OUT}/stands.jpg', quality=88)
print('stands', st.size)
# ── 天空：31 ~ 90 度 ──
sk = pano.crop((0, 0, W, round((90 - TOP) * dg))).resize((2048, round((90 - TOP) * dg / 4)), Image.LANCZOS); Image.fromarray(srgb((lambda a: a / (1 + 0.10 * a))(lin(sk) * np.array([1.06, 1.03, 0.98]) * 1.18))).save(f'{OUT}/sky.jpg', quality=90)

# ── 環境光：把太陽本身拿掉（太陽由有影子的主光負責），存成 256×128 的半精度浮點 ──
import sys; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)))); 
def read_hdr(p):
    b = open(p, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); t = b[i:j].split(); H_, W_ = int(t[1]), int(t[3]); D = np.frombuffer(b, np.uint8, offset=j + 1); o = np.zeros((H_, W_, 4), np.uint8); n_ = 0
    for y in range(H_):
        n_ += 4
        for c in range(4):
            x = 0
            while x < W_:
                n = int(D[n_]); n_ += 1
                if n > 128: n -= 128; o[y, x:x + n, c] = D[n_]; n_ += 1
                else: o[y, x:x + n, c] = D[n_:n_ + n]; n_ += n
                x += n
    e = o[..., 3].astype(int); return o[..., :3].astype(np.float32) * np.where(e > 0, np.ldexp(1.0, e - 136), 0)[..., None].astype(np.float32)
h = read_hdr(f'{SRC}/dl/orlando_stadium.hdr'); l = h.mean(2); sy, sx = np.unravel_index(l.argmax(), l.shape); print('sun  az %.4f (0~1)  elev %.1f' % (sx / h.shape[1], 90 - sy / h.shape[0] * 180))
sky_l = np.median(l[:300]); h = h / sky_l; h = np.minimum(h, 6.0); h = h[:h.shape[0] // 8 * 8, :].reshape(128, 8, 256, 8, 3).mean((1, 3))
low = h[64:]; lum = low.mean(2, keepdims=True); h[64:] = low * 0.35 + lum * np.array([1.10, 0.86, 0.66]) * 0.75      # 地面反射：紅土的暖色
h[:64] = h[:64] * 0.62 + h[:64].mean(2, keepdims=True) * 0.38                         # 天光不要太藍（白球衣的陰影才不會發青）
print('env mean', h.mean((0, 1)).round(3)); np.concatenate([h, np.ones((128, 256, 1), np.float32)], 2)[::-1].astype('<f2').tofile(f'{OUT}/env.bin')

# ── 草皮：把全景照的地面投影成正上方看下去的樣子 ──
g = np.asarray(Image.open(f'{SRC}/pano/st1.jpg').convert('RGB'), np.float32); GH, GW = g.shape[:2]
def topdown(cx, cy, size, N, hcam=1.6):
    yy, xx = np.mgrid[0:N, 0:N]; X = cx + (xx / N - 0.5) * size; Y = cy + (yy / N - 0.5) * size; r = np.hypot(X, Y); az = np.arctan2(X, Y); el = np.arctan2(hcam, r)
    u = (0.5 + az / (2 * np.pi)) % 1 * GW; v = (0.5 + el / np.pi) * GH; u0 = np.floor(u).astype(int); v0 = np.clip(np.floor(v).astype(int), 0, GH - 2); fu, fv = (u - u0)[..., None], (v - v0)[..., None]
    p = lambda i, j: g[j, i % GW]; return (p(u0, v0) * (1 - fu) + p(u0 + 1, v0) * fu) * (1 - fv) + (p(u0, v0 + 1) * (1 - fu) + p(u0 + 1, v0 + 1) * fu) * fv
def blur(a, s): return np.asarray(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(s)), np.float32)
def tileable(a, m):                                                        # 邊緣交疊，做成可以無縫重複
    N = a.shape[0] - m; o = a[:N, :N].copy(); w = np.linspace(1, 0, m)[None, :, None]; w = w * w * (3 - 2 * w); o[:, :m] = a[:N, N:N + m] * w + a[:N, :m] * (1 - w)
    b = np.concatenate([a[N:N + m, :m] * 0, a[N:N + m, m:N]], 1); b[:, :m] = a[N:N + m, N:N + m] * w[:, :, :] + a[N:N + m, :m] * (1 - w); wv = w.transpose(1, 0, 2); o[:m] = b * wv + o[:m] * (1 - wv); return o
gr = topdown(0.0, 1.55, 1.9, 1280); gr = gr / np.maximum(blur(gr, 90), 8) * gr.mean((0, 1)); gr = tileable(gr, 256); print('grass mean', gr.mean((0, 1)).round())
gl = gr @ np.array([0.30, 0.59, 0.11]); rel = gr / gr.mean((0, 1)); rel = (gl / gl.mean())[..., None] * 0.88 + np.clip(rel, 0.4, 1.7) * 0.12; gr = rel * 128                                            # 存成「相對平均」：平均是 0.5，顏色由場地地圖決定
Image.fromarray(np.clip((gr - 128) * 1.05 + 128, 0, 255).astype(np.uint8)).save(f'{OUT}/grass.jpg', quality=90)
# ── 紅土 ──
di = np.asarray(Image.open(f'{SRC}/dl/baseball_playground_Diffuse.jpg').convert('RGB'), np.float32); dl_ = di.mean(2); dl_ = dl_ / np.maximum(blur(np.repeat(dl_[..., None], 3, 2), 160)[..., 0], 8); di = (dl_[..., None] * 0.9 + 0.1 * di / di.mean((0, 1))) * 128; Image.fromarray(np.clip((di - 128) * 2.6 + 128, 0, 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(f'{OUT}/dirt.jpg', quality=90)
Image.open(f'{SRC}/dl/baseball_playground_nor_gl.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS).save(f'{OUT}/dirt_n.jpg', quality=90)
open(f'{OUT}/LICENSE.md', 'w', encoding='utf8').write('''# 球場素材

`stands_a.jpg`、`stands_b.jpg`、`sky.jpg`、`env.bin`、`grass.jpg`、`dirt.jpg`、`dirt_n.jpg` 由 `tools/build_field.py`、`tools/build_crowd.py` 產生，原始素材來自 Poly Haven（https://polyhaven.com），授權為 **CC0（公眾領域）**：
`orlando_stadium`、`stadium_01`（全景）、`baseball_playground`（紅土）。看台上的廣告文字與標誌已塗掉。
''')
print({f: os.path.getsize(f'{OUT}/{f}') // 1024 for f in os.listdir(OUT)})
