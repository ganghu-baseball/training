// 工具書：Python↔R 對照、數據詞彙、資料說明與代碼、延伸資源。
import { h, icon, copy, md, phr, $ } from "../ui.js";
import { STATS, GROUPS, SHEET, DATA, CODES, LINKS } from "../ref.js";
import { I, langOf, numOf, LANG } from "../course.js";
import { paint } from "../../vendor/editor.js";
const TABS = [["stats", "數據詞彙"], ["ref", "Python ↔ R"], ["data", "資料與代碼"], ["links", "延伸資源"]];
const pre = (s, l) => { const p = h("pre", { tabIndex: 0, "data-l": LANG[l] }); p.append(paint(s, l) || s); return p; };
const LAH = "https://sabr.org/lahman-database/";
export default function ref(root, { id, at }) {
  const body = h("div"), wrap = h("div.wrap", h("header.hd", h("h1", "工具書")), h("nav.seg", { style: "margin:10px 0 20px", "aria-label": "工具書分頁" }, TABS.map(([k, n]) => h("a", { href: "#" + k, "aria-current": k === id ? "page" : null }, n))), body);
  root.append(wrap); let jump = () => scrollTo(0, 0);
  const find = (ph, fn) => { const i = h("input", { type: "search", id: "find", placeholder: ph, "aria-label": ph, style: "max-width:420px;margin-bottom:18px" }); i.addEventListener("input", () => fn(i.value.trim().toLowerCase())); return i; };
  if (id === "stats") {
    const items = STATS.map((s) => {
      const slug = s.abbr.toLowerCase().replace(/[^a-z0-9]/g, ""), box = h("div"), d = h("details", { id: "s-" + slug }, h("summary", h("b", s.abbr), h("span", h("strong", s.zh), h("br"), h("span.mut.small", s.en)), h("em", s.avg || "")), box);
      d.addEventListener("toggle", () => { if (d.open && !box.firstChild) box.append(h("p.form", s.how), h("p", s.what), h("p", h("b", "小心："), s.trap), s.py ? h("div.duo", ["py", "r"].map((l) => h("div", { "data-lang": l }, h("header", LANG[l], h("button.mini", { type: "button", onclick: () => copy(s[l]) }, icon("copy", 18), "複製")), pre(s[l], l)))) : "", h("div.row", s.see.filter((x) => I.lessons[x]).map((x) => h("a.mini", { href: "#" + x }, icon("book", 18), `${LANG[langOf(x)]} 第 ${numOf(x)} 課`)), s.link ? h("a.mini", { href: s.link, target: "_blank", rel: "noopener" }, "英文說明") : "")); });
      return { s, d, slug, key: [s.abbr, s.zh, s.en, s.how, s.what].join(" ").toLowerCase() };
    });
    const groups = Object.entries(GROUPS).map(([g, n]) => { const mine = items.filter((x) => x.s.g === g); return { mine, el: h("section", { style: "margin-top:28px" }, h("div.gh", h("h2", n), mine.some((x) => x.s.avg) ? h("span.mut.small", "2025 大聯盟平均") : ""), h("div.stats", mine.map((x) => x.d))) }; });
    const none = h("p.empty.hide", "找不到。換個說法，或用英文縮寫找找看。");
    body.append(find("找數據：打中文或縮寫，例如 揮空、wOBA", (q) => { let n = 0; for (const g of groups) { let k = 0; for (const x of g.mine) { const on = !q || x.key.includes(q); x.d.classList.toggle("hide", !on); k += on; } g.el.classList.toggle("hide", !k); n += k; } none.classList.toggle("hide", !!n); }),
      h("p.mut.small", "平均值是 2025 年大聯盟：初速、揮空、追打等由 Baseball Savant 排行榜加權算出，防禦率和阻殺率由 Lahman 資料庫算出。程式用課程資料就能執行，表的名稱見「資料與代碼」。"), ...groups.map((g) => g.el), none);
    jump = (s) => { const x = items.find((i) => i.slug === s); if (x) { x.d.open = true; x.d.scrollIntoView(); } else scrollTo(0, 0); };
  } else if (id === "ref") {
    const secs = SHEET.map(([g, rows]) => { const R = rows.map(([w, p, r]) => ({ key: [w, p, r].join(" ").toLowerCase(), el: h("div.r", h("b", w), pre(p, "py"), pre(r, "r")) })); return { R, el: h("section", h("h2", g), R.map((x) => x.el)) }; });
    body.append(find("找寫法：例如 篩選、groupby、合併", (q) => { for (const s of secs) { let k = 0; for (const x of s.R) { const on = !q || x.key.includes(q); x.el.classList.toggle("hide", !on); k += on; } s.el.classList.toggle("hide", !k); } }),
      h("div.sheet", h("div.r.lab2", { "aria-hidden": "true" }, h("span", "要做的事"), h("span", "Python"), h("span", "R")), secs.map((s) => s.el)));
  } else if (id === "data") {
    body.append(h("p", { style: "max-width:46em" }, "課程用兩種資料。真實資料是大聯盟的年度成績；逐球和盜壘紀錄是模擬的，數字分布照職業比賽的樣子產生，球隊和球員都是虛構，不能拿來評論真實的人。"),
      h("div.stats.k2", { style: "margin-top:18px" }, DATA.map((d) => h("details", { id: "d-" + d.file.replace(/\W/g, "-") }, h("summary", h("span", h("strong", d.name), h("span.tag" + (d.real ? "" : ".q"), d.real ? "真實" : "模擬"), h("br"), h("span.mut.small", `${d.file}，${d.rows.toLocaleString()} ${d.file.endsWith("json") ? "場" : "列"}`)), h("em", "")), h("div", h("p", d.what), h("div.scroll", h("table.def", h("tbody", d.cols.map(([a, b]) => h("tr", h("td", a), h("td", b)))))), h("p.mut.small", "來源：" + d.src))))),
      h("h2", { style: "margin:36px 0 14px" }, "代碼表"), h("div.two", CODES.map(([n, rows]) => h("section", h("h3", { style: "margin-bottom:6px" }, n), h("table.def", h("tbody", rows.map(([a, b]) => h("tr", h("td", a), h("td", b)))))))));
  } else {
    body.append(...LINKS.map(([g, rows]) => h("section", { style: "margin-top:10px;margin-bottom:26px" }, h("h2", { style: "margin-bottom:6px" }, g), h("ul.inn", rows.map(([n, u, w]) => h("li", h("a", { href: u, target: "_blank", rel: "noopener", style: "grid-template-columns:minmax(0,1fr) auto" }, h("span", h("b", n), h("span.sub", w)), icon("next"))))))));
  }
  return { title: "工具書", jump };
}
