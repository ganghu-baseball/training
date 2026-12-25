// 課文頁：文字、可執行的範例、自動批改的練習、小測驗、口頭問答。
import { h, icon, md, phr, output, toast, copy, $, mic } from "../ui.js";
import { get, put, code, setCode, setOne, tick } from "../store.js";
import { I, LANG, lesson, langOf, numOf, nameOf, inningOf, isDone, order, exOk, skipped } from "../course.js";
import { engines } from "../engine.js";
import { cell, engineChip } from "../cell.js";
import { tutor, closeTutor } from "../ai.js";
import { mdToHtml, inline } from "../parse.js";
import { paint } from "../../vendor/editor.js";

const paintAll = (root, lang) => { for (const p of root.querySelectorAll("pre.static")) { const l = p.dataset.lang === "python" ? "py" : p.dataset.lang.toLowerCase() || lang, f = /^(py|r)$/.test(l) && paint(p.textContent, l); if (f) p.firstChild.replaceChildren(f); } return root; };

export default async function view(root, { id }) {
  const L = await lesson(id), lang = langOf(id), e = engines[lang], meta = I.lessons[id], inn = I.tracks[lang][inningOf(id)], all = order(lang), at = all.indexOf(id);
  const undo = [], toc = [], runs = [], eds = [], late = [], files = L.data;
  // 別台裝置的紀錄晚一點才到：正在打字的不動，其他的換成最新內容
  const pull = (c, key, start) => { const want = code(key) ?? start; if (c.ed.get().slice(0, 20000) !== want && !c.ed.view.hasFocus && !c.busy()) c.ed.set(want); };
  setOne("track", lang, true); setOne("last", id, true);

  // ── 範例：同一課的範例共用變數，前面沒跑過的會先自動補跑 ──
  let ep = -1; const ran = new Set();
  const fresh = () => { if (ep !== e.epoch) { ran.clear(); ep = e.epoch; for (const r of runs) if (r.shown) r.c.out.classList.add("old"); } };
  async function before(k) {
    fresh();
    if (!ran.has("setup")) { await e.run({ sess: id, src: L.setup || (lang === "py" ? "pass" : "invisible()"), files }); ep = e.epoch; ran.add("setup"); }
    for (let i = 0; i < k; i++) if (!ran.has(i)) {
      const r = runs[i], res = await e.run({ sess: id, src: r.c.ed.get(), files });
      if (res.error) { output(r.c.out, res, { goto: r.c.ed.goto }); r.shown = true; r.el.scrollIntoView({ block: "center" }); throw Object.assign(new Error(), { early: i + 1 }); }
      ran.add(i);
    }
  }
  function runBlock(b) {
    const k = runs.length, key = `${id}-run${k + 1}`, r = { shown: false };
    const c = cell({ lang, code: code(key) ?? b.code, label: b.title || "範例程式", name: `${id}-${k + 1}`, onChange: (s) => { setCode(key, s === b.code ? null : s); back.classList.toggle("hide", s === b.code); },
      exec: async (src) => {
        try { await before(k); } catch (x) { if (x.early) { toast(`前面第 ${x.early} 段程式有錯，先修好它`); return null; } throw x; }
        const res = await e.run({ sess: id, src, files }); fresh(); if (!res.error) ran.add(k); r.shown = true; return res;
      } });
    const back = h("button.mini" + (code(key) == null ? ".hide" : ""), { type: "button", onclick: () => { c.ed.set(b.code); setCode(key, null); } }, icon("undo", 18), "還原");
    const el = h("section.cell", { id: "x-" + key }, h("header", h("h4", b.title || "範例"), back, h("button.mini", { type: "button", title: "複製程式", "aria-label": "複製程式", onclick: () => copy(c.ed.get()) }, icon("copy", 18))), c.box, c.keys, h("div.bar", c.btn, c.stat), c.out);
    Object.assign(r, { c, el }); late.push(() => pull(c, key, b.code)); runs.push(r); eds.push(c); undo.push(c.destroy); return el;
  }

  // ── 練習 ──
  function tryBlock(x) {
    const n = +x.id.split("-")[1], rec = () => get("ex", x.id) || {}; let hint = 0, fails = 0, last = null, solved = false;
    const extra = h("div.outp"), kind = h("span.k"), el = h("section.cell.ex", { id: "x-" + n });
    const face = () => { const ok = rec().ok; el.classList.toggle("ok", !!ok); kind.replaceChildren(ok ? icon("check", 17) : "", ok ? "過關" : `練習 ${n}`); mark(); };
    const c = cell({ lang, code: code(x.id) ?? x.start, label: "練習：" + x.title, name: x.id, verb: "執行並檢查", onChange: (s) => { setCode(x.id, s === x.start ? null : s); back.classList.toggle("hide", s === x.start); },
      exec: async (src) => { await e.boot(); return e.check({ src, check: x.check, setup: L.setup, files }); },
      draw: (res, out, ed) => {
        output(out, res, { goto: ed.goto, name: x.id }); last = res;
        if (!res.parts?.length && !res.error) out.replaceChildren();
        if (res.error) return;
        if (res.passed) { out.append(h("div.won", h("b", rec().ok ? "過關，寫得很好。" : "過關！"), md(x.why))); return; }
        out.append(h("ul.res", res.checks.map(([ok, msg]) => h("li" + (ok ? ".y" : ".n"), icon(ok ? "check" : "x", 19), h("span", ok ? msg || "這一項正確" : msg)))));
      },
      onResult: (res) => {
        if (!res) return;
        const was = rec();
        if (res.passed) { if (!was.ok) { put("ex", x.id, { ok: 1, n: (was.n || 0) + 1, h: hint, ...(solved && { s: 1 }) }); tick(); } face(); if (L.tries.every((y) => get("ex", y.id)?.ok)) drawEnd(); }
        else { if (!was.ok) put("ex", x.id, { ...was, n: (was.n || 0) + 1 }, true); if (++fails === 2 && !hint) toast("卡住了嗎？", ["看提示", more]); }
      } });
    const back = h("button.mini" + (code(x.id) == null ? ".hide" : ""), { type: "button", onclick: () => { c.ed.set(x.start); setCode(x.id, null); } }, icon("undo", 18), "重寫");
    const hb = h("button.btn", { type: "button", onclick: () => more() });
    const hface = () => { hb.replaceChildren(icon("bulb"), hint < x.hints.length ? (hint ? `下一個提示` : "提示") : "看解答"); hb.classList.toggle("hide", solved); };
    function more() {
      if (hint < x.hints.length) extra.append(h("div.hint", h("b", `提示 ${++hint}`), paintAll(md(x.hints[hint - 1]), lang)));
      else if (!solved) {
        solved = true; const p = h("pre"); p.append(paint(x.sol, lang) || x.sol);
        extra.append(h("div.sol", h("div.row", h("b", "其中一種寫法"), h("span.row", h("button.mini", { type: "button", onclick: () => copy(x.sol) }, icon("copy", 18), "複製"))), p), rec().ok ? "" : h("p.osize", "看懂之後，把解答蓋起來自己再打一次，會記得更牢。"));
      }
      hface(); extra.lastElementChild.scrollIntoView({ block: "nearest" });
    }
    const facts = () => `課程：${nameOf(id)}「${L.title}」\n\n題目「${x.title}」：\n${x.ask}\n\n${L.setup ? "已經先執行的程式：\n" + L.setup + "\n\n" : ""}學生的程式：\n${c.ed.get()}\n\n執行結果：\n${report(last)}\n\n參考解答（給助教看，不要直接貼出來）：\n${x.sol}`;
    el.append(h("header", h("h4", x.title), kind, back), h("div.ask", paintAll(md(x.ask), lang)), c.box, c.keys,
      h("div.bar", c.btn, hb, h("button.btn", { type: "button", onclick: () => tutor({ lang, title: `${nameOf(id)}，練習 ${n}「${x.title}」`, facts }) }, icon("chat"), "問助教"), c.stat), c.out, extra);
    late.push(() => { face(); pull(c, x.id, x.start); }); eds.push(c); undo.push(c.destroy); toc.push({ sub: String(n), el, name: x.title, ok: () => get("ex", x.id)?.ok }); queueMicrotask(() => { face(); hface(); }); return el;
  }

  // ── 小測驗：只能選一次，答錯會排進複習 ──
  function quizBlock(q) {
    const n = +q.id.split("-q")[1], el = h("section.quiz", { id: "x-q" + n }), ord = q.opts.map((o, i) => ({ ...o, i }));
    const draw = () => {
      const r = get("quiz", q.id), pick = (o) => { put("quiz", q.id, { c: o.i, ok: o.ok ? 1 : 0 }); draw(); el.querySelector(".why")?.scrollIntoView({ block: "nearest" }); mark(); };
      el.replaceChildren(paintAll(md(q.ask), lang), h("div.opts", ord.map((o, k) => {
        const st = r ? (o.ok ? "y" : o.i === r.c ? "x" : "") : "";
        return h("button.opt" + (st && "." + st), { type: "button", disabled: !!r, onclick: () => pick(o) }, h("i", st === "y" ? icon("check", 16) : st === "x" ? icon("x", 16) : String(k + 1)), h("span.md", { style: "font-size:16px;line-height:1.6", html: inline(o.text) }));
      })), r ? h("div.why", h("b", r.ok ? "答對了。" : "還差一點，明天會再考你一次。"), md(q.why)) : "");
    };
    draw(); late.push(() => { if (get("quiz", q.id) && !el.querySelector(".why")) draw(); }); toc.push({ sub: "q" + n, el, name: `小測驗 ${n}`, ok: () => !!get("quiz", q.id) }); return el;
  }

  // ── 換你說：先自己講，再對重點 ──
  function sayBlock(s) {
    const rec = get("say", s.id) || {}, box = h("textarea", { id: "say-" + s.id, placeholder: "用兩三句話回答，像在跟教練說話", "aria-label": "你的回答" }); box.value = rec.a || "";
    const pts = h("div.hide"), show = () => { pts.classList.remove("hide"); put("say", s.id, { ...get("say", s.id), a: box.value }, true); };
    pts.append(h("p", { style: "font-weight:700;margin:12px 0 2px" }, "講到幾個重點？"), h("ul.pts", s.pts.map((p, i) => h("li", h("label", h("input", { type: "checkbox", id: `${s.id}-${i}`, checked: !!(rec.p || [])[i], onchange: () => { const p2 = [...pts.querySelectorAll("input")].map((c) => +c.checked); put("say", s.id, { ...get("say", s.id), a: box.value, p: p2 }, true); } }), h("span.md", { style: "font-size:16px;line-height:1.6", html: inline(p) }))))));
    if (rec.p) pts.classList.remove("hide");
    late.push(() => { const a = get("say", s.id)?.a; if (a && !box.value) box.value = a; });
    const el = h("section.say", { id: "x-s" + s.id.split("-s")[1] }, h("h4", icon("say"), "換你說"), md(s.ask), h("div", { style: "margin-top:10px" }, box), h("div.row", { style: "margin-top:10px" }, mic(box), h("button.btn", { type: "button", onclick: show }, "對一下重點"), h("a.link", { href: "#judge" }, "找 AI 評審練習")), pts);
    return el;
  }

  const body = h("div.body");
  for (const b of L.blocks) {
    if (b.t === "md") { const m = paintAll(md(b.text), lang); for (const x of m.querySelectorAll("h2")) toc.push({ sub: "h" + toc.length, el: x, name: x.textContent, head: 1 }); body.append(m); }
    else if (b.t === "run") body.append(runBlock(b));
    else if (b.t === "try") body.append(tryBlock(b.ex));
    else if (b.t === "quiz") body.append(quizBlock(b.q));
    else if (b.t === "say") body.append(sayBlock(b.s));
    else if (b.t === "svg") body.append(h("figure.dia", { html: b.svg }, h("figcaption", b.cap)));
    else body.append(h("aside.box." + b.t, h("h4", b.title || (b.t === "warn" ? "小心" : "補充")), paintAll(md(b.text), lang)));
  }

  // ── 結尾 ──
  const end = h("section.fin");
  function drawEnd() {
    const done = isDone(id), left = L.tries.filter((x) => !get("ex", x.id)?.ok), nx = all.slice(at + 1).find((x) => !isDone(x) && !skipped(x)), last = !nx;
    const nextBtn = nx ? h("a.btn.pri", { href: "#" + nx }, `下一課：${I.lessons[nx].t.split("：")[0]}`, icon("next")) : h("a.btn.pri", { href: lang === "py" ? "#r" : "#home" }, lang === "py" ? "開始學 R" : "回到首頁");
    end.replaceChildren(...(done ? [h("h2", last ? `${LANG[lang]} 路線走完了` : "這一課完成了"), h("p", L.cards.length ? `${L.cards.length} 張複習卡明天會出現。` : "", left.length ? `還有 ${left.length} 題練習沒過，隨時可以回來做。` : "", " 記分板已經更新。"), h("div.row", nextBtn, h("a.link", { href: "#home" }, "看計分板"), h("button.link", { type: "button", onclick: () => { put("done", id, { v: 0 }); drawEnd(); } }, "改回未完成"))]
      : [h("h2", left.length ? `還有 ${left.length} 題練習` : "練習都過關了"), h("p", left.length ? "建議先做完再往下。真的卡住，可以先完成這一課，之後再回來。" : L.project ? "把成果存進作品集：下載圖檔和程式，寫下三句你的解讀。" : "收下這一課，明天會用卡片幫你複習重點。"),
        h("div.row", h("button.btn.pri", { type: "button", onclick: finish }, icon("check"), "完成這一課"), left[0] ? h("a.link", { href: `#${id}-${left[0].id.split("-")[1]}` }, `去做：${left[0].title}`) : "")]));
  }
  function finish() { put("done", id, { v: 1 }); tick(); drawEnd(); toast(`${nameOf(id)}完成`); }

  const aside = h("aside", { "aria-label": "這一課的段落" }); let links = [];
  function mark() { links.forEach((a, i) => { const ok = toc[i].ok?.(); if (a.ok !== !!ok) { a.ok = !!ok; a.el.replaceChildren(ok ? icon("check", 16) : "", toc[i].name); } }); }
  links = toc.map((t) => ({ ok: null, el: h("a", { href: `#${id}-${t.sub}` }) })); aside.append(...links.map((x) => x.el)); mark(); drawEnd();
  const chip = engineChip(lang); undo.push(chip.off);
  root.setAttribute("data-lang", lang);
  root.append(h("div.wrap.lesson", h("article",
    h("div.crumb", h("a", { href: `#${lang}-${inningOf(id) + 1}` }, `${LANG[lang]} 第 ${inningOf(id) + 1} 局：${inn.name}`), h("span", `第 ${numOf(id)} 課，約 ${L.min} 分鐘`), chip),
    h("h1", { style: "margin-top:6px" }, phr(L.title), L.project ? h("span.tag", "專題") : ""),
    h("div.goals", h("p", "這一課會做出：" + L.make), h("ul", L.goals.map((g) => h("li", { html: inline(g) })))),
    body, end), aside));

  // 目前讀到哪一段
  const io = new IntersectionObserver((es) => { for (const x of es) if (x.isIntersecting) { const i = toc.findIndex((t) => t.el === x.target); links.forEach((a, k) => a.el.classList.toggle("on", k === i)); } }, { rootMargin: "-15% 0px -70% 0px" });
  toc.forEach((t) => io.observe(t.el)); undo.push(() => io.disconnect());
  // 一打開就先在背景準備好語言和套件
  const src = [L.setup, ...L.blocks.map((b) => b.t === "run" ? b.code : b.t === "try" ? b.ex.sol : "")].join("\n");
  const t = setTimeout(() => e.prepare({ src, files }).catch(() => {}), 350); undo.push(() => clearTimeout(t));
  const prog = () => { late.forEach((f) => f()); mark(); drawEnd(); }; addEventListener("progress", prog);
  return {
    title: L.title.split("：")[0], on: () => eds.forEach((c) => c.ed.view.requestMeasure()), off: () => { removeEventListener("progress", prog); closeTutor(); undo.forEach((f) => f()); },
    jump: (s) => { const t = toc.find((x) => x.sub === s)?.el || (s && root.querySelector("#x-" + s)); t ? t.scrollIntoView() : scrollTo(0, 0); },
  };
}
export function report(r) {
  if (!r) return "（還沒執行）";
  if (r.error) return `錯誤：第 ${r.error.line || "?"} 行 ${r.error.text}`;
  const out = r.parts.map((p) => p.k === "table" ? "（顯示了一張表格）" : p.k === "img" ? "（畫出一張圖）" : p.text).join("\n").slice(0, 1500);
  return (out || "（沒有輸出）") + (r.checks ? "\n檢查：\n" + r.checks.map(([ok, m]) => (ok ? "✓ " : "✗ ") + m).join("\n") : "");
}
