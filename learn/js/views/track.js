// 課程列表：一局一段。
import { h, icon } from "../ui.js";
import { I, LANG, isDone, part, nextOf, totals, minutesLeft, order, numOf, skipped } from "../course.js";
const LEAD = { py: "通用的程式語言。自動化、抓資料、機器學習、做網頁都用得到，球團職缺最常要求。沒有程式基礎，從這裡開始。", r: "為統計和畫圖而生的語言。整理資料的寫法最接近口語，圖也最漂亮。會了 Python 再學，速度會快很多。" };
export const mark = (id) => { const p = part(id); return isDone(id) ? h("span.st.ok", { title: "已完成" }, icon("check", 16)) : p > 0 ? h("span.st.half", { style: `--p:${Math.round(p * 100)}%`, title: "進行中" }) : h("span.st", { title: "還沒開始" }, String(numOf(id))); };
export default function track(root, { id: t }) {
  const draw = () => {
    const T = totals(t), nx = nextOf(t), left = minutesLeft(order(t)) / 60;
    root.replaceChildren(h("div.wrap", { "data-lang": t },
      h("header.hd", h("div.row", { style: "justify-content:space-between" }, h("h1", LANG[t]), h("div.seg", ["py", "r"].map((x) => h("a", { href: "#" + x, "aria-current": x === t ? "page" : null }, LANG[x])))),
        h("p", LEAD[t]), h("p", h("b", `完成 ${T.done} / ${T.n} 課，${T.ex} / ${T.exN} 題`), left > .05 ? `，還要大約 ${left < 10 ? left.toFixed(1) : Math.round(left)} 小時（含複習）` : "")),
      I.tracks[t].map((x, k) => h("section.inning", { id: `${t}-${k + 1}` },
        h("div", h("div.n", String(k + 1), h("small", "局")), h("h2", x.name), h("p.mut.small", x.sub)),
        h("ol.less", x.ids.map((id) => {
          const l = I.lessons[id];
          return h("li", h("a" + (id === nx ? ".now" : ""), { href: "#" + id }, mark(id), h("span", h("b", l.t, l.pj ? h("span.tag", "專題") : "", skipped(id) ? h("span.tag.q", "可以之後再學") : ""), h("span.sub", l.make)), h("span.t", `${l.min} 分鐘`, h("br"), `${l.ex} 題`)));
        }))))));
  };
  draw(); addEventListener("progress", draw);
  return { title: LANG[t] + " 課程", off: () => removeEventListener("progress", draw), jump: (n) => n ? root.querySelector(`#${t}-${n}`)?.scrollIntoView() : scrollTo(0, 0) };
}
