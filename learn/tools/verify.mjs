// 用法：node tools/verify.mjs py|r [課號,課號] [show] [圖片輸出資料夾]
// 環境變數 PYTHON、RSCRIPT 可以指定要用哪一個 Python／R。
import { readFileSync, readdirSync, writeFileSync, mkdtempSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseLesson } from "../js/parse.js";
const root = path.resolve(import.meta.dirname, ".."), [track, only = "", show = "", shots = ""] = process.argv.slice(2);
const pick = only && only !== "all" ? new Set(only.split(",")) : null, dir = path.join(root, "content", track);
const L = readdirSync(dir).filter((f) => f.endsWith(".md")).sort().map((f) => parseLesson(readFileSync(path.join(dir, f), "utf8"), f)).filter((l) => !pick || pick.has(l.id));
const tmp = path.join(mkdtempSync(path.join(tmpdir(), "learn-")), "lessons.json");
writeFileSync(tmp, JSON.stringify(L));
const [cmd, file] = track === "py" ? [process.env.PYTHON || "python3", "verify.py"] : [process.env.RSCRIPT || "Rscript", "verify.R"];
process.exit(spawnSync(cmd, [path.join(root, "tools", file), tmp, show || "quiet", ...(shots ? [path.resolve(shots)] : [])], { stdio: "inherit" }).status);
