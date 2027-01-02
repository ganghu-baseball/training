# 中文旁白 → ZipVoice 的拼音 token（聲母加 0、韻母帶聲調，例如「球」→ q0 iu2）。
# 以 pypinyin 為底，再用下面的對照表修正破音字（得、地、著、長、場…）與台灣慣用讀音。
import re
import opencc
from pypinyin import lazy_pinyin, load_phrases_dict, load_single_dict, Style
from pypinyin.contrib.tone_convert import to_initials, to_finals_tone3

_t2s = opencc.OpenCC("t2s")

# 單字預設讀音（詞典裡的詞仍然優先，例如「家長」「彈弓」）
load_single_dict({
    ord("得"): "de,dé,děi",
    ord("着"): "zhe,zhuó,zháo,zhāo",
    ord("场"): "chǎng,cháng",
    ord("长"): "cháng,zhǎng",
    ord("弹"): "tán,dàn",
    ord("倒"): "dǎo,dào",
    ord("切"): "qiē,qiè",
    ord("隻"): "zhī",
})

def _p(s):
    return [[x] for x in s.split()]

# 詞語讀音：左邊用簡體（隻、著保留原字以外都會先轉簡體）
PHRASES = {
    # 「地」當副詞尾
    "很快地": "hěn kuài de", "顺顺地": "shùn shùn de", "健康地": "jiàn kāng de",
    "聪明地": "cōng míng de", "用力地": "yòng lì de", "斜斜地": "xié xié de",
    "相反地": "xiāng fǎn de", "稳稳地": "wěn wěn de", "静静地": "jìng jìng de",
    "安静地": "ān jìng de", "慢慢地": "màn màn de", "轻轻地": "qīng qīng de",
    "自然地": "zì rán de", "稳定地": "wěn dìng de",
    # 「得」當「必須」
    "后脚得硬撑": "hòu jiǎo děi yìng chēng", "就得拚命": "jiù děi pīn mìng",
    # 「着」
    "贴着地板": "tiē zhe dì bǎn", "待着": "dāi zhe", "接着": "jiē zhe", "试着": "shì zhe",
    "跟着": "gēn zhe", "带着": "dài zhe", "看着": "kàn zhe", "急着": "jí zhe",
    "对着": "duì zhe", "照着": "zhào zhe", "顺着": "shùn zhe", "混着": "hùn zhe",
    # 其他破音字
    "长什么": "zhǎng shén me", "倒带": "dào dài", "会教": "huì jiāo",
    "教会身体": "jiāo huì shēn tǐ", "时间差": "shí jiān chā", "为准": "wéi zhǔn",
    "还没落地": "hái méi luò dì", "也都会": "yě dōu huì", "拚命": "pīn mìng",
    "最长大约": "zuì cháng dà yuē", "一场": "yī chǎng",
    # 台灣慣用讀音
    "研究": "yán jiù", "讲究": "jiǎng jiù", "短期": "duǎn qí", "稍微": "shāo wéi",
    "微微": "wéi wéi", "微弯": "wéi wān", "休息": "xiū xí", "作息": "zuò xí",
    "认识": "rèn shì", "夹角": "jiá jiǎo", "夹紧": "jiá jǐn", "换档": "huàn dǎng",
    "素质": "sù zhí", "品质": "pǐn zhí", "击掌": "jí zhǎng", "突然": "tú rán",
}
load_phrases_dict({k: _p(v) for k, v in PHRASES.items()})

PUNC = {"，": ",", "。": ".", "？": "?", "！": "!", "、": ",", "；": ",", "：": ",", "—": ",",
        ",": ",", ".": ".", "?": "?", "!": "!", ";": ",", ":": ","}
KEEP = {"隻": "隻", "著": "着"}          # 簡體會把這兩個字的讀音弄混，另外處理

def normalize(text):
    """字幕文字 → 送去標音的字串（簡體，隻/著 另外處理，T 念「踢」）。"""
    s = re.sub(r"[「」『』“”\s]", "", text).replace("T", "踢")
    out = _t2s.convert(s)
    if len(out) == len(s):
        out = "".join(KEEP.get(a, b) for a, b in zip(s, out))
    else:                                # 極少數詞組轉換會改變字數，退回逐字轉換
        out = "".join(KEEP.get(c, _t2s.convert(c)) for c in s)
    return out

NUM = "零〇一二三四五六七八九十百千万"

def _sandhi(chars, py):
    """變調：「一」「不」與連續第三聲。chars、py 是同一個標點段落裡的字與讀音。"""
    n = len(py)
    tone = lambda i: py[i][-1]
    for i, c in enumerate(chars):
        nxt = tone(i + 1) if i + 1 < n else None
        if c == "一" and py[i] in ("yi1", "yi2", "yi4"):
            prev, nc = (chars[i - 1] if i else ""), (chars[i + 1] if i + 1 < n else "")
            py[i] = "yi1"
            dec = prev == "点" and i >= 2 and chars[i - 2] in NUM          # 零點一
            if (nxt is None or prev == "第" or dec or (prev and prev in NUM) or nc in "到至的了吗呢吧"
                    or (nc and nc in NUM and nc not in "百千万")):
                continue                                   # 序數、數字串、句尾：念一聲
            if prev == nc and (i < 2 or chars[i - 2] != "一"): py[i] = "yi5"   # 按一按
            elif nxt == "4" or (nxt == "5" and nc == "个"): py[i] = "yi2"
            else: py[i] = "yi4"
        elif c == "不" and py[i] == "bu4" and nxt == "4":
            py[i] = "bu2"
    i = 0
    while i < n:                                           # 連續第三聲：兩兩一組，前面的變第二聲
        if tone(i) != "3": i += 1; continue
        j = i
        while j < n and tone(j) == "3": j += 1
        k = i
        while j - k >= 2:
            g = 3 if j - k == 3 else 2
            for m in range(k, k + g - 1): py[m] = py[m][:-1] + "2"
            k += g
        i = j
    return py

def syllables(text):
    """回傳 [(字或標點, 拼音或 None)]，拼音是帶數字聲調、已做變調的寫法。"""
    out = []
    for seg in re.findall(r"[\u4e00-\u9fff]+|[^\u4e00-\u9fff]", normalize(text)):
        if not re.match(r"[\u4e00-\u9fff]", seg):
            out.append((seg, None)); continue
        py = lazy_pinyin(seg, style=Style.TONE3, neutral_tone_with_five=True)
        if len(py) != len(seg):
            raise ValueError(f"標音字數不合：{seg} {py}")
        out += list(zip(seg, _sandhi(seg, py)))
    return out

def tokens(text):
    out = []
    for ch, py in syllables(text):
        if py is None:
            if ch in PUNC and (not out or out[-1] not in ",.?!"):
                out.append(PUNC[ch])
            continue
        i = to_initials(py, strict=False)
        f = to_finals_tone3(py, strict=False, neutral_tone_with_five=True)
        if i: out.append(i + "0")
        if f: out.append(f)
    if out and out[-1] not in ".?!":
        if out[-1] == ",": out[-1] = "."
        else: out.append(".")
    return out

if __name__ == "__main__":
    import sys
    for line in sys.argv[1:]:
        print(" ".join(f"{c}{p or ''}" for c, p in syllables(line)))
        print(" ".join(tokens(line)))
