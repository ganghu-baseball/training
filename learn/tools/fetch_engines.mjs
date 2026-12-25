// 下載執行引擎，放進 engine/（不進版本庫）。用法：先在 tools/ 執行 npm ci，再執行 node tools/fetch_engines.mjs
// Pyodide 和 webR 來自 npm 官方套件；Python 套件來自 Pyodide 官方 CDN，用鎖定檔裡的 SHA-256 逐一核對；
// R 套件來自 repo.r-wasm.org，打包成幾個套件包（由 tools/pack_r.py 處理）。
// Python 的部分會先編譯成 .pyc（由 tools/slim_py.py 處理，要用 Python 3.14）。
import { cpSync, mkdirSync, readFileSync, writeFileSync, existsSync, renameSync, readdirSync, statSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
const root = path.resolve(import.meta.dirname, ".."), out = path.join(root, "engine"), mods = path.resolve(process.argv[2] || path.join(root, "tools", "node_modules"));
const PY = "314.0.8", R = "0.6.1", WANT = ["numpy", "pandas", "matplotlib", "scipy", "scikit-learn", "statsmodels"];
const run = promisify(execFile);
mkdirSync(path.join(out, "py"), { recursive: true }); mkdirSync(path.join(out, "r", "lib"), { recursive: true });

for (const f of ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip"]) cpSync(path.join(mods, "pyodide", f), path.join(out, "py", f));
const lock = JSON.parse(readFileSync(path.join(mods, "pyodide", "pyodide-lock.json"), "utf8")), keep = {};
const add = (n) => { if (keep[n]) return; keep[n] = lock.packages[n]; keep[n].depends.forEach(add); };
WANT.forEach(add);
if (!process.env.SKIP) await Promise.all(Object.entries(keep).map(async ([n, p]) => {
  const f = path.join(out, "py", p.file_name), good = () => existsSync(f) && createHash("sha256").update(readFileSync(f)).digest("hex") === p.sha256;
  if (good()) return;
  await run("curl", ["-sSfL", "--retry", "3", "-o", f, `https://cdn.jsdelivr.net/pyodide/v${PY}/full/${p.file_name}`]);
  if (!good()) throw new Error(`${n} 的內容跟鎖定檔對不起來`);
}));
writeFileSync(path.join(out, "py", "pyodide-lock.json"), JSON.stringify({ info: lock.info, packages: keep }));

// 用同版號的 Python 先編譯，啟動和載入會快三倍；沒有 3.14 也能用，只是慢一點
const p314 = process.env.PY314 || "python3.14"; let ver = PY;
try { execFileSync(p314, ["-I", path.join(root, "tools", "slim_py.py"), path.join(out, "py")], { stdio: "inherit" }); } catch { console.log("沒有編譯：找不到 Python 3.14（可以用 PY314=路徑 指定）"); }
{ const x = createHash("sha256"); for (const f of ["pyodide-lock.json", "python_stdlib.zip"]) x.update(readFileSync(path.join(out, "py", f))); ver += "-" + x.digest("hex").slice(0, 6); }

const d = path.join(mods, "webr", "dist");
for (const f of ["R.js", "R.wasm", "libRblas.so", "libRlapack.so", "webr.js"]) cpSync(path.join(d, f), path.join(out, "r", f));
cpSync(path.join(mods, "webr", "LICENSE.md"), path.join(out, "r", "LICENSE.md"));
cpSync(path.join(d, "webr-worker.js"), path.join(out, "r", "webr-core.js"));
cpSync(path.join(root, "js", "r.worker.js"), path.join(out, "r", "webr-worker.js"));
rmSync(path.join(out, "r", "vfs"), { recursive: true, force: true });
// 說明文件、翻譯、地圖投影這些用不到的大檔案不帶
cpSync(path.join(d, "vfs"), path.join(out, "r", "vfs"), { recursive: true, filter: (s) => !/(\/(help|doc|html|demo|translations|proj|gdal|tcltk|udunits)(\.data\.gz|\.js\.metadata)$)/.test(s) });

if (!process.env.SKIP) execFileSync("python3", ["-I", path.join(root, "tools", "pack_r.py"), path.join(out, "r", "lib"), ...(process.env.TGZ ? [process.env.TGZ] : [])], { stdio: "inherit" });
const libs = existsSync(path.join(out, "r", "lib", "libs.json")) ? JSON.parse(readFileSync(path.join(out, "r", "lib", "libs.json"), "utf8")) : {};
writeFileSync(path.join(out, "files.json"), JSON.stringify({ py: { ver, base: "engine/py/" }, r: { ver: R, base: "engine/r/", libs } }));
const size = (p) => statSync(p).isDirectory() ? readdirSync(p).reduce((a, f) => a + size(path.join(p, f)), 0) : statSync(p).size;
for (const k of ["py", "r"]) console.log(k, (size(path.join(out, k)) / 1e6).toFixed(1) + " MB");
