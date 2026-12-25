// 把工具書和實作室範本的每一段程式用 Python 和 R 各跑一次，並比對兩邊算出來的數字。
// 用法：PYTHON=… RSCRIPT=… node tools/verify_ref.mjs
import { writeFileSync, mkdtempSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { STATS, SHEET, SHEET_PRE, TABLES } from "../js/ref.js";
import { TEMPLATES } from "../js/templates.js";
const root = path.resolve(import.meta.dirname, ".."), tmp = mkdtempSync(path.join(tmpdir(), "ref-"));
const jobs = [...STATS.filter((s) => s.py).map((s) => ({ id: s.abbr, set: "stats", py: s.py, r: s.r })), ...SHEET.flatMap(([g, rows]) => rows.map(([id, py, r]) => ({ id: `${g}／${id}`, set: "sheet", py, r }))), ...TEMPLATES.map((t) => ({ id: "範本／" + t.name, set: "tpl", py: t.py, r: t.r }))];
writeFileSync(path.join(tmp, "jobs.json"), JSON.stringify({ jobs, tables: TABLES, pre: SHEET_PRE }));
writeFileSync(path.join(tmp, "v.py"), `
import ast, json, sys, os, warnings; warnings.simplefilter("ignore")
import matplotlib; matplotlib.use("Agg")
import pandas as pd, numpy as np
J = json.load(open(sys.argv[1])); os.chdir(sys.argv[2]); out = []
def nums(v):
    if v is None: return None
    try: a = pd.to_numeric(pd.Series(np.asarray(v, dtype=object).ravel()), errors="coerce").dropna().astype(float)
    except Exception: return None
    return sorted(round(x, 6) for x in a if np.isfinite(x))[:4000]
S = {"pd": pd}
exec(J["pre"]["py"], S)
os.makedirs("/tmp/refout", exist_ok=True)
for j in J["jobs"]:
    ns = S if j["set"] == "sheet" else {"pd": pd, **{k: pd.read_csv(f) for k, f in J["tables"].items()}}
    try:
        t = ast.parse(j["py"].replace('"top.csv"', '"/tmp/refout/top.csv"')); last = t.body.pop() if isinstance(t.body[-1], ast.Expr) else None
        sys.stdout = open(os.devnull, "w"); exec(compile(t, "x", "exec"), ns); v = eval(compile(ast.Expression(last.value), "x", "eval"), ns) if last else None; sys.stdout = sys.__stdout__
        out.append({"ok": True, "v": nums(v)})
    except Exception as e:
        sys.stdout = sys.__stdout__; out.append({"ok": False, "e": repr(e)})
json.dump(out, open(sys.argv[3], "w"))
`);
writeFileSync(path.join(tmp, "v.R"), `
a <- commandArgs(TRUE); J <- jsonlite::fromJSON(a[1], simplifyVector = FALSE); setwd(a[2]); invisible(Sys.setlocale("LC_ALL", "C.UTF-8")); pdf(NULL); options(readr.show_col_types = FALSE)
suppressPackageStartupMessages({ library(readr); library(dplyr); library(tidyr); library(stringr) })
nums <- function(v) { if (is.null(v) || is.function(v) || inherits(v, c("ggplot", "glm", "lm", "gg"))) return(NULL); x <- suppressWarnings(as.numeric(unlist(v))); x <- x[is.finite(x)]; head(sort(round(x, 6)), 4000) }
S <- new.env(parent = globalenv()); eval(parse(text = J$pre$r), S); dir.create("/tmp/refout", showWarnings = FALSE)
out <- lapply(J$jobs, function(j) {
  e <- if (j$set == "sheet") S else { e <- new.env(parent = globalenv()); for (k in names(J$tables)) assign(k, read_csv(J$tables[[k]]), e); e }
  tryCatch({ v <- NULL; sink(nullfile()); for (x in parse(text = gsub('"top.csv"', '"/tmp/refout/top.csv"', j$r, fixed = TRUE))) v <- suppressWarnings(suppressMessages(eval(x, e))); if (inherits(v, "ggplot")) suppressWarnings(suppressMessages(print(v))); sink(); { n <- nums(v); list(ok = TRUE, v = if (length(n)) I(n) else NULL) } }, error = function(err) { sink(); list(ok = FALSE, e = conditionMessage(err)) })
})
writeLines(jsonlite::toJSON(out, auto_unbox = TRUE, digits = 8, null = "null"), a[3])
`);
const run = (cmd, f, o) => { const r = spawnSync(cmd, [path.join(tmp, f), path.join(tmp, "jobs.json"), path.join(root, "data"), o], { encoding: "utf8", env: { ...process.env, LC_ALL: "C.UTF-8" } }); if (r.status) { console.log(r.stderr.slice(-3000)); process.exit(1); } return JSON.parse(readFileSync(o, "utf8")); };
const P = run(process.env.PYTHON || "python3", "v.py", path.join(tmp, "p.json")), R = run(process.env.RSCRIPT || "Rscript", "v.R", path.join(tmp, "r.json"));
let bad = 0, same = 0, skip = [];
jobs.forEach((j, i) => {
  const p = P[i], r = R[i], arr = (v) => v == null ? null : [].concat(v);
  if (!p.ok || !r.ok) { bad++; return console.log("✗", j.id, p.ok ? "" : "Python: " + p.e, r.ok ? "" : "R: " + r.e); }
  const a = arr(p.v), b = arr(r.v);
  if (a?.length && b?.length && a.length === b.length && !j.id.includes("隨機")) {        // 兩種語言的亂數本來就不同
    const k = a.findIndex((x, n) => Math.abs(x - b[n]) > 1e-4 * Math.max(1, Math.abs(x)));
    if (k < 0) same++; else { bad++; console.log("✗", j.id, "兩邊數字不同", a.slice(0, 5), b.slice(0, 5)); }
  } else skip.push(`${j.id}(${a?.length ?? "–"}/${b?.length ?? "–"})`);
});
console.log(`${jobs.length} 段：兩種語言數字相同 ${same}，只檢查能不能執行 ${skip.length}：${skip.join("、")}`); console.log(bad ? `有 ${bad} 個問題` : "全部通過"); process.exit(bad ? 1 : 0);
