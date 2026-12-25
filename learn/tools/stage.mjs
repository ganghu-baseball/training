// 準備發佈到 claude.ai 的資料夾：只放網頁會用到的檔案，並把平台讀不到的格式換掉（對應規則見 js/cache.js、js/r.worker.js）。
// 用法：node tools/stage.mjs <輸出資料夾>。最後印出分批上傳的清單（一次最多 256 個檔案、64 MB）。
import { cpSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import path from "node:path";
const root = path.resolve(import.meta.dirname, ".."), out = path.resolve(process.argv[2] || ""); if (!process.argv[2]) throw new Error("要給輸出資料夾");
rmSync(out, { recursive: true, force: true });

// 合法的 WebAssembly 模組：只有標頭和一個自訂區段，區段裡放原本的檔案
const pack = (data) => {
  const name = Buffer.from("learn-pack"), n = 1 + name.length + data.length, size = Buffer.from([0, 7, 14, 21, 28].map((s, i) => (n >>> s) & 127 | (i < 4 ? 128 : 0)));
  const m = Buffer.concat([Buffer.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 0]), size, Buffer.from([name.length]), name, data]);
  if (m.length - data.length !== 25 || !WebAssembly.validate(m)) throw new Error("包裝格式不對");
  return m;
};
const RULE = [
  [/^(tools\/|README\.md$|\.git|js\/r\.worker\.js$|engine\/r\/vfs\/etc\/ssl\/)|__pycache__|\.pyc$|^data\/.*\.png$|^node_modules\//, null],
  [/(asm|R)\.wasm$/, (b) => [".gz.pack.wasm", pack(gzipSync(b, { level: 9 }))]],
  [/\.(zip|whl|data\.gz|cache-\d+)$/, (b) => [".pack.wasm", pack(b)]],
  [/\.so$/, (b) => [".wasm", b]], [/\.js\.metadata$/, (b) => [".json", b]], [/\.conf$/, (b) => [".xml", b]],
  [/\.(py|R|TAG)$|\/DESCRIPTION$/, (b) => [".txt", b]],
  [/^engine\/files\.json$/, (b) => ["", JSON.stringify({ ...JSON.parse(b), packed: 1 })]],
  [/^engine\/r\/webr-worker\.js$/, (b) => ["", "self.learnPacked = 1;\n" + b]],
  [/\.(html|js|mjs|css|json|md|csv|txt|svg|png|webp|ttf|webmanifest)$/, (b) => ["", b]],
];
const files = [];
const walk = (d) => { for (const f of readdirSync(path.join(root, d))) { const p = path.posix.join(d, f); if (RULE[0][0].test(statSync(path.join(root, p)).isDirectory() ? p + "/" : p)) continue; statSync(path.join(root, p)).isDirectory() ? walk(p) : one(p); } };
function one(p) {
  const rule = RULE.slice(1).find(([re]) => re.test(p)); if (!rule) throw new Error("沒有規則可以處理：" + p);
  const [ext, data] = rule[1](readFileSync(path.join(root, p))), to = path.join(out, p + ext);
  mkdirSync(path.dirname(to), { recursive: true }); writeFileSync(to, data); files.push([p + ext, Buffer.byteLength(data)]);
}
walk("");
const part = (p) => p.startsWith("engine/py/") ? "py" : p.startsWith("engine/r/") ? "r" : "app", sum = {};
for (const [p, n] of files) { const k = part(p); (sum[k] ||= [0, 0])[0]++; sum[k][1] += n; }
writeFileSync(out + ".list.json", JSON.stringify(Object.fromEntries(Object.keys(sum).map((k) => [k, files.filter(([p]) => part(p) === k).map(([p]) => ({ as: p, path: path.join(out, p) }))]))));
for (const [k, [c, n]] of Object.entries(sum)) console.log(`${k}：${c} 個檔案，${(n / 1048576).toFixed(1)} MB`);
