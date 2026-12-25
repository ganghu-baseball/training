// 課文頁：文字、可執行的範例、自動批改的練習、小測驗、口頭問答。真實資料的作品還有「放進自己的檔案」和「收進歷程」。
import { h, icon, md, phr, output, toast, copy, $, mic } from "../ui.js";
import { get, put, code, setCode, setOne, tick } from "../store.js";
import { I, LANG, lesson, langOf, trackOf, numOf, nameOf, inningOf, isDone } from "../course.js";
import { engines } from "../engine.js";
import { cell, engineChip } from "../cell.js";
import { tutor, closeTutor } from "../ai.js";
import { guide, after } from "../guide.js";
import { ranOf } from "../journey.js";
import { collect, threeLines } from "../parts.js";
import { saveWork, workOf, editWork, keepFile, myFile, readUpload } from "../works.js";
import { mdToHtml, inline } from "../parse.js";
import { paint } from "../../vendor/editor.js";

const paintAll = (root, lang) => { for (const p of root.querySelectorAll("pre.static")) { const l = p.dataset.lang === "python" ? "py" : p.dataset.lang.toLowerCase() || lang, f = /^(py|r)$/.test(l) && paint(p.textContent, l); if (f) p.firstChild.replaceChildren(f); } return root; };

export default async function view(root, { id }) {
  const L = await lesson(id), lang = langOf(id), tk = trackOf(id), e = engines[lang], inn = I.tracks[tk][inningOf(id)];
  const undo = [], toc = [], runs = [], eds = [], late = [], files = L.data, reads = I.lessons[id].runs;
  // 別台裝置的紀錄晚一點才到：正在打字的不動，其他的換成最新內容
  const pull = (c, key, start) => { const want = code(key) ?? start; if (c.ed.get().slice(0, 20000) !== want && !c.ed.view.hasFocus && !c.busy()) c.ed.set(want); };
  setOne("track", lang, true); setOne("last", id, true);

  // ── 學習者自己放進來的檔案：存在這台裝置，引擎重新啟動後要再放一次 ──
  const have = new Map(), slots = new Map(), given = []; let fe = -1;                    // given：課文走到目前為止，已經請學習者放了哪些
  for (const f of L.uploads) { const x = await myFile(f); if (x) have.set(f, x); }
  const setupFor = (g) => L.uploads.every((f) => g.includes(f) || !L.setup.includes(`"${f}"`)) ? L.setup : "";      // 還沒請他放的檔案，先不要讀
  async function place(g) {                                                              // 缺檔案就回傳 false，並捲到放檔案的地方
    const miss = g.find((f) => !have.has(f));
    if (miss) { slots.get(miss).scrollIntoView({ block: "center" }); toast(`先把 ${miss} 放進來`); return false; }
    await e.boot(); if (fe !== e.epoch) { for (const [f, x] of have) await e.put(f, x.bytes.slice()); fe = e.epoch; } return true;
  }
  function fileBlock(b) {
    given.push(b.name);
    const inp = h("input.hide", { type: "file", id: "f-" + b.name, accept: ".csv,.tsv,.txt", onchange: take }), st = h("p", { role: "status" }), btn = h("button.btn", { type: "button", onclick: () => inp.click() }), el = h("section.up", { id: "x-f" + (given.length > 1 ? given.length : "") });
    const face = () => { const x = have.get(b.name); el.classList.toggle("ok", !!x); btn.classList.toggle("pri", !x); btn.replaceChildren(icon("up"), x ? "換一個檔案" : "選檔案"); st.replaceChildren(...(x ? [icon("check", 18), h("span", `${x.orig}，${(x.bytes.length / 1024).toLocaleString("en", { maximumFractionDigits: 0 })} KB。只存在這台裝置，不會傳出去。`)] : [h("span", get("run", id + "-f") ? "這台裝置還沒有這個檔案，再選一次。" : "還沒有放進來。")])); };
    async function take() {
      const f = inp.files[0]; inp.value = ""; if (!f) return;
      const no = (m) => { st.replaceChildren(icon("x", 18), h("span", m)); el.classList.add("bad"); };
      if (/\.xlsx?$/i.test(f.name)) return no("這是 Excel 檔。在 Excel 按「另存新檔」，選 CSV，再放進來。");
      if (f.size > 60e6) return no("檔案超過 60 MB，先篩小一點再放進來。");
      const { bytes } = await readUpload(f), head = new TextDecoder().decode(bytes.slice(0, 20000)).replace(/^\uFEFF/, "").split(/\r?\n/), cols = (head[0] || "").split(/[,\t]/).map((c) => c.trim().replace(/^"|"$/g, ""));
      if (b.col && !cols.includes(b.col)) return no(`「${f.name}」裡沒有 ${b.col} 這一欄，應該是選到別的檔案了。`);
      if (cols.length < 2 || !head[1]?.trim()) return no(`「${f.name}」看起來不是表格，打開確認一下第一列是不是欄位名稱。`);
      el.classList.remove("bad"); have.set(b.name, { bytes, orig: f.name }); ran.clear(); got.clear(); face(); toast(`${b.name} 放好了`);      // 換了資料，前面算過的都要重算
      keepFile(b.name, bytes, f.name).catch(() => toast("這台裝置沒有空間存檔案，重新整理後要再放一次"));
      if (L.uploads.every((y) => have.has(y))) put("run", id + "-f", { v: 1 });
      if (e.state === "off") return; if (fe === e.epoch) await e.put(b.name, bytes.slice()).catch(() => { fe = -1; }); await e.reset(id).catch(() => {}); ran.clear(); got.clear();
    }
    face(); el.append(h("h4", icon("down"), h("span", "放進 ", h("code", b.name))), paintAll(md(b.text), lang), h("div.row", { style: "margin-top:12px" }, btn, inp, st)); slots.set(b.name, el);
    toc.push({ sub: el.id.slice(2), el, name: `放進 ${b.name}`, ok: () => have.has(b.name) }); return el;
  }

  // ── 範例：同一課的範例共用變數，前面沒跑過的會先自動補跑 ──
  let ep = -1; const ran = new Set();
  const fresh = () => { if (ep !== e.epoch) { ran.clear(); ep = e.epoch; for (const r of runs) if (r.shown) r.c.out.classList.add("old"); } };
  async function before(k) {
    fresh();
    if (!ran.has("setup")) { await e.run({ sess: id, src: setupFor(runs[k]?.g || []) || (lang === "py" ? "pass" : "invisible()"), files }); ep = e.epoch; ran.add("setup"); }
    for (let i = 0; i < k; i++) if (!ran.has(i)) {
      const r = runs[i], res = await e.run({ sess: id, src: r.c.ed.get(), files });
      if (res.error) { output(r.c.out, res, { goto: r.c.ed.goto }); r.shown = true; r.el.scrollIntoView({ block: "center" }); throw Object.assign(new Error(), { early: i + 1 }); }
      ran.add(i);
    }
  }
  function runBlock(b) {
    const k = runs.length, key = `${id}-run${k + 1}`, r = { shown: false, g: [...given] };
    const c = cell({ lang, code: code(key) ?? b.code, label: b.title || "範例程式", name: `${id}-${k + 1}`, onChange: (s) => { setCode(key, s === b.code ? null : s); back.classList.toggle("hide", s === b.code); },
      exec: async (src) => {
        if (!await place(r.g)) return null;
        try { await before(k); } catch (x) { if (x.early) { toast(`前面第 ${x.early} 段程式有錯，先修好它`); return null; } throw x; }
        const res = await e.run({ sess: id, src, files }); fresh(); if (!res.error) { ran.add(k); if (!get("run", key)) put("run", key, { v: 1 }); } r.shown = true; return res;
      } });
    const back = h("button.mini" + (code(key) == null ? ".hide" : ""), { type: "button", onclick: () => { c.ed.set(b.code); setCode(key, null); } }, icon("undo", 18), "還原");
    const el = h("section.cell", { id: "x-" + key }, h("header", h("h4", b.title || "範例"), back, h("button.mini", { type: "button", title: "複製程式", "aria-label": "複製程式", onclick: () => copy(c.ed.get()) }, icon("copy", 18))), c.box, c.keys, h("div.bar", c.btn, c.stat), c.out);
    Object.assign(r, { c, el }); late.push(() => pull(c, key, b.code)); runs.push(r); eds.push(c); undo.push(c.destroy); return el;
  }

  // ── 練習 ──
  const got = new Map(), again = new Map();                         // got：這次打開後，過關的執行結果；again：沒有的話再跑一次
  function tryBlock(x) {
    const n = +x.id.split("-")[1], g = [...given], rec = () => get("ex", x.id) || {}; let hint = 0, fails = 0, last = null, solved = false;
    const extra = h("div.outp"), kind = h("span.k"), el = h("section.cell.ex", { id: "x-" + n });
    const face = () => { const ok = rec().ok; el.classList.toggle("ok", !!ok); kind.replaceChildren(ok ? icon("check", 17) : "", ok ? "過關" : `練習 ${n}`); mark(); };
    const test = async (src) => await place(g) ? e.check({ src, check: x.check, setup: setupFor(g), files }) : null;
    again.set(x.id, async () => { let r = got.get(x.id); if (!r) { r = await test(c.ed.get()); if (r?.passed) got.set(x.id, r); } return r; });
    const c = cell({ lang, code: code(x.id) ?? x.start, label: "練習：" + x.title, name: x.id, keep: (img) => L.project ? root.querySelector("#x-w").scrollIntoView() : collect({ img, lang, les: id, code: c.ed.get(), title: x.title }), verb: "執行並檢查", onChange: (s) => { setCode(x.id, s === x.start ? null : s); back.classList.toggle("hide", s === x.start); },
      exec: test,
      draw: (res, out, ed) => {
        output(out, res, { goto: ed.goto, name: x.id, keep: c?.opt.keep }); last = res;
        if (!res.parts?.length && !res.error) out.replaceChildren();
        if (res.error) return;
        if (res.passed) { out.append(h("div.won", h("b", rec().ok ? "過關，寫得很好。" : "過關！"), md(x.why))); return; }
        out.append(h("ul.res", res.checks.map(([ok, msg]) => h("li" + (ok ? ".y" : ".n"), icon(ok ? "check" : "x", 19), h("span", ok ? msg || "這一項正確" : msg)))));
      },
      onResult: (res) => {
        if (!res) return;
        const was = rec();
        if (res.passed) { got.set(x.id, res); if (!was.ok) { put("ex", x.id, { ok: 1, n: (was.n || 0) + 1, h: hint, ...(solved && { s: 1 }) }); tick(); } face(); }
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
    const pts = h("div.hide"), show = () => { const was = get("say", s.id); pts.classList.remove("hide"); put("say", s.id, { ...was, a: box.value }, !!was); };
    pts.append(h("p", { style: "font-weight:700;margin:12px 0 2px" }, "講到幾個重點？"), h("ul.pts", s.pts.map((p, i) => h("li", h("label", h("input", { type: "checkbox", id: `${s.id}-${i}`, checked: !!(rec.p || [])[i], onchange: () => { const p2 = [...pts.querySelectorAll("input")].map((c) => +c.checked); put("say", s.id, { ...get("say", s.id), a: box.value, p: p2 }, true); } }), h("span.md", { style: "font-size:16px;line-height:1.6", html: inline(p) }))))));
    if (rec.p) pts.classList.remove("hide");
    late.push(() => { const a = get("say", s.id)?.a; if (a && !box.value) box.value = a; });
    const el = h("section.say", { id: "x-s" + s.id.split("-s")[1] }, h("h4", icon("say"), "換你說"), md(s.ask), h("div", { style: "margin-top:10px" }, box), h("div.row", { style: "margin-top:10px" }, mic(box), h("button.btn", { type: "button", onclick: show }, "對一下重點"), h("a.link", { href: "#judge" }, "找 AI 評審練習")), pts);
    return el;
  }

  // ── 專題：把圖、程式和三句話收進歷程檔案 ──
  function workBlock() {
    const pic = L.tries.findLast((x) => /plt\.|ggplot\(/.test(x.sol)), txt = L.tries.at(-1), old = () => workOf(id), key = id + "-w", draft = get("note", key) || {};
    const title = h("input", { type: "text", id: "work-title", maxLength: 60, placeholder: "替這份作品取個名字" }); title.value = old()?.title || draft.n || (id === "x03" ? "" : L.title.replace(/^(畢業)?專題[一二三]?：/, ""));
    const store = () => { const w = old(); if (w) editWork(w.id, { say: T.get(), title: title.value.trim() || w.title }); else put("note", key, { a: T.get(), n: title.value }, true); }, T = threeLines(old()?.say || draft.a, () => { clearTimeout(t); t = setTimeout(store, 500); }); let t = 0;
    title.addEventListener("input", store); undo.push(() => { if (t) { clearTimeout(t); store(); } });
    const show = h("div.wpic"), st = h("p.small", { role: "status" }), btn = h("button.btn.pri", { type: "button", onclick: take }), el = h("section.workbox", { id: "x-w" });
    const face = () => { const w = old(); el.classList.toggle("ok", !!w); btn.replaceChildren(icon("folio"), w ? "用最新的結果更新" : "收進歷程檔案"); btn.classList.toggle("pri", !w); st.replaceChildren(w ? h("span", "已經收進", h("a", { href: "#folio" }, "歷程檔案"), "。三句話改了會自動存。") : ""); };
    async function take() {
      const need = [...new Set([pic, txt].filter(Boolean))], bad = need.find((x) => !get("ex", x.id)?.ok);
      if (bad) { toast(`先完成「${bad.title}」，才有成果可以收`); root.querySelector("#x-" + bad.id.split("-")[1])?.scrollIntoView(); return; }
      if (!title.value.trim()) { title.focus(); return toast("先替作品取個名字"); }
      btn.disabled = true; st.textContent = need.every((x) => got.has(x.id)) ? "正在存…" : "正在重新執行你的程式…";
      try {
        const res = []; for (const x of need) { const r = await again.get(x.id)(); if (!r) { btn.disabled = false; face(); return; } if (!r.passed) throw new Error(`「${x.title}」這次沒有過關，回去再執行一次`); res.push(r); }
        const img = pic && res[need.indexOf(pic)].parts.findLast((p) => p.k === "img")?.src || "", out = pic === txt ? "" : res.at(-1).parts.filter((p) => p.k === "text" || p.k === "value").map((p) => p.text.trimEnd()).join("\n");
        await saveWork({ id: old()?.id, les: id, lang, title: title.value.trim(), say: T.get(), main: true, img, out, code: L.tries.map((x) => `# 練習 ${x.id.split("-")[1]}：${x.title}\n${code(x.id) ?? x.start}`).join("\n\n") });
        show.replaceChildren(img ? h("img", { src: img, alt: "收進歷程的圖" }) : "", out ? h("pre.otext", out) : ""); toast("已收進歷程檔案");
      } catch (x) { toast(x.stopped ? "已停止" : x.message || "沒有存成功，再試一次"); }
      btn.disabled = false; face();
    }
    late.push(face); face(); toc.push({ sub: "w", el, name: "收進歷程檔案", ok: () => !!old() });
    el.append(h("h4", icon("folio"), "把成果收進歷程檔案"), h("p", "先寫三句話，再按按鈕。圖和程式會自動帶進去。"), h("label.f", "作品名稱", title), T.el, show, h("div.row", btn, st)); return el;
  }

  const body = h("div.body"), lastTry = L.blocks.findLastIndex((b) => b.t === "try"); let boxed = !L.project;
  L.blocks.forEach((b, i) => {
    if (!boxed && i > lastTry && (b.t === "say" || b.t === "quiz")) { boxed = true; body.append(workBlock()); }
    if (b.t === "md") { const m = paintAll(md(b.text), lang); for (const x of m.querySelectorAll("h2")) toc.push({ sub: "h" + toc.length, el: x, name: x.textContent, head: 1 }); body.append(m); }
    else if (b.t === "run") body.append(runBlock(b));
    else if (b.t === "try") body.append(tryBlock(b.ex));
    else if (b.t === "quiz") body.append(quizBlock(b.q));
    else if (b.t === "say") body.append(sayBlock(b.s));
    else if (b.t === "file") body.append(fileBlock(b));
    else if (b.t === "svg") body.append(h("figure.dia", { html: b.svg }, h("figcaption", b.cap)));
    else body.append(h("aside.box." + b.t, h("h4", b.title || (b.t === "warn" ? "小心" : "補充")), paintAll(md(b.text), lang)));
  });
  if (!boxed) body.append(workBlock());

  // ── 結尾：一句心得，然後完成 ──
  const note = h("textarea", { id: "note", rows: 2, maxLength: 1000, placeholder: "例如：原來一行就能換單位。字典還不熟，明天再看一次。" }), fin = h("div"), end = h("section.fin", { id: "x-e" }, h("label.f", { for: "note" }, "今天學到什麼？寫一句就好"), note, h("p.small", "會收進你的歷程檔案，以後回頭看得到自己怎麼進步的。"), fin);
  note.value = get("note", id)?.a || ""; note.addEventListener("input", () => put("note", id, { a: note.value }, true)); late.push(() => { const a = get("note", id)?.a; if (a && document.activeElement !== note) note.value = a; });
  function drawEnd() {
    const done = isDone(id), left = L.tries.filter((x) => !get("ex", x.id)?.ok), nx = after(id);
    fin.replaceChildren(...(done ? [h("h2", "這一課完成了"), h("p", L.cards.length ? `${L.cards.length} 張複習卡明天會出現。` : "", left.length ? `還有 ${left.length} 題練習沒過，隨時可以回來做。` : ""),
      h("div.row", nx.left ? h("a.btn.pri", { href: nx.href }, `接著做：${nx.text}`, icon("next")) : nx.text ? h("a.btn.pri", { href: "#home" }, "今天的都做完了，看成果") : "", nx.more ? h("a" + (nx.text ? ".link" : ".btn.pri"), { href: nx.more.href }, `${nx.text ? "還想學" : "下一課"}：${nx.more.text}`) : "", nx.left || nx.text || nx.more ? "" : h("a.btn.pri", { href: "#folio" }, "看歷程檔案"), h("button.link", { type: "button", onclick: () => put("done", id, { v: 0 }) }, "改回未完成"))]
      : [h("h2", left.length ? `還有 ${left.length} 題練習` : "練習都過關了"), h("p", left.length ? "建議先做完再往下。真的卡住，可以先完成這一課，之後再回來。" : L.project && !workOf(id) ? "別忘了把成果收進歷程檔案，再完成這一課。" : "按下完成，明天會用卡片幫你複習重點。"),
        h("div.row", h("button.btn.pri", { type: "button", onclick: finish }, icon("check"), "完成這一課"), left[0] ? h("a.link", { href: `#${id}-${left[0].id.split("-")[1]}` }, `去做：${left[0].title}`) : "")]));
  }
  function finish() { put("done", id, { v: 1 }); tick(); toast(`${nameOf(id)}完成`); }

  const aside = h("aside", { "aria-label": "這一課的段落" }); let links = [];
  function mark() { links.forEach((a, i) => { const ok = toc[i].ok?.(); if (a.ok !== !!ok) { a.ok = !!ok; a.el.replaceChildren(ok ? icon("check", 16) : "", toc[i].name); } }); }
  links = toc.map((t) => ({ ok: null, el: h("a", { href: `#${id}-${t.sub}` }) })); aside.append(...links.map((x) => x.el)); mark(); drawEnd();
  const chip = engineChip(lang); undo.push(chip.off);
  // 帶路：每一步在頁面上的位置
  const G = guide(id, (s) => s.k === "r" ? (reads ? runs.slice(0, reads).find((r, i) => !get("run", `${id}-run${i + 1}`)) || runs[0] : null)?.el || root.querySelector(".goals") : s.k === "q" ? toc.find((t) => /^q/.test(t.sub) && !t.ok())?.el : s.k === "s" ? root.querySelector("#x-s1") : s.k === "f" ? L.uploads.map((f) => !have.has(f) && slots.get(f)).find(Boolean) || slots.values().next().value : root.querySelector("#x-" + s.k)); undo.push(G.off);
  root.setAttribute("data-lang", lang);
  root.append(h("div.wrap.lesson", h("article",
    h("div.crumb", tk === "x" ? h("a", { href: "#x" }, LANG.x) : h("a", { href: `#${tk}-${inningOf(id) + 1}` }, `${LANG[tk]} 第 ${inningOf(id) + 1} 局：${inn.name}`), h("span", tk === "x" ? `第 ${numOf(id)} 件，用 ${LANG[lang]}，約 ${L.min / 60} 小時` : `第 ${numOf(id)} 課，約 ${L.min} 分鐘`), chip),
    h("h1", { style: "margin-top:6px" }, phr(L.title), L.project && !L.work ? h("span.tag", "專題") : ""),
    h("div.goals", h("p", "這一課會做出：" + L.make), h("ul", L.goals.map((g) => h("li", { html: inline(g) }))), L.tip ? h("p.tip", L.tip) : ""),
    body, end, G.el), aside));

  // 目前讀到哪一段
  const io = new IntersectionObserver((es) => { for (const x of es) if (x.isIntersecting) { const i = toc.findIndex((t) => t.el === x.target); links.forEach((a, k) => a.el.classList.toggle("on", k === i)); } }, { rootMargin: "-15% 0px -70% 0px" });
  toc.forEach((t) => io.observe(t.el)); undo.push(() => io.disconnect());
  // 一打開就先在背景準備好語言和套件
  const src = [L.setup, ...L.blocks.map((b) => b.t === "run" ? b.code : b.t === "try" ? b.ex.sol : "")].join("\n");
  const t = setTimeout(() => e.prepare({ src, files }).catch(() => {}), 350); undo.push(() => clearTimeout(t));
  const prog = () => { late.forEach((f) => f()); mark(); drawEnd(); G.draw(); }; addEventListener("progress", prog); G.draw();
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
