"""人走到畫面最右邊被切到時：先用 layered_render.py 加 --ext=80 補算右邊那一條，再用這支切成小圖給播放器貼上。
用法：python edge_strip.py <out 資料夾> <鏡頭> <總格數> <從第幾格開始補算>；前面人還沒走到右邊的格子共用第一張"""
import os, sys
from PIL import Image
E, C, N, A = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
os.makedirs(f'{E}/{C}_s', exist_ok=True); im = {}
for i in range(N):
    j = max(i, A)
    if j not in im: im[j] = Image.open(f'{E}/{C}_x/{j:04d}.jpg').convert('RGB'); im[j] = im[j].crop((1912, 0, im[j].width, im[j].height))
    im[j].save(f'{E}/{C}_s/{i:04d}.jpg', quality=95, subsampling=0)
