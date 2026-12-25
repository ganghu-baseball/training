// 可以執行的程式區塊：編輯器、執行／停止、輸出、手機用的符號列。
import { h, icon, output, errorBox, toast } from "./ui.js";
import { editor } from "../vendor/editor.js";
import { engines } from "./engine.js";

const KEYS = { py: ["⇥", "(", "[", "{", '"', "'", "=", ":", ",", ".", "_", "#", "+", "-", "*", "/", "<", ">", "%", "&", "|", "!"], r: ["⇥", "(", "[", "{", '"', "<-", "|>", "=", ",", "$", "~", "%in%", "#", "+", "-", "*", "/", "<", ">", "&", "|", "!", "_"] };
export const mb = (n) => (n / 1048576).toFixed(1) + " MB";
export function engineNote(e) {
  if (e.state === "load") return `正在準備 ${e.name}…${e.got ? ` 已讀取 ${mb(e.got)}` : ""}`;
  if (e.state === "run") return e.got > (e.seen || 0) + 2e5 ? `正在載入套件… 已讀取 ${mb(e.got)}` : "執行中…";
  if (e.state === "fail") return `${e.name} 沒有啟動。檢查網路後再試一次`;
  return "";
}
// 引擎狀態小燈號
export function engineChip(lang) {
  const e = engines[lang], el = h("span.eng", { role: "status" });
  const draw = () => { el.className = "eng " + e.state; el.textContent = e.state === "load" ? `準備 ${e.name} ${e.got ? mb(e.got) : ""}` : e.state === "fail" ? `${e.name} 沒有啟動` : e.state === "off" ? `${e.name} 未啟動` : `${e.name} 就緒`; };
  e.addEventListener("state", draw); draw(); el.off = () => e.removeEventListener("state", draw);
  return el;
}

// opt: {lang, code, label, name(圖檔名), keep(把圖收進歷程), onChange, exec(src) → 執行結果, verb, onResult(res)}
export function cell(opt) {
  const e = engines[opt.lang], box = h("div.ed"), out = opt.out || h("div.outp", { "aria-live": "polite" }), stat = h("span.stat"), keys = h("div.keys");
  let running = false, tick = 0, blur = 0;
  const btn = h("button.btn.pri", { type: "button", onclick: () => running ? stop() : go() });
  const face = () => { btn.replaceChildren(running ? icon("stop", 18) : icon(opt.verbIcon || "play", 18), running ? "停止" : opt.verb || "執行"); btn.classList.toggle("pri", !running); };
  const ed = editor({ parent: box, doc: opt.code, lang: opt.lang, label: opt.label || "程式碼", hint: opt.hint, onRun: () => { if (!running) go(); }, onChange: opt.onChange, onFocus: (on) => { clearTimeout(blur); if (on) keys.classList.add("on"); else blur = setTimeout(() => keys.classList.remove("on"), 200); } });
  keys.append(...KEYS[opt.lang].map((k) => h("button", { type: "button", "aria-label": k === "⇥" ? "縮排" : k, onpointerdown: (ev) => ev.preventDefault(), onclick: () => ed.type(k === "⇥" ? (opt.lang === "py" ? "    " : "  ") : k === "<-" || k === "|>" || k === "%in%" ? ` ${k} ` : k) }, k)));
  const show = () => { if (running) stat.textContent = engineNote(e) + (tick > 3 && e.state === "run" ? ` ${tick} 秒` : ""); };
  function stop() { e.stop(); toast(`已停止，${e.name} 重新啟動中`); }
  async function go() {
    if (running) return null;
    running = true; tick = 0; e.seen = e.got; face(); show(); out.classList.add("old");
    const t = setInterval(() => { tick++; show(); }, 1000); e.addEventListener("state", show);
    let res = null;
    try { res = await opt.exec(ed.get(), ed); if (res) { opt.draw ? opt.draw(res, out, ed) : output(out, res, { goto: ed.goto, name: opt.name, keep: opt.keep }); } }
    catch (err) {
      out.replaceChildren(err.stopped ? h("p.osize", `已停止。${e.name} 會重新啟動，前面算好的變數要再執行一次。`)
        : errorBox({ zh: e.state === "fail" ? `${e.name} 沒有啟動，多半是網路中斷。檢查連線後再按一次執行。` : "執行環境出了問題，請再按一次執行。", text: String(err.message || err) }));
    }
    clearInterval(t); e.removeEventListener("state", show); running = false; stat.textContent = ""; face(); out.classList.remove("old");
    opt.onResult?.(res); return res;
  }
  face();
  return { opt, box, keys, btn, stat, out, ed, go, busy: () => running, destroy: () => ed.destroy() };
}
