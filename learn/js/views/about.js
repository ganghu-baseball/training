// 關於：進度存在哪裡、備份、資料來源與授權。
import { h, icon, use, save, toast, day, dialog } from "../ui.js";
import { sync, dump, restore, wipe, onChange } from "../store.js";
import { bodies, putBodies, wipeWorks } from "../works.js";
export default function about(root) {
  const where = h("p"), app = h("div"), draw = () => { where.textContent = { local: "目前只存在這個瀏覽器。清除瀏覽資料會一起消失，記得備份。", wait: "正在連接你的雲端進度…", ok: "已同步到你的 Claude 帳號，只有你看得到。換手機或電腦打開，進度會接上；分享給別人，每個人的進度也是分開的。", off: "現在連不上雲端，進度先存在這個瀏覽器。重新打開頁面會再試一次。" }[sync.state]; };
  draw(); const off = onChange(draw);
  const file = h("input.hide", { type: "file", id: "backup", accept: ".json", onchange: async () => { try { await putBodies(restore(await file.files[0].text())); toast("進度和作品已合併進來"); } catch { toast("這不是學習進度的備份檔"); } file.value = ""; } });
  use("desktop").then(async (d) => {
    const s = await d?.install?.state().catch(() => ""); if (s !== "available") return;
    app.append(h("h2", "裝成桌面 App"), h("p", { style: "margin:8px 0 14px" }, "有自己的視窗和圖示，打開更快。"), h("button.btn", { type: "button", onclick: () => d.install.request().then((r) => { if (r === "installed") toast("正在安裝"); }).catch(() => {}) }, icon("down"), "安裝到這台電腦"));
  });
  const sec = (t, ...k) => h("section.sec", { style: "padding-block:18px" }, h("h2", { style: "margin-bottom:10px" }, t), ...k), li = (...k) => h("li", ...k), a = (u, t) => h("a", { href: u, target: "_blank", rel: "noopener" }, t);
  root.append(h("div.wrap", { style: "max-width:820px" }, h("header.hd", h("h1", "關於與備份")),
    sec("你的進度", where, h("div.row", { style: "margin-top:14px" }, h("button.btn", { type: "button", onclick: async () => save(`棒球數據教室進度-${day()}.json`, dump(await bodies())) }, icon("down"), "下載備份"), h("button.btn", { type: "button", onclick: () => file.click() }, icon("up"), "從備份還原"), file,
      h("claude-share", { hidden: true }, h("button.btn", { type: "button" }, icon("share"), "分享給別人")),
      h("button.link", { type: "button", onclick: () => { const d = dialog("清除所有進度", h("p", "完成的課、過關的練習、寫過的程式、歷程檔案裡的作品和心得都會刪除，同步的裝置也會一起清掉。建議先下載備份。"), h("div.row", h("button.btn", { type: "button", onclick: () => d.close() }, "取消"), h("button.btn", { type: "button", style: "color:var(--bad);border-color:var(--bad)", onclick: async () => { d.close(); await wipeWorks(); wipe(); toast("已經清除，從頭開始"); } }, "清除全部"))); } }, "清除進度"))),
    app,
    sec("程式在哪裡執行", h("p", "Python 和 R 都在你的瀏覽器裡執行，不經過伺服器。第一次打開會下載執行環境，之後從快取讀取。手機記憶體有限，一次只開一種語言。")),
    sec("哪些資料會離開這台裝置", h("ul.md", { style: "font-size:16px" },
      li("你在實作室上傳或貼上的資料檔：不會。只放在這個畫面，重新整理就消失。"),
      li("真實資料作品裡放進來的檔案：不會。存在這台裝置的瀏覽器，下次打開還在。"),
      li("學習紀錄、寫過的程式、心得、口頭練習的回答，還有收進歷程檔案的作品（圖、程式、三句話）：在 Claude 裡打開時，會存進你自己的雲端進度。在一般網站打開時，只存在這個瀏覽器。作品最多存 60 件。"),
      li("按「問助教」或「請 AI 評審講評」時：題目、你的程式或回答，還有畫面上的執行結果，會送給 Claude。用含有姓名等個資的檔案時，先看一下執行結果再按。"))),
    sec("資料來源", h("ul.md", { style: "font-size:16px" },
      li("大聯盟年度成績：", a("https://sabr.org/lahman-database/", "Lahman Baseball Database"), "（1871–2025，Sean Lahman，CC BY-SA 3.0），經 R 套件 Lahman 14.0-0 整理成課程用的欄位。整理後的檔案採用同樣的授權。"),
      li("逐球、逐打席、盜壘和學員測驗：為課程產生的模擬資料，球隊和人物都是虛構。欄位格式參考", a("https://github.com/rebas-tw/rebas.tw-open-data", "野球革命公開資料"), "（ODC-By）。"),
      li("真實資料作品：由你自己從 Baseball Savant 下載，這裡沒有收錄。"),
      li("工具書的大聯盟平均值：由 ", a("https://baseballsavant.mlb.com/", "Baseball Savant"), " 2025 年排行榜計算。"))),
    sec("使用的開放原始碼", h("ul.md", { style: "font-size:16px" },
      li(a("https://pyodide.org/", "Pyodide"), " 314.0.8（MPL-2.0）與 numpy、pandas、matplotlib、scipy、statsmodels、scikit-learn"), li(a("https://docs.r-wasm.org/webr/latest/", "webR"), " 0.6.1 與 R 4.6（執行檔為 GPL-3，", a("https://cdn.jsdelivr.net/npm/webr@0.6.1/LICENSE.md", "授權全文"), "）、tidyverse、ggplot2、lme4、RSQLite"), li("R 與 R 套件的原始碼：", a("https://cran.r-project.org/", "CRAN"), "、", a("https://github.com/r-wasm/webr", "r-wasm/webr"), "。執行檔沒有改過，只拿掉說明文件、換成網頁讀得到的包裝。"), li(a("https://codemirror.net/", "CodeMirror"), " 6（MIT）"), li("Noto Sans TC、Barlow Condensed（SIL OFL）")))));
  return { title: "關於與備份", off };
}
