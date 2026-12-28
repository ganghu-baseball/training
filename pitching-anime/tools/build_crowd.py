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
SS = 2; big = im.resize((W * SS, H * SS), Image.LANCZOS); d = ImageDraw.Draw(big)
SHIRT = [((232, 230, 224), 34), ((34, 46, 78), 24), ((214, 112, 52), 9), ((150, 52, 50), 5), ((92, 128, 164), 7), ((204, 178, 98), 2), ((62, 64, 70), 12), ((112, 136, 108), 2), ((176, 180, 186), 10), ((196, 146, 156), 2)]
pc = np.array([c for _, c in SHIRT], float); pc /= pc.sum(); SKIN = [(232, 184, 148), (214, 160, 122), (196, 140, 104)]; HAIR = [(30, 24, 22), (44, 34, 28), (26, 38, 72), (235, 110, 34), (240, 238, 232)]
n = 0
for band, rowh, fill in ((UP, 11.0, 0.80), (LOW, 12.0, 0.90)):
    xs = np.array([b[0] for b in band]) * k; t0 = np.array([b[1] for b in band]) * k; t1 = np.array([b[2] for b in band]) * k
    rows = int((t1 - t0).max() / rowh)
    for q in range(rows + 1):                      # 從最上排（最遠）畫到最前排
        x = r.rand() * 6
        while x < W - 4:
            a, b = np.interp(x, xs, t0), np.interp(x, xs, t1); y = b - (rows - q) * rowh + r.randn() * 0.7; x0 = x; x += 6.6 + r.rand() * 1.6
            if y < a + 5 or y > b + 1 or r.rand() > fill: continue
            c = blur[int(min(H - 1, y - 3)), int(x0)]; lum = c.mean()
            if c[0] > c[2] + 0.035 or lum > 0.86 or lum < 0.045: continue      # 走道（黃色）、玻璃與天空（很亮）、洞口（很暗）
            s = 0.92 + r.rand() * 0.22; lit = np.clip(0.30 + 1.55 * shade[int(y - 3), int(x0)], 0.35, 1.18) * (0.88 + r.rand() * 0.2); col = lambda v: tuple(int(min(255, u * lit)) for u in v); X, Y = x0 * SS, y * SS; u = SS * s
            sh = SHIRT[r.choice(len(SHIRT), p=pc)][0]; sk = SKIN[r.randint(3)]; ha = HAIR[r.choice(5, p=[.38, .2, .24, .08, .10])]
            w_ = 2.7 + 0.5 * r.rand(); lean = r.randn() * 0.35 * u; dk = tuple(v * 0.52 for v in sh)
            d.polygon([(X - w_ * u, Y + 2 * u), (X - w_ * u, Y - 5.0 * u), (X - 1.5 * u + lean, Y - 6.9 * u), (X + 1.5 * u + lean, Y - 6.9 * u), (X + w_ * u, Y - 5.0 * u), (X + w_ * u, Y + 2 * u)], fill=col(sh))
            d.polygon([(X + 0.9 * u, Y + 2 * u), (X + 1.4 * u + lean, Y - 6.6 * u), (X + w_ * u, Y - 5.0 * u), (X + w_ * u, Y + 2 * u)], fill=col(tuple(v * 0.76 for v in sh)))      # 背光側
            d.rectangle([X - w_ * u, Y - 0.9 * u, X + w_ * u, Y + 2 * u], fill=col(dk)); d.rectangle([X - 1.4 * u, Y - 2.4 * u, X + 1.2 * u, Y - 0.9 * u], fill=col(sk)); X += lean                 # 腿與放在腿上的手
            if r.rand() < 0.16:                    # 舉手、拍手的人
                sg = 1 if r.rand() < 0.5 else -1; d.line([X + sg * 2.6 * u, Y - 5 * u, X + sg * 4.0 * u, Y - 12.4 * u], fill=col(sk), width=int(1.5 * u))
            d.ellipse([X - 1.75 * u, Y - 11.0 * u, X + 1.75 * u, Y - 6.3 * u], fill=col(sk)); d.pieslice([X - 1.95 * u, Y - 11.5 * u, X + 1.95 * u, Y - 7.4 * u], 180, 360, fill=col(ha)); n += 1
B = np.asarray(big.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.55))).astype(float) / 255
def grade(Z, sky):                                # 天空：更藍、更乾淨；看台：亮一點、暖一點
    lum = Z.mean(2, keepdims=True); S = np.clip(lum + (Z - lum) * 1.55, 0, 1); S = S * np.array([0.90, 1.0, 1.10]); S = np.clip(S, 0, 1) ** 0.94; G = np.clip(Z, 0, 1) ** 0.80; G = np.clip(lum ** 0.8 + (G - lum ** 0.8) * 1.12, 0, 1) * np.array([1.04, 1.01, 0.97]); return np.clip(S * sky + G * (1 - sky), 0, 1)
# 天空的遮罩：每一直行從上往下，碰到屋頂（變暗）為止
g = np.asarray(im.convert('L')).astype(float); m = np.zeros((H, W)); roof = np.array([next((y for y in range(20, 340) if g[y, x] < 126), 250) for x in range(W)]); roof = np.array([np.median(roof[max(0, i - 25):i + 26]) for i in range(W)])
for x in range(W): m[:int(roof[x]), x] = 1
m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6))).astype(float)[..., None] / 255
Image.fromarray((grade(B, m) * 255).astype(np.uint8)).save(OUT + '/stands.jpg', quality=90)
s = np.asarray(Image.open(SRC + '/sky_orig.jpg').convert('RGB')).astype(float) / 255; Image.fromarray((grade(s, np.ones(s.shape[:2] + (1,))) * 255).astype(np.uint8)).save(OUT + '/sky.jpg', quality=92); print('people', n)
