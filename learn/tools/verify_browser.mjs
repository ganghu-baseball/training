// 在真正的瀏覽器裡，用平台自己的引擎把課程跑一遍。
// 用法：node tools/verify_browser.mjs all|p01,r05,x01|templates [圖片資料夾]
// 真實資料作品（x）要用到從 Baseball Savant 下載的檔案，不放在這裡：REAL=資料夾 裡面照課文的檔名放 pitcher.csv、pop.csv、throw.csv、pop_last.csv、mydata.csv。沒有設定就跳過。
import { createRequire } from "node:module";
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { parseLesson } from "../js/parse.js";
import { serve } from "./serve.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const root = path.resolve(import.meta.dirname, ".."), [only = "all", shots = ""] = process.argv.slice(2), pick = only === "all" ? null : new Set(only.split(","));
const real = process.env.REAL || "", all = ["py", "r", ...(real ? ["x"] : [])].flatMap((t) => readdirSync(path.join(root, "content", t)).filter((f) => f.endsWith(".md")).sort().map((f) => parseLesson(readFileSync(path.join(root, "content", t, f), "utf8"), f)).map((l) => ({ ...l, t: l.lang || t }))).filter((l) => !pick || pick.has(l.id));
const srv = await serve(), b = await chromium.launch(), logs = [];
let bad = 0;
if (only === "templates") {                                   // 實作室的範本：每個都要能直接執行
  const { TEMPLATES } = await import("../js/templates.js"), p = await b.newPage(); await p.goto(srv.url + "tools/blank.html");
  for (const t of ["py", "r"]) for (const T of TEMPLATES) {
    const r = await p.evaluate(async ([t, src, files]) => { const { engines } = await import("/js/engine.js"); engines[t === "py" ? "r" : "py"].close(); const r = await engines[t].run({ sess: "T" + Math.random(), src, files }); return { err: r.error?.text, parts: r.parts.map((p) => p.k === "img" ? p.src : p.k) }; }, [t, T[t], T.files]).catch((e) => ({ err: e.message, parts: [] }));
    if (r.err || !r.parts.length) bad++; console.log(`${r.err ? "✗" : "○"} ${t} ${T.name}：${r.err || r.parts.map((x) => x.slice(0, 5)).join(" ") || "沒有輸出"}`.slice(0, 400));
    if (shots) r.parts.filter((x) => x.startsWith("data:")).forEach((x, i) => writeFileSync(path.join(shots, `T-${t}-${TEMPLATES.indexOf(T)}-${i}.png`), Buffer.from(x.split(",")[1], "base64")));
  }
  await b.close(); srv.close(); console.log(bad ? `有 ${bad} 個問題` : "全部通過"); process.exit(bad ? 1 : 0);
}
const page = await b.newPage(); page.on("pageerror", (e) => logs.push(e.message)); page.on("console", (m) => m.type() === "error" && logs.push(m.text().slice(0, 300)));
await page.goto(srv.url + "tools/blank.html");
for (const L of all) {
  const t0 = Date.now(), up = L.uploads.map((f) => [f, path.join(real, f)]), lack = up.find(([, f]) => !existsSync(f)); if (lack) { console.log(`－ ${L.id} 沒有 ${lack[0]}，跳過`); continue; }
  const res = await page.evaluate(async (L) => {
    const { engines } = await import("/js/engine.js"), e = engines[L.t], out = [], files = L.data, sess = L.id;
    engines[L.t === "py" ? "r" : "py"].close();
    const brief = (r) => ({ err: r.error && r.error.text + "｜" + r.error.zh, parts: r.parts.map((p) => p.k === "img" ? p.src : p.k), checks: r.checks, passed: r.passed });
    for (const [f, b64] of L.up) await e.put(f, Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
    const early = L.uploads.some((f) => L.setup.includes(`"${f}"`)) ? L.tries.slice(0, L.blocks.slice(0, L.blocks.findLastIndex((b) => b.t === "file")).filter((b) => b.t === "try").length).map((x) => x.id) : [], setup = (x) => early.includes(x.id) ? "" : L.setup;      // 排在放檔案之前的練習，不會先讀檔案
    if (L.setup) out.push(["setup", brief(await e.run({ sess, src: L.setup, files }))]);
    let n = 0;
    for (const b of L.blocks) if (b.t === "run") out.push(["run" + ++n, brief(await e.run({ sess, src: b.code, files })), b.code.includes("# 這段會出錯")]);
    for (const x of L.tries) {
      out.push([x.id + " 起始", brief(await e.check({ src: x.start, check: x.check, setup: setup(x), files }))]);
      out.push([x.id, brief(await e.check({ src: x.sol, check: x.check, setup: setup(x), files }))]);
    }
    return out;
  }, { ...L, up: up.map(([n, f]) => [n, readFileSync(f).toString("base64")]) }).catch((e) => [["執行", { err: e.message, parts: [] }]]);
  const fails = [];
  for (const [k, r, want] of res) {
    if (/起始/.test(k)) { if (r.passed) fails.push(k + " 直接過關"); }
    else if (r.passed === false) fails.push(`${k} ${r.err || JSON.stringify(r.checks.filter((c) => !c[0]))}`);
    else if (!!r.err !== !!want) fails.push(`${k} ${r.err || "應該要出錯卻沒有"}`);
    if (shots) r.parts.filter((p) => p.startsWith("data:")).forEach((p, i) => writeFileSync(path.join(shots, `${L.id}-${k.replace(/\s/g, "")}-${i}.png`), Buffer.from(p.split(",")[1], "base64")));
  }
  bad += fails.length;
  console.log(`${fails.length ? "✗" : "○"} ${L.id} ${L.title} ${((Date.now() - t0) / 1000).toFixed(1)}s`); fails.forEach((f) => console.log("   " + f.slice(0, 600)));
}
if (logs.length) console.log("瀏覽器訊息：\n" + [...new Set(logs)].slice(0, 20).join("\n"));
await b.close(); srv.close(); console.log(bad ? `有 ${bad} 個問題` : "全部通過"); process.exit(bad ? 1 : 0);
