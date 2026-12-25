// 學習歷程：日程。選每天學多久，馬上看到哪一天學完；月曆上每一天要做什麼，點開就看得到。
import { h, icon, day, addDays, parseDay, niceDay, week, span, phr } from "../ui.js";
import { setOne, get } from "../store.js";
import { plan, I, order, nameOf, langOf, isDone } from "../course.js";
import { journey, today, history, brief, midnight, mins } from "../journey.js";
import { diamond, stepList, jtabs, longName } from "../parts.js";

const DAYS = [30, 45, 60, 90, 120], short = (m) => m < 60 ? `${m} 分鐘` : `${m / 60} 小時`;
const WD = [1, 2, 3, 4, 5, 6, 0], NAME = "日一二三四五六";
export default function view(root) {
  let sel = "", weeks = 8, past = false, more = false;
  const keep = (x) => { const { d, w, s, o, lite, off } = { ...plan(), ...x }; setOne("plan", { d, w, s, o, lite, off }); };
  const chip = (now, opts, set) => h("div.seg", { role: "group" }, opts.map(([v, n]) => h("button", { type: "button", "aria-pressed": String(v === now), onclick: () => set(v) }, n)));

  function draw() {
    const p = plan(), j = journey(p), T = today(j), H = history(), t0 = midnight(), key = day(), end = j.end.both, all = [...order("py"), ...order("r")], cute = (d) => `${d.getMonth() + 1}/${d.getDate()}`;
    const often = p.w.length === 7 ? "每天" : `每週 ${p.w.length} 天，每天`;
    // ── 結論：哪一天學完 ──
    const head = h("header.hd", h("div.row", { style: "justify-content:space-between;margin-bottom:14px" }, h("p", { style: "margin:0;font-weight:800;color:var(--ink)" }, "學習歷程"), jtabs("plan")),
      h("h1", phr(end ? `${often} ${span(p.d)}，${niceDay(end)}學完 Python 和 R` : j.end.x ? `${niceDay(j.end.x)}做完全部作品` : "全部走完了")),
      h("p", end ? `還要大約 ${Math.round(j.need.both)} 小時，複習和卡關的時間已經算進去。${j.end.x ? `再加上三件真實資料的作品，${niceDay(j.end.x)}全部完成。` : ""}` : "", "漏掉一天也沒關係，後面會自動重排。"));
    const pick = h("div.dpick", { role: "group", "aria-label": "每天學多久" }, DAYS.map((d) => { const e = d === p.d ? j : journey({ ...p, d }), x = e.end.both || e.end.x; return h("button", { type: "button", "aria-pressed": String(d === p.d), onclick: () => keep({ d }) }, h("b", short(d)), h("span", x ? `${niceDay(x)}學完` : "已完成"), h("small", x ? `大約 ${Math.max(1, Math.round((x - t0) / 6048e5))} 週` : "")); }));
    const date = h("input", { type: "date", id: "start", min: key }); date.value = p.s && p.s > key ? p.s : key; date.addEventListener("change", () => { if (date.value) keep({ s: date.value > key ? date.value : "" }); });
    const late = all.filter((id) => I.lessons[id].later && !isDone(id)).length;
    const set = h("details.more", { open: more, ontoggle: (e) => { more = e.currentTarget.open; } }, h("summary", icon("fold", 18), "星期幾學、順序、開始日期"),
      h("div.set", h("div", h("b", "星期幾要學"), h("div.wds", WD.map((d) => h("button", { type: "button", "aria-pressed": String(p.w.includes(d)), "aria-label": "星期" + NAME[d], onclick: () => { const w = p.w.includes(d) ? p.w.filter((x) => x !== d) : [...p.w, d]; if (w.length) keep({ w: w.sort() }); } }, NAME[d])))),
        h("div", h("b", "先學哪一種"), chip(p.o, [["py", "先 Python"], ["r", "先 R"], ["mix", "輪流"]], (o) => keep({ o })), h("p.mut.small", "沒寫過程式，建議先專心學 Python。選輪流的話，Python 學到第 15 課才會加入 R。")),
        h("div", h("b", "範圍"), chip(p.lite, [[false, "全部"], [true, "趕時間"]], (lite) => keep({ lite })), h("p.mut.small", late ? `趕時間會先跳過 ${late} 課進階或兩種語言重複的內容，專題都保留，之後隨時可以補。` : "進階的課都學完了。")),
        h("label.f", { style: "max-width:220px" }, "從哪一天開始", date)));

    // ── 月曆 ──
    const hist = new Map(H.map((x) => [x.key, x])), will = new Map(j.days.map((x) => [x.key, x])), flags = {};
    for (const m of j.miles) (flags[day(m.date)] ||= []).push(m);
    const monday = (d) => addDays(d, -((d.getDay() + 6) % 7)), first = H.length ? parseDay(H.at(-1).key) : t0, begin = monday(past || t0 - first < 12096e5 ? first : addDays(t0, -7)), lastDay = j.days.at(-1)?.d || t0, total = Math.floor((lastDay - begin) / 864e5 / 7 + .01) + 1;
    const cell = (d) => {
      const k = day(d), was = hist.get(k), w = will.get(k), isT = k === key, before = d < t0, gone = d > lastDay; let part = 0, ids = [], cls = "", say = "";
      if (before) { ids = was?.les.length ? was.les : []; part = was ? (was.les.length ? 1 : .5) : 0; say = was ? `學了 ${span(was.m || 1)}` : "沒有學習紀錄"; cls = was ? ".was" : ".none"; }
      else if (isT) { ids = T.items.map((x) => x.id); part = T.n ? T.k / T.n : 0; say = ids.length ? longName(ids) : T.n ? "複習" : "休息"; if (!T.n) cls = ".rest"; }
      else if (w) { ids = w.items.map((x) => x.id); say = `${longName(ids)}，${span(w.m)}`; }
      else { cls = gone ? ".gone" : ".rest"; say = d < j.from ? "還沒開始" : gone ? "" : "休息"; if (d < j.from) cls = ".gone"; }
      const fl = flags[k], names = brief(ids), txt = names.slice(0, 2).join(" ") || (cls === ".rest" ? "休" : "");
      return h("button.day" + cls + (isT ? ".now" : "") + (k === sel ? ".sel" : ""), { type: "button", disabled: cls === ".gone", "aria-pressed": String(k === sel), "aria-label": `${niceDay(d)}${week(d)}，${say}${fl ? "，里程碑：" + fl.map((m) => m.what).join("、") : ""}`, "data-lang": ids.length ? langOf(ids[0]) : null, onclick: () => { sel = k === sel ? "" : k; draw(); root.querySelector(`[data-d="${k}"]`)?.focus({ preventScroll: true }); }, "data-d": k },
        h("time", d.getDate() === 1 || +d === +begin ? cute(d) : String(d.getDate())), fl ? icon("flag", 15) : "", cls && cls !== ".was" ? "" : diamond(part, { size: 40 }), h("span", names.length > 1 ? names.map((n) => h("span", n)) : txt));
    };
    const detail = (k) => {
      const d = parseDay(k), was = hist.get(k), w = k === key ? { items: T.items, m: T.m } : will.get(k), future = d >= t0, notes = was ? was.les.map((id) => [id, get("note", id)?.a]).filter((x) => x[1]) : [], isOff = p.off.includes(k);
      const rest = future && (w?.items.length || isOff) ? h("button.btn", { type: "button", onclick: () => keep({ off: isOff ? p.off.filter((x) => x !== k) : [...p.off.filter((x) => x >= key), k] }) }, icon("rest"), isOff ? "取消休息" : "這天要休息") : "";
      return h("div.dtl", { role: "region", "aria-label": niceDay(d) },
        h("div.row", { style: "justify-content:space-between" }, h("h3", `${niceDay(d)} ${week(d)}`), rest),
        (flags[k] || []).map((m) => h("p.flagp", icon("flag", 18), `${m.ok ? "達成" : "這天會"}：${m.what}`)),
        was ? h("p", [was.m ? `學了 ${span(was.m)}` : "", was.les.length ? `完成 ${longName(was.les)}` : "", was.ex ? `過關 ${was.ex} 題` : "", was.cards ? `複習 ${was.cards} 張卡` : ""].filter(Boolean).join("，") + "。") : "",
        notes.map(([id, a]) => h("blockquote", a, h("small", nameOf(id)))),
        future && w?.items.length ? h("div.dls", w.items.map((x) => h("section", { "data-lang": langOf(x.id) }, h("h4", h("a", { href: "#" + x.id }, `${nameOf(x.id)}：${I.lessons[x.id].t}`), h("small", span(mins(x.st, j.f)))), stepList(x.st, j.f)))) : "",
        !was && !(future && w?.items.length) ? h("p.mut", future ? "這天休息。" : "這天沒有學習紀錄。") : "");
    };
    const rows = []; for (let i = 0; i < Math.min(total, weeks); i++) { const ds = WD.map((_, n) => addDays(begin, i * 7 + n)); rows.push(h("div.wk", ds.map(cell)), ds.some((d) => day(d) === sel) ? detail(sel) : ""); }
    const cal = h("section.cal", { "aria-label": "日程" }, h("div.row", { style: "justify-content:space-between" }, h("h2", "每一天要做什麼"), !past && begin > first ? h("button.link", { type: "button", onclick: () => { past = true; weeks += Math.ceil((begin - first) / 6048e5); draw(); } }, "看以前的") : ""), h("p.mut", { style: "margin-top:4px" }, "點一天，看那天的每一步。"),
      h("div.wk.top7", { "aria-hidden": "true" }, WD.map((d) => h("span", NAME[d]))), rows,
      total > weeks ? h("button.btn", { type: "button", style: "width:100%;margin-top:10px", onclick: () => { weeks += 8; draw(); } }, `再看 ${Math.min(8, total - weeks)} 週`) : "",
      h("p.mut.small", { style: "margin-top:10px" }, "P 是 Python、R 是 R、作是真實資料作品，數字是第幾課。旗子是里程碑。"));
    const list = h("section", h("h2", { style: "margin-bottom:16px" }, "里程碑"), h("ol.mile", j.miles.map((m) => h("li" + (m.ok ? ".ok" : ""), { "data-lang": langOf(m.id) }, h("time", { datetime: day(m.date) }, Math.abs(m.date - t0) < 300 * 864e5 ? cute(m.date) : `${m.date.getFullYear()}/${cute(m.date)}`), h("i"), h("div", h("a", { href: "#" + m.id }, m.what), h("span", `${nameOf(m.id)}${m.ok ? "，已完成" : ""}`))))));
    root.replaceChildren(h("div.wrap", head, pick, set, h("div.planx", cal, list)));
  }
  draw(); addEventListener("progress", draw);
  return { title: "學習歷程", off: () => removeEventListener("progress", draw) };
}
