// 介面操作測試：像學習者一樣點按鈕、打字，檢查結果。用法：node tools/e2e.mjs [截圖資料夾]
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import { serve } from "./serve.mjs";
import { parseLesson } from "../js/parse.js";
const { chromium } = createRequire(import.meta.url)("playwright");
const out = process.argv[2], only = process.argv[3]; if (out) mkdirSync(out, { recursive: true });
const S = await serve(), b = await chromium.launch(); let bad = 0;
const ok = (c, name, more = "") => { if (!c) bad++; console.log(`${c ? "✓" : "✗"} ${name}${c ? "" : " " + more}`); };
const L = (id) => parseLesson(readFileSync(new URL(`../content/${id[0] === "p" ? "py" : "r"}/${id}.md`, import.meta.url), "utf8"), id);
async function open(size = { width: 1200, height: 860 }, extra = {}) {
  const ctx = await b.newContext({ viewport: size, ...extra }), p = await ctx.newPage(); p.errs = [];
  p.on("pageerror", (e) => p.errs.push(e.stack)); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_/.test(m.text())) p.errs.push(m.text()); });
  p.go = async (h) => { await p.goto(S.url + "#" + h); await p.waitForFunction(() => !document.querySelector("main").innerText.includes("正在打開")); };
  p.type_ = async (sel, code) => { await p.click(sel + " .cm-content"); await p.keyboard.press("Control+a"); await p.evaluate(([s, c]) => document.execCommand("insertText", false, c), [sel, code]); };
  p.snap = (n) => out && p.screenshot({ path: `${out}/${n}.png` });
  return p;
}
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
    ok((await p.innerText(".fin h2")).includes("都過關"), "結尾知道練習都過關了"); await p.click(".fin .btn.pri"); ok((await p.innerText(".fin")).includes("下一課"), "完成後出現下一課"); await p.snap("end");
    await p.waitForTimeout(400); await p.go("home"); await p.waitForTimeout(500); ok((await p.innerText('.line[data-lang="py"] .pl:nth-of-type(2)')).includes("1"), "計分板第一局變成 1", await p.innerText(".board"));
    ok((await p.innerText(".next h1")).includes("變數"), "首頁換成下一課"); await p.reload(); await p.waitForSelector(".board"); ok((await p.innerText('.line[data-lang="py"]')).replace(/\s/g, "").includes("2/80"), "重新整理後紀錄還在", await p.innerText('.line[data-lang="py"]'));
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
    await p.go("plan"); const a = await p.innerText("h1"); await p.fill("#hours", "20"); await p.dispatchEvent("#hours", "change"); ok(a !== await p.innerText("h1"), "改時數，完成日會跟著變"); await p.go("home"); ok((await p.innerText(".side")).includes("每週 20 小時"), "首頁用新的計畫");
    await p.go("stats"); await p.fill("#find", "揮空"); ok((await p.$$(".stats details:not(.hide)")).length >= 1 && (await p.$$(".stats details:not(.hide)")).length < 10, "詞彙可以搜尋"); await p.click(".stats details:not(.hide) summary"); ok(await p.isVisible(".duo pre .t-str"), "詞彙附上兩種語言的程式"); await p.snap("stats");
    await p.go("p18"); await p.click("#x-1 .btn:has-text('問助教')"); await p.fill("#tutor-q", "為什麼要三層迴圈？"); await p.keyboard.press("Enter"); await p.waitForSelector('.tutor button:has-text("複製問題")'); ok(true, "沒有 AI 時，助教改成複製問題"); await p.keyboard.press("Escape"); ok(!await p.$(".tutor"), "Esc 關閉助教");
    await p.go("p05"); await p.evaluate(() => { location.hash = "#p06"; }); await p.waitForFunction(() => document.querySelector("h1").innerText.includes("if")); await p.goBack(); await p.waitForFunction(() => document.querySelector("h1").innerText.includes("dict")); ok(true, "上一頁可以用"); await p.evaluate(() => { location.hash = "#p05-2"; }); await p.waitForTimeout(300); ok(await p.evaluate(() => { const y = document.querySelector("#x-2").getBoundingClientRect().top; return y > 40 && y < 200; }), "連結可以直接跳到某一題");
    ok(!p.errs.length, "沒有程式錯誤", p.errs.join("\n")); await p.context().close();
  },
  // 模擬在 Claude 裡打開：兩台裝置共用一份雲端資料
  async claude() {
    const cloud = { doc: null, v: 0, sets: 0 }, tabs = [], saved = []; let mode = "ok";
    const dev = async () => {
      const p = await open(); tabs.push(p);
      await p.context().exposeFunction("_cloud", async (op, d) => { if (op === "get") return cloud.doc; cloud.doc = d; cloud.v++; cloud.sets++; for (const t of tabs) if (!t.isClosed()) t.evaluate((x) => window._snap?.(x), d).catch(() => {}); });
      await p.context().exposeFunction("_saved", (f, n) => saved.push([f, n])); await p.context().exposeFunction("_mode", () => mode);
      await p.context().addInitScript(() => {
        const wait = (ms) => new Promise((r) => setTimeout(r, ms)), snap = (d, c) => ({ exists: !!d, data: () => d, metadata: { fromCache: c, hasPendingWrites: false } });
        const caps = {
          user: { id: async () => "u1" }, db: { doc: (path) => ({ path, set: async (d) => { window._path = path; await window._cloud("set", JSON.parse(JSON.stringify(d))); }, onSnapshot: (f) => { f(snap(null, true)); window._cloud("get").then((d) => { window._snap = (x) => f(snap(x, false)); f(snap(d, false)); }); } }) },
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
    ok(!p.errs.length, "沒有程式錯誤", p.errs.join("\n")); await p.context().close();
  },
};
await Promise.all(Object.entries(T).filter(([k]) => !only || only.split(",").includes(k)).map(async ([k, f]) => { try { await f(); } catch (e) { bad++; console.log(`✗ ${k} 中斷：${e.message.split("\n").slice(0, 3).join(" ")}`); } }));
console.log(bad ? `有 ${bad} 個問題` : "全部通過"); await b.close(); S.close(); process.exit(bad ? 1 : 0);
