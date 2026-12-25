// 帶路列：課文頁下方的一條，告訴你現在第幾步、要做什麼。做完會自動換到下一步。
import { h, icon } from "./ui.js";
import { put, one, setOne } from "./store.js";
import { I, isDone, langOf } from "./course.js";
import { steps, when, ranOf, today, hashOf, nextLesson, learnMore } from "./journey.js";
import { diamond } from "./parts.js";

// 這一課之後做什麼：今天的清單還有就接著做，沒有就是今天做完了
export function after(id) {
  const T = today(), x = T.list.find((s) => !s.ok && s.les !== id), nx = nextLesson(id), name = (i) => I.lessons[i].t.split("：")[0];
  if (x) return { text: x.k === "v" ? x.t : name(x.les), href: hashOf(x), left: true };
  return { text: T.n ? "今天的都做完了" : "", more: nx && { href: "#" + nx, text: name(nx) } };
}
// find(步驟) → 那一步在頁面上的位置
export function guide(id, find) {
  const all = steps(id), n = all.length, skip = new Set(), dia = diamond(0, { size: 44 }), num = h("b"); dia.append(num);
  const small = h("small"), title = h("span.gt"), acts = h("div.ga"), fold = h("button.mini", { type: "button", onclick: () => { setOne("guide", one("guide") === 0 ? 1 : 0, true); draw(); } });
  const el = h("div.guide", { role: "region", "aria-label": "帶路", "data-lang": langOf(id) }, h("button.gd", { type: "button", "aria-label": "帶路：展開或收合", onclick: () => fold.click() }, dia), h("div.gx", { role: "status" }, small, title), acts, fold);
  let spot = null, seen = false;
  const io = new IntersectionObserver((es) => { const v = es.at(-1).isIntersecting; if (v !== seen) { seen = v; draw(); } }, { rootMargin: "-8% 0px -30% 0px" });
  const link = (t, f, cls = ".btn.pri") => h("button" + cls, { type: "button", onclick: f }, t);
  function draw() {
    const left = all.filter((s) => !when(s)), k = n - left.length, cur = left.find((s) => !skip.has(s.id)) || left[0], open = one("guide") !== 0;
    dia.set(k / n); num.textContent = cur ? String(all.indexOf(cur) + 1) : ""; num.style.fontSize = "18px"; el.classList.toggle("shut", !open);
    fold.replaceChildren(icon("fold", 20)); fold.setAttribute("aria-label", open ? "收起帶路" : "展開帶路"); fold.setAttribute("aria-expanded", String(open));
    const at = cur && find(cur); if (at !== spot) { if (spot) io.unobserve(spot); spot = at; seen = false; if (at) io.observe(at); }
    const go = () => { const y = find(cur); y?.scrollIntoView(); y?.querySelector?.("button,textarea,input")?.focus({ preventScroll: true }); };
    if (!cur) {
      const x = after(id); small.textContent = "這一課完成了"; title.textContent = x.left ? "下一個：" + x.text : x.text || "想繼續就往下一課";
      acts.replaceChildren(x.left ? h("a.btn.pri", { href: x.href }, "接著做") : x.text ? h("a.btn.pri", { href: "#home" }, "看今天的成果") : x.more ? h("a.btn.pri", { href: x.more.href }, "下一課") : ""); return;
    }
    small.textContent = `第 ${all.indexOf(cur) + 1} 步，共 ${n} 步`; title.textContent = cur.t;
    const jump = !seen ? link("帶我過去", go) : "", pass = left.length > 1 && !/^[ref]$/.test(cur.k) ? link("先跳過", () => { skip.add(cur.id); draw(); }, ".link") : "";
    if (cur.k === "r") {
      const runs = I.lessons[id].runs, rest = runs - ranOf(id), read = link("讀完了", () => put("run", id + "-r", { v: 1 }), rest ? ".link" : ".btn.pri");
      if (rest < runs) title.textContent = cur.t.replace(/執行 \d+ 段範例/, `範例跑了 ${runs - rest} / ${runs} 段`); acts.replaceChildren(rest ? jump : "", read);
    } else acts.replaceChildren(jump, seen ? pass : "");
  }
  draw();
  return { el, draw, off: () => io.disconnect(), more: learnMore, done: () => isDone(id) };
}
