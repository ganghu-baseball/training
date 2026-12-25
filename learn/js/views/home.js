// 首頁：夜間球場的手動計分板。每一格是那一局完成的課數；白字是整局完成，黃字是進行中。
import { h, icon, niceDay, phr } from "../ui.js";
import { one, setOne } from "../store.js";
import { I, LANG, isDone, exOk, nextOf, mainTrack, totals, dueCount, schedule, streak, todayMin, plan, numOf, inningOf, langOf } from "../course.js";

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

export default function home(root) {
  const seen = one("board") || {}, now = {};
  const draw = () => {
    const main = mainTrack(), id = nextOf(main), other = main === "py" ? "r" : "py", o = nextOf(other), due = dueCount(), sch = schedule(), hours = sch.hours;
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
    const L = id && I.lessons[id], begun = id && exOk(id) > 0, fresh = !totals("py").done && !totals("r").done && !begun, days = streak();
    const park = h("section.park", { "aria-label": "學習進度計分板" }, h("div", { html: TOWER + TOWER.replace("tower l", "tower r").replace(/<defs>.*?<\/defs>/s, "") + STAND }),
      h("div.wrap", h("div.board", h("div.post", { style: "left:14%" }), h("div.post", { style: "right:14%" }),
        h("div.line.head", { "aria-hidden": "true" }, h("span"), I.tracks.py.map((_, k) => h("b", String(k + 1))), h("span", "課"), h("span", "題")), row("py"), row("r"))),
      h("div.fence", h("div.wrap",
        h("a.sign", { href: "#plan" }, h("b", String(todayMin()), h("small", "分鐘")), h("span", days > 1 ? `今天，連續 ${days} 天` : "今天學了")),
        h("a.sign", { href: "#plan" }, h("b", hours >= 10 ? String(Math.round(hours)) : hours.toFixed(1), h("small", "小時")), h("span", "離畢業還有")),
        h("a.sign", { href: "#review" }, h("b", String(due), h("small", "張")), h("span", "待複習")))),
      h("div.dirt"), h("div.turf"));
    const p = plan(), info = L && [`${L.min} 分鐘`, `${L.ex} 題練習`].join("，");
    const next = h("section.wrap.next", { "data-lang": main },
      L ? h("div", h("p.mut", `${LANG[main]} 第 ${numOf(id)} 課，${info}`), h("h1", phr(L.t)), h("p.lead", "這一課會做出：" + L.make), h("div.row", h("a.btn.pri.big", { href: "#" + id }, icon("play", 20), fresh ? "開始第一課" : begun ? "接著做" : "開始這一課"), fresh ? h("a.link", { href: "#plan" }, "先排學習計畫") : ""))
        : h("div", h("h1", "兩條路線都完成了"), h("p.lead", "接下來用自己的問題、自己的資料，做出第三張、第四張圖卡。"), h("a.btn.pri.big", { href: "#lab" }, "打開實作室")),
      h("div.side",
        due ? h("p", h("b", `有 ${due} 張卡該複習了。`), h("br"), `大約 ${Math.max(1, Math.round(due * .4))} 分鐘，趁還記得的時候最有效。`, h("br"), h("a.link", { href: "#review" }, "現在複習")) : "",
        h("p", h("b", one("plan") ? `照每週 ${p.h} 小時，${niceDay(sch.end)}完成兩條路線。` : `每週 ${p.h} 小時，大約 ${Math.max(1, Math.round((sch.end - new Date()) / 6048e5))} 週完成兩條路線。`), h("br"), h("a.link", { href: "#plan" }, one("plan") ? "看里程碑" : "調整時數和順序")),
        o ? h("p", h("b", `${LANG[other]}：${I.lessons[o].t}`), h("br"), h("a.link", { href: "#" + o, "data-lang": other }, `${totals(other).done ? "接著學" : "想先學"} ${LANG[other]}`)) : ""));
    const col = (t) => h("div", { "data-lang": t }, h("h3", { style: "font-size:20px;margin-bottom:8px" }, LANG[t]), h("ol.inn", I.tracks[t].map((x, k) => {
      const n = x.ids.filter(isDone).length;
      return h("li", h("a", { href: `#${t}-${k + 1}` }, h("span.n", String(k + 1)), h("span", h("b", x.name), h("span.sub", x.sub)), h("span.p" + (n === x.ids.length ? ".full" : ""), `${n}/${x.ids.length}`)));
    })));
    root.replaceChildren(park, next,
      h("section.sec.wrap", h("h2", "這些圖，你會自己寫程式做出來"), h("div.shots", SHOTS.map(([i, f, cap, alt]) => h("a", { href: "#" + i }, h("img", { src: "img/" + f, alt, loading: "lazy", width: 640, height: 480 }), h("span", cap, h("br"), h("span.mut.small", `${LANG[langOf(i)]} 第 ${numOf(i)} 課`)))))),
      h("section.sec.wrap", h("h2", "九局學完一種語言"), h("div.two", col("py"), col("r"))));
  };
  draw(); if (JSON.stringify(now) !== JSON.stringify(seen)) setTimeout(() => setOne("board", { ...now }, true), 900);
  addEventListener("progress", draw);
  return { off: () => removeEventListener("progress", draw) };
}
