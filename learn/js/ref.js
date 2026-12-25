// 工具書內容。tools/verify_ref.mjs 會把裡面每一段程式都跑一遍。
// 詞彙表的程式用這些資料表：bat 打擊、team 球隊、cat 捕手、tw 台灣投手、pit 逐球、pa 逐打席、st 盜壘。
export const TABLES = { bat: "mlb_batting.csv", team: "mlb_teams.csv", cat: "mlb_catchers.csv", tw: "tw_pitchers.csv", pit: "sim_pitches.csv", pa: "sim_pa.csv", st: "sim_steals.csv", players: "mlb_players.csv" };

export const GROUPS = { bat: "打擊", pit: "投球", run: "捕手與跑壘", val: "情境與價值", num: "評分與統計" };
const SAV = "https://baseballsavant.mlb.com/leaderboard/custom", FG = "https://library.fangraphs.com/";
// [縮寫, 中文, 英文, 分類, 公式, 說明, 注意, 2025 大聯盟平均, Python, R, 相關課程, 參考連結]
export const STATS = [
  ["AVG", "打擊率", "Batting Average", "bat", "安打 ÷ 打數", "每個打數打出安打的比例。", "全壘打和一壘安打算一樣，也完全看不到保送。", ".245", `bat["H"] / bat["AB"]`, `bat$H / bat$AB`, "p13 r01"],
  ["OBP", "上壘率", "On-Base Percentage", "bat", "(安打 + 保送 + 觸身) ÷ (打數 + 保送 + 觸身 + 高飛犧牲打)", "每次打擊「沒有出局」的比例，跟得分的關係比打擊率更緊密。", "犧牲觸擊不算在分母，高飛犧牲打要算。", ".315", `(bat["H"] + bat["BB"] + bat["HBP"]) / (bat["AB"] + bat["BB"] + bat["HBP"] + bat["SF"])`, `with(bat, (H + BB + HBP) / (AB + BB + HBP + SF))`, "p13 r06"],
  ["SLG", "長打率", "Slugging Percentage", "bat", "壘打數 ÷ 打數", "平均每個打數打出幾個壘打數。", "名字叫「率」，但最高是 4.000。它把全壘打算成一壘安打的四倍；用得分價值算，其實大約三倍。", ".404", `(bat["H"] + bat["doubles"] + 2 * bat["triples"] + 3 * bat["HR"]) / bat["AB"]`, `with(bat, (H + doubles + 2 * triples + 3 * HR) / AB)`, "p13 r01"],
  ["OPS", "整體攻擊指數", "On-base Plus Slugging", "bat", "上壘率 + 長打率", "把上壘和長打加在一起，最方便的打者總分。", "兩個比率的分母不同，直接相加不嚴謹；上壘率的價值也被低估。", ".719", `obp = (bat["H"] + bat["BB"] + bat["HBP"]) / (bat["AB"] + bat["BB"] + bat["HBP"] + bat["SF"])
slg = (bat["H"] + bat["doubles"] + 2 * bat["triples"] + 3 * bat["HR"]) / bat["AB"]
obp + slg`, `with(bat, (H + BB + HBP) / (AB + BB + HBP + SF) +
            (H + doubles + 2 * triples + 3 * HR) / AB)`, "p13 r06 r11"],
  ["ISO", "純長打率", "Isolated Power", "bat", "長打率 − 打擊率", "只看長打能力，把一壘安打扣掉。", "短期會受場地大小影響。", ".159", `(bat["doubles"] + 2 * bat["triples"] + 3 * bat["HR"]) / bat["AB"]`, `with(bat, (doubles + 2 * triples + 3 * HR) / AB)`, "r11"],
  ["BABIP", "場內球安打率", "Batting Average on Balls In Play", "bat", "(安打 − 全壘打) ÷ (打數 − 三振 − 全壘打 + 高飛犧牲打)", "球打進場內之後，變成安打的比例。", "短期起伏多半是運氣和守備；跑得快、常打平飛球的人會長期偏高。", ".291", `(bat["H"] - bat["HR"]) / (bat["AB"] - bat["SO"] - bat["HR"] + bat["SF"])`, `with(bat, (H - HR) / (AB - SO - HR + SF))`, "p30"],
  ["K%", "三振率", "Strikeout Rate", "bat", "三振 ÷ 打席", "每個打席被三振的比例。投手也用同一個公式，分母是面對的打席數。", "分母是打席，不是打數。", "22.2%", `bat["SO"] / bat["PA"]`, `bat$SO / bat$PA`, "p13 r11"],
  ["BB%", "保送率", "Walk Rate", "bat", "保送 ÷ 打席", "每個打席選到保送的比例，看得出選球能力。", "被故意保送多的強打者會被墊高。", "8.4%", `bat["BB"] / bat["PA"]`, `bat$BB / bat$PA`, "p13 r11"],
  ["wOBA", "加權上壘率", "Weighted On-Base Average", "bat", "每種結果 × 它的得分價值，再除以打席（約略）", "每種上壘方式照實際得分價值加權，比 OPS 準確。數字大小跟上壘率差不多。", "權重每年會重算。下面用 FanGraphs 公布的 2013 年權重示範，正式分析要換成當年的。", ".313", `one = bat["H"] - bat["doubles"] - bat["triples"] - bat["HR"]
top = (0.69 * (bat["BB"] - bat["IBB"]) + 0.72 * bat["HBP"] + 0.89 * one
       + 1.27 * bat["doubles"] + 1.62 * bat["triples"] + 2.10 * bat["HR"])
top / (bat["AB"] + bat["BB"] - bat["IBB"] + bat["SF"] + bat["HBP"])`, `with(bat, {
  one <- H - doubles - triples - HR
  top <- 0.69 * (BB - IBB) + 0.72 * HBP + 0.89 * one +
    1.27 * doubles + 1.62 * triples + 2.10 * HR
  top / (AB + BB - IBB + SF + HBP)
})`, "p28 r24 r26", "https://www.fangraphs.com/guts.aspx?type=cn"],
  ["wRC+", "標準化得分創造", "Weighted Runs Created Plus", "bat", "以 100 為聯盟平均，已調整球場和年代", "120 代表比平均打者多創造 20% 的得分。不同年代、不同球場的打者可以直接比。", "需要球場係數，自己不好算，直接查 FanGraphs。", "100", "", "", "", FG + "offense/wrc/"],
  ["EV", "擊球初速", "Exit Velocity", "bat", "球離開球棒時的速度", "打得多扎實。89.3 英里大約是 144 公里。", "平均值會被沒打好的球拉低，搭配強擊球率一起看。", "89.3 mph", "", "", "p35", "https://www.mlb.com/glossary/statcast/exit-velocity"],
  ["Hard-Hit%", "強擊球率", "Hard-Hit Rate", "bat", "初速 95 英里（153 公里）以上的擊球 ÷ 全部擊球", "很快就會穩定的指標，用來判斷打者是不是「運氣不好但打得扎實」。", "強擊球打成滾地球，一樣是出局。", "40.9%", "", "", "p35", "https://www.mlb.com/glossary/statcast/hard-hit-rate"],
  ["Barrel%", "完美擊球率", "Barrel Rate", "bat", "初速和仰角都落在最佳範圍的擊球 ÷ 全部擊球", "這種球歷年的打擊率至少 .500、長打率至少 1.500。", "最低要 98 英里，速度越快，合格的仰角範圍越寬。", "8.6%", "", "", "p35", "https://www.mlb.com/glossary/statcast/barrel"],
  ["LA", "擊球仰角", "Launch Angle", "bat", "球離開球棒時的上下角度", "10 度以下是滾地球，10–25 度平飛，25–50 度高飛。8–32 度稱為甜蜜仰角。", "平均仰角沒什麼用，要看甜蜜仰角占多少。", "甜蜜仰角 34.1%", "", "", "p35", "https://www.mlb.com/glossary/statcast/launch-angle"],

  ["ERA", "防禦率", "Earned Run Average", "pit", "自責分 × 9 ÷ 局數", "投手平均每九局丟幾分自責分。", "會受隊友守備和運氣影響；救援投手局數少，起伏很大。", "4.16", `tw["ER"] * 27 / tw["IPouts"]`, `tw$ER * 27 / tw$IPouts`, "p01 r21"],
  ["IP", "局數的寫法", "Innings Pitched", "pit", "6.2 局 = 6 又 2/3 局 = 20 個出局數", "小數點後面是「出局數」，不是十分位。計算時先換成出局數。", "直接拿 6.2 去除會算錯，這是新手最常見的錯。", "", `whole = tw["IPouts"] // 3 + (tw["IPouts"] % 3) / 10
whole`, `tw$IPouts %/% 3 + (tw$IPouts %% 3) / 10`, "p01 r21"],
  ["WHIP", "每局被上壘率", "Walks plus Hits per Inning Pitched", "pit", "(被安打 + 保送) ÷ 局數", "每局平均讓幾個人上壘，1.00 以下是頂尖。", "觸身球不算在內；被全壘打和被一壘安打算一樣。", "", `(tw["H"] + tw["BB"]) / (tw["IPouts"] / 3)`, `(tw$H + tw$BB) / (tw$IPouts / 3)`, "p08 r21"],
  ["FIP", "獨立防禦率", "Fielding Independent Pitching", "pit", "(13 × 被全壘打 + 3 × (保送 + 觸身) − 2 × 三振) ÷ 局數 + 常數", "只看投手自己能控制的事，比防禦率更能預測明年。", "常數每年不同，大約 3.10，用途是讓數字跟防禦率同一個尺度。", "4.16", `ip = tw["IPouts"] / 3
(13 * tw["HR"] + 3 * (tw["BB"] + tw["HBP"]) - 2 * tw["SO"]) / ip + 3.10`, `with(tw, (13 * HR + 3 * (BB + HBP) - 2 * SO) / (IPouts / 3) + 3.10)`, "p08", FG + "pitching/fip/"],
  ["K-BB%", "三振率減保送率", "Strikeout minus Walk Rate", "pit", "(三振 − 保送) ÷ 面對打席", "一個數字看投手的壓制力和控球，小樣本也算可靠。", "不要用 K/BB，保送很少的投手會被放大。", "13.8%", `(tw["SO"] - tw["BB"]) / tw["BFP"]`, `(tw$SO - tw$BB) / tw$BFP`, "p10 r21"],
  ["CSW%", "好球與揮空率", "Called Strikes plus Whiffs", "pit", "(沒揮的好球 + 揮空) ÷ 全部投球", "每一顆球「直接拿到好球」的比例，最快看出一位投手今天狀況好不好。", "打成界外的好球不算。", "", `pit["pitchCode"].isin(["S", "SW"]).groupby(pit["pitcherName"]).mean()`, `tapply(pit$pitchCode %in% c("S", "SW"), pit$pitcherName, mean)`, "p10 r08"],
  ["Whiff%", "揮空率", "Whiff Rate", "pit", "揮空 ÷ 揮棒", "打者出棒時有多常揮不到，看球種威力最常用。", "分母是「有揮棒的球」，跟 SwStr%（分母是全部投球）不同，引用時要說清楚。", "25.1%", `sw = pit[pit["pitchCode"].isin(["SW", "F", "H"])]
(sw["pitchCode"] == "SW").groupby(sw["pitchType"]).mean()`, `sw <- pit[pit$pitchCode %in% c("SW", "F", "H"), ]
tapply(sw$pitchCode == "SW", sw$pitchType, mean)`, "p21 r19"],
  ["Chase%", "追打率", "Chase Rate / O-Swing%", "pit", "揮了幾顆壞球 ÷ 好球帶外的球數", "打者追打壞球的比例；投手越高越好，打者越低越好。", "每個網站的好球帶定義不太一樣，不要混著比。", "28.1%", `out = pit[(pit["coordX"].abs() > 50) | (pit["coordY"].abs() > 60)]
out["pitchCode"].isin(["SW", "F", "H"]).mean()`, `out <- subset(pit, abs(coordX) > 50 | abs(coordY) > 60)
mean(out$pitchCode %in% c("SW", "F", "H"))`, "p21 r19", FG + "offense/plate-discipline/"],
  ["Zone%", "好球帶比例", "Zone Rate", "pit", "進到好球帶的球 ÷ 全部投球", "投手有多常把球丟進好球帶。", "太低容易保送，太高容易被打，沒有固定的好壞。", "", `z = pit.dropna(subset=["coordX", "coordY"])
((z["coordX"].abs() <= 50) & (z["coordY"].abs() <= 60)).mean()`, `mean(abs(pit$coordX) <= 50 & abs(pit$coordY) <= 60, na.rm = TRUE)`, "p06 r19"],
  ["F-Strike%", "首球好球率", "First-Pitch Strike Rate", "pit", "第一球是好球的打席 ÷ 全部打席", "搶到第一個好球，後面的對決會輕鬆很多。", "被打進場的第一球也算好球。", "62.1%", `first = pit[(pit["balls"] == 0) & (pit["strikes"] == 0)]
(first["pitchCode"] != "B").mean()`, `first <- subset(pit, balls == 0 & strikes == 0)
mean(first$pitchCode != "B")`, "p10 r08"],
  ["mph ↔ km/h", "球速換算", "Velocity", "pit", "公里 = 英里 × 1.609", "150 公里 = 93.2 英里；95 英里 = 152.9 公里。", "Savant 用英里，台灣的資料用公里，合併前先統一。", "", `pit["velocity"] / 1.609344`, `pit$velocity / 1.609344`, "p35"],

  ["CS%", "阻殺率", "Caught Stealing Percentage", "run", "阻殺 ÷ (阻殺 + 被盜成功)", "跑者起跑後，被抓到的比例。", "投手投球慢、跑者快都會拉低它，不全是捕手的責任。次數少時起伏很大。", "22.3%", `cat["CS"] / (cat["CS"] + cat["SB"])`, `cat$CS / (cat$CS + cat$SB)`, "p14 p25 p31 r28"],
  ["Pop Time", "二壘傳球時間", "Pop Time", "run", "球進捕手手套，到球進二壘手套的時間", "交換時間加上球飛行的時間。大聯盟最快的捕手大約 1.86 秒。", "一定要說明是比賽還是測驗；測驗會快很多。傳三壘是另一個數字。", "1.95 秒", `st.groupby("catcherName")["popSec"].mean()`, `tapply(st$popSec, st$catcherName, mean)`, "p02 p20 r18", "https://baseballsavant.mlb.com/leaderboard/poptime"],
  ["Exchange", "交換時間", "Exchange Time", "run", "球進手套，到球離開手的時間", "腳步和轉換動作的效率，練得起來的部分。", "把交換和球速拆開看，才知道該練哪一項。", "0.65 秒", `st.groupby("catcherName")[["exchangeSec", "throwKmh"]].mean()`, `aggregate(cbind(exchangeSec, throwKmh) ~ catcherName, st, mean)`, "p02 p31", "https://baseballsavant.mlb.com/leaderboard/poptime"],
  ["CSAA", "超出預期的阻殺", "Caught Stealing Above Average", "run", "實際阻殺 − 用投手、跑者、球種估計的預期阻殺", "把投手和跑者的影響扣掉，剩下的才算捕手的功勞。", "模型放了哪些條件，結果就會不同，要說明清楚。", "0", `import statsmodels.formula.api as smf
st["cs"] = (st["result"] == "CS").astype(int)
m = smf.logit("cs ~ deliverySec + runnerSec + velocity", st).fit(disp=0)
(st["cs"] - m.predict(st)).groupby(st["catcherName"]).sum()`, `st$cs <- as.integer(st$result == "CS")
m <- glm(cs ~ deliverySec + runnerSec + velocity, binomial, st)
tapply(st$cs - fitted(m), st$catcherName, sum)`, "p31 r28", "https://baseballsavant.mlb.com/leaderboard/catcher-throwing"],
  ["SB%", "盜壘成功率", "Stolen Base Percentage", "run", "成功 ÷ (成功 + 失敗)", "跑者盜壘的效率，要跟損益平衡點比才有意義。", "壘包加大、限制牽制之後，2023 年起整個聯盟都變高。", "77.7%", `(st["result"] == "SB").mean()`, `mean(st$result == "SB")`, "p22 p29 r12"],
  ["Sprint Speed", "衝刺速度", "Sprint Speed", "run", "跑最快的那一秒，每秒跑幾英尺", "27 英尺大約是每秒 8.2 公尺，30 英尺以上是菁英。", "只看腳程，不看起跑時機和滑壘。", "27 ft/s", "", "", "", "https://baseballsavant.mlb.com/leaderboard/sprint_speed"],
  ["Framing", "偷好球", "Catcher Framing", "run", "好球帶邊緣的球，被判好球的比例跟預期相比", "捕手接球的技術，讓邊緣球更容易被判好球。", "使用自動好球帶或挑戰制度的聯盟，價值會下降。", "0", "", "", "", "https://baseballsavant.mlb.com/leaderboard/catcher-framing"],

  ["RE", "得分期望值", "Run Expectancy", "val", "某個壘上和出局狀況下，到半局結束平均得幾分", "24 種狀況各有一個數字，是所有戰術決策的基礎。", "每個聯盟的得分環境不同，表要用自己聯盟的資料算。", "", `f = pa[pa["result"] != "IGNORE"].copy()
f["runs"] = f["awayScores"] + f["homeScores"]
f["end"] = f.groupby(["seq", "inning", "half"])["endAwayScores"].transform("max") + f.groupby(["seq", "inning", "half"])["endHomeScores"].transform("max")
(f["end"] - f["runs"]).groupby([f["bases"], f["outs"]]).mean().unstack()`, `f <- subset(pa, result != "IGNORE")
g <- paste(f$seq, f$inning, f$half)
end <- ave(f$endAwayScores, g, FUN = max) + ave(f$endHomeScores, g, FUN = max)
tapply(end - f$awayScores - f$homeScores, list(f$bases, f$outs), mean)`, "p28 r26", FG + "misc/re24/"],
  ["RE24", "每個打席的得分貢獻", "Run Value", "val", "之後的期望值 − 之前的期望值 + 這個打席得的分", "把每個打席換算成「幫球隊多得幾分」。", "壘上有人時的安打會比較值錢，所以跟打序有關。", "0", "", "", "p28 r26", FG + "misc/re24/"],
  ["Linear Weights", "線性權重", "Linear Weights", "val", "每種結果平均的得分貢獻", "全壘打約 1.4 分、一壘安打約 0.45 分、保送約 0.35 分、三振約 −0.3 分。", "這是平均值；特定情況下（例如滿壘）差很多。", "", "", "", "p28 r24 r26", FG + "principles/linear-weights/"],
  ["Break-even", "損益平衡點", "Break-Even Rate", "val", "(現在的期望值 − 失敗後) ÷ (成功後 − 失敗後)", "成功率要超過多少，這個戰術才划算。盜二壘大約 70–75%。", "只用平均得分算；比賽末段只需要一分時，門檻會降低。", "約 72%", `now, ok_, out_ = 0.91, 1.17, 0.28   # 無人出局：一壘、盜上二壘、被抓
(now - out_) / (ok_ - out_)`, `now <- 0.91; win <- 1.17; lose <- 0.28   # 無人出局：一壘、盜上二壘、被抓
(now - lose) / (win - lose)`, "p29 r27"],
  ["WPA", "勝率貢獻", "Win Probability Added", "val", "這個打席之後的勝率 − 之前的勝率", "說比賽故事最好用：哪一球改變了比賽。", "跟時機有關，不適合用來評估球員的真正實力。", "0", "", "", "", FG + "misc/wpa/"],
  ["Pythag", "畢氏勝率", "Pythagorean Win Percentage", "val", "得分^1.83 ÷ (得分^1.83 + 失分^1.83)", "只看得分和失分，估計應該贏幾成。實際勝率高很多的球隊，通常運氣比較好。", "大約 10 分的得失分差等於 1 勝。", ".500", `team["R"] ** 1.83 / (team["R"] ** 1.83 + team["RA"] ** 1.83)`, `team$R^1.83 / (team$R^1.83 + team$RA^1.83)`, "p26 p36"],

  ["SD", "標準差", "Standard Deviation", "num", "每個數字離平均多遠，取平均的概念", "大約三分之二的人，會落在平均 ± 1 個標準差以內。", "資料很歪（像全壘打數）時，這個比例不準。", "", `st["popSec"].std()`, `sd(st$popSec)`, "p24 r22"],
  ["z", "z 分數", "Z-score", "num", "(數值 − 平均) ÷ 標準差", "離平均幾個標準差。不同單位的數據換成 z 就能比。", "跟誰比要說清楚：換一群人，z 就不同。", "0", `(st["popSec"] - st["popSec"].mean()) / st["popSec"].std()`, `(st$popSec - mean(st$popSec)) / sd(st$popSec)`, "p24 r22"],
  ["20–80", "球探量尺", "20–80 Scouting Scale", "num", "50 + 10 × z，四捨五入到 5，限制在 20–80", "50 是大聯盟平均，60 是明顯優秀，80 是歷史級。", "Pop Time 越小越好，要先把 z 變號。", "50", `z = (st["popSec"].mean() - st["popSec"]) / st["popSec"].std()
(((50 + 10 * z) / 5).round() * 5).clip(20, 80)`, `z <- (mean(st$popSec) - st$popSec) / sd(st$popSec)
pmin(80, pmax(20, round((50 + 10 * z) / 5) * 5))`, "p24 r22"],
  ["PR", "百分位", "Percentile Rank", "num", "贏過多少百分比的人", "Savant 球員頁的紅藍長條就是百分位。90 代表贏過九成的人。", "百分位的差距不等於實力的差距，中間的人擠在一起。", "50", `st["popSec"].rank(pct=True, ascending=False) * 100`, `rank(-st$popSec) / nrow(st) * 100`, "p24"],
  ["CI", "信賴區間", "Confidence Interval", "num", "比率 ± 1.96 × √(比率 × (1 − 比率) ÷ 次數)", "真正的實力大概落在哪個範圍。次數越少，範圍越寬。", "次數少於 30、或比率接近 0 和 1 時，改用 Wilson 區間。", "", `p, n = 0.40, 30
half = 1.96 * (p * (1 - p) / n) ** 0.5
(p - half, p + half)`, `p <- 0.40; n <- 30
p + c(-1, 1) * 1.96 * sqrt(p * (1 - p) / n)`, "p25 r23"],
  ["Shrinkage", "迴歸均值", "Regression to the Mean", "num", "(成功 + k × 平均) ÷ (次數 + k)", "替每個人加上 k 次「平均表現」，小樣本會自動往平均靠。", "k 越大，代表這項數據運氣成分越多，要從資料估計。", "", `k, avg = 60, cat["CS"].sum() / (cat["CS"].sum() + cat["SB"].sum())
(cat["CS"] + k * avg) / (cat["CS"] + cat["SB"] + k)`, `k <- 60; avg <- sum(cat$CS) / sum(cat$CS + cat$SB)
(cat$CS + k * avg) / (cat$CS + cat$SB + k)`, "p30 r28"],
  ["r 和 R²", "相關係數", "Correlation", "num", "−1 到 1；平方之後是「能解釋的比例」", "兩個數字一起變動的程度。得失分差和勝場的 r 大約 .94。", "相關不等於因果，也只看得出直線關係。", "", `(team["R"] - team["RA"]).corr(team["W"] / team["G"])`, `cor(team$R - team$RA, team$W / team$G)`, "p20 p26 r18 r24"],
].map(([abbr, zh, en, g, how, what, trap, avg, py, r, see, link]) => ({ abbr, zh, en, g, how, what, trap, avg, py, r, see: (see || "").split(" ").filter(Boolean), link }));

// ── Python ↔ R 對照 ─────────────────────────────────────────────
// [要做的事, Python, R]。資料表 bat、players、st 已經讀好。
export const SHEET = [
  ["基本", [
    ["把東西存起來", `era = 3.63`, `era <- 3.63`],
    ["印出來", `print(round(3.6257, 2))`, `print(round(3.6257, 2))`],
    ["把數字放進句子", `f"防禦率 {3.6257:.2f}"`, `sprintf("防禦率 %.2f", 3.6257)`],
    ["一串資料", `v = [151, 146, 131]`, `v <- c(151, 146, 131)`],
    ["第一個、最後一個", `v[0], v[-1]`, `c(v[1], v[length(v)])`],
    ["有幾個", `len(v)`, `length(v)`],
    ["整串一起算", `[x * 0.6214 for x in v]`, `v * 0.6214`],
    ["有名字的資料", `p = {"name": "王建民", "W": 19}
p["W"]`, `p <- list(name = "王建民", W = 19)
p$W`],
    ["如果…就", `if v[0] >= 150:
    print("火球")
else:
    print("一般")`, `if (v[1] >= 150) {
  print("火球")
} else {
  print("一般")
}`],
    ["重複做", `for x in v:
    print(x)`, `for (x in v) print(x)`],
    ["自己寫函式", `def pop(ex, kmh):
    return ex + 38.8 / (kmh / 3.6)
pop(0.7, 115)`, `pop <- function(ex, kmh) {
  ex + 38.8 / (kmh / 3.6)
}
pop(0.7, 115)`],
    ["載入套件", `import pandas as pd`, `library(dplyr)`],
  ]],
  ["資料表", [
    ["讀 CSV", `bat = pd.read_csv("mlb_batting.csv")`, `bat <- read_csv("mlb_batting.csv")`],
    ["先看一眼", `bat.head()`, `head(bat)`],
    ["幾列幾欄、什麼型態", `bat.info()`, `glimpse(bat)`],
    ["選欄位", `bat[["name", "HR"]]`, `bat |> select(name, HR)`],
    ["篩選", `bat[bat["HR"] >= 40]`, `bat |> filter(HR >= 40)`],
    ["兩個條件都要", `bat[(bat["HR"] >= 30) & (bat["SB"] >= 30)]`, `bat |> filter(HR >= 30, SB >= 30)`],
    ["在名單裡", `bat[bat["team"].isin(["NYA", "BOS"])]`, `bat |> filter(team %in% c("NYA", "BOS"))`],
    ["排序，大的在前", `bat.sort_values("HR", ascending=False)`, `bat |> arrange(desc(HR))`],
    ["新增一欄", `bat["avg"] = bat["H"] / bat["AB"]`, `bat <- bat |> mutate(avg = H / AB)`],
    ["依條件分類", `import numpy as np
np.where(bat["HR"] >= 30, "強打", "一般")`, `if_else(bat$HR >= 30, "強打", "一般")`],
    ["分組統計", `bat.groupby("year").agg(HR=("HR", "sum"), n=("name", "count"))`, `bat |> group_by(year) |> summarise(HR = sum(HR), n = n())`],
    ["數一數各有幾筆", `bat["team"].value_counts()`, `bat |> count(team, sort = TRUE)`],
    ["合併兩張表", `bat.merge(players[["playerID", "bats"]], on="playerID", how="left")`, `bat |> left_join(select(players, playerID, bats), by = "playerID")`],
    ["長表變寬表", `w = bat[bat["HR"] >= 40].pivot_table(index="name", columns="year", values="HR")`, `w <- bat |> filter(HR >= 40) |> select(name, year, HR) |>
  pivot_wider(names_from = year, values_from = HR)`],
    ["寬表變長表", `w.reset_index().melt(id_vars="name", var_name="year", value_name="HR")`, `w |> pivot_longer(-name, names_to = "year", values_to = "HR")`],
    ["缺值", `bat["HR"].isna().sum()`, `sum(is.na(bat$HR))`],
    ["取代文字", `bat["team"].str.replace("NYA", "NYY")`, `str_replace(bat$team, "NYA", "NYY")`],
    ["存成 CSV", `bat.head(10).to_csv("top.csv", index=False)`, `write_csv(head(bat, 10), "top.csv")`],
  ]],
  ["畫圖", [
    ["準備", `import matplotlib.pyplot as plt`, `library(ggplot2)`],
    ["散佈圖", `plt.scatter(bat["SO"], bat["HR"])`, `ggplot(bat, aes(SO, HR)) + geom_point()`],
    ["長條圖", `top = bat.nlargest(10, "HR")
plt.barh(top["name"], top["HR"])`, `top <- slice_max(bat, HR, n = 10)
ggplot(top, aes(HR, reorder(name, HR))) + geom_col()`],
    ["直方圖", `plt.hist(st["popSec"], bins=20)`, `ggplot(st, aes(popSec)) + geom_histogram(bins = 20)`],
    ["折線圖", `y = bat.groupby("year")["SB"].sum()
plt.plot(y.index, y)`, `y <- bat |> group_by(year) |> summarise(SB = sum(SB))
ggplot(y, aes(year, SB)) + geom_line()`],
    ["標題和軸名", `plt.hist(st["popSec"])
plt.title("Pop Time")
plt.xlabel("秒")`, `ggplot(st, aes(popSec)) + geom_histogram(bins = 20) +
  labs(title = "Pop Time", x = "秒")`],
  ]],
  ["統計", [
    ["平均、標準差", `st["popSec"].mean(), st["popSec"].std()`, `c(mean(st$popSec), sd(st$popSec))`],
    ["相關係數", `bat["SO"].corr(bat["HR"])`, `cor(bat$SO, bat$HR)`],
    ["線性迴歸", `import statsmodels.formula.api as smf
smf.ols("R ~ H + HR + BB", bat).fit().params`, `coef(lm(R ~ H + HR + BB, bat))`],
    ["邏輯斯迴歸", `st["y"] = (st["result"] == "SB").astype(int)
m = smf.logit("y ~ deliverySec + popSec", st).fit(disp=0)`, `st$y <- as.integer(st$result == "SB")
m <- glm(y ~ deliverySec + popSec, binomial, st)`],
    ["用模型預測", `m.predict(pd.DataFrame({"deliverySec": [1.35], "popSec": [1.95]}))`, `predict(m, data.frame(deliverySec = 1.35, popSec = 1.95), type = "response")`],
    ["隨機抽樣", `np.random.default_rng(1).choice(bat["HR"], 5)`, `set.seed(1); sample(bat$HR, 5)`],
  ]],
  ["資料庫", [
    ["用 SQL 查", `import sqlite3
db = sqlite3.connect(":memory:")
bat.to_sql("bat", db, index=False)
pd.read_sql("SELECT name, HR FROM bat ORDER BY HR DESC LIMIT 5", db)`, `library(DBI)
db <- dbConnect(RSQLite::SQLite(), ":memory:")
dbWriteTable(db, "bat", as.data.frame(bat))
dbGetQuery(db, "SELECT name, HR FROM bat ORDER BY HR DESC LIMIT 5")`],
  ]],
];
// 對照表裡的片段執行前，要先有這些東西
export const SHEET_PRE = {
  py: `import pandas as pd\nbat = pd.read_csv("mlb_batting.csv")\nplayers = pd.read_csv("mlb_players.csv")\nst = pd.read_csv("sim_steals.csv")\nv = [151, 146, 131]`,
  r: `library(readr)\nlibrary(dplyr)\nlibrary(tidyr)\nlibrary(stringr)\nbat <- read_csv("mlb_batting.csv")\nplayers <- read_csv("mlb_players.csv")\nst <- read_csv("sim_steals.csv")\nv <- c(151, 146, 131)`,
};

// ── 資料說明 ───────────────────────────────────────────────────
const LAH = "Lahman Baseball Database（1871–2025，CC BY-SA 3.0），經 R 套件 Lahman 14.0-0 整理", SIM = "平台自己產生的模擬資料。球隊和球員都是虛構的，欄位照野球革命公開資料的格式設計";
export const DATA = [
  { file: "mlb_batting.csv", name: "大聯盟打擊成績", real: true, rows: 2595, src: LAH, what: "2021–2025 年，每位打者每一季一列。只收打席數達到門檻的打者，約占全聯盟安打的 96%。",
    cols: [["year", "年份"], ["playerID", "球員代碼，合併資料用它"], ["name", "姓名"], ["team、lg", "球隊代碼（季中轉隊以主要球隊計）、聯盟 AL／NL"], ["G、PA、AB", "出賽、打席、打數"], ["R、H、RBI", "得分、安打、打點"], ["doubles、triples、HR", "二壘安打、三壘安打、全壘打"], ["SB、CS", "盜壘成功、被阻殺"], ["BB、IBB、SO", "保送（含故意四壞）、故意四壞、三振"], ["HBP、SF、SH", "觸身球、高飛犧牲打、犧牲觸擊"]] },
  { file: "mlb_teams.csv", name: "大聯盟球隊成績", real: true, rows: 780, src: LAH, what: "2000–2025 年，30 隊每一季一列。2020 年只打 60 場。",
    cols: [["year、lg、team、name", "年份、聯盟、球隊代碼、隊名"], ["G、W、L", "場次、勝、敗"], ["R、RA", "得分、失分"], ["H、HR、BB、SO", "打擊：安打、全壘打、保送、三振"], ["SB、CS", "盜壘成功、失敗"], ["ERA、HA、HRA、BBA、SOA", "投球：防禦率、被安打、被全壘打、保送、三振"], ["attendance", "主場觀眾人數"]] },
  { file: "mlb_catchers.csv", name: "大聯盟捕手守備", real: true, rows: 1221, src: LAH, what: "2015–2025 年，每位捕手每一季一列。",
    cols: [["year、playerID、name、team、lg", "年份、代碼、姓名、球隊、聯盟"], ["G、GS", "擔任捕手的場次、先發場次"], ["InnOuts", "守備的出局數，除以 3 是局數"], ["PB", "捕逸"], ["SB、CS", "被盜成功、阻殺"]] },
  { file: "mlb_players.csv", name: "大聯盟球員背景", real: true, rows: 966, src: LAH, what: "上面兩張表出現過的球員，每人一列。",
    cols: [["playerID、name", "代碼、姓名"], ["birthYear、birthCountry", "出生年、出生地（不等於國籍）"], ["bats、throws", "打擊、傳球慣用手；B 是左右開弓"], ["height、weight", "英寸、磅"], ["debut", "大聯盟初登場日期"]] },
  { file: "tw_pitchers.csv", name: "台灣投手的大聯盟紀錄", real: true, rows: 47, src: LAH, what: "12 位台灣投手在大聯盟的每一季。",
    cols: [["year、playerID、name、team", "年份、代碼、姓名、球隊"], ["W、L、G、GS、SV", "勝、敗、出賽、先發、救援"], ["IPouts", "投球出局數，除以 3 是局數"], ["H、HR、BB、SO、HBP、ER", "被安打、被全壘打、保送、三振、觸身、自責分"], ["BFP", "面對的打席數"]] },
  { file: "sim_pa.csv", name: "逐打席紀錄", real: false, rows: 14368, src: SIM, what: "180 場比賽的每一個打席，包含打席前後的壘上狀況和比分。用來算得分期望值。",
    cols: [["seq、date", "場次編號、日期"], ["inning、half", "局數、上半 T／下半 B"], ["batterName、pitcherName、catcherName", "打者、投手、捕手；batterHand 和 pitcherHand 是慣用手"], ["outs、bases", "打席前的出局數、壘上狀況（見代碼表）"], ["awayScores、homeScores", "打席前的比分"], ["result、trajectory、hardness", "結果、擊球型態、強弱（見代碼表）"], ["endOuts、endBases、endAwayScores、endHomeScores", "打席結束後的狀況"]] },
  { file: "sim_pitches.csv", name: "逐球紀錄", real: false, rows: 11217, src: SIM, what: "36 場比賽的每一顆球。約 3% 沒測到球速，跟真實資料一樣要處理缺值。",
    cols: [["seq、inning、half", "場次、局數、上下半"], ["batterName、pitcherName、catcherName", "打者、投手、捕手；batterHand 和 pitcherHand 是慣用手"], ["pitchCount", "投手當天的第幾球"], ["balls、strikes、outs、bases", "這一球之前的球數、出局、壘上狀況"], ["pitchType、velocity", "球種、球速（公里）"], ["coordX、coordY", "進壘點：中心是 0，投手視角，向右、向上為正，單位約 0.5 公分；好球帶左右 ±50、上下 ±60"], ["pitchCode、result", "這一球的結果、打席結果（不是最後一球就空白）"]] },
  { file: "sim_steals.csv", name: "盜二壘紀錄", real: false, rows: 858, src: SIM, what: "2024–2026 三季，每一次盜二壘。包含投手、捕手和跑者各自花的時間。",
    cols: [["season、seq、inning、outs、balls、strikes", "球季、場次、局數、出局、球數"], ["pitcherName、pitcherHand、catcherName、runnerName", "投手、慣用手、捕手、跑者"], ["pitchType、velocity", "球種、球速（公里）"], ["deliverySec", "投手從抬腳到球進手套的秒數"], ["exchangeSec、throwKmh、popSec", "交換時間、傳球球速、Pop Time"], ["runnerSec", "跑者從起跑到碰壘的秒數"], ["result", "SB 成功、CS 阻殺"]] },
  { file: "sim_games.json", name: "比賽逐球檔", real: false, rows: 3, src: SIM, what: "三場比賽，一層包一層的 JSON，結構跟野球革命的公開資料相同。",
    cols: [["seasonId、season、seq、date、stadium", "球季、場次、日期、球場"], ["awayTeam、homeTeam、awayScores、homeScores", "隊名、每局得分"], ["awayPAList、homePAList", "客隊、主隊的打席清單"], ["　events", "每個打席裡的投球和跑壘事件"], ["　　runners", "事件裡跑者的動向"]] },
  { file: "sim_youth_raw.csv", name: "學員測驗原始紀錄", real: false, rows: 82, src: SIM, what: "故意弄髒的手寫測驗表：單位混用、多餘空格、重複、打錯。用來練習清理。",
    cols: [["學員編號、年級、測驗", "編號、年級、前測或後測"], ["日期", "格式不一致"], ["揮棒速度、球速、立定跳遠", "公里、公里、公分；有缺值和錯誤的單位"]] },
];
export const CODES = [
  ["球種 pitchType", [["FF", "四縫線速球"], ["SI", "伸卡、二縫線"], ["FC", "卡特"], ["SL", "滑球"], ["CU", "曲球"], ["CH", "變速"], ["FO", "指叉（Savant 用 FS）"], ["ST", "橫掃滑球（Savant）"], ["KC", "彈指曲球（Savant）"]]],
  ["投球結果 pitchCode", [["B", "壞球"], ["S", "沒揮棒的好球"], ["SW", "揮棒落空"], ["F", "界外"], ["H", "打進場內"]]],
  ["打席結果 result", [["1B 2B 3B HR", "一安、二安、三安、全壘打"], ["uBB IBB HBP", "保送、故意四壞、觸身球"], ["SO", "三振"], ["GO FO", "滾地出局、飛球出局"], ["GIDP", "滾地雙殺"], ["FC E", "野手選擇、失誤"], ["SF SH", "高飛犧牲打、犧牲觸擊"], ["IGNORE", "打席沒打完半局就結束，不列入計算"]]],
  ["壘上狀況 bases", [["0", "無人"], ["1", "一壘"], ["2", "二壘"], ["3", "一、二壘"], ["4", "三壘"], ["5", "一、三壘"], ["6", "二、三壘"], ["7", "滿壘"]]],
  ["擊球 trajectory、hardness", [["G L F P", "滾地、平飛、高飛、內野高飛"], ["S M H", "弱、中、強"]]],
];

export const LINKS = [
  ["真實資料", [
    ["野球革命公開資料", "https://github.com/rebas-tw/rebas.tw-open-data", "中華職棒逐球 JSON，標示來源就能使用（ODC-By）。課程的模擬資料照它的格式設計"],
    ["Baseball Savant 搜尋", "https://baseballsavant.mlb.com/statcast_search", "大聯盟每一顆球，可以下載 CSV"],
    ["Savant 欄位說明", "https://baseballsavant.mlb.com/csv-docs", "逐球資料每個欄位的意思"],
    ["pybaseball", "https://github.com/jldbc/pybaseball", "用 Python 抓 Statcast、FanGraphs 資料"],
    ["baseballr", "https://billpetti.github.io/baseballr/", "用 R 抓同樣的資料"],
    ["Lahman 資料庫", "https://sabr.org/lahman-database/", "1871 年至今的球員和球隊成績"],
  ]],
  ["免費的書（英文）", [
    ["Analyzing Baseball Data with R", "https://beanumber.github.io/abdwr3e/", "第三版全文。得分期望值、好球帶、捕手偷好球都有完整程式，學完 R 線後最該讀的一本"],
    ["R for Data Science", "https://r4ds.hadley.nz/", "tidyverse 作者寫的入門書"],
    ["Python for Data Analysis", "https://wesmckinney.com/book/", "pandas 作者寫的教科書"],
    ["ggplot2", "https://ggplot2-book.org/", "想把圖畫得更好時查這本"],
  ]],
  ["觀念與新知", [
    ["FanGraphs Library", "https://library.fangraphs.com/", "每個進階數據的定義和用法"],
    ["MLB Glossary", "https://www.mlb.com/glossary", "官方數據名詞解釋"],
    ["FanGraphs 球團職缺", "https://blogs.fangraphs.com/category/job-postings", "看球團現在要什麼能力，最直接"],
    ["野球革命教學影片", "https://www.youtube.com/playlist?list=PLDjA-oL3_ChP7CP5vD-vrbAvJYV1pClhH", "中文，用 Python 處理中職資料"],
  ]],
];
