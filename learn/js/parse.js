// 課文格式解析。瀏覽器和 tools/verify.mjs 用同一份，課文寫錯格式兩邊都會抓到。
//
// 檔頭：第一行「# 編號 標題」，接著「鍵: 值」，goals 底下用「- 」列目標，空一行後是正文。
//       tip 是帶路提示（首頁和課文開頭都會出現）；kind 是 project（專題）或 work（用真實資料的作品）。
// 區塊：@run @setup @try @quiz @card @say @note @warn @cmp @svg @file，一律用單獨一行 @end 收尾。
// @try 裡面再分 @start @check @hint @sol @why。@file 檔名 欄位：請學習者把自己下載的檔案放進來，沒有這個欄位就提醒選錯檔案。

const TRY_PARTS = new Set(["start", "check", "hint", "sol", "why"]);
const BLOCKS = new Set(["run", "setup", "try", "quiz", "card", "say", "note", "warn", "cmp", "svg", "file"]);

export function parseLesson(text, file = "") {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const bad = (i, why) => { throw new Error(`${file}:${i + 1} ${why}`); };
  const head = /^# (\S+) (.+)$/.exec(lines[0] || "");
  if (!head) bad(0, "第一行要是「# 編號 標題」");
  const L = { id: head[1], title: head[2].trim(), goals: [], min: 20, need: [], data: [], make: "", tip: "", lang: "", must: true, project: false, work: false, uploads: [], setup: "", blocks: [], tries: [], quiz: [], cards: [], says: [] };
  let i = 1, inGoals = false;
  for (; i < lines.length && lines[i].trim() !== ""; i++) {
    const g = /^- (.+)$/.exec(lines[i]);
    if (g && inGoals) { L.goals.push(g[1].trim()); continue; }
    const kv = /^([a-z]+):\s*(.*)$/.exec(lines[i]);
    if (!kv) bad(i, "檔頭要是「鍵: 值」");
    inGoals = kv[1] === "goals";
    if (inGoals) continue;
    if (kv[1] === "min") L.min = +kv[2];
    else if (kv[1] === "need" || kv[1] === "data") L[kv[1]] = kv[2].split(/[,\s]+/).filter(Boolean);
    else if (kv[1] === "must") L.must = kv[2] !== "no";
    else if (kv[1] === "make" || kv[1] === "tip" || kv[1] === "lang") L[kv[1]] = kv[2];
    else if (kv[1] === "kind") { L.work = kv[2] === "work"; L.project = L.work || kv[2] === "project"; }
    else bad(i, `不認得的檔頭 ${kv[1]}`);
  }
  let md = [];
  const flush = () => { const t = md.join("\n").trim(); if (t) L.blocks.push({ t: "md", text: t }); md = []; };
  for (; i < lines.length; i++) {
    const m = /^@([a-z]+)\b ?(.*)$/.exec(lines[i]);
    if (!m) { md.push(lines[i]); continue; }
    const kind = m[1], arg = m[2].trim(), at = i;
    if (!BLOCKS.has(kind)) bad(i, `不認得的區塊 @${kind}`);
    flush();
    const body = [];
    for (i++; i < lines.length && lines[i] !== "@end"; i++) {
      if (/^@/.test(lines[i]) && !(kind === "try" && TRY_PARTS.has(lines[i].slice(1).trim()))) bad(i, `@${kind} 還沒有 @end`);
      body.push(lines[i]);
    }
    if (i >= lines.length) bad(at, `@${kind} 沒有 @end`);
    const code = (a) => a.join("\n").replace(/^\n+|\s+$/g, "");
    if (kind === "setup") L.setup = code(body);
    else if (kind === "run") L.blocks.push({ t: "run", code: code(body), title: arg });
    else if (kind === "svg") L.blocks.push({ t: "svg", svg: code(body), cap: arg });
    else if (kind === "file") { const [f, c] = arg.split(/\s+/); if (!/^[\w-]+\.\w+$/.test(f)) bad(at, "@file 要寫檔名"); L.uploads.push(f); L.blocks.push({ t: "file", name: f, col: c, text: code(body) }); }
    else if (kind === "note" || kind === "warn" || kind === "cmp") L.blocks.push({ t: kind, title: arg, text: code(body) });
    else if (kind === "try") {
      const ex = { id: `${L.id}-${L.tries.length + 1}`, title: arg, ask: [], start: [], check: [], hints: [], sol: [], why: [] };
      let into = ex.ask;
      for (const ln of body) {
        const p = /^@([a-z]+)$/.exec(ln);
        if (p) { if (p[1] === "hint") ex.hints.push(into = []); else into = ex[p[1]]; continue; }
        into.push(ln);
      }
      for (const k of ["ask", "start", "check", "sol", "why"]) ex[k] = code(ex[k]);
      ex.hints = ex.hints.map(code);
      if (!ex.title || !ex.ask || !ex.check || !ex.sol) bad(at, "@try 缺題目、檢查或解答");
      L.tries.push(ex); L.blocks.push({ t: "try", ex });
    } else if (kind === "quiz") {
      const q = { id: `${L.id}-q${L.quiz.length + 1}`, ask: [], opts: [], why: [] };
      for (const ln of body) {
        const o = /^([+-]) (.+)$/.exec(ln), w = /^> ?(.*)$/.exec(ln);
        if (o) q.opts.push({ ok: o[1] === "+", text: o[2] });
        else if (w) q.why.push(w[1]);
        else if (!q.opts.length) q.ask.push(ln);
        else if (ln.trim()) bad(at, "@quiz 選項後面只能接「> 解說」");
      }
      q.ask = code(q.ask); q.why = q.why.join("\n").trim();
      if (q.opts.filter((o) => o.ok).length !== 1 || q.opts.length < 2 || !q.why) bad(at, "@quiz 要剛好一個正解，並且有解說");
      L.quiz.push(q); L.blocks.push({ t: "quiz", q });
    } else if (kind === "card") {
      const k = body.indexOf("---");
      if (k < 1) bad(at, "@card 要用 --- 分正反面");
      L.cards.push({ id: `${L.id}-c${L.cards.length + 1}`, q: code(body.slice(0, k)), a: code(body.slice(k + 1)) });
    } else if (kind === "say") {
      const pts = body.filter((x) => /^- /.test(x)).map((x) => x.slice(2).trim());
      const s = { id: `${L.id}-s${L.says.length + 1}`, ask: code(body.filter((x) => !/^- /.test(x))), pts };
      if (!s.ask || pts.length < 2) bad(at, "@say 要有問題和至少兩個重點");
      L.says.push(s); L.blocks.push({ t: "say", s });
    }
  }
  flush();
  return L;
}

// 把一課拆成一步一步，估每一步要幾分鐘，加起來等於課文寫的 min。
// 回傳 [[代號, 標題, 分鐘]…]：r 讀課文、1 2 3… 練習、f 放進自己的資料、q 小測驗、w 收進歷程、s 換你說、e 收尾。
// 測驗和口頭問答如果分散在好幾個地方，算在最後出現的位置；第一題練習之後的課文，時間算進下一步。
export const readRuns = (L) => { const i = L.blocks.findIndex((b) => b.t === "try"); return L.blocks.slice(0, i < 0 ? undefined : i).filter((b) => b.t === "run").length; };
export function stepsOf(L) {
  const out = [], len = (t) => t.replace(/```[\s\S]*?```/g, "").replace(/\(https?:[^)]*\)/g, "").length / 300, B = L.blocks, end = (t) => B.findLastIndex((b) => b.t === t), runs = readRuns(L);
  let wait = 0;                                                    // 還沒算進任何一步的時間，併到下一步
  const add = (k, t, m) => { out.push([k, t, m + wait]); wait = 0; };
  const read = () => { if (!out.length) add("r", (B.findIndex((b) => b.t === "file") + 1 || B.length) <= B.findIndex((b) => b.t === "try") ? `放進資料，執行 ${runs} 段範例` : runs ? `讀課文，執行 ${runs} 段範例` : "讀課文", 0); };
  B.forEach((b, i) => {
    if (b.t === "md" || b.t === "note" || b.t === "warn" || b.t === "cmp") wait += len(b.text);
    else if (b.t === "run") wait += 1.2 + b.code.split("\n").length * .06;
    else if (b.t === "svg") wait += .5;
    else if (b.t === "file") { wait += 5; if (out.length && !out.some((x) => x[0] === "f")) add("f", "準備資料，放進來", 6); }
    else if (b.t === "try") { const n = b.ex.id.split("-")[1]; read(); add(n, `練習 ${n}：${b.ex.title}`, 2.5 + len(b.ex.ask) + b.ex.sol.split("\n").length * .5); if (L.project && i === end("try")) out.push(["w", "把成果收進歷程檔案", 5]); }
    else if (b.t === "quiz") { read(); wait += .8; if (i === end("quiz")) add("q", `小測驗 ${L.quiz.length} 題`, 0); }
    else if (b.t === "say") { read(); wait += 2; if (i === end("say")) add("s", L.says.length > 1 ? `換你說 ${L.says.length} 題` : "換你說", 0); }
  });
  add("e", "寫一句心得，完成這一課", 1);
  const sum = out.reduce((a, x) => a + x[2], 0); let used = 0;
  for (const x of out) { x[2] = Math.max(1, Math.round(x[2] / sum * L.min)); used += x[2]; }
  for (let d = L.min - used; d; d -= Math.sign(d)) { const x = out.reduce((a, b) => b[2] > a[2] ? b : a); x[2] += Math.sign(d); }   // 四捨五入的誤差，由最長的一步吸收
  return out;
}

const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function inline(s) {
  const keep = [];
  // 反引號可以用兩個包起來，裡面才能再放反引號
  s = s.replace(/(`+)(.+?)\1(?!`)/g, (_, t, c) => `\u0000${keep.push(`<code>${esc(t.length > 1 ? c.replace(/^ | $/g, "") : c)}</code>`) - 1}\u0000`);
  s = esc(s)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/\[([^\]]+)\]\((#[a-z0-9-]+)\)/g, '<a href="$2">$1</a>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, n) => keep[+n]);
}

// 課文用的小型 Markdown：標題、段落、清單、表格、程式碼區塊、粗體、行內程式碼、連結。
export function mdToHtml(text) {
  const out = [], ls = text.split("\n");
  for (let i = 0; i < ls.length; i++) {
    const l = ls[i];
    if (!l.trim()) continue;
    let m;
    if ((m = /^(`{3,})(\w*)$/.exec(l))) {
      const b = [];
      for (i++; i < ls.length && ls[i] !== m[1]; i++) b.push(ls[i]);
      out.push(`<pre class="static" data-lang="${esc(m[2])}"><code>${esc(b.join("\n"))}</code></pre>`);
    } else if ((m = /^(#{2,4}) (.+)$/.exec(l))) out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`);
    else if (/^\|/.test(l)) {
      const rows = [];
      for (; i < ls.length && /^\|/.test(ls[i]); i++) rows.push(ls[i].replace(/^\||\|$/g, "").replace(/\\\|/g, "\u0001").split("|").map((c) => c.replace(/\u0001/g, "|").trim()));
      i--;
      const body = rows.filter((r) => !r.every((c) => /^:?-+:?$/.test(c)));
      const [h, ...rest] = body;
      out.push(`<div class="scroll"><table><thead><tr>${h.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${rest.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
    } else if (/^(- |\d+\. )/.test(l)) {
      const ol = /^\d/.test(l), items = [];
      for (; i < ls.length && (/^(- |\d+\. )/.test(ls[i]) || /^ {2,}\S/.test(ls[i])); i++) {
        if (/^ {2,}/.test(ls[i])) items[items.length - 1] += "\n" + ls[i].trim();
        else items.push(ls[i].replace(/^(- |\d+\. )/, ""));
      }
      i--;
      out.push(`<${ol ? "ol" : "ul"}>${items.map((x) => `<li>${inline(x).replace(/\n/g, "<br>")}</li>`).join("")}</${ol ? "ol" : "ul"}>`);
    } else {
      const p = [l];
      while (i + 1 < ls.length && ls[i + 1].trim() && !/^(```|#{2,4} |\||- |\d+\. )/.test(ls[i + 1])) p.push(ls[++i]);
      out.push(`<p>${p.map(inline).join("<br>")}</p>`);
    }
  }
  return out.join("");
}

export { esc, inline };
