# 產生真實資料（Lahman Baseball Database，1871–2025，CC BY-SA 3.0，經 R 套件 Lahman 14.0-0）
# 用法：LC_ALL=C.UTF-8 Rscript tools/build_real.R   （在 learn/ 資料夾執行；少了 UTF-8 中文名字會變亂碼）
suppressMessages({library(Lahman); library(dplyr); library(readr)})
ppl <- People |> transmute(playerID, name = trimws(paste(nameFirst, nameLast)),
  birthYear, birthCountry, bats, throws, height, weight, debut)

# 1. 打者：2021–2025，單季 100 打席以上（換隊球員每隊一列）
bat <- Batting |> filter(yearID >= 2021) |>
  mutate(across(c(HBP, SF, SH, IBB, GIDP), \(x) coalesce(x, 0L)), PA = AB + BB + HBP + SF + SH) |>
  group_by(playerID, yearID) |> filter(sum(PA) >= 100) |> ungroup() |>
  transmute(year = yearID, playerID, team = as.character(teamID), lg = as.character(lgID), G, PA, AB, R, H,
            doubles = X2B, triples = X3B, HR, RBI, SB, CS, BB, IBB, SO, HBP, SF, SH) |>
  left_join(ppl |> select(playerID, name), by = "playerID") |>
  relocate(name, .after = playerID) |> arrange(year, playerID)
write_csv(bat, "data/mlb_batting.csv", na = "")

# 2. 球隊：2000–2025
tm <- Teams |> filter(yearID >= 2000) |>
  transmute(year = yearID, lg = as.character(lgID), team = as.character(teamID), name = as.character(name), G, W, L, R, RA,
            H, HR, BB, SO, SB, CS, ERA, HA, HRA, BBA, SOA, attendance) |> arrange(year, lg, team)
write_csv(tm, "data/mlb_teams.csv", na = "")

# 3. 捕手：2015–2025，每位球員每年每隊一列（被盜 SB、阻殺 CS、捕逸 PB）
cat_ <- Fielding |> filter(POS == "C", yearID >= 2015) |>
  transmute(year = yearID, playerID, team = as.character(teamID), lg = as.character(lgID), G, GS, InnOuts, PB, SB, CS) |>
  filter(SB + CS > 0) |>
  left_join(ppl |> select(playerID, name), by = "playerID") |> relocate(name, .after = playerID) |>
  arrange(year, playerID)
write_csv(cat_, "data/mlb_catchers.csv", na = "")

# 4. 球員基本資料（只留上面出現過的人）
ids <- unique(c(bat$playerID, cat_$playerID))
write_csv(ppl |> filter(playerID %in% ids) |> arrange(playerID), "data/mlb_players.csv", na = "")

# 5. 台灣出生的大聯盟投手，逐年
zh <- c(chenwe02="陳偉殷", wangch01="王建民", kuoho01="郭泓志", tsaoch01="曹錦輝", nifu01="倪福德", wangwe01="王維中",
        tengka01="鄧愷威", leech01="李振昌", huch02="胡智為", loch02="羅嘉仁", tsengje01="曾仁和", huangwe01="黃暐傑")
tw <- Pitching |> filter(playerID %in% names(zh)) |>
  transmute(year = yearID, playerID, name = unname(zh[as.character(playerID)]), team = as.character(teamID), W, L, G, GS, SV, IPouts, H, HR, BB, SO,
            HBP = coalesce(HBP, 0L), ER, BFP) |> arrange(year, playerID)
write_csv(tw, "data/tw_pitchers.csv", na = "")
for (f in c("mlb_batting","mlb_teams","mlb_catchers","mlb_players","tw_pitchers")) {
  d <- read_csv(paste0("data/", f, ".csv"), show_col_types = FALSE); cat(f, dim(d), file.size(paste0("data/", f, ".csv")), "bytes\n") }
print(tw |> filter(playerID=="wangch01")); print(cat_ |> count(year)); print(bat |> count(year))
