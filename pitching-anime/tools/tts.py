"""產生旁白語音。

預設：離線 Kokoro v1.1-zh（Apache-2.0）的內建聲音。
指定聲音：設定 VOICE_REF（一段 5–12 秒、單人、乾淨的參考錄音 wav）和 VOICE_REF_TEXT（那段錄音的逐字稿，
文字或檔案路徑），就改用 ZipVoice 以參考錄音的聲音來念（模型放在 models/zipvoice/）。
這個模式的讀音由 tools/g2p_zh.py 決定（需要 pypinyin）；念錯的字在那裡的對照表修正。

用法：python3 tools/tts.py build/script.json build/audio [--only sceneId,...]
輸出：每行一個 wav（24kHz）與 build/audio/tts.json（每行時長與字幕分段時間）
"""
import json, os, re, sys, time
import numpy as np, soundfile as sf, sherpa_onnx
from opencc import OpenCC

MODEL_DIR = os.environ.get("KOKORO_DIR", "models/kokoro-multi-lang-v1_1")
SPEAKER = int(os.environ.get("TTS_SPEAKER", "60"))
SPEED = float(os.environ.get("TTS_SPEED", "1.0"))
SENT_GAP = 0.30     # 同一行內句子之間的停頓（秒）
VOICE_REF = os.environ.get("VOICE_REF")
VOICE_REF_TEXT = os.environ.get("VOICE_REF_TEXT", "")
ZV_DIR = os.environ.get("ZIPVOICE_DIR", "models/zipvoice")
ZV_STEPS = int(os.environ.get("ZIPVOICE_STEPS", "4"))
t2s = OpenCC("t2s")

def make_tts():
    d = MODEL_DIR
    cfg = sherpa_onnx.OfflineTtsConfig(
        model=sherpa_onnx.OfflineTtsModelConfig(
            kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(
                model=f"{d}/model.onnx", voices=f"{d}/voices.bin", tokens=f"{d}/tokens.txt",
                data_dir=f"{d}/espeak-ng-data", dict_dir=f"{d}/dict",
                lexicon=f"{d}/lexicon-us-en.txt,{d}/lexicon-zh.txt"),
            num_threads=4),
        rule_fsts=f"{d}/date-zh.fst,{d}/phone-zh.fst,{d}/number-zh.fst",
        max_num_sentences=1)
    return sherpa_onnx.OfflineTts(cfg)

def make_clone():
    """用參考錄音的聲音念稿（ZipVoice 零樣本）。回傳 gen(text) -> (samples, sample_rate)。"""
    new, old = f"{ZV_DIR}/sherpa-onnx-zipvoice-distill-int8-zh-en-emilia", f"{ZV_DIR}/sherpa-onnx-zipvoice-distill-zh-en-emilia"
    fp32 = os.path.exists(f"{old}/fm_decoder.onnx")          # 有完整精度的模型就用它（聲音比較像）
    cfg = sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
        zipvoice=sherpa_onnx.OfflineTtsZipvoiceModelConfig(
            tokens=f"{new}/tokens.txt", lexicon=f"{new}/lexicon.txt", vocoder=f"{ZV_DIR}/vocos_24khz.onnx",
            encoder=f"{old}/text_encoder.onnx" if fp32 else f"{new}/encoder.int8.onnx",
            decoder=f"{old}/fm_decoder.onnx" if fp32 else f"{new}/decoder.int8.onnx"),
        num_threads=int(os.environ.get("TTS_THREADS", "4"))))
    if not cfg.validate():
        raise SystemExit("ZipVoice 模型設定有誤，請確認 models/zipvoice/ 內的檔案")
    tts = sherpa_onnx.OfflineTts(cfg)
    ref, ref_sr = sf.read(VOICE_REF, dtype="float32")
    if ref.ndim > 1: ref = ref[:, 0]
    ref_text = open(VOICE_REF_TEXT, encoding="utf-8").read().strip() if os.path.exists(VOICE_REF_TEXT) else VOICE_REF_TEXT
    if not ref_text:
        raise SystemExit("請用 VOICE_REF_TEXT 提供參考錄音的逐字稿")
    import g2p_zh                                             # 自己標音：破音字、變調、台灣讀音
    from pypinyin import lazy_pinyin
    ref_tokens = g2p_zh.tokens(ref_text)
    def synth(text, speed):
        g = sherpa_onnx.GenerationConfig()
        g.reference_audio = ref; g.reference_sample_rate = ref_sr; g.reference_text = ref_text
        g.num_steps = ZV_STEPS; g.speed = speed
        g.tokens = [ref_tokens, g2p_zh.tokens(text)]         # 第一組是參考錄音的讀音，後面每組是一句
        a = tts.generate("", g)
        return np.array(a.samples, dtype=np.float32), a.sample_rate
    # 每句念完用語音辨識核對一次（比對不含聲調的拼音）；多字、漏字或念糊就微調語速重念，取最接近的一次
    sv = "models/sense-voice"
    asr = None
    if os.environ.get("TTS_VERIFY", "1") == "1" and os.path.exists(f"{sv}/model.int8.onnx"):
        asr = sherpa_onnx.OfflineRecognizer.from_sense_voice(
            model=f"{sv}/model.int8.onnx", tokens=f"{sv}/tokens.txt", language="zh", use_itn=False, num_threads=2)
    def wrong(text, y, sr):
        want = [re.sub(r"\d", "", p) for _, p in g2p_zh.syllables(text) if p]
        x16 = np.interp(np.linspace(0, len(y) - 1, int(len(y) * 16000 / sr)), np.arange(len(y)), y).astype(np.float32)
        st = asr.create_stream(); st.accept_waveform(16000, x16); asr.decode_stream(st)
        got = lazy_pinyin(re.sub(r"[^\u4e00-\u9fff]", "", st.result.text))
        dp = list(range(len(got) + 1))
        for i in range(1, len(want) + 1):
            prev, dp[0] = dp[0], i
            for j in range(1, len(got) + 1):
                cur = dp[j]; dp[j] = min(dp[j] + 1, dp[j - 1] + 1, prev + (want[i - 1] != got[j - 1])); prev = cur
        return dp[-1]
    def gen(text):
        best = None
        for k in (1.0, 1.02, 0.98, 1.04):
            y, sr = synth(text, SPEED * k)
            if asr is None: return y, sr
            e = wrong(text, y, sr)
            if best is None or e < best[0]: best = (e, y, sr)
            if e == 0: break
        if best[0] >= 2: print(f"  ! 辨識與稿子差 {best[0]} 個音：{text}", flush=True)
        return best[1], best[2]
    return gen

PUNCT = str.maketrans({"，": ",", "。": ".", "？": "?", "！": "!", "：": ",", "；": ",", "、": ","})

def spoken_form(s):
    s = re.sub(r"[「」『』“”]", "", s)
    s = t2s.convert(s)
    return s.translate(PUNCT)

def split_sentences(s):
    parts = [x.strip() for x in re.findall(r"[^。！？]+[。！？]?", s)]
    out = []
    for p in parts:
        if not p: continue
        # 只剩引號或標點的片段（例如句號在引號裡面：「……。」）併回前一句
        if out and not re.search(r"[0-9A-Za-z\u4e00-\u9fff]", p): out[-1] += p
        else: out.append(p)
    return out

def trim(x, sr, thr=0.012, pad=0.04):
    a = np.abs(x)
    idx = np.where(a > thr)[0]
    if len(idx) == 0:
        return x
    s = max(0, idx[0] - int(pad * sr)); e = min(len(x), idx[-1] + int(pad * sr))
    return x[s:e]

def chunk_display(sentence, maxlen=24):
    """把一句字幕依逗號切成不超過 maxlen 字的小段。"""
    pieces = re.findall(r"[^，；：、]+[，；：、]?", sentence)
    out, cur = [], ""
    for p in pieces:
        if cur and len(cur) + len(p) > maxlen:
            out.append(cur); cur = p
        else:
            cur += p
    if cur:
        out.append(cur)
    return out

def visible_len(s):
    return len(re.sub(r"[，。？！：；、「」『』\s]", "", s)) + 0.6 * len(re.findall(r"[，；：、]", s))

def main():
    src, outdir = sys.argv[1], sys.argv[2]
    only = None
    if "--only" in sys.argv:
        only = set(sys.argv[sys.argv.index("--only") + 1].split(","))
    os.makedirs(outdir, exist_ok=True)
    script = json.load(open(src, encoding="utf-8"))
    meta_path = os.path.join(outdir, "tts.json")
    meta = json.load(open(meta_path, encoding="utf-8")) if os.path.exists(meta_path) else {}
    if VOICE_REF:
        gen = make_clone()
    else:
        tts = make_tts()
        def gen(text):
            g = tts.generate(spoken_form(text), sid=SPEAKER, speed=SPEED)
            return np.array(g.samples, dtype=np.float32), g.sample_rate
    t_start = time.time()
    for scene in script:
        sid = scene["id"]
        if only and sid not in only:
            continue
        lines_meta = []
        for i, line in enumerate(scene["lines"]):
            disp = line["t"]
            say = line.get("s", disp)
            disp_sents = split_sentences(disp)
            say_sents = split_sentences(say)
            if len(disp_sents) != len(say_sents):
                disp_sents, say_sents = [disp], [say]
            audio, chunks, t = [], [], 0.0
            sr = 24000
            for k, (ds, ss) in enumerate(zip(disp_sents, say_sents)):
                x, sr = gen(ss)
                x = trim(x, sr)
                dur = len(x) / sr
                # 句內依字數比例分配字幕時間
                parts = chunk_display(ds)
                w = [visible_len(p) for p in parts]; tot = sum(w) or 1
                acc = t
                for p, wi in zip(parts, w):
                    d = dur * wi / tot
                    chunks.append({"text": p.rstrip("，；：、"), "t0": round(acc, 3), "t1": round(acc + d, 3)})
                    acc += d
                audio.append(x); t += dur
                if k < len(say_sents) - 1:
                    audio.append(np.zeros(int(SENT_GAP * sr), dtype=np.float32)); t += SENT_GAP
            y = np.concatenate(audio) if audio else np.zeros(1, dtype=np.float32)
            peak = float(np.abs(y).max()) or 1.0
            y = (y / peak * 0.89).astype(np.float32)        # 統一響度峰值
            fn = f"{sid}_{i:02d}.wav"
            sf.write(os.path.join(outdir, fn), y, sr)
            lines_meta.append({"file": fn, "dur": round(len(y) / sr, 3), "chunks": chunks, "say": say})
            print(f"{sid:12s} #{i} {len(y)/sr:5.2f}s  {disp[:30]}", flush=True)
        meta[sid] = lines_meta
        json.dump(meta, open(meta_path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"done in {time.time()-t_start:.0f}s")

if __name__ == "__main__":
    main()
