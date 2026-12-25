// 截圖檢查。用法：node tools/shot.mjs 輸出資料夾 '網址#路徑,…' [寬,高] [dark] [種子紀錄.json]
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import { serve } from "./serve.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const [out, routes, size = "1200,800", theme = "light", seed] = process.argv.slice(2), [width, height] = size.split(",").map(Number);
mkdirSync(out, { recursive: true });
const S = await serve(), b = await chromium.launch(), ctx = await b.newContext({ viewport: { width, height }, colorScheme: theme, hasTouch: width < 700, isMobile: width < 700 }), p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push("頁面錯誤 " + e.stack)); p.on("console", (m) => { if (m.type() === "error" && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errs.push(m.text()); });
if (seed) await ctx.addInitScript((d) => { if (!localStorage.getItem("learn-v1")) localStorage.setItem("learn-v1", d); }, readFileSync(seed, "utf8"));
for (const r of routes.split(",")) {
  const full = r.endsWith("!"), route = r.replace("!", "");
  await p.goto(S.url + "#" + route); await p.reload(); await p.waitForTimeout(1300);
  await p.screenshot({ path: `${out}/${route || "home"}-${width}-${theme}.png`, fullPage: full });
  const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); if (w[0] > w[1]) errs.push(`${route} 橫向超出：${w}`);
}
console.log(errs.length ? errs.join("\n") : "沒有錯誤"); await b.close(); S.close();
