// 介面操作測試：像學習者一樣點按鈕、打字，檢查結果。用法：node tools/e2e.mjs [截圖資料夾] [只跑哪幾組，例如 journey,claude]
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import { serve } from "./serve.mjs";
import { parseLesson } from "../js/parse.js";
const { chromium } = createRequire(import.meta.url)("playwright");
const out = process.argv[2], only = process.argv[3]; if (out) mkdirSync(out, { recursive: true });
const S = await serve(), b = await chromium.launch({ env: { ...process.env, LANG: "C.UTF-8", LC_ALL: "C.UTF-8" } }); let bad = 0;
const ok = (c, name, more = "") => { if (!c) bad++; console.log(`${c ? "✓" : "✗"} ${name}${c ? "" : " " + more}`); };
// 畫面是非同步更新的：等條件成立再判斷，最多等 4 秒
const soon = async (f, name, more) => { const t = Date.now(); let v = await f(); while (!v && Date.now() - t < 4000) { await new Promise((ok) => setTimeout(ok, 60)); v = await f(); } ok(v, name, v || !more ? "" : await more()); };
const L = (id) => parseLesson(readFileSync(new URL(`../content/${{ p: "py", r: "r", x: "x" }[id[0]]}/${id}.md`, import.meta.url), "utf8"), id);
async function open(size = { width: 1200, height: 860 }, extra = {}) {
  const ctx = await b.newContext({ viewport: size, locale: "zh-TW", timezoneId: "Asia/Taipei", ...extra }), p = await ctx.newPage(); p.errs = [];
  p.on("pageerror", (e) => p.errs.push(e.stack)); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_/.test(m.text())) p.errs.push(m.text()); });
  p.go = async (h) => { await p.evaluate((h) => { const o = document.querySelector("main")?.firstElementChild; if (o && location.hash.slice(1).split("-")[0] !== h.split("-")[0]) o.dataset.old = 1; }, h).catch(() => {}); await p.goto(S.url + "#" + h); await p.waitForFunction(() => { const m = document.querySelector("main"); return !m.innerText.includes("正在打開") && !m.firstElementChild?.dataset.old; }); };
  p.type_ = async (sel, code) => { await p.click(sel + " .cm-content"); await p.keyboard.press("Control+a"); await p.evaluate(([s, c]) => document.execCommand("insertText", false, c), [sel, code]); };
  p.snap = (n) => out && p.screenshot({ path: `${out}/${n}.png` });
  p.txt = (s) => p.innerText(s); p.seed = async (d) => { await p.goto(S.url + "tools/blank.html"); await p.evaluate((d) => localStorage.setItem("learn-v1", d), JSON.stringify({ done: {}, ex: {}, quiz: {}, card: {}, say: {}, code: {}, days: {}, one: {}, run: {}, note: {}, work: {}, ...d })); };
  return p;
}
const clean = async (p) => { ok(!p.errs.length, "沒有程式錯誤", p.errs.join("\n")); await p.context().close(); };
// 一張測試用的小圖
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC", "base64");
const T = {
  async python() {
    const p = await open(), l = L("p01"); await p.go("p01");
    await p.click("#x-p01-run1 .btn.pri"); await p.waitForSelector("#x-p01-run1 .outp > *", { timeout: 30000 });
    ok((await p.innerText("#x-p01-run1 .outp")).includes("3.633"), "p01 第一段程式印出 3.63…", await p.innerText("#x-p01-run1 .outp"));
    await p.click("#x-1 .bar .btn.pri"); await p.waitForSelector("#x-1 .res, #x-1 .oerr", { timeout: 30000 }); ok(!await p.$("#x-1.ok"), "沒改程式就送出，不會過關"); await p.snap("fail");
    await p.click("#x-1 .bar .btn:nth-of-type(2)"); ok(await p.isVisible("#x-1 .hint"), "提示有出現");
    await p.type_("#x-1", l.tries[0].sol); ok((await p.innerText("#x-1 .cm-content")).trim().length > 5, "打得進程式");
    await p.click("#x-1 .bar .btn.pri"); await p.waitForSelector("#x-1.ok", { timeout: 30000 }); ok(await p.isVisible("#x-1 .won"), "貼上解答會過關"); await p.snap("pass");
    await p.type_("#x-2", l.tries[1].sol); await p.keyboard.press("Control+Enter"); await p.waitForSelector("#x-2.ok", { timeout: 30000 }); ok(true, "Ctrl+Enter 可以執行");
    await p.click("#x-q1 .opt:nth-child(1)"); ok(await p.isVisible("#x-q1 .why"), "小測驗有解說");
    ok((await p.innerText(".fin h2")).includes("都過關"), "結尾知道練習都過關了"); await p.click(".fin .btn.pri"); await soon(async () => (await p.txt(".fin")).includes("接著做：變數"), "完成後接著做今天的下一課", () => p.txt(".fin")); await p.snap("end");
    await p.waitForTimeout(400); await p.go("home"); await p.waitForTimeout(500); ok((await p.innerText('.line[data-lang="py"] .pl:nth-of-type(2)')).includes("1"), "計分板第一局變成 1", await p.innerText(".board"));
    ok((await p.innerText('.tl[data-lang="py"] >> nth=0')).includes("完成") && await p.isVisible(".tl >> nth=1 >> .steps"), "首頁把做完的收起來，打開下一課"); await p.reload(); await p.waitForSelector(".board"); ok((await p.innerText('.line[data-lang="py"]')).replace(/\s/g, "").includes("2/80"), "重新整理後紀錄還在", await p.innerText('.line[data-lang="py"]'));
    ok(!p.errs.length, "沒有程式錯誤", p.errs.join("\n")); await p.context().close();
  },
  async stop() {
    const p = await open(); await p.go("p07"); await p.type_("#x-p07-run1", "while True:\n    pass"); await p.click("#x-p07-run1 .bar .btn"); await p.waitForTimeout(6000);
    ok((await p.innerText("#x-p07-run1 .bar")).includes("停止"), "無窮迴圈時按鈕變成停止", await p.innerText("#x-p07-run1 .bar")); await p.click("#x-p07-run1 .bar .btn"); await p.waitForSelector("#x-p07-run1 .osize"); ok((await p.innerText("#x-p07-run1 .outp")).includes("已停止"), "停得下來");
    ok(await p.isVisible("#x-p07-run1 header .mini:not(.hide)"), "改過的範例可以還原"); await p.click("#x-p07-run1 header .mini");
    await p.click("#x-p07-run2 .bar .btn.pri"); await p.waitForSelector("#x-p07-run2 .outp:not(.old) > *", { timeout: 30000 }); ok(!await p.$("#x-p07-run2 .oerr"), "重新啟動後，會自動補跑前面的範例", await p.innerText("#x-p07-run2 .outp")); await p.snap("rerun");
    await p.type_("#x-1", "x = 1\nprint(speeed)"); await p.click("#x-1 .bar .btn.pri"); await p.waitForSelector("#x-1 .oerr"); ok(/第 2 行/.test(await p.innerText("#x-1 .oerr")), "錯誤訊息指出第幾行", await p.innerText("#x-1 .oerr")); await p.snap("error");
    ok(!p.errs.length, "沒有程式錯誤", p.errs.join("\n")); await p.context().close();
  },
  async r() {
    const p = await open(), l = L("r05"); await p.go("r05");
    await p.click("#x-r05-run3 .bar .btn.pri"); await p.waitForSelector("#x-r05-run3 .outp > *", { timeout: 30000 }); ok((await p.innerText("#x-r05-run3 .outp")).includes("TRUE"), "R 範例有輸出");
    await p.type_("#x-1", l.tries[0].sol); await p.click("#x-1 .bar .btn.pri"); await p.waitForSelector("#x-1.ok", { timeout: 30000 }); ok(true, "R 練習會過關"); await p.snap("r-pass");
    await p.type_("#x-2", 'result <- c("1B")\nif (result == "1B") {\n  print("安打")\nelse {\n  print("x")\n}'); await p.click("#x-2 .bar .btn.pri"); await p.waitForSelector("#x-2 .oerr", { timeout: 30000 }); ok(true, "R 語法錯誤有說明"); await p.snap("r-error"); console.log("  ", (await p.innerText("#x-2 .oerr")).replace(/\n/g, " / "));
    ok(!p.errs.length, "沒有程式錯誤", p.errs.join("\n")); await p.context().close();
  },
  async review() {
    const p = await open(), seed = { done: {}, quiz: {}, ex: {}, card: {}, say: {}, code: {}, days: {}, one: {} }, t = Date.now() - 2 * 864e5; for (const i of ["p01", "p02", "r01"]) seed.done[i] = { v: 1, t }; seed.quiz["p01-q1"] = { c: 0, ok: 0, t };
    await p.goto(S.url + "tools/blank.html"); await p.evaluate((d) => localStorage.setItem("learn-v1", d), JSON.stringify(seed)); await p.go("review"); await p.waitForSelector(".flash");
    let n = 0, quiz = 0, flips = 0; const first = await p.innerText("#nav .badge");
    while (await p.$(".flash") && n++ < 25) { if (await p.$(".flash .opt")) { quiz++; await p.keyboard.press("1"); await p.click(".cardbox .btn.pri"); } else { flips++; await p.keyboard.press(" "); await p.waitForSelector(".grade"); await p.keyboard.press(flips === 1 ? "1" : "3"); } await p.waitForTimeout(80); }
    const want = ["p01", "p02", "r01"].reduce((a, i) => a + L(i).cards.length, 1); ok(+first === want, "完成的課，卡片隔天到期；答錯的測驗也會到期", `${first} 應為 ${want}`); ok(quiz >= 1 && flips >= 7, "忘了的卡會在同一輪再出現", `${quiz} ${flips}`); ok((await p.innerText(".empty h2")).includes("複習完了"), "一輪複習會結束"); ok(!await p.$("#nav .badge"), "導覽列的待複習數歸零"); await p.snap("review-end");
    ok(!p.errs.length, "沒有程式錯誤", p.errs.join("\n")); await p.context().close();
  },
  async lab() {
    const p = await open(); await p.go("lab"); await p.type_(".lab", "name = '虎投05'\nfor i in range(3):\n    print(i, name)\nwith open('out.csv', 'w') as f:\n    f.write('a,b')\nopen('paste.tsv').read() if False else len(name)");
    await p.click(".lab .btn.pri"); await p.waitForSelector(".lab .val", { timeout: 30000 }); ok((await p.innerText(".lab .outp")).includes("2 虎投05"), "實作室可以執行"); await p.waitForSelector(".vars:not(.hide)"); ok((await p.innerText(".vars")).includes("變數"), "列出變數"); ok((await p.innerText(".lab")).includes("out.csv"), "列出程式存出的檔案");
    await p.click('button:has-text("貼上表格")'); await p.fill("#paste", "姓名\t前測\n學員01\t98.2"); await p.click('dialog .btn.pri'); await p.waitForTimeout(300); ok((await p.innerText(".cm-content")).includes('read_csv("paste.tsv", sep="\\t")'), "貼上的表格會加入讀檔程式", await p.innerText(".cm-content"));
    await p.type_(".lab", "print(open('paste.tsv').read())"); await p.click(".lab .btn.pri"); await p.waitForFunction(() => document.querySelector(".lab .outp").innerText.includes("學員01")); ok(true, "讀得到貼上的檔案");
    await p.click('button:has-text("另存")'); await p.fill("#padname", "虎隊分析"); await p.keyboard.press("Enter"); await p.waitForTimeout(200); ok((await p.inputValue("#pad")) === "虎隊分析", "另存成新檔案"); await p.click('button:has-text("刪除")'); ok((await p.inputValue("#pad")) === "草稿", "刪除後回到草稿"); await p.click(".toast .link"); ok((await p.inputValue("#pad")) === "虎隊分析", "刪除可以復原");
    await p.click('.seg button:has-text("R")'); await p.type_(".lab", "x <- c(1, 5, 9)\nmean(x)"); await p.click(".lab .btn.pri"); await p.waitForFunction(() => /\[1\] 5/.test(document.querySelector(".lab .outp").innerText), null, { timeout: 30000 }); ok(true, "切換到 R 也能執行"); await p.click('button:has-text("範本")'); await p.click(".pick button:nth-child(6)"); ok((await p.innerText(".cm-content")).includes("glm("), "範本會放進編輯器"); await p.snap("lab");
    ok(!p.errs.length, "沒有程式錯誤", p.errs.join("\n")); await p.context().close();
  },
  async other() {
    const p = await open(); await p.go("judge"); await p.click(".flash .btn.pri"); ok(await p.isVisible(".toast.on"), "沒寫回答會提醒"); await p.fill("#answer", "阻殺率是阻殺除以企圖次數，我附上樣本數讓大家判斷可信度。"); await p.click(".flash .btn.pri"); await p.waitForSelector('button:has-text("複製評審題目")'); ok(true, "沒有 AI 時可以複製題目"); await p.click('button:has-text("自己對重點")'); ok((await p.$$(".pts input")).length >= 2, "可以自己對重點");
    await p.go("stats"); await p.fill("#find", "揮空"); ok((await p.$$(".stats details:not(.hide)")).length >= 1 && (await p.$$(".stats details:not(.hide)")).length < 10, "詞彙可以搜尋"); await p.click(".stats details:not(.hide) summary"); ok(await p.isVisible(".duo pre .t-str"), "詞彙附上兩種語言的程式"); await p.snap("stats");
    await p.go("p18"); await p.click("#x-1 .btn:has-text('問助教')"); await p.fill("#tutor-q", "為什麼要三層迴圈？"); await p.keyboard.press("Enter"); await p.waitForSelector('.tutor button:has-text("複製問題")'); ok(true, "沒有 AI 時，助教改成複製問題"); await p.keyboard.press("Escape"); ok(!await p.$(".tutor"), "Esc 關閉助教");
    await p.go("p05"); await p.evaluate(() => { location.hash = "#p06"; }); await p.waitForFunction(() => document.querySelector("h1").innerText.includes("if")); await p.goBack(); await p.waitForFunction(() => document.querySelector("h1").innerText.includes("dict")); ok(true, "上一頁可以用"); await p.evaluate(() => { location.hash = "#p05-2"; }); await p.waitForTimeout(300); ok(await p.evaluate(() => { const y = document.querySelector("#x-2").getBoundingClientRect().top; return y > 40 && y < 200; }), "連結可以直接跳到某一題");
    ok(!p.errs.length, "沒有程式錯誤", p.errs.join("\n")); await p.context().close();
  },
  // 模擬在 Claude 裡打開：兩台裝置共用一份雲端資料
  async claude() {
    const cloud = { docs: {}, get doc() { return this.docs["data/users/u1/progress"]; } }, tabs = [], saved = []; let mode = "ok";
    const dev = async () => {
      const p = await open(); tabs.push(p);
      await p.context().exposeFunction("_cloud", async (op, path, d) => { if (path.split("/").length % 2) throw new Error("路徑要有偶數段"); if (op === "get") return cloud.docs[path] ?? null; if (op === "delete") return void delete cloud.docs[path]; if (JSON.stringify(d).length > 256 * 1024) throw new Error("文件超過 256 KB"); cloud.docs[path] = d; if (path.endsWith("/progress")) for (const t of tabs) if (!t.isClosed()) t.evaluate((x) => window._snap?.(x), d).catch(() => {}); });
      await p.context().exposeFunction("_saved", (f, n) => saved.push([f, n])); await p.context().exposeFunction("_mode", () => mode);
      await p.context().addInitScript(() => {
        const wait = (ms) => new Promise((r) => setTimeout(r, ms)), snap = (d, c) => ({ exists: !!d, data: () => d, metadata: { fromCache: c, hasPendingWrites: false } });
        const caps = {
          user: { id: async () => "u1" }, db: { doc: (path) => ({ path, get: async () => snap(await window._cloud("get", path), false), delete: async () => { await window._cloud("delete", path); }, set: async (d) => { if (path.endsWith("/progress")) window._path = path; await window._cloud("set", path, JSON.parse(JSON.stringify(d))); }, onSnapshot: (f) => { f(snap(null, true)); window._cloud("get", path).then((d) => { window._snap = (x) => f(snap(x, false)); f(snap(d, false)); }); } }) },
          sample: async (turns, o) => { window._turns = turns; const m = await window._mode(); if (m === "limit") throw { code: "rate_limited", message: "x" }; let t = ""; for (const w of ["第 2 行", "少了", "**右括號**。", "\n\n```python\nprint(1)\n```"]) { await wait(m === "slow" ? 700 : 30); if (o.signal?.aborted) throw { code: "cancelled", message: "x", text: t }; t += w; o.onText({ text: t, delta: w }); } return { text: t, truncated: false }; },
          downloads: { save: async ({ filename, data }) => window._saved(filename, typeof data === "string" ? data.length : data.size) },
          dictation: (() => { const H = { p: [], f: [], s: [] }, on = (k) => (f) => { H[k].push(f); return () => { H[k] = H[k].filter((x) => x !== f); }; }, fire = (k, e) => H[k].forEach((f) => f(e)); return { onPartial: on("p"), onFinal: on("f"), onState: on("s"), start: async () => { fire("s", { state: "starting" }); await wait(50); fire("s", { state: "listening" }); fire("p", { text: "阻殺率是阻殺" }); await wait(50); fire("f", { text: "阻殺率是阻殺除以企圖次數。" }); }, stop: async () => { fire("s", { state: "finishing" }); fire("f", { text: "樣本是四十九次。" }); fire("s", { state: "idle", reason: "stopped" }); } }; })(),
          desktop: { install: { state: async () => "available", request: async () => "installed" } },
        };
        window.claude = { use: async (n) => { await wait(20); return caps[n] || null; } };
      });
      return p;
    };
    const a = await dev(); await a.go("p01"); await a.waitForSelector("#x-q1 .opt"); await a.click("#x-q1 .opt:nth-child(1)"); await a.waitForTimeout(2600);
    ok(cloud.doc?.quiz?.["p01-q1"], "作答會存到雲端"); ok(await a.evaluate(() => window._path) === "data/users/u1/progress", "存在只有本人看得到的位置");
    await a.goto(S.url + "#about"); await a.waitForSelector("h1"); await a.waitForTimeout(200); ok((await a.innerText("main")).includes("已同步到你的 Claude 帳號"), "關於頁顯示已同步"); ok((await a.innerText("main")).includes("安裝到這台電腦"), "可以裝成桌面 App");
    const c = await dev(); await c.go("p01"); await c.waitForTimeout(500); ok(await c.isVisible("#x-q1 .why"), "第二台裝置打開，看得到第一台的作答"); await c.evaluate(() => scrollTo(0, 1e6)); await c.click(".fin .btn.pri"); await c.waitForTimeout(2600); ok(await a.evaluate(() => JSON.parse(localStorage.getItem("learn-v1")).done.p01?.v === 1), "第二台完成的課，第一台不用重新整理就更新");
    await a.click('button:has-text("下載備份")'); await a.waitForTimeout(100); ok(saved.length === 1 && /進度-2\d+-\d+-\d+\.json$/.test(saved[0][0]) && saved[0][1] > 100, "可以下載備份", JSON.stringify(saved));
    // 作品：圖存成另一份文件，另一台打開時才去拿
    await a.go("folio"); await a.click('button:has-text("新增作品")'); await a.setInputFiles("#w-img", { name: "a.png", mimeType: "image/png", buffer: PNG }); await a.fill("#w-title", "四月配球圖"); await a.locator("dialog .three textarea").nth(0).fill("變速球只投給左打，17% 對 1%。"); await a.click('dialog button:has-text("收進歷程")'); await a.waitForSelector(".wcard img"); await a.waitForTimeout(2600);
    const wk = Object.keys(cloud.docs).find((k) => /^data\/users\/u1\/work-/.test(k)); ok(wk && cloud.docs[wk].img.startsWith("data:image/"), "作品的圖存在只有本人看得到的位置", Object.keys(cloud.docs).join());
    await c.go("folio"); await c.waitForSelector(".wcard img", { timeout: 5000 }); ok((await c.txt(".wcard")).includes("四月配球圖"), "另一台也看得到作品和圖"); await c.click(".wcard"); await c.waitForSelector("dialog .oimg img"); ok((await c.locator("dialog .three textarea").nth(0).inputValue()).includes("17%"), "三句話也同步了"); await c.snap("work-open");
    await c.fill("dialog #w-title", "四月配球"); await c.click('dialog button:has-text("儲存")'); await c.waitForTimeout(2600); ok((await a.txt(".wcard")).includes("四月配球"), "一台改名稱，另一台跟著改", await a.txt(".wcard"));
    await c.click(".wcard"); await c.click('dialog button:has-text("刪除")'); await c.click('dialog button:has-text("刪除") >> nth=-1'); await c.waitForTimeout(2600); ok(!cloud.docs[wk] && !await a.$(".wcard"), "刪除後，雲端和另一台都沒有了"); await a.go("about");
    await a.click('button:has-text("清除進度")'); await a.click('dialog button:has-text("清除全部")'); await a.waitForTimeout(2600); ok(!Object.keys(cloud.doc.done).length && await c.evaluate(() => !Object.keys(JSON.parse(localStorage.getItem("learn-v1")).done).length), "清除之後，雲端和另一台也一起清掉");
    await c.go("p04"); await c.click("#x-1 .btn:has-text('問助教')"); await c.click(".tutor .chips button"); await c.waitForFunction(() => document.querySelector(".tutor .ai pre")); const turns = await c.evaluate(() => window._turns);
    ok(turns[0].role === "user" && turns.at(-1).role === "user" && turns[0].content.includes(L("p04").tries[0].ask.slice(0, 12)), "助教收到題目和規則"); ok((await c.innerText(".tutor .ai")).includes("右括號"), "助教的回答會顯示"); await c.snap("tutor");
    await c.fill("#tutor-q", "再說一次"); await c.keyboard.press("Enter"); await c.waitForFunction(() => document.querySelectorAll(".tutor .ai pre").length === 2); const t2 = await c.evaluate(() => window._turns.map((t) => t.role)); ok(t2[0] === "user" && t2.at(-1) === "user" && t2.length >= 4, "追問時帶著前面的對話", t2.join());
    mode = "slow"; await c.fill("#tutor-q", "慢慢說"); await c.keyboard.press("Enter"); await c.waitForTimeout(1000); await c.click('.tutor form .btn'); await c.waitForTimeout(1000); ok((await c.innerText(".tutor .msgs")).includes("已停止"), "可以中途停止");
    mode = "limit"; await c.fill("#tutor-q", "還在嗎"); await c.keyboard.press("Enter"); await c.waitForSelector(".tutor .err"); ok((await c.innerText(".tutor .err")).includes("用量到上限"), "用量到上限有說明"); mode = "ok";
    await c.go("judge"); await c.click('button:has-text("用說的")'); await c.waitForSelector(".btn.live"); await c.waitForTimeout(150); await c.click('.flash button:has-text("說完了")'); await c.waitForTimeout(100); ok((await c.inputValue("#answer")) === "阻殺率是阻殺除以企圖次數。樣本是四十九次。", "答辯可以用說的", await c.inputValue("#answer"));
    await c.click(".flash .btn.pri"); await c.waitForSelector('button:has-text("下一題")'); ok((await c.innerText(".flash")).includes("右括號"), "AI 評審會講評"); await c.snap("judge");
    await c.go("lab"); await c.click('button:has-text("下載")'); await c.waitForTimeout(100); ok(/\.txt$/.test(saved.at(-1)[0]), "程式檔改用可以下載的副檔名", saved.at(-1)[0]);
    for (const p of [a, c]) { ok(!p.errs.length, "沒有程式錯誤", p.errs.join("\n")); await p.context().close(); }
  },
  async phone() {
    const p = await open({ width: 390, height: 844 }, { hasTouch: true, isMobile: true }); await p.go("p01"); await p.tap("#x-1 .cm-content"); await p.waitForSelector("#x-1 .keys.on", { timeout: 5000 }).catch(() => {}); ok(await p.isVisible("#x-1 .keys"), "手機上會出現符號列");
    await p.keyboard.press("Control+a"); await p.keyboard.press("Delete"); await p.keyboard.type("print"); await p.tap('#x-1 .keys button:has-text("(")'); await p.keyboard.type("1"); ok((await p.innerText("#x-1 .cm-line")) === "print(1)", "符號列會補上另一半括號", await p.innerText("#x-1 .cm-line")); await p.snap("phone-keys");
    await p.keyboard.press("Escape"); await p.evaluate(() => document.activeElement?.blur()); await p.waitForTimeout(300); ok(await p.isVisible(".guide"), "收起鍵盤後，帶路列回來"); const tabs = await p.$$eval("#tabs a, .tabs a", (a) => new Set(a.map((x) => Math.round(x.getBoundingClientRect().top))).size); ok(tabs === 1, "下方分頁排成一列", String(tabs));
    for (const w of [390, 340]) { await p.setViewportSize({ width: w, height: 760 }); for (const v of ["home", "plan", "folio", "x", "x01", "p10", "review", "lab", "stats", "judge", "about"]) { await p.go(v); await p.waitForTimeout(150); const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) ok(false, `${v} 在 ${w} 寬的手機上橫向溢出 ${o}`); } } ok(true, "手機上每一頁都檢查過寬度");
    await clean(p);
  },
  // 學習歷程：首頁今天的步驟 → 帶路列 → 完成 → 日程 → 歷程檔案
  async journey() {
    const p = await open(undefined, { acceptDownloads: true }), st = () => p.$$eval(".steps li", (a) => a.length); await p.go("home");
    ok((await p.txt(".today h1")).replace(/\s/g, "") === "今天學Python第1–3課", "第一天排三課", await p.txt(".today h1")); const n = +(await p.txt(".lap b small")).slice(1); ok(await st() === n && n > 10, "每一步都列出來", `${await st()} ${n}`); ok((await p.txt(".today .btn.pri")) === "開始第一步", "大按鈕是開始第一步"); await p.snap("home");
    await p.click(".today .btn.pri"); await p.waitForSelector(".guide"); ok(/第 1 步，共 6 步/.test(await p.txt(".guide")), "帶路列從第 1 步開始", await p.txt(".guide")); await p.click('.guide button:has-text("讀完了")'); await soon(async () => /練習 1/.test(await p.txt(".gt")), "讀完課文換到練習 1");
    await p.click('.guide button:has-text("帶我過去")'); await p.waitForTimeout(500); ok(await p.evaluate(() => { const y = document.querySelector("#x-1").getBoundingClientRect().top; return y > 30 && y < 260; }), "帶我過去會捲到那一題"); await p.click('.guide button:has-text("先跳過")'); await soon(async () => /練習 2/.test(await p.txt(".gt")), "可以先跳過"); await p.snap("guide");
    await p.click(".guide .mini"); ok(!await p.isVisible(".gt"), "帶路列可以收起來"); await p.click(".guide .gd"); ok(await p.isVisible(".gt"), "再按就展開");
    await p.fill("#note", "原來 print 就是印出來。"); await p.click('.fin button:has-text("完成這一課")'); await soon(async () => /這一課完成了/.test(await p.txt(".guide")) && await p.getAttribute(".guide a.btn.pri", "href", { timeout: 500 }).catch(() => "") === "#p02", "完成後帶到今天的下一課", () => p.txt(".guide"));
    await p.go("home"); ok((await p.txt(".lap b")).startsWith("6"), "整課標成完成，六步都算", await p.txt(".lap b")); ok(await p.txt(".today .btn.pri") === "接著做", "按鈕變成接著做"); await p.click(".tl[open] .steps li:not(.ok) a"); await p.waitForFunction(() => location.hash === "#p02"); ok(true, "點步驟會到那一課");
    // 日程
    await p.go("plan"); const h1 = async () => (await p.txt("h1")).replace(/\s/g, ""), a = await h1(); await p.click('.dpick button:has-text("2 小時")'); await soon(async () => (await h1()).startsWith("每天2小時") && a !== await h1(), "每天多學一點，完成日會提早", h1); await p.click('.dpick button >> nth=2'); await soon(async () => await h1() === a, "改回來就一樣", h1);
    await p.click(".more summary"); const wd = async (i) => { const o = await p.getAttribute(`.wds button >> nth=${i}`, "aria-pressed"); await p.click(`.wds button >> nth=${i}`); await p.waitForFunction(([i, o]) => document.querySelectorAll(".wds button")[i].getAttribute("aria-pressed") !== o, [i, o]); }; await wd(5); await wd(6); await soon(async () => (await h1()).startsWith("每週5天，每天1小時"), "可以只學平日", h1); await p.click('button:has-text("先 R")'); await p.waitForSelector('button[aria-pressed="true"]:has-text("先 R")'); await p.go("home"); ok((await p.txt(".today h1")).includes("R 第 1") || (await p.txt(".today h1")).includes("休息"), "先學 R，今天就換成 R", await p.txt(".today h1")); await p.go("plan"); await p.click(".more summary"); await p.click('button:has-text("先 Python")'); await p.waitForSelector('button[aria-pressed="true"]:has-text("先 Python")'); await wd(5); await wd(6);
    const day2 = p.locator(".day:not(.now):not(.gone):not(.none):not(.was)").first(), k = await day2.getAttribute("data-d"), was = await day2.innerText(); await day2.click(); ok(await p.locator(".dtl .steps li").count() > 3, "點一天，看得到那天的每一步"); await p.snap("plan"); await p.click('button:has-text("這天要休息")'); await soon(async () => (await p.txt(`[data-d="${k}"]`)).includes("休"), "可以排休", () => p.txt(`[data-d="${k}"]`)); const next = p.locator(`[data-d="${k}"] ~ .day, .wk:has([data-d="${k}"]) ~ .wk .day`).first(); await soon(async () => (await next.innerText()).split("\n").at(-1) === was.split("\n").at(-1), "那天的進度順延到下一天", async () => `${was} → ${await next.innerText()}`); await p.click('button:has-text("取消休息")'); await p.waitForSelector('button:has-text("這天要休息")');
    await p.click(".more summary").catch(() => {}); if (!await p.isVisible("#start")) await p.click(".more summary"); const far = await p.evaluate(() => { const d = new Date(Date.now() + 9 * 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }); await p.fill("#start", far); await p.go("home"); ok((await p.txt(".today h1")).includes("開始"), "可以指定哪一天開始", await p.txt(".today h1")); await p.click('button:has-text("今天就開始")'); await soon(async () => (await p.txt(".today h1")).includes("今天學"), "也可以改成今天就開始", () => p.txt(".today h1"));
    // 歷程檔案
    await p.go("folio"); ok((await p.txt(".log")).includes("原來 print 就是印出來。") && (await p.txt(".log")).includes("完成 Python 第 1 課"), "心得和完成的課會自動記下來", await p.txt(".log")); await p.fill("#who", "測試<b>員</b>"); await p.fill("#aim", "用數據講道理");
    await p.click('button:has-text("新增作品")'); await p.click('dialog button:has-text("收進歷程")'); ok((await p.txt(".toast")).includes("名字"), "沒有名稱會提醒"); await p.fill("#w-title", "第一張圖"); await p.setInputFiles("#w-img", { name: "a.png", mimeType: "image/png", buffer: PNG }); await p.waitForSelector("dialog .wpic img"); await p.click('dialog button:has-text("收進歷程")'); await p.waitForSelector(".wcard img"); ok((await p.txt(".sums")).replace(/\s/g, "").includes("1件作品"), "可以自己加作品"); await p.snap("folio");
    const [d] = await Promise.all([p.waitForEvent("download"), p.click('button:has-text("匯出歷程檔案")')]), f = readFileSync(await d.path(), "utf8"); ok(/^學習歷程檔案-\d{4}-\d\d-\d\d\.html$/.test(d.suggestedFilename()) && f.includes("原來 print 就是印出來。") && /<img src="data:image\/(png|jpeg|webp);base64,/.test(f) && f.includes("測試&lt;b&gt;員"), "匯出的檔案有心得、圖，名字的符號不會被當成網頁", d.suggestedFilename());
    await p.reload(); await p.waitForSelector(".wcard img"); ok(true, "重新整理後作品還在"); await clean(p);
  },
  // 日程的推算：每一步剛好排一次、順序正確；做到一半今天的清單不會變；漏掉幾天會自動往後排
  async schedule() {
    const p = await open(); await p.clock.install({ time: new Date("2027-01-04T20:00:00+08:00") }); await p.route("**/js/app.js", (r) => r.fulfill({ contentType: "text/javascript", body: "" })); await p.goto(S.url);
    const res = await p.evaluate(async () => {
      const c = await import("/js/course.js"), j = await import("/js/journey.js"), s = await import("/js/store.js"); await c.loadIndex(); window.M = { c, j, s }; const bad = [];
      for (const d of [30, 45, 60, 90, 120, 180]) for (const o of ["py", "r", "mix"]) for (const w of [[0, 1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5], [6]]) for (const lite of [false, true]) {
        const P = { ...c.plan(), d, o, w, lite, off: ["2027-01-06"] }, J = j.journey(P), got = J.days.flatMap((x) => x.items.flatMap((y) => y.st.map((q) => q.id))), want = j.seq(P).flatMap((id) => j.steps(id).map((q) => q.id));
        if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${d} ${o} ${w.length} 天 ${lite}：順序或步數不對`); if (J.days.some((x) => !w.includes(x.d.getDay()) || x.key === "2027-01-06")) bad.push(`${d} ${o}：排到不該排的日子`); if (d >= 45 && J.days.some((x) => x.m > d * 1.75)) bad.push(`${d} ${o}：有一天排太多 ${Math.max(...J.days.map((x) => x.m))}`);
      }
      return bad;
    }); ok(!res.length, "108 種計畫都排得對", res.slice(0, 5).join("；"));
    const list = () => p.evaluate(() => { const T = M.j.today(); return { ids: T.list.map((x) => x.id), k: T.k, n: T.n, end: M.j.journey().end.both.toDateString(), les: T.items.map((x) => x.id) }; }), finish = (id) => p.evaluate((id) => { const l = M.c.I.lessons[id]; for (let i = 1; i <= l.runs; i++) M.s.put("run", `${id}-run${i}`, { v: 1 }); for (let i = 1; i <= l.ex; i++) M.s.put("ex", `${id}-${i}`, { ok: 1 }); for (let i = 1; i <= l.qz; i++) M.s.put("quiz", `${id}-q${i}`, { ok: 1, c: 0 }); for (const q of l.says) M.s.put("say", q[0], { a: "x" }); if (l.st.some((q) => q[0] === "f")) M.s.put("run", id + "-f", { v: 1 }); if (l.st.some((q) => q[0] === "w")) M.s.put("work", "w" + id, { les: id, main: 1, title: id, c: Date.now(), v: 1 }); M.s.put("done", id, { v: 1 }); }, id);
    const a = await list(); await finish("p01"); const b1 = await list(); ok(a.ids.join() === b1.ids.join() && b1.k === 6, "做完一課，今天的清單不變", `${a.ids.length} ${b1.ids.length} ${b1.k}`); await finish("p02"); await finish("p03"); const c1 = await list(); ok(c1.k === c1.n && c1.n === a.n, "三課做完，今天就完成", `${c1.k}/${c1.n}`); ok(c1.end === a.end, "照進度走，完成日不變", `${a.end} ${c1.end}`);
    await p.evaluate(() => M.j.learnMore()); const m1 = await list(); ok(m1.n > c1.n && m1.les.includes("p04"), "想多做，會把明天的提前", m1.les.join()); await p.clock.setSystemTime(new Date("2027-01-05T08:00:00+08:00")); const d2 = await list(); ok(d2.ids[0] === "review" && d2.les[0] === "p04" && d2.k === 0, "隔天先複習，再接第 4 課", d2.ids.slice(0, 3).join());
    await p.clock.setSystemTime(new Date("2027-01-09T08:00:00+08:00")); const d5 = await list(); ok(d5.les[0] === "p04" && new Date(d5.end) - new Date(d2.end) >= 3 * 864e5, "漏掉四天，從停下來的地方繼續，完成日往後延", `${d2.end} → ${d5.end}`);
    const end = await p.evaluate(() => { for (const id of M.j.seq()) M.s.put("done", id, { v: 1 }); const J = M.j.journey(); return [J.days.length, J.need.both, M.j.today().items.length, J.end.both]; }); ok(end[0] >= 0 && end[1] === 0 && end[3] === null, "全部完成也不會出錯", JSON.stringify(end)); await clean(p);
  },
  // 真實資料作品：放進自己的檔案。這裡用亂數做的假資料，只測流程
  async file() {
    const p = await open(), l = L("x01"); await p.go("x01"); let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, pick = (a) => a[Math.floor(r() * a.length)];
    const rows = Array.from({ length: 900 }, (_, i) => [pick(["FF", "FF", "ST", "CH", "CU"]), `2026-05-${String(1 + (i % 28)).padStart(2, "0")}`, (82 + r() * 14).toFixed(1), '"Test, Pitcher"', pick(["swinging_strike", "foul", "hit_into_play", "ball", "ball", "called_strike"]), pick(["L", "R"]), Math.floor(r() * 4), Math.floor(r() * 3), (r() * 3 - 1.5).toFixed(2), (r() * 4 + .5).toFixed(2), 3.4, 1.6, 700000 + (i % 28), 2026, 1].join(",")), csv = ["pitch_type,game_date,release_speed,player_name,description,stand,balls,strikes,plate_x,plate_z,sz_top,sz_bot,game_pk,game_year,pitcher", ...rows].join("\n");
    const put = (name, text) => p.setInputFiles('[id="f-pitcher.csv"]', { name, mimeType: "text/csv", buffer: Buffer.from(text) }), say = async () => { await p.waitForTimeout(150); return p.txt(".up [role=status]"); };
    await p.click("#x-x01-run1 .btn.pri"); await p.waitForTimeout(200); ok((await p.txt(".toast")).includes("先把 pitcher.csv"), "還沒放檔案就執行，會帶去放檔案"); await put("a.xlsx", "PK"); ok((await say()).includes("另存新檔"), "放 Excel 檔會教怎麼轉"); await put("b.csv", "a,b\n1,2"); ok((await say()).includes("沒有 pitch_type"), "放錯檔案會說缺哪一欄"); await put("savant_data.csv", csv); ok(await p.isVisible(".up.ok"), "放對檔案會打勾"); await p.snap("file");
    await p.click("#x-x01-run1 .btn.pri"); await p.waitForSelector("#x-x01-run1 .outp > *", { timeout: 60000 }); ok(!await p.$("#x-x01-run1 .oerr") && (await p.txt("#x-x01-run1 .outp")).includes("900 球"), "範例讀得到放進來的檔案", await p.txt("#x-x01-run1 .outp")); ok(/第 2 步/.test(await p.txt(".guide")), "放檔案和看資料算第 1 步", await p.txt(".guide"));
    await p.click("#x-w .btn"); await p.waitForTimeout(150); ok((await p.txt(".toast")).startsWith("先完成"), "還沒做完就收作品，會說先完成哪一題", await p.txt(".toast")); for (const x of l.tries.filter((_, i) => i !== 3)) { const k = "#x-" + x.id.split("-")[1]; await p.type_(k, x.sol); await p.click(k + " .bar .btn.pri"); await p.waitForSelector(k + ".ok", { timeout: 60000 }); } ok(true, "七題都過關");
    await p.reload(); await p.waitForSelector(".up.ok"); ok(true, "重新整理後，檔案還在這台裝置"); await p.locator("#x-w .three textarea").nth(0).fill("測試結論 17%"); await p.click("#x-w .btn"); await p.waitForSelector("#x-w.ok", { timeout: 60000 }); ok(await p.isVisible("#x-w .wpic img"), "直接收作品，會自動重跑並帶進圖"); await p.fill("#work-title", "改過的名稱"); await p.waitForTimeout(700); await p.go("folio"); await p.waitForSelector(".wcard"); ok((await p.txt(".wcard")).includes("改過的名稱"), "名稱改了會自動存"); await p.go("lab"); await clean(p);
  },
};
await Promise.all(Object.entries(T).filter(([k]) => !only || only.split(",").includes(k)).map(async ([k, f]) => { try { await f(); } catch (e) { bad++; console.log(`✗ ${k} 中斷：${e.message.split("\n").slice(0, 3).join(" ")}`); } }));
console.log(bad ? `有 ${bad} 個問題` : "全部通過"); await b.close(); S.close(); process.exit(bad ? 1 : 0);
