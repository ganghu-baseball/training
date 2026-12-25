// 實作室：自由寫程式。可以用課程資料、上傳自己的檔案，或直接貼上試算表的內容。
import { h, icon, toast, save, copy, $ } from "../ui.js";
import { code, setCode, one, setOne, all, put, tick } from "../store.js";
import { engines } from "../engine.js";
import { cell, engineChip } from "../cell.js";
import { tutor, closeTutor } from "../ai.js";
import { report } from "./lesson.js";
import { DATA } from "../ref.js";
import { TEMPLATES } from "../templates.js";
import { LANG } from "../course.js";

const mine = { py: new Map(), r: new Map() };                      // 這次打開後上傳的檔案；引擎重新啟動時要再放一次
const START = { py: `import pandas as pd\n\np = pd.read_csv("sim_pitches.csv")\np.groupby("pitchType")["velocity"].agg(["count", "mean", "max"]).round(1)\n`, r: `library(readr)\nlibrary(dplyr)\n\np <- read_csv("sim_pitches.csv")\np |> summarise(n = n(), 平均 = mean(velocity, na.rm = TRUE), 最快 = max(velocity, na.rm = TRUE), .by = pitchType)\n` };
export function dialog(title, ...body) {
  const d = h("dialog", { "aria-label": title }, h("header", h("h2", title), h("button.mini", { type: "button", "aria-label": "關閉", onclick: () => d.close() }, icon("x", 22))), h("div", ...body));
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); }); d.addEventListener("close", () => d.remove()); document.body.append(d); d.showModal(); return d;
}
export default function lab(root) {
  let lang = one("lab") || (one("track") === "r" ? "r" : "py"), c, chip, last = null, ep = -1, sess = "lab";
  const page = h("div.wrap"); root.append(page);
  const pads = () => Object.keys(all("code")).filter((k) => k.startsWith(`lab-${lang}-`) && code(k) !== null).map((k) => k.slice(5 + lang.length)).sort();
  let pad = one("pad-" + lang) || "草稿";
  const keyOf = (n) => `lab-${lang}-${n}`;
  function build() {
    c?.destroy(); chip?.off(); const e = engines[lang]; root.setAttribute("data-lang", lang); ep = -1; last = null;
    if (pad !== "草稿" && !pads().includes(pad)) pad = "草稿";
    const out = h("div.outp", { "aria-live": "polite" }, h("p.osize", "結果會出現在這裡。選取其中幾行再執行，就只會跑那幾行。")), vars = h("details.vars.hide"), files = h("div.row.hide");
    c = cell({ lang, code: code(keyOf(pad)) ?? START[lang], label: "實作室程式", out, name: "圖", onChange: (s) => setCode(keyOf(pad), s),
      exec: async (all_, ed) => {
        const { from, to } = ed.view.state.selection.main, part = ed.view.state.sliceDoc(from, to), src = part.trim() ? part : all_, need = DATA.map((d) => d.file).filter((f) => src.includes(f));
        await e.boot(); if (ep !== e.epoch) { ep = e.epoch; for (const [n, b] of mine[lang]) await e.put(n, b.slice()); }
        const res = await e.run({ sess, src, files: need }); tick(); return res;
      },
      onResult: async (res) => { last = res; if (!res) return; await look(); } });
    async function look() {
      try {
        const v = await e.vars(sess), known = new Set([...DATA.map((d) => d.file), ...mine[lang].keys()]), made = (await e.list()).filter((f) => !known.has(f) && /\.\w+$/.test(f) && !/^(Rplots\.pdf|default\.profraw)$/.test(f));
        vars.classList.toggle("hide", !v.length); if (v.length) vars.replaceChildren(h("summary.link", `目前有 ${v.length} 個變數`), h("div.scroll", h("table", h("tbody", v.map(([n, t, d]) => h("tr", h("td", n), h("td", t), h("td", d)))))));
        files.classList.toggle("hide", !made.length); files.replaceChildren(h("span.small", "程式存出的檔案："), ...made.map((f) => h("button.mini", { type: "button", onclick: async () => save(f, new Blob([await e.take(f)])) }, icon("down", 18), f)));
      } catch { /* 引擎剛好被停止 */ }
    }
    const sel = h("select", { id: "pad", "aria-label": "選擇檔案", style: "width:auto;max-width:200px", onchange: () => { pad = sel.value; setOne("pad-" + lang, pad, true); build(); } }, [...new Set(["草稿", ...pads()])].map((n) => h("option", { value: n, selected: n === pad }, n)));
    chip = engineChip(lang);
    const up = h("input.hide", { type: "file", id: "up", accept: ".csv,.tsv,.txt,.json", multiple: true, onchange: () => add([...up.files]) });
    page.replaceChildren(
      h("header.hd", h("div.row", { style: "justify-content:space-between" }, h("h1", "實作室"), h("div.seg", ["py", "r"].map((x) => h("button", { type: "button", "aria-pressed": String(x === lang), onclick: () => { if (x !== lang) { lang = x; setOne("lab", x, true); pad = one("pad-" + x) || "草稿"; build(); } } }, LANG[x]))))),
      h("div.row", { style: "margin:12px 0 14px" }, h("button.btn", { type: "button", onclick: openTpl }, icon("book"), "範本"), h("button.btn", { type: "button", onclick: openData }, icon("cards"), "課程資料"), h("button.btn", { type: "button", onclick: () => up.click() }, icon("up"), "上傳檔案"), h("button.btn", { type: "button", onclick: paste }, icon("copy"), "貼上表格"), up, h("span", { style: "flex:1" }), chip),
      h("div.lab", h("div", { style: "display:grid;gap:12px" },
        h("section.cell", h("header", sel, h("span", { style: "flex:1" }), h("button.mini", { type: "button", onclick: saveAs }, "另存"), h("button.mini", { type: "button", onclick: () => save(`${pad}.${lang === "py" ? "py" : "R"}`, c.ed.get()) }, icon("down", 18), "下載"), pad !== "草稿" ? h("button.mini", { type: "button", onclick: del }, "刪除") : ""), c.box, c.keys,
          h("div.bar", c.btn, h("button.btn", { type: "button", onclick: () => tutor({ lang, title: `實作室（${LANG[lang]}）`, chips: ["解釋這個錯誤訊息", "這段程式在做什麼", "怎麼寫會更簡潔", "下一步可以分析什麼"], facts: () => `學生在自由練習區寫 ${LANG[lang]}。可用資料：${DATA.map((d) => d.file + "（" + d.name + "）").join("、")}${mine[lang].size ? "；自己上傳的：" + [...mine[lang].keys()].join("、") : ""}\n\n學生的程式：\n${c.ed.get()}\n\n執行結果：\n${report(last)}` }) }, icon("chat"), "問助教"), h("button.btn", { type: "button", onclick: async () => { await e.reset(sess).catch(() => {}); vars.classList.add("hide"); toast("變數都清空了"); } }, "清空變數"), c.stat)), vars, files), out));
    c.ed.view.requestMeasure(); e.prepare({ src: c.ed.get() }).catch(() => {});
  }
  const put2 = (s) => { const was = c.ed.get(), had = was.trim() && was !== START[lang]; c.ed.set(s); c.ed.focus(); if (had) toast("程式已換成範本", ["復原", () => c.ed.set(was)]); };
  const insert = (s) => { const v = c.ed.view, at = v.state.selection.main.head, l = v.state.doc.lineAt(at), pos = l.to; v.dispatch({ changes: { from: pos, insert: (l.length ? "\n" : "") + s }, selection: { anchor: pos + (l.length ? 1 : 0) + s.length } }); v.focus(); };
  const readCode = (n) => { const v = n.replace(/\.\w+$/, "").replace(/^(sim|mlb)_/, "").replace(/[^A-Za-z0-9_]/g, "_").replace(/^(\d)/, "d$1") || "df", tsv = /\.(tsv|txt)$/i.test(n), json = /\.json$/i.test(n);
    return lang === "py" ? (json ? `import json\nwith open("${n}", encoding="utf-8") as f:\n    ${v} = json.load(f)` : `import pandas as pd\n${v} = pd.read_csv("${n}"${tsv ? ', sep="\\t"' : ""})\n${v}.head()`) : json ? `${v} <- jsonlite::fromJSON("${n}")` : `library(readr)\n${v} <- ${tsv ? "read_tsv" : "read_csv"}("${n}")\nhead(${v})`; };
  function openTpl() { const d = dialog("範本", h("p.mut", "每個範本都能直接執行。先跑一次看結果，再換成你的檔名和欄位。"), h("div.pick", TEMPLATES.map((t) => h("button", { type: "button", onclick: () => { d.close(); put2(t[lang] + "\n"); } }, h("b", t.name), h("span", t.what))))); }
  function openData() { const d = dialog("課程資料", h("p.mut", "點一下，會在游標那一行的下面加入讀檔程式。欄位說明在", h("a", { href: "#data", onclick: () => d.close() }, "工具書"), "。"), h("div.pick", DATA.map((x) => h("button", { type: "button", onclick: () => { d.close(); insert(readCode(x.file)); } }, h("b", x.name), h("span", `${x.file}，${x.rows.toLocaleString()} ${x.file.endsWith("json") ? "場" : "列"}，${x.real ? "真實資料" : "模擬資料"}`))))); }
  async function add(list) {
    for (const f of list) {
      if (f.size > 40e6) { toast(`${f.name} 超過 40 MB，先在別的地方篩小一點`); continue; }
      const name = f.name.replace(/[\\/:*?"<>|]/g, "_"); let b = new Uint8Array(await f.arrayBuffer());
      try { new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { try { b = new TextEncoder().encode(new TextDecoder("big5").decode(b)); toast(`${name} 是 Big5 編碼，已經轉成 UTF-8`); } catch { /* 照原樣放進去 */ } }   // Excel 存的中文 CSV 常是 Big5
      mine[lang].set(name, b); const e = engines[lang]; if (e.state !== "off" && ep === e.epoch) await e.put(name, b.slice()).catch(() => {}); insert(readCode(name)); toast(`${name} 可以用了`);
    }
  }
  function paste() {
    const t = h("textarea", { id: "paste", rows: 9, placeholder: "姓名\t前測\t後測\n學員01\t98.2\t101.5", "aria-label": "貼上表格", style: "font-family:var(--mono);font-size:15px" });
    const d = dialog("貼上表格", h("p.mut", "在 Excel 或 Google 試算表選取範圍（含標題列），複製後貼在下面。資料只留在這個畫面；按「問助教」時，只會送出程式和執行結果。"), t, h("div", h("button.btn.pri", { type: "button", onclick: () => { if (!t.value.trim()) return t.focus(); d.close(); add([new File([t.value.replace(/\r/g, "").trim() + "\n"], "paste.tsv")]); } }, "變成資料表")));
    t.focus();
  }
  function saveAs() {
    const i = h("input", { type: "text", id: "padname", maxLength: 24, value: pad === "草稿" ? "" : pad + " 2", placeholder: "例如：虎隊投手分析", "aria-label": "檔案名稱" });
    const go = () => { const n = i.value.trim().replace(/[\\/:*?"<>|]/g, "_"); if (!n) return i.focus(); const s = c.ed.get(); pad = n; setCode(keyOf(n), s); setOne("pad-" + lang, n, true); d.close(); build(); toast(`已存成「${n}」`); };
    const d = dialog("另存成新檔案", i, h("div", h("button.btn.pri", { type: "button", onclick: go }, "儲存"))); i.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) go(); }); i.focus();
  }
  function del() { const n = pad, s = c.ed.get(), k = keyOf(n), l = lang; setCode(k, null); pad = "草稿"; setOne("pad-" + lang, pad, true); build(); toast(`已刪除「${n}」`, ["復原", () => { put("code", k, { s }); if (l === lang) { pad = n; build(); } }]); }
  build();
  const prog = () => { if (!c.ed.view.hasFocus && !c.busy() && c.ed.get().slice(0, 20000) !== (code(keyOf(pad)) ?? START[lang])) build(); }; addEventListener("progress", prog);      // 別台裝置改過
  return { title: "實作室", on: () => c.ed.view.requestMeasure(), off: () => { removeEventListener("progress", prog); closeTutor(); c.destroy(); chip.off(); } };
}
