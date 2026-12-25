// 小工具：建立畫面元素、圖示、提示訊息、程式輸出的呈現。
import { mdToHtml } from "./parse.js";

export const $ = (s, r = document) => r.querySelector(s);
// h("button.pri", { onclick }, "文字", 子元素…)。文字一律用 textContent 放進去，不會被當成 HTML。
export function h(sel, props, ...kids) {
  const [tag, ...cls] = sel.split("."), e = document.createElement(tag || "div");
  if (cls.length) e.className = cls.join(" ");
  if (props && (props instanceof Node || typeof props !== "object" || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "html") e.innerHTML = v;                       // 只給課文和自己產生的內容用
    else if (k === "class") e.className += " " + v;
    else if (k.startsWith("on") || k in e && typeof v !== "string") e[k] = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kids.flat(9).filter((x) => x != null && x !== false));
  return e;
}
const P = {
  play: "M7 4.5v15l12-7.5z", stop: "M6 6h12v12H6z", check: "M4.5 12.5l5 5 10-11", x: "M6 6l12 12M18 6L6 18", undo: "M4 9h10a5.5 5.5 0 010 11H8M4 9l4.5-4.5M4 9l4.5 4.5",
  bulb: "M9 18h6M10 21h4M12 3a6.2 6.2 0 00-3.7 11.2c.7.6 1 1.2 1 1.8h5.4c0-.6.3-1.2 1-1.8A6.2 6.2 0 0012 3z", chat: "M4 5h16v11H11l-4.5 4v-4H4z", copy: "M9 9h11v11H9zM15 9V4H4v11h5", down: "M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 20h14", up: "M12 20V9m0 0L7.5 13.5M12 9l4.5 4.5M5 4h14",
  home: "M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z", book: "M5 4h6a2 2 0 012 2v14a2 2 0 00-2-2H5zM19 4h-4a2 2 0 00-2 2v14a2 2 0 012-2h4z", cards: "M8 7h12v13H8zM8 16H4V4h12v3", flask: "M9 3h6M10 3v6l-5.5 9.5A1.7 1.7 0 006 21h12a1.7 1.7 0 001.5-2.5L14 9V3M7.5 15h9", tool: "M5 4h14v16H5zM9 4v16M12 8.5h4M12 12h4",
  next: "M5 12h14m0 0l-5.5-5.5M19 12l-5.5 5.5", back: "M19 12H5m0 0l5.5-5.5M5 12l5.5 5.5", eye: "M2.5 12S6 5.5 12 5.5 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 9.300a2.700 2.700 0 100 5.400 2.700 2.700 0 000-5.400z", say: "M5 5h14v10h-6l-4 4v-4H5zM9 10h6", mic: "M12 3a3 3 0 013 3v5a3 3 0 01-6 0V6a3 3 0 013-3zM6 11a6 6 0 0012 0M12 17v4M9 21h6", share: "M12 15V4m0 0L8 8M12 4l4 4M5 12v8h14v-8", search: "M10.5 4a6.500 6.500 0 100 13 6.500 6.500 0 000-13zM15.500 15.500L20 20", more: "M5 12h.01M12 12h.01M19 12h.01",
  path: "M12 3.500L20.500 12 12 20.500 3.500 12zM12 8.200L15.800 12 12 15.800 8.200 12z", flag: "M6 21V4m0 .5h11.500L15 8.500l2.500 4H6", folio: "M4 6h6l2 2.500h8V19H4zM8 13h8", plus: "M12 5v14M5 12h14", trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5", fold: "M6 9.500l6 6 6-6", rest: "M5 9h11v5a5 5 0 01-5 5H10a5 5 0 01-5-5zM16 10h1.500a2.500 2.500 0 010 5H16M9 3v3M12.500 3v3",
};
export function icon(name, size = 20) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS(s.namespaceURI, "path");
  for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", width: size, height: size, "aria-hidden": "true", class: "ic ic-" + name })) s.setAttribute(k, v);
  p.setAttribute("d", P[name]); s.append(p); return s;
}
// 標題照標點分段，換行時不會斷在詞中間
export const phr = (t) => t.split(/(?<=[：、，？])/).map((x) => h("span.nb", x));
export const md = (text, cls = "") => h("div.md" + (cls && "." + cls), { html: mdToHtml(text) });

let toastEl, toastT;
export function toast(msg, act) {
  toastEl ||= document.body.appendChild(h("div.toast", { role: "status" }));
  toastEl.replaceChildren(h("span", msg), act ? h("button.link", { type: "button", onclick: () => { toastEl.classList.remove("on"); act[1](); } }, act[0]) : "");
  toastEl.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("on"), act ? 7000 : 3200);
}
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast("已複製"); }
  catch { toast("這裡不能自動複製，請選取文字後手動複製"); }
}

export function dialog(title, ...body) {
  const d = h("dialog", { "aria-label": title }, h("header", h("h2", title), h("button.mini", { type: "button", "aria-label": "關閉", onclick: () => d.close() }, icon("x", 22))), h("div", ...body));
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); }); d.addEventListener("close", () => d.remove()); document.body.append(d); d.showModal(); return d;
}

// ── 日期一律用當地時間 ──
export const day = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const parseDay = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const week = (d) => "星期" + "日一二三四五六"[d.getDay()];
export const span = (m) => m < 60 ? `${Math.max(1, Math.round(m))} 分鐘` : m % 60 ? `${Math.floor(m / 60)} 小時 ${m % 60} 分鐘` : `${m / 60} 小時`;
export const fullDay = (d) => `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
export const niceDay = (d) => Math.abs(d - Date.now()) < 300 * 864e5 ? `${d.getMonth() + 1} 月 ${d.getDate()} 日` : fullDay(d);      // 差十個月以內，不寫年份也不會弄錯

// ── Claude 提供的功能。沒有（例如放在一般網站上）就回傳 null ──
const got = {};
export const use = (name) => got[name] ||= Promise.resolve(window.claude?.use ? window.claude.use(name) : null).catch(() => null);
export const inClaude = !!window.claude?.use;

// 存檔。在 Claude 裡面只能存特定副檔名，所以程式碼會改成 .txt
export async function save(name, data) {
  name = name.replace(/[\\/:*?"<>|\n]/g, "_");
  const d = await use("downloads");
  if (d) {
    try { await d.save({ filename: name.replace(/\.(py|R|qmd|tsv)$/, ".txt"), data }); }
    catch (e) { if (e?.code !== "declined") toast({ rejected_extension: "這種檔案不能從這裡下載", rate_limited: "按太快了，等一下再試一次" }[e?.code] || (/unavailable|not_granted|disabled|removed/.test(e?.code) ? "這個 App 不能存檔案，改用瀏覽器打開就可以" : "這次沒有存成功，等一下再試一次")); }
    return;
  }
  if (window.top !== window) return toast("這個畫面不能下載檔案，請在瀏覽器打開");
  const a = h("a", { download: name, href: URL.createObjectURL(data instanceof Blob ? data : new Blob([data])) });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// 用說的：只有在 Claude 裡才有。說出來的字接在原本內容後面。
export function mic(box) {
  let d, off = null, base = "", lang = /^zh/i.test(navigator.language) ? undefined : { language: "zh-TW" };
  const label = h("span", "用說的"), b = h("button.btn.hide", { type: "button", onclick: click }, icon("mic"), label);
  use("dictation").then((x) => { d = x; b.classList.toggle("hide", !d); });
  const put = (t) => { box.value = t; box.dispatchEvent(new Event("input", { bubbles: true })); };
  b.stop = () => off ? d.stop().catch(() => {}) : Promise.resolve();
  function click() {
    if (off) return void b.stop();
    base = box.value; box.readOnly = true;
    const un = [d.onPartial(({ text }) => put(base + text)), d.onFinal(({ text }) => { base += base ? text : text.trimStart(); put(base); }),
      d.onState(({ state }) => { label.textContent = { starting: "準備中", listening: "說完了", finishing: "整理中" }[state] || "用說的"; b.classList.toggle("live", state === "listening"); if (state === "idle") off?.(); })];
    off = () => { off = null; un.forEach((f) => f()); box.readOnly = false; label.textContent = "用說的"; b.classList.remove("live"); removeEventListener("hashchange", b.stop); };
    addEventListener("hashchange", b.stop);
    d.start(lang).catch((e) => {
      off?.();
      if (e?.code === "unavailable" && lang) { lang = undefined; toast("再按一次，會改用瀏覽器設定的語言"); }
      else if (/^(not_granted|unavailable)$/.test(e?.code)) { b.classList.add("hide"); toast(e.code === "not_granted" ? "沒有麥克風權限，先用打字的" : "這裡不能用語音輸入，先用打字的"); }
      else if (/^(rate_limited|upstream_error)$/.test(e?.code)) toast("沒有收到聲音，等一下再試一次");
    });
  }
  return b;
}

// ── 程式輸出 ──
// keep(圖) 有給的話，圖旁邊會多一個「收進歷程」
export function output(box, res, { goto, name = "圖", keep } = {}) {
  const kids = []; let n = 0;
  for (const p of res.parts || []) {
    if (p.k === "text") kids.push(h("pre.otext", p.text.replace(/\n$/, "")));
    else if (p.k === "value") kids.push(h("pre.otext.val", p.text));
    else if (p.k === "note") kids.push(h("pre.onote", p.text));
    else if (p.k === "table") kids.push(h("div.scroll.otable", { html: p.html, tabIndex: 0 }), p.note ? h("p.osize", p.note) : "");
    else if (p.k === "img") {
      const file = `${name}${n++ ? n : ""}.png`;
      kids.push(h("figure.oimg", h("img", { src: p.src, alt: "程式畫出來的圖" }), h("button.mini", { type: "button", title: "下載圖片", "aria-label": "下載圖片", onclick: async () => save(file, await (await fetchData(p.src))) }, icon("down", 18), "PNG"), keep ? h("button.mini", { type: "button", onclick: () => keep(p.src) }, icon("folio", 18), "收進歷程") : ""));
    }
  }
  if (res.error) kids.push(errorBox(res.error, goto));
  if (!kids.length) kids.push(h("p.osize", "執行完成，沒有東西要顯示。想看結果，就在最後一行寫上變數名稱。"));
  box.replaceChildren(...kids);
}
// data: 網址不能用 fetch 讀，自己轉
async function fetchData(src) { const b = atob(src.split(",")[1]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Blob([a], { type: "image/png" }); }
export function errorBox(e, goto) {
  return h("div.oerr", h("p.zh", e.zh), e.line && goto ? h("button.link", { type: "button", onclick: () => goto(e.line) }, `跳到第 ${e.line} 行`) : "", h("pre", (e.line ? `第 ${e.line} 行：${e.code}\n` : "") + e.text));
}
