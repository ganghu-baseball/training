// 學習計畫：每週幾小時、從哪天開始、順序，換算成每個里程碑的日期。
import { h, icon, day, niceDay } from "../ui.js";
import { one, setOne } from "../store.js";
import { plan, schedule, I, order, nameOf, langOf } from "../course.js";
export default function view(root) {
  const p = { s: day(), ...plan() }, list = h("ol.mile"), sum = h("div"), has = h("p.mut.small");
  const keep = () => { setOne("plan", { h: p.h, s: p.s, lite: p.lite, mix: p.mix }, true); draw(); };
  const hv = h("b.numr", { style: "font-size:40px;line-height:1" }), range = h("input", { type: "range", id: "hours", min: 2, max: 30, step: 1, "aria-label": "每週學幾小時" }); range.value = p.h; range.addEventListener("input", () => { p.h = +range.value; hv.textContent = p.h; draw(); }); range.addEventListener("change", keep); hv.textContent = p.h;
  const date = h("input", { type: "date", id: "start" }); date.value = p.s; date.addEventListener("change", () => { if (date.value) { p.s = date.value; keep(); } });
  const seg = (id, now, opts, set) => { const box = h("div.seg", { role: "group", id }, opts.map(([v, n]) => h("button", { type: "button", "aria-pressed": String(v === now), onclick: (e) => { [...box.children].forEach((b) => b.setAttribute("aria-pressed", String(b === e.currentTarget))); set(v); keep(); } }, n))); return box; };
  function draw() {
    const s = schedule(p), wk = Math.max(1, Math.round((s.end - new Date()) / 6048e5));
    sum.replaceChildren(h("h1", s.hours < .1 ? "兩條路線都完成了" : `${niceDay(s.end)}完成`), h("p", { style: "margin-top:8px;font-size:17px" }, s.hours < .1 ? "接下來做自己的題目。" : `還要大約 ${Math.round(s.hours)} 小時，每天平均 ${Math.round(p.h * 60 / 7)} 分鐘，${wk} 週。時間已經多留四分之一給複習和卡關。`));
    list.replaceChildren(...s.miles.sort((a, b) => a.date - b.date).map((m) => h("li" + (m.ok ? ".ok" : ""), { "data-lang": langOf(m.id) }, h("time", { datetime: day(m.date) }, `${m.date.getFullYear() !== new Date().getFullYear() ? m.date.getFullYear() + "/" : ""}${m.date.getMonth() + 1}/${m.date.getDate()}`), h("i"), h("div", h("a", { href: "#" + m.id }, m.what), h("span", `${nameOf(m.id)}${I.lessons[m.id].pj ? "，專題" : ""}${m.ok ? "，已完成" : ""}`)))));
  }
  const late = [...order("py"), ...order("r")].filter((id) => I.lessons[id].later);
  root.append(h("div.wrap", h("header.hd", sum), h("div.two.planx",
    h("div.set", h("div", h("label", { for: "hours", style: "font-weight:700" }, "每週學幾小時"), h("div.row", { style: "flex-wrap:nowrap;gap:16px" }, range, h("span", { style: "white-space:nowrap;flex:none" }, hv, " 小時")), h("p.mut.small", "每天 40 分鐘，比週末一次學五小時記得牢。")),
      h("label.f", "從哪一天開始", date),
      h("div", h("p", { style: "font-weight:700;margin-bottom:6px" }, "順序"), seg("order", p.mix, [[false, "先 Python 再 R"], [true, "兩個輪流"]], (v) => { p.mix = v; }), h("p.mut.small", { style: "margin-top:6px" }, "第一次學程式，建議先專心學一種。選輪流的話，Python 學到第 15 課才會加入 R。")),
      h("div", h("p", { style: "font-weight:700;margin-bottom:6px" }, "範圍"), seg("scope", p.lite, [[false, "完整路線"], [true, "趕時間"]], (v) => { p.lite = v; }), h("p.mut.small", { style: "margin-top:6px" }, `趕時間會先跳過 ${late.length} 課進階或兩種語言重複的內容，專題都保留，之後隨時可以補。`))),
    h("div", h("h2", { style: "margin-bottom:16px" }, "里程碑"), list))));
  draw(); return { title: "學習計畫" };
}
