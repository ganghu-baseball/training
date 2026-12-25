// 實作室的範本。每一段 Python 和 R 都由 tools/verify_ref.mjs 執行過，並比對兩邊的數字。
export const TEMPLATES = [
  { name: "先摸清楚一份資料", what: "幾列幾欄、型態、缺值、範圍合不合理", files: ["mlb_batting.csv"], py: `import pandas as pd
df = pd.read_csv("mlb_batting.csv")     # 換成你的檔名

print(df.shape, "列、欄")
print(df.isna().sum().sort_values(ascending=False).head(8))   # 缺值最多的欄位
df.describe().round(2)                  # 最小值、最大值合不合理`, r: `library(readr)
library(dplyr)
df <- read_csv("mlb_batting.csv")       # 換成你的檔名

glimpse(df)                             # 欄位和型態
sort(colSums(is.na(df)), decreasing = TRUE) |> head(8)   # 缺值最多的欄位
summary(df)                             # 最小值、最大值合不合理` },
  { name: "排行榜：先設門檻，再取前十名", what: "長條圖，次數太少的人不列入", files: ["mlb_catchers.csv"], py: `import pandas as pd
import matplotlib.pyplot as plt

d = pd.read_csv("mlb_catchers.csv")
d = d[d["year"] == 2025].copy()
d["tries"] = d["SB"] + d["CS"]
d["rate"] = d["CS"] / d["tries"]
top = d[d["tries"] >= 50].nlargest(10, "rate")      # 門檻：至少 50 次企圖

fig, ax = plt.subplots(figsize=(7, 5))
bars = ax.barh(top["name"], top["rate"] * 100, color=["#FE7F2D"] + ["#C9CEC6"] * 9)
ax.bar_label(bars, fmt="%.1f%%", padding=4)
ax.invert_yaxis()
ax.set_title("2025 年阻殺率前十名", loc="left", fontweight="bold")
ax.set_xticks([])
ax.spines[:].set_visible(False)
plt.tight_layout()
plt.show()

top[["name", "tries", "rate"]].round(3)`, r: `library(readr)
library(dplyr)
library(ggplot2)

top <- read_csv("mlb_catchers.csv") |>
  filter(year == 2025) |>
  mutate(tries = SB + CS, rate = CS / tries) |>
  filter(tries >= 50) |>                             # 門檻：至少 50 次企圖
  slice_max(rate, n = 10)

ggplot(top, aes(rate * 100, reorder(name, rate), fill = rate == max(rate))) +
  geom_col(show.legend = FALSE) +
  geom_text(aes(label = sprintf("%.1f%%", rate * 100)), hjust = -0.15) +
  scale_fill_manual(values = c("#C9CEC6", "#FE7F2D")) +
  scale_x_continuous(expand = expansion(c(0, 0.15)), breaks = NULL) +
  labs(title = "2025 年阻殺率前十名", x = NULL, y = NULL) +
  theme_minimal(base_size = 13) +
  theme(panel.grid = element_blank(), plot.title.position = "plot")

top |> select(name, tries, rate) |> mutate(rate = round(rate, 3))` },
  { name: "分組統計：每個比率都附樣本數", what: "每種球的球數、平均球速、揮空率", files: ["sim_pitches.csv"], py: `import pandas as pd
p = pd.read_csv("sim_pitches.csv")
p["swing"] = p["pitchCode"].isin(["SW", "F", "H"])
p["whiff"] = p["pitchCode"] == "SW"

g = p.groupby("pitchType").agg(n=("pitchType", "size"), kmh=("velocity", "mean"), swings=("swing", "sum"), whiffs=("whiff", "sum"))
g["whiff_rate"] = g["whiffs"] / g["swings"]
g.sort_values("whiff_rate", ascending=False).round(3).reset_index()`, r: `library(readr)
library(dplyr)
p <- read_csv("sim_pitches.csv") |>
  mutate(swing = pitchCode %in% c("SW", "F", "H"), whiff = pitchCode == "SW")

p |>
  summarise(n = n(), kmh = mean(velocity, na.rm = TRUE), swings = sum(swing), whiffs = sum(whiff), .by = pitchType) |>
  mutate(whiff_rate = whiffs / swings) |>
  arrange(desc(whiff_rate)) |>
  mutate(across(c(kmh, whiff_rate), \\(x) round(x, 3)))` },
  { name: "好球帶九宮格熱區", what: "每一格的揮空率，投手視角", files: ["sim_pitches.csv"], py: `import pandas as pd
import matplotlib.pyplot as plt

p = pd.read_csv("sim_pitches.csv")
s = p[p["pitchCode"].isin(["SW", "F", "H"])].copy()          # 只看有揮棒的球
s["col"] = pd.cut(s["coordX"], [-50, -50/3, 50/3, 50], labels=[0, 1, 2], include_lowest=True)
s["row"] = pd.cut(s["coordY"], [-60, -20, 20, 60], labels=[2, 1, 0], include_lowest=True)
s["whiff"] = s["pitchCode"] == "SW"
z = s.pivot_table(index="row", columns="col", values="whiff", observed=True).sort_index(ascending=True)
z = z.reindex([0, 1, 2])                                     # 最上面那一列是高球

fig, ax = plt.subplots(figsize=(4.4, 5))
ax.imshow(z, cmap="Oranges", vmin=0.05, vmax=0.25, aspect=1.2)
for i in range(3):
    for j in range(3):
        ax.text(j, i, f"{z.iloc[i, j]:.0%}", ha="center", va="center", fontsize=15)
ax.set_title("好球帶揮空率（投手視角）", loc="left", fontweight="bold")
ax.axis("off")
plt.show()

z.astype(float).round(3)`, r: `library(readr)
library(dplyr)
library(ggplot2)

z <- read_csv("sim_pitches.csv") |>
  filter(pitchCode %in% c("SW", "F", "H")) |>               # 只看有揮棒的球
  mutate(
    col = cut(coordX, c(-50, -50/3, 50/3, 50), labels = FALSE, include.lowest = TRUE),
    row = cut(coordY, c(-60, -20, 20, 60), labels = FALSE, include.lowest = TRUE)
  ) |>
  filter(!is.na(col), !is.na(row)) |>
  summarise(whiff = mean(pitchCode == "SW"), n = n(), .by = c(row, col))

ggplot(z, aes(col, row, fill = whiff)) +
  geom_tile(colour = "white", linewidth = 2) +
  geom_text(aes(label = scales::percent(whiff, 1)), size = 6) +
  scale_fill_gradient(low = "#FFF6E2", high = "#FE7F2D", guide = "none") +
  coord_fixed(ratio = 1.2) +
  labs(title = "好球帶揮空率（投手視角）") +
  theme_void(base_size = 14)

z |> arrange(desc(row), col) |> pull(whiff) |> round(3) |> matrix(3, byrow = TRUE)` },
  { name: "得分期望值表", what: "24 種壘上狀況，平均還會得幾分", files: ["sim_pa.csv"], py: `import pandas as pd
pa = pd.read_csv("sim_pa.csv")

pa["before"] = pa["awayScores"] + pa["homeScores"]
pa["after"] = pa["endAwayScores"] + pa["endHomeScores"]
half = pa.groupby(["seq", "inning", "half"])
pa["rest"] = half["after"].transform("max") - pa["before"]    # 從這個打席起，還得幾分
full = pa[half["endOuts"].transform("max") == 3]              # 沒打完的半局不算

re = full.pivot_table(index="bases", columns="outs", values="rest")
name = {0: "無人", 1: "一壘", 2: "二壘", 3: "一二壘", 4: "三壘", 5: "一三壘", 6: "二三壘", 7: "滿壘"}
re.rename(index=name).round(2)`, r: `library(readr)
library(dplyr)
library(tidyr)

state <- read_csv("sim_pa.csv") |>
  mutate(now = awayScores + homeScores, after = endAwayScores + endHomeScores) |>
  mutate(rest = max(after) - now, full = max(endOuts) == 3, .by = c(seq, inning, half)) |>   # 還得幾分
  filter(full) |>                                                                            # 沒打完的半局不算
  summarise(re = round(mean(rest), 2), .by = c(bases, outs))

name <- c("無人", "一壘", "二壘", "一二壘", "三壘", "一三壘", "二三壘", "滿壘")
state |>
  arrange(outs) |>
  pivot_wider(names_from = outs, values_from = re) |>
  arrange(bases) |>
  mutate(bases = name[bases + 1])` },
  { name: "盜壘成功率模型", what: "輸入投手、捕手、跑者的秒數，算出成功機率", files: ["sim_steals.csv"], py: `import pandas as pd
import statsmodels.formula.api as smf

st = pd.read_csv("sim_steals.csv")
st["ok"] = (st["result"] == "SB").astype(int)
model = smf.logit("ok ~ deliverySec + popSec + runnerSec", data=st).fit(disp=0)

# 換成你要評估的對手
case = pd.DataFrame({"deliverySec": [1.30, 1.30, 1.45], "popSec": [1.95, 2.05, 2.05], "runnerSec": [3.45, 3.45, 3.45]})
case["prob"] = model.predict(case)
case.round(3)`, r: `library(readr)
library(dplyr)

st <- read_csv("sim_steals.csv") |> mutate(ok = result == "SB")
model <- glm(ok ~ deliverySec + popSec + runnerSec, data = st, family = binomial)

# 換成你要評估的對手
case <- tibble(deliverySec = c(1.30, 1.30, 1.45), popSec = c(1.95, 2.05, 2.05), runnerSec = c(3.45, 3.45, 3.45))
case |> mutate(prob = round(predict(model, case, type = "response"), 3))` },
  { name: "比率的可能範圍", what: "樣本小的時候，真實能力可能落在哪裡（95% 信賴區間）", files: ["mlb_catchers.csv"], py: `import pandas as pd

def wilson(k, n, z=1.96):                     # k 次成功、共 n 次
    p = k / n
    mid = (p + z**2 / (2 * n)) / (1 + z**2 / n)
    half = z * ((p * (1 - p) / n + z**2 / (4 * n**2)) ** 0.5) / (1 + z**2 / n)
    return mid - half, mid + half

c = pd.read_csv("mlb_catchers.csv")
c = c[c["year"] == 2025].copy()
c["n"] = c["SB"] + c["CS"]
c = c[c["n"] >= 20]
c["rate"] = c["CS"] / c["n"]
c["low"], c["high"] = wilson(c["CS"], c["n"])
c.nlargest(10, "rate")[["name", "n", "rate", "low", "high"]].round(3)`, r: `library(readr)
library(dplyr)

wilson <- function(k, n, z = 1.96) {          # k 次成功、共 n 次
  p <- k / n
  mid <- (p + z^2 / (2 * n)) / (1 + z^2 / n)
  half <- z * sqrt(p * (1 - p) / n + z^2 / (4 * n^2)) / (1 + z^2 / n)
  tibble(low = mid - half, high = mid + half)
}

read_csv("mlb_catchers.csv") |>
  filter(year == 2025, SB + CS >= 20) |>
  mutate(n = SB + CS, rate = CS / n, wilson(CS, n)) |>
  slice_max(rate, n = 10, with_ties = FALSE) |>
  select(name, n, rate, low, high) |>
  mutate(across(rate:high, \\(x) round(x, 3)))` },
  { name: "前測後測：訓練有沒有效", what: "平均進步多少、可信的範圍、進步人數", files: [], py: `import numpy as np
import pandas as pd
from scipy import stats

# 換成你的學員。也可以按「貼上表格」，直接從試算表複製過來
d = pd.DataFrame({
    "name":   ["學員01", "學員02", "學員03", "學員04", "學員05", "學員06", "學員07", "學員08"],
    "before": [98.2, 104.5, 91.0, 110.3, 101.8, 95.6, 107.1, 99.4],
    "after":  [101.5, 105.2, 95.8, 111.0, 106.9, 95.1, 110.4, 103.3],
})
gain = d["after"] - d["before"]

low, high = stats.t.interval(0.95, len(gain) - 1, loc=gain.mean(), scale=stats.sem(gain))
print(f"{len(gain)} 人裡有 {(gain > 0).sum()} 人進步，平均 {gain.mean():+.1f}")
print(f"可信的範圍：{low:+.1f} 到 {high:+.1f}")
print("範圍沒有包含 0，不像只是運氣" if low > 0 else "範圍包含 0，人數或測驗次數還不夠下結論")
np.array([gain.mean(), low, high]).round(3)`, r: `# 換成你的學員。也可以按「貼上表格」，直接從試算表複製過來
d <- data.frame(
  name   = c("學員01", "學員02", "學員03", "學員04", "學員05", "學員06", "學員07", "學員08"),
  before = c(98.2, 104.5, 91.0, 110.3, 101.8, 95.6, 107.1, 99.4),
  after  = c(101.5, 105.2, 95.8, 111.0, 106.9, 95.1, 110.4, 103.3)
)
gain <- d$after - d$before

ci <- t.test(gain)$conf.int
cat(sprintf("%d 人裡有 %d 人進步，平均 %+.1f\\n", length(gain), sum(gain > 0), mean(gain)))
cat(sprintf("可信的範圍：%+.1f 到 %+.1f\\n", ci[1], ci[2]))
cat(if (ci[1] > 0) "範圍沒有包含 0，不像只是運氣\\n" else "範圍包含 0，人數或測驗次數還不夠下結論\\n")
round(c(mean(gain), ci), 3)` },
  { name: "Savant 逐球檔", what: "英里換公里、英尺換公分、判斷是不是好球", files: [], py: `import os
import pandas as pd

# 在 Baseball Savant 搜尋後按 Download Data as CSV，改名成 savant.csv 再上傳
if os.path.exists("savant.csv"):
    sv = pd.read_csv("savant.csv")
else:                                   # 還沒上傳時，先用三球示範
    sv = pd.DataFrame({"pitch_type": ["FF", "FF", "CU"], "release_speed": [95.8, 96.4, 77.1],
                       "plate_x": [-0.42, 0.95, 0.15], "plate_z": [3.10, 2.45, 1.38],
                       "sz_top": [3.40, 3.40, 3.18], "sz_bot": [1.58, 1.58, 1.50]})

ball = 0.121                            # 球的半徑（英尺），擦到邊也算好球
sv["kmh"] = sv["release_speed"] * 1.609344
sv["x_cm"] = -sv["plate_x"] * 30.48     # 原本是捕手視角，加負號變成投手視角
sv["z_cm"] = sv["plate_z"] * 30.48
sv["in_zone"] = (sv["plate_x"].abs() <= 0.708 + ball) & sv["plate_z"].between(sv["sz_bot"] - ball, sv["sz_top"] + ball)
sv.groupby("pitch_type").agg(n=("kmh", "size"), kmh=("kmh", "mean"), zone=("in_zone", "mean")).round(2).reset_index()`, r: `library(readr)
library(dplyr)

# 在 Baseball Savant 搜尋後按 Download Data as CSV，改名成 savant.csv 再上傳
sv <- if (file.exists("savant.csv")) read_csv("savant.csv") else
  tibble(pitch_type = c("FF", "FF", "CU"), release_speed = c(95.8, 96.4, 77.1),       # 還沒上傳時，先用三球示範
         plate_x = c(-0.42, 0.95, 0.15), plate_z = c(3.10, 2.45, 1.38),
         sz_top = c(3.40, 3.40, 3.18), sz_bot = c(1.58, 1.58, 1.50))

ball <- 0.121                           # 球的半徑（英尺），擦到邊也算好球
sv <- sv |> mutate(
  kmh = release_speed * 1.609344,
  x_cm = -plate_x * 30.48,              # 原本是捕手視角，加負號變成投手視角
  z_cm = plate_z * 30.48,
  in_zone = abs(plate_x) <= 0.708 + ball & plate_z >= sz_bot - ball & plate_z <= sz_top + ball
)
sv |> summarise(n = n(), kmh = round(mean(kmh), 2), zone = round(mean(in_zone), 2), .by = pitch_type) |> arrange(pitch_type)` },
  { name: "野球革命 JSON", what: "把一層包一層的比賽檔攤平成逐球表", files: ["sim_games.json"], py: `import json
import pandas as pd
with open("sim_games.json", encoding="utf-8") as f:       # 換成你下載的檔名
    games = json.load(f)
games = games if isinstance(games, list) else [games]     # 只有一場比賽的檔案也能用

rows = [{**{k: v for k, v in e.items() if k != "runners"}, "seq": g["seq"], "inning": pa["inning"], "batterName": pa["batterName"], "result": pa["result"]}
        for g in games for side in ("awayPAList", "homePAList") for pa in g[side] for e in pa["events"]]
balls = pd.DataFrame(rows)
for c in ["velocity", "coordX", "coordY"]:
    balls[c] = pd.to_numeric(balls[c], errors="coerce")

balls.groupby("pitchType")["velocity"].agg(["size", "mean"]).round(1).reset_index()`, r: `library(jsonlite)
library(dplyr)
library(tidyr)

games <- fromJSON("sim_games.json") |> as_tibble()        # 換成你下載的檔名
balls <- games |>
  select(seq, awayPAList, homePAList) |>
  pivot_longer(-seq, names_to = "side", values_to = "pa") |>
  unnest(pa) |>                                           # 打開打席
  select(seq, inning, events) |>
  unnest(events) |>                                       # 打開每一球
  mutate(across(c(velocity, coordX, coordY), as.numeric))

balls |> summarise(size = n(), mean = round(mean(velocity, na.rm = TRUE), 1), .by = pitchType) |> arrange(pitchType)` },
];
