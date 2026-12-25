// 學習歷程共用的畫面：記分格、三句話的表單、收進歷程、作品卡和作品內容。
import { h, icon, dialog, toast, niceDay, copy, save } from "./ui.js";
import { LANG, nameOf } from "./course.js";
import { saveWork, loadWork, editWork, dropWork, shrink } from "./works.js";
import { hashOf, mins } from "./journey.js";

// 棒球記分本的一格：從本壘出發，每完成一步就往前跑一段，繞回本壘就是得分，整格塗滿。part 是 0 到 1
const PATH = "M50 93L93 50L50 7L7 50Z", BASE = [[93, 50], [50, 7], [7, 50]];
export function diamond(part, { size = 44, text = "", big = false } = {}) {
  const s = h("span.bp" + (big ? ".big" : ""), { style: `--s:${size}px` });
  s.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><path class="b" d="${PATH}"/><path class="p" d="${PATH}" pathLength="100"/>${big ? BASE.map(([x, y]) => `<path class="k" d="M${x} ${y - 7}l7 7-7 7-7-7z"/>`).join("") + `<path class="k" d="M44 86.500h12v6L50 98.500l-6-6z"/>` : ""}</svg>`;
  if (text) s.append(h("b", { style: `font-size:calc(var(--s)*${({ 1: .42, 2: .38, 3: .33, 4: .28 })[text.length] || .24})` }, text));
  s.set = (v) => { const p = Math.max(0, Math.min(1, v || 0)); s.classList.toggle("full", p >= .999); s.querySelector(".p").style.strokeDasharray = `${(p * 100).toFixed(1)} 200`; s.querySelectorAll(".k").forEach((k, i) => k.classList.toggle("on", i < 3 ? p >= (i + 1) / 4 - .001 : p > 0)); };
  s.set(part); return s;
}

// 一課裡面的每一步：打勾、名稱、分鐘
export const stepList = (st, f, now) => h("ol.steps", st.map((s) => h("li" + (s.ok ? ".ok" : "") + (now && s.id === now.id ? ".now" : ""), h("a", { href: hashOf(s) }, h("i", s.ok ? icon("check", 15) : ""), h("span", s.t), h("small", `${mins([s], f)} 分`)))));
// 學習歷程的兩個分頁
export const jtabs = (on) => h("div.seg", [["plan", "日程"], ["folio", "歷程檔案"]].map(([id, n]) => h("a", { href: "#" + id, "aria-current": id === on ? "page" : null }, n)));

// 三句話：作品旁邊一定要有的說明
export const ASK = [["結論", "一句話說完，裡面要有一個數字"], ["怎麼算的", "資料從哪裡來、有幾筆、怎麼算"], ["要注意什麼", "樣本多少、門檻、還沒考慮的因素"]];
export function threeLines(was = [], onInput) {
  const box = ASK.map(([t, p], i) => { const a = h("textarea", { rows: 2, id: `w-${i}-${Math.random().toString(36).slice(2, 7)}`, placeholder: p }); a.value = was?.[i] || ""; if (onInput) a.addEventListener("input", onInput); return a; });
  return { el: h("div.three", ASK.map(([t], i) => h("label.f", t, box[i]))), get: () => box.map((a) => a.value.trim().slice(0, 1500)), box };
}
const went = () => location.hash === "#folio" ? toast("已收進歷程") : toast("已收進歷程", ["看歷程檔案", () => { location.hash = "#folio"; }]);

// 把一張圖收進歷程（課文的圖、實作室的圖、自己上傳的圖都用這個）
export function collect({ img = "", code = "", out = "", les = "", lang = "", title = "" }) {
  const t = h("input", { type: "text", id: "w-title", maxLength: 60, value: title, placeholder: "例如：鄧愷威對左右打的配球" }), T = threeLines(), pic = h("div.wpic"), up = h("input.hide", { type: "file", id: "w-img", accept: "image/*", onchange: async () => { const f = up.files[0]; up.value = ""; if (f) try { show(await shrink(URL.createObjectURL(f))); } catch (e) { toast(e.message || "這張圖打不開"); } } });
  const show = (src) => { img = src; pic.replaceChildren(src ? h("img", { src, alt: "作品的圖" }) : "", h("button.btn", { type: "button", onclick: () => up.click() }, icon("up"), src ? "換一張圖" : "放一張圖")); };
  const go = h("button.btn.pri", { type: "button", onclick: async () => {
    if (!t.value.trim()) { t.focus(); return toast("先替作品取個名字"); }
    go.disabled = true;
    try { await saveWork({ les, lang, title: t.value.trim(), say: T.get(), img, code, out }); d.close(); went(); }
    catch (e) { go.disabled = false; toast(e.message || "沒有存成功，再試一次"); }
  } }, icon("folio"), "收進歷程");
  show(img); const d = dialog(title || img ? "收進歷程" : "新增作品", pic, up, h("label.f", "作品名稱", t), T.el, h("p.mut.small", "三句話可以之後再補。寫的時候想像教練或評審正在看。"), h("div.row", go));
  if (!title) t.focus();
}

export function workCard(w) {
  const pic = h("span.wt"), a = h("button.wcard", { type: "button", "data-lang": w.lang || null, onclick: () => openWork(w) }, pic, h("span", h("b", w.title), h("small", `${niceDay(new Date(w.c))}${w.les ? "，" + nameOf(w.les) : ""}`)));
  if (!w.i) pic.append(icon("folio", 34));
  else { const io = new IntersectionObserver((es) => { if (!es[0].isIntersecting) return; io.disconnect(); loadWork(w.id).then((b) => pic.replaceChildren(b?.img ? h("img", { src: b.img, alt: "" }) : h("small", "圖還沒同步到這台裝置"))); }, { rootMargin: "300px" }); io.observe(pic); }
  return a;
}
export async function openWork(w) {
  const t = h("input", { type: "text", id: "w-title", maxLength: 60, value: w.title, "aria-label": "作品名稱" }), T = threeLines(w.say), more = h("div", { style: "display:grid;gap:14px" });
  const d = dialog(w.title, more, h("label.f", "作品名稱", t), T.el, h("div.row", h("button.btn.pri", { type: "button", onclick: () => { editWork(w.id, { title: t.value.trim() || w.title, say: T.get() }); d.close(); toast("已更新"); } }, icon("check"), "儲存"), w.les ? h("a.btn", { href: "#" + w.les, onclick: () => d.close() }, "回到那一課") : "", h("span", { style: "flex:1" }),
    h("button.link", { type: "button", onclick: () => { const c = dialog("刪除這件作品", h("p", `「${w.title}」的圖、程式和三句話都會刪除，不能復原。`), h("div.row", h("button.btn", { type: "button", onclick: () => c.close() }, "取消"), h("button.btn", { type: "button", style: "color:var(--bad);border-color:var(--bad)", onclick: async () => { await dropWork(w.id); c.close(); d.close(); toast("已刪除"); } }, "刪除"))); } }, "刪除")));
  const b = await loadWork(w.id); if (!b) { if (w.i) more.append(h("p.mut", "圖和程式還在另一台裝置上，等那台連上網路就會同步過來。")); return; }
  if (b.img) more.append(h("figure.oimg", h("img", { src: b.img, alt: w.title }), h("button.mini", { type: "button", onclick: () => save(`${w.title}.${/^data:image\/(\w+)/.exec(b.img)[1].replace("jpeg", "jpg")}`, blobOf(b.img)) }, icon("down", 18), "下載圖片")));
  if (b.out) more.append(h("pre.otext.keepout", b.out));
  if (b.code) more.append(h("details", h("summary.link", `看程式（${LANG[w.lang] || "Python"}）`), h("div", h("button.mini", { type: "button", onclick: () => copy(b.code) }, icon("copy", 18), "複製"), h("pre.keepout", b.code))));
}
export const blobOf = (src) => { const [m, d] = src.split(","), b = atob(d), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Blob([a], { type: /data:([^;]+)/.exec(m)[1] }); };
// 「P1–3」唸成「Python 第 1–3 課」
export function longName(ids) {
  const g = {}; for (const id of new Set(ids)) (g[id[0]] ||= []).push(+id.slice(1, 3));
  const run = (n) => { n.sort((a, b) => a - b); const o = []; for (const x of n) o.length && o.at(-1)[1] === x - 1 ? o.at(-1)[1] = x : o.push([x, x]); return o.map(([a, b]) => a === b ? a : `${a}–${b}`).join("、"); };
  const say = { p: (n) => `Python 第 ${run(n)} 課`, r: (n) => `R 第 ${run(n)} 課`, x: (n) => n.map((k) => `真實資料作品${"一二三"[k - 1]}`).join("、") };
  return Object.keys(g).map((k) => say[k](g[k])).join("、");
}
