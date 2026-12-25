// 課程目錄與進度的計算：下一課、每局完成數、待複習的卡、預計完成日。
import { parseLesson } from "./parse.js";
import { get, all, one } from "./store.js";
import { day, addDays, parseDay } from "./ui.js";

export let I;
export async function loadIndex() { I = await (await fetch("content/index.json")).json(); }
export const LANG = { py: "Python", r: "R" };
export const langOf = (id) => id[0] === "p" ? "py" : "r";
export const numOf = (id) => +id.slice(1, 3);
export const order = (t) => I.tracks[t].flatMap((x) => x.ids);
export const inningOf = (id) => I.tracks[langOf(id)].findIndex((x) => x.ids.includes(id));
export const nameOf = (id) => `${LANG[langOf(id)]} 第 ${numOf(id)} 課`;

const cache = {};
export const lesson = (id) => cache[id] ||= fetch(`content/${langOf(id)}/${id}.md`).then((r) => { if (!r.ok) throw new Error("讀不到這一課"); return r.text(); }).then((t) => parseLesson(t, id)).catch((e) => { delete cache[id]; throw e; });

export const isDone = (id) => !!get("done", id)?.v;
export const exOk = (id) => { let n = 0; for (let k = 1; k <= I.lessons[id].ex; k++) if (get("ex", `${id}-${k}`)?.ok) n++; return n; };
const quizN = (id) => { let n = 0; for (let k = 1; k <= I.lessons[id].qz; k++) if (get("quiz", `${id}-q${k}`)) n++; return n; };
// 0 到 1：這一課做了多少
export const part = (id) => { const l = I.lessons[id]; return isDone(id) ? 1 : (exOk(id) * 2 + quizN(id)) / (l.ex * 2 + l.qz || 1) * .95; };
export const plan = () => ({ h: 7, lite: false, mix: false, ...one("plan") });
export const skipped = (id) => plan().lite && I.lessons[id].later && !isDone(id);
export const nextOf = (t) => order(t).find((id) => !isDone(id) && !skipped(id)) || null;
// 主線：先 Python 再 R；選了同時學，就看最近學的是哪一條的另一條
export function mainTrack() {
  const p = nextOf("py"), r = nextOf("r"), last = one("track");
  if (!p) return "r"; if (!r) return "py";
  return last || "py";
}
export function totals(t) {
  const ids = order(t);
  return { done: ids.filter(isDone).length, n: ids.length, ex: ids.reduce((a, id) => a + exOk(id), 0), exN: ids.reduce((a, id) => a + I.lessons[id].ex, 0) };
}
// 剩下的分鐘數，把複習和卡關的時間算進去（多留四分之一）
export const EXTRA = 1.25;
export const minutesLeft = (ids) => ids.filter((id) => !isDone(id) && !skipped(id)).reduce((a, id) => a + I.lessons[id].min * (1 - part(id)), 0) * EXTRA;

// ── 複習 ──
export const GAPS = [1, 3, 7, 14, 30, 60];
export function cards() {
  const out = [], today = day();
  for (const id of [...order("py"), ...order("r")]) {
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

// ── 進度表：照每週時數，算出每一個里程碑的日期 ──
export const MILES = {
  p10: "寫得出一份投手報告", p15: "會用 pandas 整理和合併資料", p23: "第一張可以公開的圖卡", p27: "會做迴歸模型", p32: "能回答「要不要跑」「阻殺是誰的功勞」", p38: "一頁對戰情蒐報告",
  r08: "用 R 寫得出投手報告", r12: "會用 dplyr 整理資料", r21: "台灣投手的生涯圖卡", r25: "會用 R 做統計模型", r31: "先發捕手評估報告",
};
export function schedule(p = plan()) {
  const per = p.h * 60 / 7, start = p.s && parseDay(p.s) > new Date() ? parseDay(p.s) : new Date(), A = order("py"), B = order("r");
  let seq = [...A, ...B];
  if (p.mix) { seq = []; for (let i = 0, j = 0; i < A.length || j < B.length;) { if (i < A.length && (i < 15 || i / A.length <= (j + 12) / (B.length + 12) || j >= B.length)) seq.push(A[i++]); else seq.push(B[j++]); } }   // Python 先學到第 15 課，之後兩邊輪流
  let sum = 0; const out = [];
  for (const id of seq) {
    if (!isDone(id) && !(p.lite && I.lessons[id].later)) sum += I.lessons[id].min * (1 - part(id)) * EXTRA;
    if (MILES[id]) out.push({ id, what: MILES[id], ok: isDone(id), date: isDone(id) ? new Date(get("done", id).t) : addDays(start, Math.ceil(sum / per)) });
  }
  return { miles: out, end: addDays(start, Math.ceil(sum / per)), hours: sum / 60 };
}
