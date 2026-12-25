// 下載執行引擎，放進 engine/（不進版本庫）。用法：node tools/fetch_engines.mjs [npm 的 node_modules 路徑]
// Pyodide 和 webR 來自 npm 官方套件；Python 套件來自 Pyodide 官方 CDN，用鎖定檔裡的 SHA-256 逐一核對；
// R 套件來自 repo.r-wasm.org，打包成幾個套件包（由 tools/pack_r.py 處理）。
import { cpSync, mkdirSync, readFileSync, writeFileSync, existsSync, renameSync, readdirSync, statSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";
const root = path.resolve(import.meta.dirname, ".."), out = path.join(root, "engine"), mods = path.resolve(process.argv[2] || path.join(root, "node_modules"));
const PY = "314.0.8", R = "0.6.1", WANT = ["numpy", "pandas", "matplotlib", "scipy", "scikit-learn", "statsmodels"];
mkdirSync(path.join(out, "py"), { recursive: true }); mkdirSync(path.join(out, "r", "lib"), { recursive: true });

for (const f of ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip"]) cpSync(path.join(mods, "pyodide", f), path.join(out, "py", f));
const lock = JSON.parse(readFileSync(path.join(mods, "pyodide", "pyodide-lock.json"), "utf8")), keep = {};
const add = (n) => { if (keep[n]) return; keep[n] = lock.packages[n]; keep[n].depends.forEach(add); };
WANT.forEach(add);
if (!process.env.SKIP) for (const [n, p] of Object.entries(keep)) {
  const f = path.join(out, "py", p.file_name), good = () => existsSync(f) && createHash("sha256").update(readFileSync(f)).digest("hex") === p.sha256;
  if (!good()) {
    execFileSync("curl", ["-sSfL", "--retry", "3", "-o", f, `https://cdn.jsdelivr.net/pyodide/v${PY}/full/${p.file_name}`], { stdio: "inherit" });
    if (!good()) throw new Error(`${n} 的內容跟鎖定檔對不起來`);
  }
}
writeFileSync(path.join(out, "py", "pyodide-lock.json"), JSON.stringify({ info: lock.info, packages: keep }));

const d = path.join(mods, "webr", "dist");
for (const f of ["R.js", "R.wasm", "libRblas.so", "libRlapack.so", "webr.js"]) cpSync(path.join(d, f), path.join(out, "r", f));
cpSync(path.join(d, "webr-worker.js"), path.join(out, "r", "webr-core.js"));
cpSync(path.join(root, "js", "r.worker.js"), path.join(out, "r", "webr-worker.js"));
rmSync(path.join(out, "r", "vfs"), { recursive: true, force: true });
// 說明文件、翻譯、地圖投影這些用不到的大檔案不帶
cpSync(path.join(d, "vfs"), path.join(out, "r", "vfs"), { recursive: true, filter: (s) => !/(\/(help|doc|html|demo|translations|proj|gdal|tcltk|udunits)(\.data\.gz|\.js\.metadata)$)/.test(s) });

const libs = existsSync(path.join(out, "r", "lib", "libs.json")) ? JSON.parse(readFileSync(path.join(out, "r", "lib", "libs.json"), "utf8")) : {};
writeFileSync(path.join(out, "files.json"), JSON.stringify({ py: { ver: PY, base: "engine/py/" }, r: { ver: R, base: "engine/r/", libs } }));
const size = (p) => statSync(p).isDirectory() ? readdirSync(p).reduce((a, f) => a + size(path.join(p, f)), 0) : statSync(p).size;
for (const k of ["py", "r"]) console.log(k, (size(path.join(out, k)) / 1e6).toFixed(1) + " MB");
