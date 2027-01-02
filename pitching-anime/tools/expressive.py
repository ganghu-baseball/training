"""讓旁白的語氣更有起伏（不改長度，所以時間軸不用重排）。

合成出來的聲音音高起伏偏小，聽起來像在念稿。這裡用 Praat 的 PSOLA 把每一句的音高曲線
以該句的中位數為中心放大（預設 1.4 倍）、問句句尾再往上揚一點、驚嘆句整句稍微提高，
音高被拉高的字同時稍微加重。音色與語速都不變。

用法：python3 tools/expressive.py build/audio_raw build/audio [--k 1.4]
  build/audio_raw：tts.py 的原始輸出（含 tts.json）；結果寫到 build/audio
"""
import json, os, re, sys
import numpy as np, soundfile as sf
import parselmouth
from parselmouth.praat import call

K = float(sys.argv[sys.argv.index("--k") + 1]) if "--k" in sys.argv else 1.4
SHIFT = 0.3            # 整體提高一點點（半音），聽起來比較有精神
FLOOR, CEIL = 65, 300  # 找音高的範圍（Hz）


def reshape(x, sr, text):
    """x：一句話的聲音；text：這句的字（看結尾的標點決定句尾怎麼走）。"""
    dur = len(x) / sr
    if dur < 0.5:
        return x
    snd = parselmouth.Sound(x.astype(np.float64), sampling_frequency=sr)
    manip = call(snd, "To Manipulation", 0.01, FLOOR, CEIL)
    pt = call(manip, "Extract pitch tier")
    n = call(pt, "Get number of points")
    if n < 10:
        return x
    ts = np.array([call(pt, "Get time from index", i + 1) for i in range(n)])
    fs = np.array([call(pt, "Get value at index", i + 1) for i in range(n)])
    med = np.median(fs)
    st = 12 * np.log2(fs / med)
    ok = np.abs(st) < 6.5                       # 離太遠的多半是抓錯八度，不去放大它
    k = K * (1.12 if text.rstrip("」』").endswith("！") else 1.0)
    new = np.where(ok, st * k, st) + SHIFT
    t_end = ts[-1]
    if text.rstrip("」』").endswith("？"):       # 問句：最後 0.45 秒往上揚
        new += 1.6 * np.clip((ts - (t_end - 0.45)) / 0.45, 0, 1) ** 1.5
    elif text.rstrip("」』").endswith("！"):     # 驚嘆句：開頭多一點力道
        new += 0.7 * np.clip(1 - ts / 0.6, 0, 1)
    new = np.clip(new, -9, 9)
    pt2 = call("Create PitchTier", "p", 0, dur)
    for t, s_ in zip(ts, new):
        call(pt2, "Add point", float(t), float(med * 2 ** (s_ / 12)))
    call([pt2, manip], "Replace pitch tier")
    y = call(manip, "Get resynthesis (overlap-add)").values[0].astype(np.float32)
    if len(y) != len(x):
        y = np.pad(y, (0, max(0, len(x) - len(y))))[:len(x)]
    # 音高被拉高的地方同時稍微加重（最多 ±1.8 dB），變化平滑
    d = np.interp(np.arange(len(y)) / sr, ts, np.where(ok, new - SHIFT - st, 0.0))
    w = int(0.06 * sr); ker = np.hanning(w); ker /= ker.sum()
    g = 10 ** (np.clip(0.32 * np.convolve(d, ker, "same"), -1.8, 1.8) / 20)
    return (y * g).astype(np.float32)


def sentences(meta_line, total):
    """用字幕分段的時間找出每一句的範圍（句與句之間隔 0.3 秒的靜音）。"""
    ch = meta_line["chunks"]
    spans, cur = [], None
    for c in ch:
        if cur is None:
            cur = [c["t0"], c["t1"], c["text"]]
        elif c["t0"] - cur[1] > 0.2:
            spans.append(cur); cur = [c["t0"], c["t1"], c["text"]]
        else:
            cur[1] = c["t1"]; cur[2] += c["text"]
    if cur:
        spans.append(cur)
    return spans


def main():
    src, dst = sys.argv[1], sys.argv[2]
    os.makedirs(dst, exist_ok=True)
    meta = json.load(open(os.path.join(src, "tts.json"), encoding="utf-8"))
    n = 0
    for sid, lines in meta.items():
        for ln in lines:
            x, sr = sf.read(os.path.join(src, ln["file"]), dtype="float32")
            # 這一行的原文（含標點）用來判斷每句的結尾
            say = ln.get("say", "")
            ends = re.findall(r"[^。！？]+[。！？]?", say)
            spans = sentences(ln, len(x) / sr)
            y = x.copy()
            for i, (t0, t1, _) in enumerate(spans):
                a, b = max(0, int((t0 - 0.02) * sr)), min(len(x), int((t1 + 0.02) * sr))
                text = ends[i] if len(ends) == len(spans) else say
                y[a:b] = reshape(x[a:b], sr, text.strip())
            peak = float(np.abs(y).max()) or 1.0
            y = (y / peak * 0.89).astype(np.float32)
            sf.write(os.path.join(dst, ln["file"]), y, sr)
            n += 1
    json.dump(meta, open(os.path.join(dst, "tts.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{n} lines → {dst} (k={K})")


if __name__ == "__main__":
    main()
