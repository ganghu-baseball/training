// 間隔複習：記得的卡越隔越久，忘掉的明天再來。
import { h, icon, md, day, addDays, parseDay, niceDay } from "../ui.js";
import { put, tick } from "../store.js";
import { cards, lesson, langOf, nameOf, GAPS, I, isDone, order } from "../course.js";
import { inline } from "../parse.js";
import { paint } from "../../vendor/editor.js";
const ROUND = 15;
export default function review(root) {
  let queue = [], total = 0, tally = [0, 0, 0], show = null;
  const box = h("div"), wrap = h("div.wrap", h("header.hd.cardbox", { style: "margin-top:0" }, h("h1", "複習")), box); root.append(wrap);
  const paintMd = (t, lang) => { const m = md(t); for (const p of m.querySelectorAll("pre.static")) { const f = paint(p.textContent, lang); if (f) p.firstChild.replaceChildren(f); } return m; };
  const mix = (a) => a.map((c, i) => [c, c.d + (i * 7919 % 97)]).sort((x, y) => x[1] < y[1] ? -1 : 1).map((x) => x[0]);
  function begin(list) { queue = mix(list).slice(0, ROUND); total = queue.length; tally = [0, 0, 0]; next(); }
  function grade(c, g) {                                   // 0 忘了、1 不太確定、2 記得
    const b = g === 2 ? Math.min(c.b + 1, GAPS.length - 1) : g === 1 ? c.b : 0;
    put("card", c.id, { b, d: day(addDays(new Date(), g === 2 ? GAPS[b] : 1)) }); tick();
    tally[g]++; queue.shift(); if (g === 0 && !c.again) queue.push({ ...c, again: true, b: 0 }); next();
  }
  async function next() {
    show = null; const c = queue[0]; if (!c) return finish();
    const lang = langOf(c.les), n = tally[0] + tally[1] + tally[2], face = h("div.flash", { "data-lang": lang }), act = h("div");
    box.replaceChildren(h("div.cardbox", { "data-lang": lang },
      h("div.meter", { role: "progressbar", "aria-valuenow": n, "aria-valuemax": total, "aria-label": "這一輪的進度" }, h("i", { style: `width:${Math.min(100, n / (n + queue.length) * 100)}%` })),
      h("div.row", { style: "margin:10px 0 12px;justify-content:space-between" }, h("a.link.small", { href: "#" + c.les }, `${nameOf(c.les)}：${I.lessons[c.les].t.split("：")[0]}`), h("span.mut.small", `還有 ${queue.length} 張`)), face, act));
    if (c.quiz) {
      let q; try { q = (await lesson(c.les)).quiz[c.quiz - 1]; } catch { queue.shift(); return next(); }
      if (queue[0] !== c) return;
      const opts = q.opts.map((o, i) => ({ ...o, i })).sort((a, b) => (a.i * 5 + n) % 7 - (b.i * 5 + n) % 7), draw = (pick) => {
        face.replaceChildren(paintMd(q.ask, lang), h("div.opts", opts.map((o, k) => { const st = pick ? o.ok ? "y" : o === pick ? "x" : "" : ""; return h("button.opt" + (st && "." + st), { type: "button", disabled: !!pick, onclick: () => draw(o) }, h("i", st === "y" ? icon("check", 16) : st === "x" ? icon("x", 16) : String(k + 1)), h("span.md", { style: "font-size:16px;line-height:1.6", html: inline(o.text) })); })), pick ? h("div.ans", h("b", pick.ok ? "答對了。" : "還沒記住，等一下再來一次。"), paintMd(q.why, lang)) : "");
        if (pick) { const b = h("button.btn.pri.big", { type: "button", style: "width:100%;margin-top:14px", onclick: () => grade(c, pick.ok ? 2 : 0) }, "下一張"); act.replaceChildren(b); b.focus(); }
        show = pick ? null : (key) => { const o = opts[+key - 1]; if (o) draw(o); };
      }; draw(); return;
    }
    face.append(paintMd(c.q, lang));
    const flip = () => {
      face.append(h("div.ans", paintMd(c.a, lang))); const nb = Math.min(c.b + 1, GAPS.length - 1);
      const B = [["忘了", "等一下再出現"], ["不太確定", "明天"], ["記得", `${GAPS[nb]} 天後`]].map(([a, b], g) => h("button.btn" + (g === 2 ? ".pri" : ""), { type: "button", onclick: () => grade(c, g) }, a, h("small", b)));
      act.replaceChildren(h("div.grade", B)); B[2].focus({ preventScroll: true }); show = (key) => { const g = +key - 1; if (g >= 0 && g < 3) grade(c, g); };
    };
    act.append(h("button.btn.pri.big", { type: "button", style: "width:100%;margin-top:14px", onclick: flip }, icon("eye"), "看答案")); show = (key) => { if (key === " ") flip(); };
  }
  function finish() {
    const all = cards(), due = all.filter((c) => c.due), up = all.filter((c) => !c.due).sort((a, b) => a.d < b.d ? -1 : 1), did = tally[0] + tally[1] + tally[2];
    const nextDay = up[0]?.d, some = [...order("py"), ...order("r"), ...order("x")].filter((id) => isDone(id) && I.lessons[id].cards.length);
    box.replaceChildren(h("div.cardbox", h("div.empty",
      did ? h("h2", "這一輪複習完了") : h("h2", all.length ? "今天沒有要複習的卡" : "還沒有複習卡"),
      did ? h("p", `記得 ${tally[2]} 張，不太確定 ${tally[1]} 張，忘了 ${tally[0]} 張。`) : "",
      !all.length ? h("p", "完成一課之後，隔天這裡就會出現那一課的重點。每次隔得越來越久，才會真的記住。") : due.length ? "" : nextDay ? h("p", `下一批在 ${niceDay(parseDay(nextDay))}，${up.filter((c) => c.d === nextDay).length} 張。`) : "",
      h("div.row", { style: "justify-content:center" }, due.length ? h("button.btn.pri", { type: "button", onclick: () => begin(due) }, `再來 ${Math.min(ROUND, due.length)} 張`) : "", !due.length && up.length ? h("button.btn", { type: "button", onclick: () => begin(up.slice(0, ROUND)) }, "提前複習") : "", h("a.btn" + (due.length ? "" : ".pri"), { href: "#home" }, all.length ? "回到首頁" : "去上第一課"))),
      some.length ? h("section", { style: "margin-top:34px" }, h("h2", { style: "margin-bottom:12px" }, "看過的重點"), h("div.stats.k2", some.map((id) => h("details", { "data-lang": langOf(id) }, h("summary", h("span", { style: "font-weight:700" }, `${nameOf(id)}：${I.lessons[id].t}`), h("em", `${I.lessons[id].cards.length} 張`)), h("div", I.lessons[id].cards.map(([, q, a]) => h("div", h("div", { style: "font-weight:700" }, paintMd(q, langOf(id))), paintMd(a, langOf(id))))))))) : ""));
  }
  const key = (e) => { if (e.target.closest?.("textarea,input,dialog,.tutor") || e.ctrlKey || e.metaKey) return; if (e.key === " " && e.target.closest?.("button,a,summary")) return; if (show && / |[1-4]/.test(e.key) && e.key.length === 1) { e.preventDefault(); show(e.key); } };
  const open = () => { const due = cards().filter((c) => c.due); due.length ? begin(due) : finish(); };
  const prog = () => { if (!queue.length && !tally.some(Boolean)) open(); };                       // 雲端的紀錄晚一點到，重新看有沒有卡
  addEventListener("keydown", key); addEventListener("progress", prog); open();
  return { title: "複習", off: () => { removeEventListener("keydown", key); removeEventListener("progress", prog); } };
}
