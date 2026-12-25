// 首頁：上面是夜間球場的手動計分板，下面是今天要做的事，一步一步。
// 計分板每一格是那一局完成的課數；白字是整局完成，黃字是進行中。
import { h, icon, day, niceDay, week, span, phr } from "../ui.js";
import { one, setOne } from "../store.js";
import { I, LANG, isDone, exOk, part, nextOf, totals, dueCount, streak, todayMin, plan, numOf, inningOf, langOf, nameOf } from "../course.js";
import { journey, today, mainTrack, hashOf, mins, learnMore, history, dayNo } from "../journey.js";
import { diamond, stepList, longName } from "../parts.js";

const TOWER = `<svg class="tower l" viewBox="0 0 150 420" aria-hidden="true"><defs><radialGradient id="glow"><stop offset="0" stop-color="#FFF6D6" stop-opacity=".62"/><stop offset=".45" stop-color="#FFE9A8" stop-opacity=".17"/><stop offset="1" stop-color="#FFE9A8" stop-opacity="0"/></radialGradient><linearGradient id="pole" x1="0" x2="1"><stop offset="0" stop-color="#7F98A3"/><stop offset=".4" stop-color="#4B6572"/><stop offset="1" stop-color="#25404E"/></linearGradient></defs>
<ellipse cx="70" cy="62" rx="92" ry="88" fill="url(#glow)"/><path d="M65 100h10l5 320H60z" fill="url(#pole)"/><path d="M63 190h14M62 270h16M61 350h18" stroke="#25404E" stroke-width="3"/>
<g transform="rotate(-5 70 62)"><path d="M18 24h104v76H18z" fill="#22394A"/><path d="M18 24h104v5H18zM18 95h104v5H18z" fill="#6F8A96"/><path d="M58 100h24l-6 12H64z" fill="#4B6572"/>${[0, 1, 2].map((y) => [0, 1, 2, 3].map((x) => `<circle cx="${33 + x * 25}" cy="${41 + y * 21}" r="9.300" fill="#FFF3C9"/><circle cx="${31 + x * 25}" cy="${39 + y * 21}" r="4.300" fill="#fff"/>`).join("")).join("")}</g></svg>`;
// 看台上的觀眾：固定的亂數點點
const STAND = (() => {
  let s = 7, d = ""; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, col = ["#C7D6D2", "#FE7F2D", "#FCCA46", "#8FB3AE", "#EAE6D8", "#5F8791"];
  for (let y = 0; y < 5; y++) for (let x = 0; x < 26; x++) if (r() > .2) d += `<circle cx="${(x * 10 + 5 + (y % 2) * 5 + r() * 2).toFixed(1)}" cy="${(12 + y * 15 + r() * 2).toFixed(1)}" r="3.600" fill="${col[(r() * col.length) | 0]}" opacity="${(.24 + y * .07).toFixed(2)}"/>`;
  return `<svg class="stand" width="100%" height="178" preserveAspectRatio="none" aria-hidden="true"><defs><pattern id="fans" width="265" height="178" patternUnits="userSpaceOnUse"><path d="M0 0h265v178H0z" fill="#17303D"/><path d="M0 0h265v3H0z" fill="#5E7F8A"/><path d="M0 22h265M0 37h265M0 52h265M0 67h265" stroke="#21404F" stroke-width="2"/>${d}</pattern></defs><rect width="100%" height="178" fill="url(#fans)"/></svg>`;
})();

export const SHOTS = [
  ["p23", "p23.webp", "2025 年大聯盟阻殺率前十名", "阻殺率排行長條圖，Carson Kelly 34.3% 排第一，聯盟平均 22.3%"],
  ["r19", "r19.webp", "好球帶九宮格揮空率", "九宮格熱區圖，左下角揮空率 20% 最高"],
  ["p27", "p27.webp", "Pop Time 與盜壘成功率", "曲線圖，Pop Time 越慢，盜壘成功率越高"],
  ["r31", "r31.webp", "扣除投手和跑者影響的捕手排名", "捕手排名長條圖，第一名每 100 次多抓 19 次"],
];

// 今天：標題、下一步按鈕、每一課的步驟；右邊是跑壘圖和之後的日子
function todayBox(j, redraw) {
  const T = today(j), p = plan(), ids = T.items.map((x) => x.id), nx = T.next, begun = history().length > 0, on = (d) => `${niceDay(d)}（${week(d)}）`;
  const what = (x) => `${longName(x.items.map((y) => y.id))}，${span(x.m)}`, more = (label, cls) => j.days.length ? h("button.btn" + cls, { type: "button", onclick: () => { if (p.s && j.from > new Date()) setOne("plan", { ...p, s: "" }, true); else learnMore(); redraw(); } }, label) : "";
  let title, lead, act;
  if (!j.days.length && !T.n) { title = "全部走完了"; lead = "兩種語言、三件作品都完成了。接下來用自己的題目、自己的資料，繼續做下一件。"; act = [h("a.btn.pri.big", { href: "#folio" }, icon("folio"), "看歷程檔案"), h("a.link", { href: "#lab" }, "打開實作室")]; }
  else if (nx) {
    title = ids.length ? `今天學 ${longName(ids)}` : "今天只要複習"; const m = `${T.k ? "還剩" : "一共"} ${T.n - T.k} 步，大約 ${span(T.m)}`;
    lead = T.k ? `做完 ${T.k} 步了，${m}。` : begun ? `照順序一步一步做，${m}。` : `從第一步開始就好，不用先準備。${m}。`;
    act = [h("a.btn.pri.big", { href: hashOf(nx) }, icon("play", 20), T.k ? "接著做" : begun ? "開始今天的進度" : "開始第一步"), begun ? "" : h("a.link", { href: "#plan" }, "調整每天的時間")];
  } else if (T.n) {
    title = "今天的做完了"; lead = `${ids.length ? `完成 ${longName(ids)}` : "複習完了"}${todayMin() >= 2 ? `，學了 ${span(todayMin())}` : ""}。${T.after ? `下次是${on(T.after.d)}：${what(T.after)}。` : ""}`;
    act = [h("a.btn.pri.big", { href: "#folio" }, icon("folio"), "看今天的紀錄"), more("再多做一點", ".big")];
  } else {
    const wait = j.from > new Date(); title = wait ? `${niceDay(j.from)}開始` : "今天休息"; lead = T.after ? `${wait ? "第一天" : `下次是${on(T.after.d)}`}：${what(T.after)}。` : "";
    act = [more(wait ? "今天就開始" : "今天也想學", ".pri.big"), h("a.link", { href: "#plan" }, "改學習的日子")];
  }
  const review = T.list[0]?.k === "v" ? T.list[0] : null, openId = nx?.les || ids[0];
  const row = (x) => { const ok = x.st.filter((s) => s.ok).length, tip = I.lessons[x.id].tip; return h("details.tl", { open: x.id === openId, "data-lang": langOf(x.id) }, h("summary", diamond(x.st.length === ok ? 1 : ok / x.st.length, { size: 46, text: String(numOf(x.id)) }), h("span", h("b", I.lessons[x.id].t), h("small", nameOf(x.id))), h("span.t", ok === x.st.length ? "完成" : `${mins(x.st.filter((s) => !s.ok), j.f)} 分鐘`)), h("div", tip ? h("p.tip", tip) : "", stepList(x.st, j.f, nx))); };
  const near = T.after && h("p", h("b", `下次，${niceDay(T.after.d)}`), h("br"), what(T.after)), end = j.end.both || j.end.x;
  return h("section.wrap.today", { "data-lang": nx && nx.k !== "v" ? langOf(nx.les) : null },
    h("div", h("p.mut", `${niceDay(new Date())} ${week(new Date())}，${begun ? `第 ${dayNo()} 個學習日` : "第一天"}`), h("h1", phr(title)), h("p.lead", lead), h("div.row", act),
      T.n ? h("div.tls", review ? h("a.tl.rv", { href: "#review" }, h("span.st" + (review.ok ? ".ok" : ""), review.ok ? icon("check", 16) : icon("cards", 16)), h("b", review.t), h("span.t", review.ok ? "完成" : `${review.m} 分鐘`)) : "", T.items.map(row)) : "",
      T.over.length ? h("p.mut.small", { style: "margin-top:10px" }, `另外還多做了 ${T.over.length} 步。`) : ""),
    h("div.side", T.n ? h("div.lap", (() => { const d = diamond(T.k / T.n, { size: 196, big: true }); d.append(h("b", String(T.k), h("small", `/${T.n}`))); return d; })(), h("p.small.mut", T.k === T.n ? "跑完一圈，得一分。" : "每做完一步，就往下一個壘包前進。")) : "",
      near || "", end ? h("p", h("b", `${niceDay(end)}${j.end.both ? "學完 Python 和 R" : "完成所有作品"}`), h("br"), `${p.w.length < 7 ? `每週 ${p.w.length} 天，` : ""}每天 ${span(p.d)}`, h("br"), h("a.link", { href: "#plan" }, "看整份日程")) : ""));
}

export default function home(root) {
  const seen = one("board") || {}, now = {};
  const draw = () => {
    const j = journey(), main = mainTrack(), due = dueCount(), hours = j.need.both || j.need.x;
    const row = (t) => {
      const T = totals(t), cur = nextOf(t);
      return h("div.line", { "data-lang": t },
        h("a.team", { href: "#" + t }, LANG[t]),
        I.tracks[t].map((x, k) => {
          const n = x.ids.filter(isDone).length, all = n === x.ids.length, some = n || x.ids.some((i) => exOk(i)), key = `${t}${k}`; now[key] = n;
          return h("a.pl" + (some ? ".on" : "") + (some && !all ? ".go" : "") + (cur && inningOf(cur) === k && t === main ? ".now" : "") + (n > (seen[key] || 0) ? ".flip" : ""), { href: `#${t}-${k + 1}`, title: `${x.name}：完成 ${n} / ${x.ids.length} 課`, "aria-label": `${LANG[t]} 第 ${k + 1} 局，${x.name}，完成 ${n} / ${x.ids.length} 課` }, h("i", { "aria-hidden": "true" }, String(k + 1)), some ? String(n) : "");
        }),
        h("span.tot", { "data-u": "課" }, String(T.done), h("small", "/" + T.n)), h("span.tot", { "data-u": "題" }, String(T.ex), h("small", "/" + T.exN)));
    };
    const days = streak(), park = h("section.park", { "aria-label": "學習進度計分板" }, h("div", { html: TOWER + TOWER.replace("tower l", "tower r").replace(/<defs>.*?<\/defs>/s, "") + STAND }),
      h("div.wrap", h("div.board", h("div.post", { style: "left:14%" }), h("div.post", { style: "right:14%" }),
        h("div.line.head", { "aria-hidden": "true" }, h("span"), I.tracks.py.map((_, k) => h("b", String(k + 1))), h("span", "課"), h("span", "題")), row("py"), row("r"))),
      h("div.fence", h("div.wrap",
        h("a.sign", { href: "#folio" }, h("b", String(todayMin()), h("small", "分鐘")), h("span", days > 1 ? `今天，連續 ${days} 天` : "今天學了")),
        h("a.sign", { href: "#plan" }, h("b", hours >= 10 ? String(Math.round(hours)) : hours.toFixed(1), h("small", "小時")), h("span", j.need.both ? "學完兩種還要" : "做完作品還要")),
        h("a.sign", { href: "#review" }, h("b", String(due), h("small", "張")), h("span", "待複習")))),
      h("div.dirt"), h("div.turf"));
    const col = (t) => h("div", { "data-lang": t }, h("h3", { style: "font-size:20px;margin-bottom:8px" }, LANG[t]), h("ol.inn", I.tracks[t].map((x, k) => {
      const n = x.ids.filter(isDone).length;
      return h("li", h("a", { href: `#${t}-${k + 1}` }, h("span.n", String(k + 1)), h("span", h("b", x.name), h("span.sub", x.sub)), h("span.p" + (n === x.ids.length ? ".full" : ""), `${n}/${x.ids.length}`)));
    })));
    root.replaceChildren(park, todayBox(j, draw),
      h("section.sec.wrap", h("h2", "這些圖，你會自己寫程式做出來"), h("div.shots", SHOTS.map(([i, f, cap, alt]) => h("a", { href: "#" + i }, h("img", { src: "img/" + f, alt, loading: "lazy", width: 640, height: 480 }), h("span", cap, h("br"), h("span.mut.small", `${LANG[langOf(i)]} 第 ${numOf(i)} 課`)))))),
      h("section.sec.wrap", h("h2", "九局學完一種語言"), h("div.two", col("py"), col("r"))),
      h("section.sec.wrap", h("h2", "最後，用官方資料做三件作品"), h("div.xs", I.tracks.x.flatMap((x) => x.ids).map((id) => h("a", { href: "#" + id, "data-lang": langOf(id) }, diamond(part(id), { size: 46, text: String(numOf(id)) }), h("span", h("b", I.lessons[id].t), h("small", `用 ${LANG[langOf(id)]}，${I.lessons[id].make}`)))))));
  };
  draw(); if (JSON.stringify(now) !== JSON.stringify(seen)) setTimeout(() => setOne("board", { ...now }, true), 900);
  addEventListener("progress", draw);
  return { off: () => removeEventListener("progress", draw) };
}
