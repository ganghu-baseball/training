#!/usr/bin/env python3
"""找出旁白每一句開頭多出來的小聲雜音（像「嗯」的氣音），可選擇原地靜音。
時間長度不變，所以時間軸和已經算好的畫面都不用動，只要重新混音。
用法：python3 tools/voice_lead_scan.py build/audio [--fix]"""
import sys, glob, os, numpy as np, soundfile as sf

def envelope(y, sr, win=0.02):
    w = int(sr * win)
    n = len(y) // w
    return np.sqrt((y[:n * w].reshape(n, w) ** 2).mean(axis=1)), w

def find(y, sr):
    """回傳 (開頭要靜音到第幾個取樣, 結尾從第幾個取樣開始靜音)；沒有就是 (0, len)。
    條件：雜音要比正常語音小很多、持續 0.1 秒以上，而且和語音之間有一小段停頓。"""
    env, w = envelope(y, sr)
    if len(env) < 20: return 0, len(y)
    loud = np.percentile(env, 90)
    hi, lo, mid = loud * 0.30, loud * 0.05, loud * 0.07
    head, tail = 0, len(y)
    s0 = int(np.argmax(env > hi))                        # 第一個真正的音，再往回走到它開始的地方
    while s0 > 0 and env[s0 - 1] > lo: s0 -= 1
    pre = env[:s0]
    if len(pre) and (pre > mid).sum() * 0.02 >= 0.1 and pre.max() < loud * 0.45:
        head = s0 * w
    # 結尾不處理：句尾的輕聲字（「倒」「踩」）音量也很小，靜音會把字吃掉
    return head, tail

def main():
    d = sys.argv[1]; fix = '--fix' in sys.argv; n = 0
    for f in sorted(glob.glob(os.path.join(d, '*.wav'))):
        y, sr = sf.read(f, dtype='float32')
        h, t = find(y, sr)
        if h == 0 and t == len(y): continue
        n += 1
        print(f"{os.path.basename(f):18s} 開頭靜音 {h/sr:.2f}s" + (f"、結尾從 {t/sr:.2f}s（全長 {len(y)/sr:.2f}s）" if t < len(y) else ""))
        if fix:
            if not os.path.exists(f + '.orig'): sf.write(f + '.orig', y, sr, format='WAV')
            fade = int(sr * 0.01)
            if h: y[:max(0, h - fade)] = 0; y[max(0, h - fade):h] *= np.linspace(0, 1, h - max(0, h - fade))
            if t < len(y): y[t + fade:] = 0; y[t:t + fade] *= np.linspace(1, 0, fade)
            sf.write(f, y, sr)
    print(f"{d}: {n} 句")
if __name__ == '__main__': main()
