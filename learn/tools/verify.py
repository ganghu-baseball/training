"""把每一課的範例、起始碼、解答都真的跑一遍。由 tools/verify.mjs 呼叫。"""
import json, os, sys, time
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(root, "js"))
os.environ["LEARN_FONTS"] = os.path.join(root, "fonts")
import base64, re, helpers as h
lessons = json.load(open(sys.argv[1], encoding="utf-8")); show = sys.argv[2] == "show"; shots = sys.argv[3] if len(sys.argv) > 3 else ""
os.chdir(os.path.join(root, "data")); bad = 0

def brief(r):
    t = r["stdout"].rstrip()
    if r["value"]:
        v = r["value"]
        if "html" in v:
            rows = [[re.sub("<[^>]+>", "", c) for c in re.findall(r"<t[hd][^>]*>(.*?)</t[hd]>", r, re.S)] for r in re.findall(r"<tr[^>]*>(.*?)</tr>", v["html"], re.S)]
            t += "\n[表] " + v["note"] + "\n" + "\n".join(" | ".join(r) for r in rows)
        else: t += "\n[值] " + v["text"]
    return t + (f"\n[圖 ×{len(r['images'])}]" if r["images"] else "") + (f"\n[錯誤] {r['error']['text']} | {r['error']['zh']}" if r["error"] else "")

for L in lessons:
    t0 = time.time(); ns = {"__name__": "__main__"}; n = 0
    def fail(msg):
        global bad; bad += 1; print(f"  ✗ {L['id']} {msg}")
    if L["setup"]:
        r = h.run(L["setup"], ns)
        if r["error"]: fail("setup: " + r["error"]["text"])
    for b in L["blocks"]:
        if b["t"] != "run": continue
        n += 1; r = h.run(b["code"], ns); want_err = "# 這段會出錯" in b["code"]
        if show: print(f"── {L['id']} run{n} {b['title']}\n{brief(r)}")
        if bool(r["error"]) != want_err: fail(f"run{n}: " + (r["error"]["text"] if r["error"] else "應該要出錯卻沒有"))
        if shots:
            for k, im in enumerate(r["images"]): open(f"{shots}/{L['id']}-run{n}-{k}.png", "wb").write(base64.b64decode(im))
    for ex in L["tries"]:
        a = h.check(ex["start"], ex["check"], L["setup"])
        if a["passed"]: fail(f"{ex['id']} 起始碼直接就過關了")
        r = h.check(ex["sol"], ex["check"], L["setup"])
        if show: print(f"── {ex['id']} {ex['title']} 解答\n{brief(r)}\n   " + " / ".join(("○" if c[0] else "×") + c[1] for c in r["checks"]) + f"\n   起始碼：{a['error']['text'] if a['error'] else [c[1] for c in a['checks'] if not c[0]]}")
        if not r["passed"]: fail(f"{ex['id']} 解答沒過：" + (r["error"]["text"] if r["error"] else str([c for c in r["checks"] if not c[0]])))
        if shots:
            for k, im in enumerate(r["images"]): open(f"{shots}/{ex['id']}-{k}.png", "wb").write(base64.b64decode(im))
    print(f"{L['id']} {L['title']}：{n} 段範例、{len(L['tries'])} 題練習、{len(L['quiz'])} 題選擇，{time.time() - t0:.1f}s")
print("全部通過" if not bad else f"有 {bad} 個問題"); sys.exit(bad > 0)
