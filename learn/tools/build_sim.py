"""產生模擬練習資料（不是真實比賽、不是真實球員）。
欄位名稱與代碼照「野球革命公開資料」的格式，學會的程式碼可以直接用在真檔案上。
用法：python tools/build_sim.py   （在 learn/ 資料夾執行）"""
import csv, json, math
import numpy as np

rng = np.random.default_rng(20261224)
YOUTH_SEED = 25
TEAMS = {"黑熊隊": "熊", "石虎隊": "虎", "藍鵲隊": "鵲", "雲豹隊": "豹", "穿山甲隊": "甲", "白海豚隊": "豚"}
PARK = {"黑熊隊": "高山球場", "石虎隊": "淺山球場", "藍鵲隊": "森林球場", "雲豹隊": "溪谷球場", "穿山甲隊": "丘陵球場", "白海豚隊": "海岸球場"}
LG_V = {"FF": 145.0, "SI": 143.0, "FC": 138.0, "SL": 129.0, "CU": 119.0, "CH": 130.0, "FO": 133.0}
WHIFF = {"FF": .17, "SI": .13, "FC": .21, "SL": .32, "CU": .29, "CH": .30, "FO": .35}
TARGET = {"FF": (0, 16), "SI": (12, -14), "FC": (-16, 2), "SL": (-30, -28), "CU": (-14, -44), "CH": (20, -40), "FO": (6, -50)}
DIST = 38.8  # 本壘到二壘（公尺）

def clip(x, a, b): return max(a, min(b, x))

def make_team(team):
    s = TEAMS[team]; t = {"name": team, "bat": [], "cat": [], "sp": [], "rp": []}
    for i in range(1, 11):
        t["bat"].append(dict(name=f"{s}打{i:02d}", hand="L" if rng.random() < .38 else "R", con=rng.normal(0, 1), pow=rng.normal(0, 1),
                             eye=rng.normal(0, 1), run=rng.normal(3.47, .075), go=clip(rng.gamma(2.0, .5), .1, 3)))
    for i in (1, 2):
        t["cat"].append(dict(name=f"{s}捕{i:02d}", hand="R", con=rng.normal(-.4, .7), pow=rng.normal(0, .8), eye=rng.normal(0, 1), run=3.68, go=.03,
                             ex=rng.normal(.735, .026), v=rng.normal(110, 2.4), frame=rng.normal(0, 1.6)))
    for role, n in (("sp", 5), ("rp", 5)):
        for i in range(1, n + 1):
            k = i if role == "sp" else i + 5
            hand = "L" if rng.random() < .30 else "R"
            sec = list(rng.permutation(["SL", "CU", "CH", "FO", "FC", "SI"]))[: 3 if role == "sp" else 2]
            if not set(sec) & {"SL", "CU"}: sec[0] = "SL"
            w = rng.dirichlet(np.array([5.5] + [2.0] * len(sec)))
            t[role].append(dict(name=f"{s}投{k:02d}", hand=hand, mix=dict(zip(["FF"] + sec, w)), dv=rng.normal(1.5 if role == "rp" else 0, 3.6),
                                stuff=rng.normal(0, 1), ctl=rng.normal(0, 1), tired=clip(rng.normal(.030, .014), .004, .07),
                                slide=rng.normal(.88, .062) - (.0 if hand == "R" else -.015)))
    return t

L = {t: make_team(t) for t in TEAMS}

def pick_type(p, b, s):
    ks = list(p["mix"]); w = np.array([p["mix"][k] for k in ks], float)
    if b > s: w[0] *= 1.6
    if s == 2: w[0] *= .72
    return ks[rng.choice(len(ks), p=w / w.sum())]

def pitch(p, bat, cat, b, s, npt):
    ty = pick_type(p, b, s)
    tired = p["tired"] * max(0, npt - 25)
    v = LG_V[ty] + p["dv"] - tired + rng.normal(0, 1.5)
    tx, ty_ = TARGET[ty]
    if p["hand"] == "L": tx = -tx
    if s == 2 and b < 3: tx, ty_ = tx * 1.45, ty_ * 1.30
    if b == 3: tx, ty_ = tx * .35, ty_ * .35
    sd = 47 - 2.6 * p["ctl"] - (9 if b == 3 else 0)
    x, y = tx + rng.normal(0, sd), ty_ + rng.normal(0, sd * 1.12)
    d = max(abs(x) - 50, abs(y) - 60)          # 離好球帶邊緣多遠（負的在裡面）
    if abs(x) > 40 and abs(y) > 48: d += 3
    inz = d <= 0
    if bat["hand"] == ("R" if x > 0 else "L") and abs(x) > 104 and rng.random() < .16: return ty, v, x, y, "HBP"
    sw = (.68 if inz else .52 * math.exp(-max(0, d) / 34)) + ((.22 if inz else .10) if s == 2 else 0) - (.24 if b == 0 and s == 0 else 0) - (.45 if b == 3 and s == 0 else 0)
    sw -= .035 * bat["eye"] * (0 if inz else 1)
    if rng.random() < clip(sw, .01, .97):
        wh = WHIFF[ty] * .72 + (.14 if not inz else 0) - .035 * bat["con"] + .035 * p["stuff"] + .0035 * (v - LG_V[ty])
        if rng.random() < clip(wh, .02, .8): return ty, v, x, y, "SW"
        if rng.random() < .50 + (.06 if s == 2 else 0): return ty, v, x, y, "F"
        return ty, v, x, y, "H"
    ps = 1 / (1 + math.exp((d - cat["frame"]) / 4.2))
    return ty, v, x, y, ("S" if rng.random() < ps else "B")

def contact(bat, p, x, y):
    good = .10 * bat["pow"] - .07 * p["stuff"] - .004 * max(0, max(abs(x) - 42, abs(y) - 50)) + rng.normal(0, .55)
    hard = "H" if good > .42 else "S" if good < -.42 else "M"
    r = rng.random()
    phr = clip({"H": .135, "M": .012, "S": 0}[hard] * (1 + .30 * bat["pow"]), 0, .4)
    p2 = {"H": .13, "M": .062, "S": .015}[hard]; p3 = .008 if bat["run"] < 3.45 else .003
    p1 = {"H": .33, "M": .235, "S": .17}[hard] + .012 * bat["con"]
    for res, pr, tr in (("HR", phr, "F"), ("2B", p2, "L"), ("3B", p3, "L"), ("1B", p1, "L" if hard == "H" else "G"), ("E", .014, "G")):
        if r < pr: return res, tr, hard
        r -= pr
    gb = .56 - .0024 * y
    return ("GO", "G", hard) if rng.random() < gb else ("FO", "P" if hard == "S" and rng.random() < .5 else "F", hard)

def code(bs): return (1 if bs[0] else 0) + (2 if bs[1] else 0) + (4 if bs[2] else 0)

def play(res, bs, outs, bat):
    """回傳 (結果, 新壘包, 新出局數, 得分, 跑者事件)"""
    b1, b2, b3 = bs; runs = []; me = bat["name"]; ev = []
    if res in ("uBB", "HBP", "IBB"):
        if b1 and b2 and b3: runs.append(b3); nb = [me, b1, b2]
        elif b1 and b2: nb = [me, b1, b2]
        elif b1: nb = [me, b1, b3]
        else: nb = [me, b2, b3]
        return res, nb, outs, runs, ev
    if res == "SO": return res, bs, outs + 1, runs, ev
    if res == "HR": return res, [None] * 3, outs, [r for r in (b3, b2, b1) if r] + [me], ev
    if res == "3B": return res, [None, None, me], outs, [r for r in (b3, b2, b1) if r], ev
    if res == "2B":
        runs = [r for r in (b3, b2) if r]; nb = [None, me, None]
        if b1:
            if rng.random() < .40 + (.18 if outs == 2 else 0): runs.append(b1)
            else: nb[2] = b1
        return res, nb, outs, runs, ev
    if res in ("1B", "E"):
        nb = [me, None, None]
        if b3: runs.append(b3)
        if b2:
            if res == "1B" and rng.random() < .56 + (.22 if outs == 2 else 0): runs.append(b2)
            else: nb[2] = b2
        if b1:
            if nb[2] is None and res == "1B" and rng.random() < .27: nb[2] = b1
            else: nb[1] = b1
        return res, nb, outs, runs, ev
    if res == "GO":
        if outs < 2 and b1 and rng.random() < .40:
            nb = [None, None, None]
            if b3 and outs == 0: runs.append(b3)
            elif b3 and outs == 1: pass
            if b2: nb[2] = b2
            return "GIDP", nb, outs + 2, runs, ev
        if outs < 2 and b1 and rng.random() < .45:   # 封殺前位跑者
            nb = [me, None, None]
            if b3: runs.append(b3) if rng.random() < .6 else nb.__setitem__(2, b3)
            if b2 and nb[2] is None: nb[2] = b2
            elif b2: nb[1] = b2
            return "FC", nb, outs + 1, runs, ev
        nb = [None, None, None]
        if outs == 2: return "GO", bs, 3, runs, ev
        if b3:
            if rng.random() < .52: runs.append(b3)
            else: nb[2] = b3
        if b2:
            if nb[2] is None and rng.random() < .62: nb[2] = b2
            else: nb[1] = b2
        if b1:
            if nb[1] is None: nb[1] = b1
            else: nb[0] = b1
        return "GO", nb, outs + 1, runs, ev
    if res == "FO":
        if outs < 2 and b3 and rng.random() < .55:
            nb = [b1, b2, None]
            return "SF", nb, outs + 1, [b3], ev
        nb = [b1, b2, b3]
        if outs < 2 and b2 and not b3 and rng.random() < .20: nb = [b1, None, b2]
        return "FO", nb, outs + 1, runs, ev
    raise ValueError(res)

STEALS, PAS, PITCHES, GAMES = [], [], [], []

def steal_go(r, p, b, s, outs, diff):
    exp_def = p["slide"] + .43 + 2.0 + .09
    edge = (exp_def - r["run"]) / .07
    base = .062 * r["go"] * math.exp(.42 * clip(edge, -3, 3))
    base *= {(0, 0): .9, (1, 0): 1.25, (0, 1): 1.0, (1, 1): 1.2, (2, 1): 1.35, (2, 2): 1.2, (0, 2): .7, (3, 1): .6, (3, 2): .9, (3, 0): .1, (2, 0): .8, (1, 2): 1.0}[(b, s)]
    if outs == 2: base *= 1.15
    if abs(diff) > 4: base *= .35
    if p["hand"] == "L": base *= .72
    return rng.random() < clip(base, 0, .35)

def steal(r, p, cat, ty, v, b, s, outs, meta, y):
    dl = p["slide"] + 17.0 / (v * .94 / 3.6) + rng.normal(0, .035)
    ex = cat["ex"] + rng.normal(0, .035) + (.030 if y < -45 else 0)
    kmh = cat["v"] + rng.normal(0, 2.6)
    pop = ex + DIST / (kmh / 3.6)
    rn = r["run"] + rng.normal(0, .055)
    margin = dl + pop + .115 - rn
    ok = rng.random() < 1 / (1 + math.exp(-margin / .070)) or rng.random() < .14
    STEALS.append([*meta, outs, b, s, p["name"], p["hand"], cat["name"], r["name"], ty, round(v), round(dl, 2), round(ex, 2), round(kmh, 1), round(pop, 2), round(rn, 2), "SB" if ok else "CS"])
    return ok

def lineup(t):
    c = t["cat"][0 if rng.random() < .62 else 1]
    bats = [t["bat"][i] for i in sorted(rng.choice(10, 8, replace=False))]
    rng.shuffle(bats); bats.insert(int(rng.integers(5, 9)), c)
    return bats, c

def game(season, seq, away, home, day, keep_pa, keep_pitch, keep_json):
    A, H = L[away], L[home]
    side = {}
    for nm, t, k in (("a", A, seq), ("h", H, seq)):
        order, c = lineup(t); side[nm] = dict(t=t, order=order, c=c, i=0, n=0, round=1, sp=t["sp"][k % 5], pen=list(rng.permutation(5)), npt=0, runs=0, line=[], pas=[])
        side[nm]["p"] = side[nm]["sp"]
    inn = 1
    while True:
        for half, off, dfn in (("T", side["a"], side["h"]), ("B", side["h"], side["a"])):
            if inn >= 9 and half == "B" and side["h"]["runs"] > side["a"]["runs"]: continue
            outs, bs, start = 0, [None] * 3, off["runs"]
            if dfn["pen"] and ((dfn["p"] is dfn["sp"] and dfn["npt"] > rng.normal(92, 8)) or (dfn["p"] is not dfn["sp"] and rng.random() < .75)):
                dfn["p"] = dfn["t"]["rp"][dfn["pen"].pop()]; dfn["npt"] = 0
            who = {b["name"]: b for b in off["order"]}
            while outs < 3:
                bat = off["order"][off["i"]]; p, c = dfn["p"], dfn["c"]
                b = s = 0; evs = []; codes = []; done = None
                pa = dict(inning=inn, scored=False, batterName=bat["name"], batterHand=bat["hand"], pitcherName=p["name"], pitcherHand=p["hand"], catcherName=c["name"],
                          paRound=off["round"], paOrder=off["i"] + 1, isPH=False, awayScores=side["a"]["runs"], homeScores=side["h"]["runs"], strikes=0, balls=0, outs=outs, bases=code(bs))
                scored0, o0, bc0 = off["runs"], outs, code(bs); pitch_no = 0
                while done is None:
                    go = None
                    if bs[0] and not bs[1] and outs < 3 and steal_go(who[bs[0]], p, b, s, outs, side["a"]["runs"] - side["h"]["runs"]): go = who[bs[0]]
                    pb, ps_, po, pbase = b, s, outs, code(bs)
                    ty, v, x, y, cd = pitch(p, bat, c, b, s, dfn["npt"]); dfn["npt"] += 1; pitch_no += 1
                    raw = "B" if cd == "HBP" else cd; runners = []
                    if cd == "HBP": done = "HBP"
                    elif cd == "B":
                        b += 1
                        if b == 4: done = "uBB"
                    elif cd in ("S", "SW"):
                        s += 1
                        if s == 3: done = "SO"
                    elif cd == "F": s = min(2, s + 1)
                    else: done = "BIP"
                    tr = hd = None
                    if go and done in (None, "SO") and cd != "F":
                        ok = steal(go, p, c, ty, v, pb, ps_, po, (season, seq, inn), y)
                        runners.append(dict(type="SB" if ok else "CS", runnerName=go["name"], isOut=not ok, scored=False, isRBI=False, isER=False, ERPitcherName=None))
                        if ok: bs = [None, go["name"], bs[2]]
                        else: bs = [None, bs[1], bs[2]]; outs += 1
                    codes.append(raw)
                    hasv, hasxy = rng.random() < .97, rng.random() < .985
                    e = dict(type="PITCH", inPlay=cd == "H", isStrike=raw in ("S", "SW", "F", "H"), isBall=raw == "B", pitcherName=p["name"], catcherName=c["name"], batterName=bat["name"],
                             pitchCode=raw, pitchType=ty, velocity=str(round(v)) if hasv else None, coordX=f"{x:.2f}" if hasxy else None, coordY=f"{y:.2f}" if hasxy else None, runners=runners)
                    evs.append(e)
                    if done is None and outs >= 3: done = "IGNORE"
                    res = None
                    if done:
                        if done == "BIP": res, tr, hd = contact(bat, p, x, y)
                        else: res = done
                        if res != "IGNORE":
                            if outs < 3 or res != "SO":
                                res, bs, outs, rs, _ = play(res, bs, outs, bat)
                                outs = min(outs, 3)
                                if outs >= 3 and res in ("GIDP",): rs = []
                                for r in rs:
                                    off["runs"] += 1; runners.append(dict(type="ADVANCE" if r != bat["name"] else "PA", runnerName=r, isOut=False, scored=True, isRBI=res != "GIDP", isER=True, ERPitcherName=p["name"]))
                    if keep_pitch:
                        PITCHES.append([seq, inn, half, bat["name"], bat["hand"], p["name"], p["hand"], c["name"], dfn["npt"], pb, ps_, po, pbase, ty, e["velocity"], e["coordX"], e["coordY"], raw, res if done else None])
                pa.update(strikes=s if done != "SO" else 2, balls=min(b, 3), pitchCodes=codes, events=evs, result=res, RBI=off["runs"] - scored0 if res not in ("GIDP", "E") else 0, trajectory=tr, hardness=hd,
                          endAwayScores=side["a"]["runs"], endHomeScores=side["h"]["runs"], endOuts=outs, endBases=code(bs) if outs < 3 else 0, scored=off["runs"] > scored0)
                if keep_json: off["pas"].append(pa)
                if keep_pa:
                    PAS.append([seq, day, inn, half, bat["name"], bat["hand"], p["name"], p["hand"], c["name"], o0, bc0, pa["awayScores"], pa["homeScores"], res, tr, hd, outs, pa["endBases"], pa["endAwayScores"], pa["endHomeScores"]])
                if res != "IGNORE":
                    off["i"] = (off["i"] + 1) % 9; off["round"] += off["i"] == 0
                if inn >= 9 and half == "B" and side["h"]["runs"] > side["a"]["runs"]: break
            off["line"].append(str(off["runs"] - start))
            if inn >= 9 and half == "B": break
        if inn >= 9 and side["a"]["runs"] != side["h"]["runs"]: break
        if inn >= 12: break
        inn += 1
    if keep_json:
        GAMES.append(dict(seasonId="SIM-2026", season="模擬聯盟2026年", seq=seq, date=day, stadium=PARK[home], awayTeam=away, awayScores=side["a"]["line"], awayPAList=side["a"]["pas"],
                          homeTeam=home, homeScores=side["h"]["line"], homePAList=side["h"]["pas"]))
    return side["a"]["runs"], side["h"]["runs"]

names = list(TEAMS); total = []
for season in (2024, 2025, 2026):
    pairs = [(a, h) for a in names for h in names if a != h] * 6
    rng.shuffle(pairs)
    for k, (a, h) in enumerate(pairs, 1):
        if season == 2026 and k == 37: rng = np.random.default_rng(34)   # 這個種子的得分期望值表最接近長期模擬（4,800 場）的平均
        dd = 1 + (k - 1) // 3; m, d = 4 + (dd - 1) // 28, 1 + (dd - 1) % 28
        total.append(game(season, k, a, h, f"{season}-{m:02d}-{d:02d}", season == 2026, season == 2026 and k <= 36, season == 2026 and k <= 3))

def out(path, head, rows):
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n"); w.writerow(head); w.writerows([["" if v is None else v for v in r] for r in rows])

out("data/sim_pa.csv", "seq,date,inning,half,batterName,batterHand,pitcherName,pitcherHand,catcherName,outs,bases,awayScores,homeScores,result,trajectory,hardness,endOuts,endBases,endAwayScores,endHomeScores".split(","), PAS)
out("data/sim_pitches.csv", "seq,inning,half,batterName,batterHand,pitcherName,pitcherHand,catcherName,pitchCount,balls,strikes,outs,bases,pitchType,velocity,coordX,coordY,pitchCode,result".split(","), PITCHES)
out("data/sim_steals.csv", "season,seq,inning,outs,balls,strikes,pitcherName,pitcherHand,catcherName,runnerName,pitchType,velocity,deliverySec,exchangeSec,throwKmh,popSec,runnerSec,result".split(","), STEALS)
json.dump(GAMES, open("data/sim_games.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
def youth(rng):
    rows = []
    for i in range(1, 41):
        g = int(rng.integers(4, 10)); base = 62 + 6.4 * (g - 4) + rng.normal(0, 6); sid = f"S{i:03d}"; jump = 150 + 11 * (g - 4) + rng.normal(0, 12); ball = base * .93 + rng.normal(0, 4)
        for phase, gain in (("前測", 0), ("後測", rng.normal(3.6, 3.2))):
            m, d = (3, int(rng.integers(2, 29))) if phase == "前測" else (6, int(rng.integers(2, 29)))
            day = [f"2026-{m:02d}-{d:02d}", f"2026/{m}/{d}", f"115/{m}/{d}"][int(rng.choice(3, p=[.6, .25, .15]))]
            bs = base + gain + rng.normal(0, 1.2); u = rng.random()
            bat = "" if u < .05 else "缺席" if u < .08 else f"{bs / 1.609344:.1f} mph" if u < .20 else f"{bs:.1f}km/h" if u < .32 else f"{bs:.1f}"
            grade = [f"{g}", f"{g}年級", f" {g} "][int(rng.choice(3, p=[.7, .2, .1]))]
            rows.append([sid if rng.random() > .12 else sid.lower() + " ", grade, phase, day, bat, f"{ball + gain * .6 + rng.normal(0, 1.5):.1f}" if rng.random() > .06 else "", f"{jump + gain * 1.1 + rng.normal(0, 3):.0f}"])
    rows.insert(9, list(rows[8])); rows.insert(41, list(rows[40]))   # 重複輸入
    rows[23][6] = "1720"                                             # 多打一個 0
    return rows
out("data/sim_youth_raw.csv", ["學員編號", "年級", "測驗", "日期", "揮棒速度", "球速", "立定跳遠"], youth(np.random.default_rng(YOUTH_SEED)))
r = np.array(total)
print("games", len(r), "R/G", r.mean().round(2), "ties", int((r[:, 0] == r[:, 1]).sum()), "PA", len(PAS), "pitches", len(PITCHES), "steals", len(STEALS))
json.dump({t: {k: L[t][k] for k in ("cat", "sp", "rp")} for t in L}, open("/tmp/claude-0/s/441709292445/scratchpad/sim_truth.json", "w"), ensure_ascii=False, default=float) if __import__("os").path.isdir("/tmp/claude-0/s/441709292445/scratchpad") else None
