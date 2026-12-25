// 學習歷程：歷程檔案。作品、心得和每天的紀錄，自動照日期整理，可以匯出成一份檔案。
import { h, icon, day, niceDay, fullDay, week, span, save, toast } from "../ui.js";
import { get, one, setOne } from "../store.js";
import { totals, nameOf, langOf, LANG, I } from "../course.js";
import { history, journey } from "../journey.js";
import { works, loadWork } from "../works.js";
import { diamond, workCard, collect, jtabs, longName, openWork, ASK } from "../parts.js";

const sums = (H) => { const a = totals("py"), b = totals("r"), x = totals("x"); return { days: H.length, hours: H.reduce((s, d) => s + d.m, 0) / 60, les: a.done + b.done + x.done, ex: a.ex + b.ex + x.ex, works: works().length }; };
const time = (h) => h < 1 ? [String(Math.round(h * 60)), "分鐘"] : [h < 10 ? h.toFixed(1).replace(".0", "") : String(Math.round(h)), "小時"];
const line = (d) => [d.m ? `學了 ${span(d.m)}` : "", d.les.length ? `完成 ${longName(d.les)}` : "", d.ex ? `過關 ${d.ex} 題` : "", d.cards ? `複習 ${d.cards} 張卡` : ""].filter(Boolean).join("，");
export default function folio(root) {
  const who = one("who") || {}, name = h("input", { type: "text", id: "who", maxLength: 40, placeholder: "印在檔案最上面" }), aim = h("textarea", { id: "aim", rows: 2, maxLength: 400, style: "min-height:74px", placeholder: "例如：用自己的測驗資料，決定下一期訓練課表" });
  name.value = who.n || ""; aim.value = who.a || ""; const keep = () => setOne("who", { n: name.value.trim(), a: aim.value.trim() }, true); name.addEventListener("input", keep); aim.addEventListener("input", keep);
  const body = h("div"); let shown = 14;
  root.append(h("div.wrap", h("header.hd", h("div.row", { style: "justify-content:space-between;margin-bottom:14px" }, h("p", { style: "margin:0;font-weight:800;color:var(--ink)" }, "學習歷程"), jtabs("folio")), h("h1", "歷程檔案"), h("p", "做過的作品、寫過的心得和每天的進度，會自動整理在這裡。應徵、比賽、回頭看自己進步多少都用得到。")), body));
  const me = h("section.me", h("label.f", "名字", name), h("label.f", "學習目標", aim));
  function draw() {
    const H = history(), S = sums(H), W = works(), out = h("button.btn", { type: "button", onclick: () => bring(out) }, icon("down"), "匯出歷程檔案");
    const num = (n, u) => h("div", h("b", n), h("span", u));
    body.replaceChildren(h("div.sums", num(String(S.days), "天"), num(...time(S.hours)), num(String(S.les), "課"), num(String(S.ex), "題練習"), num(String(S.works), "件作品")),
      me, h("section.sec", { style: "padding-block:22px" }, h("div.row", { style: "justify-content:space-between;margin-bottom:14px" }, h("h2", "作品"), h("button.btn", { type: "button", onclick: () => collect({ lang: one("track") === "r" ? "r" : "py" }) }, icon("plus"), "新增作品")),
        W.length ? h("div.wgrid", W.map(workCard)) : h("div.empty", h("p", "還沒有作品。做完專題課，結尾會帶你把圖和三句話收進來；實作室畫的圖，旁邊也有「收進歷程」。"))),
      h("section.sec", { style: "padding-block:22px" }, h("div.row", { style: "justify-content:space-between;margin-bottom:6px" }, h("h2", "每天的紀錄"), H.length ? out : ""),
        H.length ? h("ol.log", H.slice(0, shown).map((d) => h("li", { "data-lang": d.les.length ? langOf(d.les.at(-1)) : null }, diamond(d.les.length ? 1 : .5, { size: 34 }), h("div", h("h3", `${niceDay(d.d)} ${week(d.d)}`), h("p", line(d) || "有打開來看"),
          d.les.map((id) => [id, get("note", id)?.a]).filter((x) => x[1]).map(([id, a]) => h("blockquote", a, h("small", h("a", { href: "#" + id }, nameOf(id))))),
          d.works.map((id) => W.find((w) => w.id === id)).filter(Boolean).map((w) => h("p", h("button.link", { type: "button", onclick: () => openWork(w) }, icon("folio", 18), w.title))))))) : h("div.empty", h("p", "完成第一步之後，這裡就會出現今天的紀錄。"), h("a.btn.pri", { href: "#home" }, "去做今天的第一步")),
        H.length > shown ? h("button.btn", { type: "button", style: "width:100%", onclick: () => { shown += 30; draw(); } }, "看更早的") : ""));
  }
  async function bring(b) { b.disabled = true; try { await save(`學習歷程檔案-${day()}.html`, await paper()); } catch (e) { console.error(e); toast("沒有匯出成功，再試一次"); } b.disabled = false; }
  draw(); addEventListener("progress", draw);
  return { title: "歷程檔案", off: () => removeEventListener("progress", draw) };
}

// 匯出：一個打開就能看、能列印成 PDF 的檔案，圖都包在裡面
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export async function paper() {
  const H = history(), S = sums(H), who = one("who") || {}, j = journey(), W = await Promise.all(works().reverse().map(async (w) => [w, await loadWork(w.id)])), ok = j.miles.filter((m) => m.ok);
  const say = (w) => ASK.map(([t], i) => w.say?.[i] ? `<dt>${t}</dt><dd>${esc(w.say[i])}</dd>` : "").join("");
  return `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(who.n ? who.n + "的" : "")}學習歷程檔案</title>
<style>*{box-sizing:border-box}body{margin:0;background:#F7F6F0;color:#152632;font:16px/1.75 "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif}main{max-width:820px;margin:auto;padding:40px 24px 60px}h1{font-size:34px;line-height:1.25;margin:0 0 6px}h2{font-size:23px;margin:44px 0 14px;padding-bottom:8px;border-bottom:3px solid #FE7F2D}h3{font-size:18px;margin:0 0 4px;line-height:1.45}p{margin:0 0 8px}small,.m{color:#526A78;font-size:14px}.n{display:flex;flex-wrap:wrap;gap:8px 34px;margin:20px 0 0}.n b{font-size:32px;line-height:1.1}article{break-inside:avoid;margin:0 0 34px}img{display:block;max-width:100%;max-height:640px;border-radius:8px;border:1px solid #DFDCD0;background:#fff;margin:10px 0}dl{margin:10px 0}dt{font-weight:700}dd{margin:0 0 8px;white-space:pre-wrap}pre{font:12.500px/1.55 ui-monospace,Menlo,Consolas,monospace;background:#fff;border:1px solid #DFDCD0;border-radius:8px;padding:12px;white-space:pre-wrap;overflow-wrap:anywhere}ul{padding-left:1.3em;margin:0}li{margin-bottom:4px}.d{display:grid;grid-template-columns:172px 1fr;gap:4px 18px;padding:12px 0;border-top:1px solid #DFDCD0;break-inside:avoid}.d b{line-height:1.6}q{display:block;quotes:none;margin-top:6px;padding-left:12px;border-left:3px solid #619B8A;white-space:pre-wrap}@media(max-width:560px){.d{grid-template-columns:1fr}}@media print{body{background:#fff;font-size:12pt}main{padding:0}}</style></head><body><main>
<h1>${esc(who.n ? who.n + "的" : "")}學習歷程檔案</h1><p class="m">棒球數據分析：Python 與 R${H.length ? `，${H.length > 1 ? fullDay(H.at(-1).d) + "到 " : ""}${fullDay(H[0].d)}` : ""}</p>${who.a ? `<p>學習目標：${esc(who.a)}</p>` : ""}
<div class="n"><span><b>${S.days}</b> 天</span><span><b>${time(S.hours)[0]}</b> ${time(S.hours)[1]}</span><span><b>${S.les}</b> 課</span><span><b>${S.ex}</b> 題練習</span><span><b>${S.works}</b> 件作品</span></div>
${ok.length ? `<h2>學會的事</h2><ul>${ok.map((m) => `<li>${esc(m.what)} <small>${fullDay(m.date)}，${esc(nameOf(m.id))}</small></li>`).join("")}</ul>` : ""}
${W.length ? `<h2>作品</h2>${W.map(([w, b]) => `<article><h3>${esc(w.title)}</h3><p class="m">${fullDay(new Date(w.c))}${w.les && I.lessons[w.les] ? "，" + esc(nameOf(w.les)) : ""}${w.lang ? "，" + esc(LANG[w.lang]) : ""}</p>${/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(b?.img || "") ? `<img src="${b.img}" alt="${esc(w.title)}">` : ""}<dl>${say(w)}</dl>${b?.out ? `<pre>${esc(b.out)}</pre>` : ""}</article>`).join("")}` : ""}
${H.length ? `<h2>每天的紀錄</h2>${[...H].reverse().map((d) => `<div class="d"><b>${fullDay(d.d)}</b><div>${esc(line(d) || "有打開來看")}${d.les.map((id) => get("note", id)?.a ? `<q>${esc(get("note", id).a)} <small>${esc(nameOf(id))}</small></q>` : "").join("")}</div></div>`).join("")}` : ""}
</main></body></html>`;
}
