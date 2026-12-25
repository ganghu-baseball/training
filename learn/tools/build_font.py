"""把 Noto Sans TC（SIL OFL 1.1）縮成圖表用的小字型：Big5 常用字 5401 字＋標點＋英數。
用法：python tools/build_font.py <NotoSansTC_400Regular.ttf> <NotoSansTC_700Bold.ttf>"""
import sys
from fontTools import subset
from fontTools.ttLib import TTFont
chars = set()
for hi in range(0xA1, 0xC7):
    for lo in [*range(0x40, 0x7F), *range(0xA1, 0xFF)]:
        try: chars.add(bytes([hi, lo]).decode("big5"))
        except UnicodeDecodeError: pass
chars |= {chr(c) for c in range(0x20, 0x250)} | set("裏嘅鷗堃峯鈞瑄瑋瑀翊頎睿祐甯晧皓峻鋐暐傑峰羣犇燁煒淯彥柏丞宥禎→←↑↓─│±×÷≥≤≠∞°％～…—‧•◯●○▲▼★☆①②③④⑤⑥⑦⑧⑨")
for src, dst, style in zip(sys.argv[1:3], ("fonts/NotoSansTC.ttf", "fonts/NotoSansTC-Bold.ttf"), ("Regular", "Bold")):
    f = TTFont(src); o = subset.Options(); o.layout_features = []; o.hinting = False; o.name_IDs = [0, 1, 2, 3, 4, 6, 13, 14]; o.notdef_outline = True
    s = subset.Subsetter(o); s.populate(text="".join(chars)); s.subset(f)
    for r in f["name"].names:
        if r.nameID == 1: r.string = "Noto Sans TC"
        if r.nameID == 2: r.string = style
        if r.nameID == 4: r.string = "Noto Sans TC" + (" Bold" if style == "Bold" else "")
    f["OS/2"].usWeightClass = 700 if style == "Bold" else 400
    f.save(dst); print(dst, len(f.getGlyphOrder()))
