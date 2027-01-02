#!/usr/bin/env python3
"""chunkstart.mjs 存下來的成對畫面：差異只有四捨五入雜訊的刪掉，真的不一樣的列出來。
用法：python3 tools/chunkstart_diff.py outdir [門檻像素數=300]
A = 直接跳到那個時間；B = 從場景開頭連續算過來。兩者應該一樣；不一樣代表場景裡有「只在前面設定一次」的狀態。"""
import sys, glob, os, re
import numpy as np
from PIL import Image

root = sys.argv[1]
th = int(sys.argv[2]) if len(sys.argv) > 2 else 300
found = 0
for a in sorted(glob.glob(os.path.join(root, '*_A.png')), key=lambda p: (int(re.search(r'k(\d+)_', os.path.basename(p)).group(1)), p)):
    b = a[:-6] + '_B.png'
    if not os.path.exists(b):
        continue
    x = np.asarray(Image.open(a).convert('RGB')).astype(np.int16)
    y = np.asarray(Image.open(b).convert('RGB')).astype(np.int16)
    big = np.abs(x - y).max(axis=2) > 24
    n = int(big.sum())
    if n < th:
        os.remove(a); os.remove(b)
        continue
    ys, xs = np.nonzero(big)
    found += 1
    print(f"{os.path.basename(a)[:-6]:20s} {n:8d} px differ, box {(int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max()))}")
print('no real differences' if not found else f'{found} frame pair(s) differ: compare the _A / _B images in {root}')
