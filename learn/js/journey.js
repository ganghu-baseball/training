// 學習歷程：把課程拆成一步一步，照每天能學的時間排進日曆。
// 「今天的清單」不另外存：從每筆紀錄的時間倒推今天零點時的進度，再排一次。所以每台裝置排出來都一樣，漏掉幾天也會自動往後排。
import { I, order, trackOf, numOf, isDone, plan, cards, MILES } from "./course.js";
import { get, all, one, setOne } from "./store.js";
import { day, addDays, parseDay } from "./ui.js";

export const midnight = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const everything = () => ["py", "r", "x"].flatMap(order);
const memo = {}, sum = (a) => a.reduce((x, s) => x + s.m, 0);
export const mins = (st, f) => st.reduce((a, s) => a + (s.k === "v" ? s.m : Math.max(1, Math.round(s.m * f))), 0);      // 畫面上顯示的分鐘，照實際速度換算
export const steps = (id) => memo[id] ||= I.lessons[id].st.map(([k, t, m]) => ({ id: `${id}-${k}`, les: id, k, t, m }));

// ── 每一步什麼時候完成的，還沒完成就是 0 ──
const last = (map, ids) => { let t = 0; for (const i of ids) { const r = get(map, i); if (!r) return 0; t = Math.max(t, r.t); } return t; };
const upto = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1));
export const ranOf = (id) => upto(I.lessons[id].runs, (i) => `${id}-run${i}`).filter((k) => get("run", k)).length;
export function when({ les, k }) {
  const l = I.lessons[les], d = isDone(les) ? get("done", les).t : 0; let a = 0;
  if (k === "r") a = get("run", les + "-r")?.t || last("run", upto(l.runs, (i) => `${les}-run${i}`));
  else if (k === "f") a = get("run", les + "-f")?.t || 0;
  else if (k === "q") a = last("quiz", upto(l.qz, (i) => `${les}-q${i}`));
  else if (k === "s") a = last("say", l.says.map((s) => s[0]));
  else if (k === "w") { const c = Object.values(all("work")).filter((w) => w.les === les && !w.x).map((w) => w.c); a = c.length ? Math.min(...c) : 0; }
  else if (k !== "e") { const x = get("ex", `${les}-${k}`); a = x?.ok ? x.t : 0; }
  return a && d ? Math.min(a, d) : a || d;                                        // 整課標成完成，裡面每一步就都算完成
}
// 點這一步會到哪裡
export function hashOf(s) {
  if (s.k === "v") return "#review";
  if (s.k !== "r") return "#" + s.id;
  const n = ranOf(s.les), miss = n && upto(I.lessons[s.les].runs, (i) => i).find((i) => !get("run", `${s.les}-run${i}`));
  return "#" + s.les + (miss ? "-run" + miss : "");
}

// ── 課程的先後：每學完一種語言，就接一件用真實資料做的作品 ──
export function seq(p = plan()) {
  const A = order("py"), B = order("r"), [x1, x2, x3] = order("x"); let s = [];
  if (p.o === "mix") {                                                            // Python 先學到第 15 課，之後兩邊輪流
    for (let i = 0, j = 0; i < A.length || j < B.length;) { if (i < A.length && (i < 15 || i / A.length <= (j + 12) / (B.length + 12) || j >= B.length)) s.push(A[i++]); else s.push(B[j++]); }
    s.splice(s.indexOf(A.at(-1)) + 1, 0, x1); s.splice(s.indexOf(B.at(-1)) + 1, 0, x2); s.push(x3);
  } else s = p.o === "r" ? [...B, x2, ...A, x1, x3] : [...A, x1, ...B, x2, x3];
  return s.filter((id) => !(p.lite && I.lessons[id].later && !isDone(id)));
}
export const nextLesson = (after) => { const s = seq().filter((id) => !isDone(id) || id === after), i = s.indexOf(after); return s[i + 1] || s.find((id) => id !== after) || null; };
export const mainTrack = () => { const id = seq().find((x) => !isDone(x)); return id ? trackOf(id) : "py"; };

// ── 實際速度：課文每 1 分鐘，你花幾分鐘（含複習和卡關）。還沒有紀錄時先當作 1.25，學得越多越看你自己的數字 ──
export function pace(t0 = +midnight()) {
  let real = 0, base = 0;
  for (const [k, d] of Object.entries(all("days"))) if (+parseDay(k) < t0) real += d.m || 0;
  for (const id of everything()) for (const s of steps(id)) { const w = when(s); if (w && w < t0) base += s.m; }
  return { f: Math.min(3, Math.max(.8, (75 + real) / (60 + base))), real, base };
}

// ── 排日程 ──
export const extra = () => { const m = one("more"); return m?.d === day() ? m.n : 0; };          // 今天想多學，把後面的提前
export const learnMore = () => setOne("more", { d: day(), n: extra() + 1 });
export function journey(p = plan()) {
  const T0 = midnight(), t0 = +T0, from = p.s && parseDay(p.s) > T0 ? parseDay(p.s) : T0, f = pace(t0).f, cap = p.d / f;
  const left = seq(p).map((id) => ({ id, st: steps(id).filter((s) => { const w = when(s); return !w || w >= t0; }) })).filter((x) => x.st.length);
  const hours = (t) => left.filter((x) => t.includes(trackOf(x.id))).reduce((a, x) => a + sum(x.st.filter((s) => !when(s))), 0) * f / 60, need = { both: hours(["py", "r"]), x: hours(["x"]) };
  const off = new Set(p.off), on = (d) => (!p.w.length || p.w.includes(d.getDay())) && !off.has(day(d)), days = []; let i = 0;
  // 一天的份量：盡量整課整課排。放不下時，至少要讀完課文並做一題，才會把一課拆成兩天
  const fill = () => {
    const out = []; let used = 0;
    while (left[i]) {
      const q = left[i], all_ = sum(q.st);
      if (used + all_ <= cap * 1.2 || !used && all_ <= cap * 1.35) { out.push({ id: q.id, st: q.st }); used += all_; i++; if (used >= cap * .92) break; continue; }
      if (used >= cap * .7) break;
      let n = 0, m = 0; while (n < q.st.length && (used + m + q.st[n].m <= cap * 1.1 || !used && !n)) m += q.st[n++].m;
      if (used && !q.st.slice(0, n).some((s) => /^\d|w/.test(s.k))) break;
      if (sum(q.st.slice(n)) <= Math.max(3, cap * .12)) n = q.st.length;
      out.push({ id: q.id, st: q.st.slice(0, n) }); q.st = q.st.slice(n); if (!q.st.length) i++;
      break;
    }
    return out;
  };
  for (let d = from, k = 0; left[i] && k < 4000; d = addDays(d, 1), k++) {
    let n = (on(d) ? 1 : 0) + (+d === t0 ? extra() : 0); if (!n) continue;
    const items = [];
    while (n-- && left[i]) for (const x of fill()) { const same = items.find((y) => y.id === x.id); same ? same.st.push(...x.st) : items.push(x); }
    days.push({ d, key: day(d), items, m: items.reduce((a, x) => a + mins(x.st, f), 0) });
  }
  const dayOf = {}; for (const x of days) for (const y of x.items) if (y.st.some((s) => s.k === "e")) dayOf[y.id] = x.d;
  const at = (id) => isDone(id) ? new Date(get("done", id).t) : dayOf[id] || null;
  const end = (t) => order(t).filter((id) => !isDone(id)).map(at).filter(Boolean).sort((a, b) => b - a)[0] || null;
  return { days, f, need, off, on, from, at, end: { py: end("py"), r: end("r"), both: [end("py"), end("r")].filter(Boolean).sort((a, b) => b - a)[0] || null, x: end("x") },
    miles: Object.keys(MILES).map((id) => ({ id, what: MILES[id], ok: isDone(id), date: at(id) })).filter((m) => m.date).sort((a, b) => a.date - b.date) };
}

// ── 今天要做的，一步一步 ──
export function today(j = journey()) {
  const t0 = +midnight(), key = day(), mine = j.days.find((x) => x.key === key), due = cards().filter((c) => c.due).length, did = Object.values(all("card")).filter((c) => c.t >= t0).length;
  const items = (mine?.items || []).map((x) => ({ id: x.id, st: x.st.map((s) => ({ ...s, ok: !!when(s) })) }));
  const list = [...(due + did ? [{ id: "review", k: "v", t: due ? `複習 ${due} 張卡` : `複習了 ${did} 張卡`, m: Math.max(1, Math.round((due + did) * .4)), ok: !due }] : []), ...items.flatMap((x) => x.st)];
  const over = everything().flatMap(steps).filter((s) => when(s) >= t0 && !list.some((x) => x.id === s.id));                   // 清單以外，今天多做的
  return { on: !!mine, items, list, over, n: list.length, k: list.filter((s) => s.ok).length, next: list.find((s) => !s.ok) || null, m: mins(list.filter((s) => !s.ok), j.f), after: j.days.find((x) => x.key > key) || null };
}

// 第幾個學習日：以前有學過的日子，加上今天
export const dayNo = () => { const t = day(); return history().filter((x) => x.key < t).length + 1; };
// 「P1–3」「作1、R1–2」：日曆格子裡用的短名字，照那天的先後
export function brief(ids) {
  const out = [], S = { py: "P", r: "R", x: "作" };
  for (const t of new Set(ids.map(trackOf))) {
    const s = S[t], n = [...new Set(ids.filter((i) => trackOf(i) === t).map(numOf))].sort((a, b) => a - b), g = [];
    for (const x of n) g.length && g.at(-1)[1] === x - 1 ? g.at(-1)[1] = x : g.push([x, x]);
    if (g.length) out.push(s + g.map(([a, b]) => a === b ? a : `${a}–${b}`).join("、"));
  }
  return out;
}

// ── 做過的事：照日期整理，從最近的開始 ──
export function history() {
  const out = {}, at = (t) => out[day(new Date(t))] ||= { m: 0, st: 0, ex: 0, les: [], works: [], cards: 0 };
  for (const [k, d] of Object.entries(all("days"))) if ((d.m || 0) >= 2) at(parseDay(k)).m = Math.round(d.m);
  for (const id of everything()) {
    for (const s of steps(id)) { const w = when(s); if (w) { const x = at(w); x.st++; if (/^\d/.test(s.k) && get("ex", s.id)?.ok) x.ex++; } }
    if (isDone(id)) at(get("done", id).t).les.push(id);
  }
  for (const [id, w] of Object.entries(all("work"))) if (!w.x) at(w.c).works.push(id);
  for (const c of Object.values(all("card"))) at(c.t).cards++;
  return Object.entries(out).map(([key, x]) => ({ key, d: parseDay(key), ...x })).sort((a, b) => a.key < b.key ? 1 : -1);
}
