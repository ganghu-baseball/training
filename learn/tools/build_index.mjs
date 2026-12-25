// 從課文產生 content/index.json：課程目錄、複習卡、口頭問答。改完課文後執行：node tools/build_index.mjs
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseLesson, stepsOf, readRuns } from "../js/parse.js";
const root = path.resolve(import.meta.dirname, "..");
const INN = {
  py: [["基本功", "數字、文字、清單、字典", 5], ["讓程式自己做事", "判斷、迴圈、函式、除錯", 5], ["資料表", "pandas：篩選、計算、分組、合併", 5], ["清理資料", "髒資料、換形狀、巢狀 JSON", 3], ["把數據畫出來", "排行、分布、好球帶、圖卡", 5], ["統計", "量尺、信賴區間、迴歸模型", 4], ["棒球決策", "得分期望值、盜壘、阻殺歸因", 5], ["上工的工具", "SQL、機器學習、自己的電腦、Git", 4], ["畢業", "答辯與情蒐報告", 2]],
  r: [["基本功", "數字、向量、文字、資料表", 4], ["讓程式自己做事", "判斷、函式、除錯", 4], ["管線", "dplyr：篩選、計算、分組", 4], ["合併與清理", "合併、髒資料、換形狀、JSON", 4], ["ggplot2 畫圖", "一層一層疊出圖，做成圖卡", 5], ["統計", "量尺、信賴區間、迴歸", 4], ["棒球決策", "得分期望值、盜壘、混合模型", 3], ["上工的工具", "SQL、RStudio、Quarto", 2], ["畢業", "選出先發捕手", 1]],
  x: [["用真實資料做作品", "學完一種語言，就用官方資料做一件拿得出去的作品", 3]],
};
// 時間不夠時，可以先跳過、之後再補的課
const LATER = new Set(["p18", "p26", "p34", "p36", "r07", "r14", "r16", "r22", "r29"]);
const out = { tracks: {} }, plain = (s) => s.replace(/`([^`]+)`/g, "$1").replace(/\*\*/g, "");
for (const t of ["py", "r", "x"]) {
  const L = readdirSync(path.join(root, "content", t)).filter((f) => f.endsWith(".md")).sort().map((f) => parseLesson(readFileSync(path.join(root, "content", t, f), "utf8"), f));
  let k = 0;
  out.tracks[t] = INN[t].map(([name, sub, n]) => ({ name, sub, ids: L.slice(k, k += n).map((l) => l.id) }));
  if (k !== L.length) throw new Error(`${t} 的局數分配 ${k} 跟課數 ${L.length} 不合`);
  for (const l of L) if (!l.tip) throw new Error(`${l.id} 還沒有帶路提示 tip`);
  for (const l of L) (out.lessons ||= {})[l.id] = { t: l.title, min: l.min, make: plain(l.make), tip: l.tip, ...(l.project && { pj: 1 }), ...(l.lang && { lang: l.lang }), ...(LATER.has(l.id) && { later: 1 }), runs: readRuns(l), st: stepsOf(l), ex: l.tries.length, qz: l.quiz.length, cards: l.cards.map((c) => [c.id, c.q, c.a]), says: l.says.map((s) => [s.id, s.ask, s.pts]) };
}
writeFileSync(path.join(root, "content", "index.json"), JSON.stringify(out));
const all = Object.values(out.lessons); console.log(all.length, "課", all.reduce((a, l) => a + l.min, 0), "分鐘", all.reduce((a, l) => a + l.ex, 0), "題練習", all.reduce((a, l) => a + l.cards.length, 0), "張卡", all.reduce((a, l) => a + l.says.length, 0), "題口頭", (JSON.stringify(out).length / 1024).toFixed(0) + " K 字");
