#!/usr/bin/env python3
"""看台坐滿觀眾、天空調藍：讀乾淨的全景（FIELD_CLEAN 裡的 stands_empty.jpg、sky_orig.jpg），輸出 assets/field/stands.jpg、sky.jpg
觀眾是一個一個畫上去的小人（頭、上衣、手臂、帽子），大小依距離換算；走道、出入口、玻璃不坐人。"""
import os, sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
SRC = os.environ['FIELD_CLEAN']; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'field')
im = Image.open(SRC + '/stands_empty.jpg').convert('RGB'); W, H = im.size; A = np.asarray(im).astype(float) / 255; r = np.random.RandomState(8)
# 看台座位區的上下緣（全景 4000×400 的座標：x, 上緣, 下緣）
LOW = [(0, 299, 352), (200, 299, 351), (420, 299, 350), (640, 304, 350), (900, 303, 350), (1150, 303, 350), (1330, 307, 350), (1500, 316, 348), (1690, 296, 349), (1800, 304, 349), (1850, 326, 349), (1880, 349, 349),
       (2100, 352, 352), (2130, 330, 350), (2230, 298, 344), (2400, 300, 346), (2560, 306, 349), (2720, 308, 350), (2940, 306, 351), (3150, 307, 351), (3400, 306, 351), (3600, 303, 352), (3800, 299, 353), (4000, 298, 353)]
UP = [(0, 193, 225), (160, 196, 227), (320, 203, 238), (480, 213, 244), (700, 222, 249), (930, 222, 247), (1200, 222, 247), (1400, 222, 249), (1600, 206, 238), (1750, 200, 232), (1900, 200, 228),
      (2080, 206, 226), (2300, 212, 236), (2500, 224, 248), (2800, 226, 252), (3150, 226, 252), (3400, 224, 250), (3560, 212, 243), (3720, 200, 234), (3900, 194, 226), (4000, 193, 225)]
k = W / 4000; blur = np.asarray(im.filter(ImageFilter.GaussianBlur(2.2))).astype(float) / 255; shade = np.asarray(im.convert('L').filter(ImageFilter.GaussianBlur(26))).astype(float) / 255
Z2 = 2; SS = 2; Q = Z2 * SS                             # 輸出是原圖的兩倍大（左右各一張），畫的時候再放大兩倍
W2, H2 = W * Z2, H * Z2; big = im.resize((W2, H2), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.6, 60, 2)).resize((W2 * SS, H2 * SS), Image.BILINEAR); d = ImageDraw.Draw(big)
SHIRT = [((226, 224, 218), 22), ((38, 48, 76), 17), ((52, 54, 60), 17), ((150, 154, 160), 11), ((92, 118, 150), 8), ((206, 108, 54), 5), ((142, 50, 48), 5), ((196, 184, 158), 5), ((96, 112, 92), 3), ((186, 150, 156), 3), ((120, 96, 82), 3), ((206, 178, 100), 1.5)]
PANTS = [(48, 58, 82), (40, 42, 48), (120, 106, 86), (70, 76, 88), (28, 30, 36)]
pc = np.array([c for _, c in SHIRT], float); pc /= pc.sum(); SKIN = [(232, 186, 152), (216, 164, 128), (198, 146, 110), (170, 120, 90)]; HAIR = [(26, 22, 20), (38, 30, 26), (58, 42, 32), (92, 88, 86)]; CAP = [(30, 42, 78), (30, 32, 36), (222, 220, 214), (206, 100, 40), (120, 40, 40)]
crowd = np.interp(np.arange(W), np.linspace(0, W, 260), r.rand(260)); n = 0
def person(X, Y, u, lit):                               # X、Y：座位（腰的高度）、u：一個單位幾個像素；光從左上方來
    j = lambda c, v=0.10: tuple(np.clip(np.array(c) * (1 + r.randn(3) * 0.03) * (1 + r.randn() * v), 0, 255)); col = lambda c, k=1.0: tuple(int(min(255, max(0, v * lit * k))) for v in c)
    sh, sk, pa = j(SHIRT[r.choice(len(SHIRT), p=pc)][0]), j(SKIN[r.choice(4, p=[.36, .36, .2, .08])], 0.05), j(PANTS[r.randint(5)]); ha = j(HAIR[r.choice(4, p=[.5, .26, .14, .10])])
    w = 2.35 + 0.65 * r.rand(); tall = 0.92 + 0.18 * r.rand(); lean = r.randn() * 0.45; pose = r.rand(); P = lambda x, y: (X + x * u, Y - y * tall * u); tw = lambda v: max(1, int(round(v * u)))
    d.ellipse([X - (w + 0.9) * u, Y - 6.4 * u, X + (w + 1.5) * u, Y + 1.6 * u], fill=col((30, 32, 38), 0.75))                       # 椅背上的影子
    for sg in (-1, 1): d.line([P(sg * 0.8, 0.2), P(sg * (1.3 + 0.5 * r.rand()), -1.5)], fill=col(pa, 0.92 if sg < 0 else 0.66), width=tw(1.7)); d.line([P(sg * 1.5, -1.4), P(sg * 1.4, -3.6)], fill=col(pa, 0.52), width=tw(1.2))
    d.polygon([P(-w * 0.86, -0.3), P(-w + lean * 0.6, 4.2), P(-w * 0.72 + lean, 5.6), P(-0.8 + lean, 6.3), P(0.8 + lean, 6.3), P(w * 0.72 + lean, 5.6), P(w + lean * 0.6, 4.2), P(w * 0.86, -0.3)], fill=col(sh, 0.92))
    d.polygon([P(0.5, -0.3), P(0.9 + lean, 6.0), P(w * 0.72 + lean, 5.6), P(w + lean * 0.6, 4.2), P(w * 0.86, -0.3)], fill=col(sh, 0.64)); d.polygon([P(-w * 0.9 + lean, 5.0), P(-w * 0.6 + lean, 5.75), P(-0.8 + lean, 6.3), P(-0.7 + lean, 5.5)], fill=col(sh, 1.18))
    if r.rand() < 0.22: c2 = j(SHIRT[r.choice(len(SHIRT), p=pc)][0]); d.polygon([P(-0.7 + lean, 6.2), P(0.7 + lean, 6.2), P(0.45, -0.2), P(-0.45, -0.2)], fill=col(c2, 0.86))                    # 外套裡面的衣服
    long_ = r.rand() < 0.35; fa = sh if long_ else sk
    for sg in (-1, 1):
        kk = 0.96 if sg < 0 else 0.62; s0 = P(sg * w * 0.88 + lean, 4.9)
        if pose < 0.07: e, h = P(sg * (w + 0.9), 7.6), P(sg * (w + 0.3 + 0.8 * r.rand()), 11.2 + r.rand())                                     # 舉手歡呼
        elif pose < 0.20: e, h = P(sg * (w + 0.5), 2.7), P(sg * 0.35 + lean, 4.2)                                                             # 拍手
        elif pose < 0.30 and sg > 0: e, h = P(w + 0.3, 2.6), P(1.0 + lean, 6.6)                                                             # 喝飲料、拿手機
        elif pose < 0.45: e, h = P(sg * (w + 0.1), 2.4), P(-sg * 0.9, 2.7)                                                                  # 手抱胸
        else: e, h = P(sg * (w + 0.35), 2.0), P(sg * (0.5 + 0.6 * r.rand()), 0.3 + 0.5 * r.rand())                                          # 手放腿上
        d.line([s0, e], fill=col(sh, kk), width=tw(1.35)); d.line([e, h], fill=col(fa, kk * 0.98), width=tw(1.0)); d.ellipse([h[0] - 0.55 * u, h[1] - 0.55 * u, h[0] + 0.55 * u, h[1] + 0.55 * u], fill=col(sk, kk))
    hx, hy = lean * 1.25 + r.randn() * 0.15, 8.2; rx, ry = 1.42, 1.85; d.line([P(hx * 0.9, 6.0), P(hx, 7.0)], fill=col(sk, 0.62), width=tw(1.25)); E = lambda x0, y0, x1, y1: [X + x0 * u, Y - y1 * tall * u, X + x1 * u, Y - y0 * tall * u]
    if r.rand() < 0.30: d.ellipse(E(hx - rx - 0.45, hy - 3.2, hx + rx + 0.45, hy + ry + 0.30), fill=col(ha, 0.9))                              # 長頭髮
    d.ellipse(E(hx - rx, hy - ry, hx + rx, hy + ry), fill=col(sk, 1.02)); d.chord(E(hx - rx, hy - ry, hx + rx, hy + ry), -62, 62, fill=col(sk, 0.70)); d.line([P(hx - 0.85, hy + 0.25), P(hx + 0.95, hy + 0.25)], fill=col(sk, 0.56), width=tw(0.45)); d.line([P(hx - 0.35, hy - 0.95), P(hx + 0.45, hy - 0.95)], fill=col((150, 84, 74), 0.8), width=tw(0.28))
    if r.rand() < 0.34: c = j(CAP[r.choice(5, p=[.40, .20, .18, .14, .08])]); d.pieslice(E(hx - rx - 0.12, hy - 1.2, hx + rx + 0.12, hy + ry + 0.25), 180, 360, fill=col(c)); d.pieslice(E(hx - 0.2, hy - 1.0, hx + rx + 0.12, hy + ry + 0.15), 270, 360, fill=col(c, 0.68)); d.line([P(hx - rx - 0.25, hy + 0.62), P(hx + rx + 0.25, hy + 0.62)], fill=col(c, 0.50), width=tw(0.55))
    else: d.pieslice(E(hx - rx - 0.10, hy - 1.3, hx + rx + 0.10, hy + ry + 0.22), 176, 364, fill=col(ha)); d.arc(E(hx - rx * 0.8, hy - 0.8, hx + rx * 0.5, hy + ry), 200, 285, fill=col(ha, 1.9), width=tw(0.35))
for band, rowh, fill in ((UP, 11.0, 0.86), (LOW, 12.0, 0.95)):
    xs = np.array([b[0] for b in band]) * k; t0 = np.array([b[1] for b in band]) * k; t1 = np.array([b[2] for b in band]) * k
    rows = int((t1 - t0).max() / rowh)
    for q in range(rows + 1):                      # 從最上排（最遠）畫到最前排
        x = r.rand() * 6
        while x < W - 4:
            a, b = np.interp(x, xs, t0), np.interp(x, xs, t1); y = b - (rows - q) * rowh + r.randn() * 0.5; x0 = x; x += 6.4 + r.rand() * 1.3
            if y < a + 5 or y > b + 1 or r.rand() > fill * (0.72 + 0.42 * crowd[int(x0)]): continue
            c = blur[int(min(H - 1, y - 3)), int(x0)]; lum = c.mean()
            if c[0] > c[2] + 0.035 or lum > 0.86 or lum < 0.045: continue      # 走道（黃色）、玻璃與天空（很亮）、洞口（很暗）
            person(x0 * Q, y * Q, Q * (0.96 + r.rand() * 0.16), np.clip(0.30 + 1.45 * shade[int(y - 3), int(x0)], 0.34, 1.10) * (0.94 + r.rand() * 0.12)); n += 1
B = np.asarray(big.resize((W2, H2), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.6))).astype(np.float32) / 255
def grade(Z, sky):                                # 天空：更藍、更乾淨；看台：亮一點、暖一點
    lum = Z.mean(2, keepdims=True); S = np.clip(lum + (Z - lum) * 1.55, 0, 1); S = S * np.array([0.90, 1.0, 1.10]); S = np.clip(S, 0, 1) ** 0.94; G = np.clip(Z, 0, 1) ** 0.80; G = np.clip(lum ** 0.8 + (G - lum ** 0.8) * 1.12, 0, 1) * np.array([1.04, 1.01, 0.97]); return np.clip(S * sky + G * (1 - sky), 0, 1)
# 天空的遮罩：每一直行從上往下，碰到屋頂（變暗）為止
g = np.asarray(im.convert('L')).astype(float); m = np.zeros((H, W), np.float32); roof = np.array([next((y for y in range(20, 340) if g[y, x] < 126), 250) for x in range(W)]); roof = np.array([np.median(roof[max(0, i - 25):i + 26]) for i in range(W)])
for x in range(W): m[:int(roof[x]), x] = 1
m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).resize((W2, H2), Image.BICUBIC).filter(ImageFilter.GaussianBlur(3.2))).astype(np.float32)[..., None] / 255
for i, f in enumerate(('stands_a', 'stands_b')): Image.fromarray((grade(B[:, i * W:(i + 1) * W], m[:, i * W:(i + 1) * W]) * 255).astype(np.uint8)).save(f'{OUT}/{f}.jpg', quality=90)
if os.path.exists(OUT + '/stands.jpg'): os.remove(OUT + '/stands.jpg')      # 舊的單張（解析度一半）
s = np.asarray(Image.open(SRC + '/sky_orig.jpg').convert('RGB')).astype(float) / 255; Image.fromarray((grade(s, np.ones(s.shape[:2] + (1,))) * 255).astype(np.uint8)).save(OUT + '/sky.jpg', quality=92); print('people', n)
