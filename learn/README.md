# 棒球數據教室

從零開始學 Python 和 R，目標是能做棒球數據分析的工作。程式直接在瀏覽器裡執行，練習自動批改。

- Python：38 課、80 題練習，從 `print` 到盜壘模型與對戰情蒐報告
- R：31 課、69 題練習，從 `<-` 到 ggplot2、混合模型與捕手評估報告
- 真實資料作品：3 件、22 題，學習者自己從 Baseball Savant 下載大聯盟官方資料，做成可以放進作品集的分析
- 學習歷程：照每天能學的時間，把課程排成一天一天、一步一步；做過的作品、心得和每天的紀錄會整理成歷程檔案，可以匯出
- 另外有：間隔複習、自由寫程式的實作室、數據工具書（Python 與 R 對照）、口頭答辯練習

這個資料夾是一般的靜態網站，沒有伺服器程式。放在 GitHub Pages 上就能用，網址是網站根目錄加上 `/learn/`。在 claude.ai 上的版本多了 AI 助教、跨裝置同步和語音輸入。

## 資料夾

| 位置 | 內容 |
|---|---|
| `content/` | 課文。一課一個 `.md` 檔，格式見 `js/parse.js` 開頭；`py/`、`r/` 是課程，`x/` 是真實資料作品。改完要執行 `node tools/build_index.mjs` |
| `data/` | 課程資料。`mlb_`、`tw_` 開頭是真實成績，`sim_` 開頭是模擬資料 |
| `js/` | 網頁程式。`engine.js` 負責執行 Python 和 R，`helpers.py`、`helpers.R` 負責批改，`journey.js` 推算每天的步驟，`works.js` 存作品 |
| `vendor/` | 打包好的 CodeMirror 編輯器 |
| `tools/` | 製作、檢查和發佈用的工具，網頁不會用到 |

## 修改與檢查

```bash
cd learn/tools && npm ci && cd ..      # 只有第一次需要
node tools/fetch_engines.mjs           # 下載執行引擎到 engine/（約 120 MB，不進版本庫）
node tools/serve.mjs                   # 在本機打開來看
node tools/verify_browser.mjs p05,r12  # 在瀏覽器裡執行這幾課的範例和解答；all 是全部
node tools/verify_browser.mjs templates  # 實作室的 20 個範本
REAL=資料夾 node tools/verify_browser.mjs x01,x02,x03   # 真實資料作品，要先自己下載資料，檔名見工具開頭
node tools/e2e.mjs                     # 像學習者一樣操作整個平台
```

檢查工具需要 Playwright 和 Chromium。電腦上有 Python 3.14 的話，`fetch_engines.mjs` 會先編譯好 Python 套件，載入快很多；用 `PY314=路徑` 指定位置。

沒有 `engine/` 資料夾時，網頁會改向 jsDelivr 和 repo.r-wasm.org 下載引擎，功能一樣，所以 GitHub Pages 上不需要放。

## 更新 claude.ai 上的版本

`node tools/stage.mjs <輸出資料夾>` 會準備好要上傳的檔案。claude.ai 的網頁只能讀常見的網頁檔案類型，所以 Python、R 的套件會包進 `.wasm` 檔的自訂區段，載入時再取出，內容不變。

## 資料來源與授權

- 大聯盟年度成績：[Lahman Baseball Database](https://sabr.org/lahman-database/)（1871–2025，Sean Lahman，CC BY-SA 3.0），經 R 套件 Lahman 14.0-0 整理；`mlb_`、`tw_` 檔案採用同樣的授權
- 真實資料作品用的 Baseball Savant 檔案由學習者自己下載，只留在自己的裝置，這裡沒有收錄
- `sim_` 開頭的逐球、逐打席、盜壘和測驗資料由 `tools/build_sim.py` 產生，球隊和人物都是虛構；欄位格式參考[野球革命公開資料](https://github.com/rebas-tw/rebas.tw-open-data)（ODC-By）
- Pyodide（MPL-2.0）、webR 與 R 的執行檔（GPL-3，全文在 `engine/r/LICENSE.md`）、CodeMirror（MIT）、Noto Sans TC（SIL OFL）。各套件的授權檔都保留在原本的位置
