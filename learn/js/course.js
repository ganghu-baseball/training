// 課程目錄與進度的計算：下一課、每局完成數、待複習的卡。日程的推算在 journey.js。
import { parseLesson } from "./parse.js";
import { get, all, one } from "./store.js";
import { day, addDays } from "./ui.js";

export let I;
export async function loadIndex() { I = await (await fetch("content/index.json")).json(); }
export const LANG = { py: "Python", r: "R", x: "真實資料作品" };
// 三條路線：py、r 是課程，x 是學完之後用真實資料做的作品（用哪種語言寫在課文檔頭）
export const trackOf = (id) => ({ p: "py", r: "r", x: "x" })[id[0]];
export const langOf = (id) => id[0] === "x" ? I.lessons[id].lang : trackOf(id);
export const numOf = (id) => +id.slice(1, 3);
export const order = (t) => I.tracks[t].flatMap((x) => x.ids);
export const inningOf = (id) => I.tracks[trackOf(id)].findIndex((x) => x.ids.includes(id));
export const nameOf = (id) => id[0] === "x" ? `真實資料作品${"一二三"[numOf(id) - 1]}` : `${LANG[trackOf(id)]} 第 ${numOf(id)} 課`;

const cache = {};
export const lesson = (id) => cache[id] ||= fetch(`content/${trackOf(id)}/${id}.md`).then((r) => { if (!r.ok) throw new Error("讀不到這一課"); return r.text(); }).then((t) => parseLesson(t, id)).catch((e) => { delete cache[id]; throw e; });

export const isDone = (id) => !!get("done", id)?.v;
export const exOk = (id) => { let n = 0; for (let k = 1; k <= I.lessons[id].ex; k++) if (get("ex", `${id}-${k}`)?.ok) n++; return n; };
const quizN = (id) => { let n = 0; for (let k = 1; k <= I.lessons[id].qz; k++) if (get("quiz", `${id}-q${k}`)) n++; return n; };
// 0 到 1：這一課做了多少
export const part = (id) => { const l = I.lessons[id]; return isDone(id) ? 1 : (exOk(id) * 2 + quizN(id)) / (l.ex * 2 + l.qz || 1) * .95; };
// 每天幾分鐘、星期幾要學、從哪天開始、順序（py 先 Python／r 先 R／mix 輪流）、趕時間、哪幾天請假
export const plan = () => { const p = one("plan") || {}; return { d: 60, w: [0, 1, 2, 3, 4, 5, 6], s: "", o: "py", lite: false, off: [], ...p }; };
export const skipped = (id) => plan().lite && !!I.lessons[id].later && !isDone(id);
export const nextOf = (t) => order(t).find((id) => !isDone(id) && !skipped(id)) || null;
export function totals(t) {
  const ids = order(t);
  return { done: ids.filter(isDone).length, n: ids.length, ex: ids.reduce((a, id) => a + exOk(id), 0), exN: ids.reduce((a, id) => a + I.lessons[id].ex, 0) };
}

// ── 複習 ──
export const GAPS = [1, 3, 7, 14, 30, 60];
export function cards() {
  const out = [], today = day();
  for (const id of [...order("py"), ...order("r"), ...order("x")]) {
    const d = get("done", id);
    if (d?.v) for (const [cid, q, a] of I.lessons[id].cards) {
      const c = get("card", cid); out.push({ id: cid, les: id, q, a, b: c?.b ?? 0, d: c?.d || day(addDays(new Date(d.t), 1)), n: !c });
    }
    for (let k = 1; k <= I.lessons[id].qz; k++) {                          // 第一次就答錯的問題，也要再考一次
      const qid = `${id}-q${k}`, r = get("quiz", qid), c = get("card", qid);
      if (r && !r.ok) out.push({ id: qid, les: id, quiz: k, b: c?.b ?? 0, d: c?.d || day(addDays(new Date(r.t), 1)), n: !c });
    }
  }
  return out.map((c) => ({ ...c, due: c.d <= today }));
}
export const dueCount = () => cards().filter((c) => c.due).length;
export function streak() {
  const D = all("days"), on = (k) => D[k] && ((D[k].m || 0) >= 5 || (D[k].n || 0) > 0);
  let d = new Date(), n = 0; if (!on(day(d))) d = addDays(d, -1);
  while (on(day(d))) { n++; d = addDays(d, -1); }
  return n;
}
export const todayMin = () => Math.round(all("days")[day()]?.m || 0);

// ── 里程碑：走到這一課，就會做這件事 ──
export const MILES = {
  p10: "寫得出一份投手報告", p15: "會用 pandas 整理和合併資料", p23: "第一張可以公開的圖卡", p27: "會做迴歸模型", p32: "能回答「要不要跑」「阻殺是誰的功勞」", p38: "一頁對戰情蒐報告",
  r08: "用 R 寫得出投手報告", r12: "會用 dplyr 整理資料", r21: "台灣投手的生涯圖卡", r25: "會用 R 做統計模型", r31: "先發捕手評估報告",
  x01: "拆解一位真實的大聯盟投手", x02: "真實捕手的傳球分析", x03: "一份自己題目的作品",
};
