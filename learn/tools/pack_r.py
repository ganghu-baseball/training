"""把課程要用的 R 套件（webR 版）打包成幾個檔案，瀏覽器用到哪一包才下載哪一包。

用法：python3 -I tools/pack_r.py <輸出資料夾> [下載暫存資料夾]
來源：https://repo.r-wasm.org（webR 官方套件庫），每個檔案都用 PACKAGES 裡的 MD5 核對。
輸出：<名稱>.data.gz（所有檔案接在一起）、<名稱>.json（每個檔案的位置）、libs.json（哪一包裝了哪些套件）。
"""
import concurrent.futures as cf, gzip, hashlib, io, json, os, re, subprocess, sys, tarfile

REPO = "https://repo.r-wasm.org/bin/emscripten/contrib/4.6"
# 名稱 → (要裝的套件, 需要哪些別包)。相依的套件會自動補進第一個用到它的包。
GROUPS = {
    "core": ("dplyr readr tibble", []),
    "tidy": ("tidyr stringr purrr lubridate", ["core"]),
    "plot": ("ggplot2 scales", ["core"]),
    "json": ("jsonlite", []),
    "model": ("broom", ["core", "tidy"]),
    "mixed": ("lme4", []),
    "db": ("DBI RSQLite dbplyr", ["core", "tidy"]),
}
# 執行時用不到：說明文件、範例、標頭檔、測試
SKIP = re.compile(r"^[^/]+/(help|html|doc|include|demo|tests|tinytest|examples|po|sparselib|announce|bench|example-code|REFERENCES\.bib|NEWS(\.md|\.Rd)?|INDEX|CITATION|MD5|Meta/(hsearch|links|demo|vignette|Rd)\.rds)(/|$)")
BASE = set("R base methods utils stats graphics grDevices datasets tools parallel compiler splines stats4 grid tcltk".split())

out, tmp = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "node_modules", ".r-packages")
os.makedirs(out, exist_ok=True); os.makedirs(tmp, exist_ok=True)
curl = lambda url, to: subprocess.run(["curl", "-sSf", "--retry", "3", "--max-time", "120", "-o", to, url], check=True)

index = os.path.join(tmp, "PACKAGES"); curl(f"{REPO}/PACKAGES", index)
db = {}
for block in open(index, encoding="utf-8").read().split("\n\n"):
    d = dict(x.split(": ", 1) for x in re.sub(r"\n\s+", " ", block).split("\n") if ": " in x)
    if "Package" in d: db[d["Package"]] = d

def needs(p, seen):
    if p in BASE or p in seen: return seen
    seen.append(p)
    for x in ",".join(db[p].get(f, "") for f in ("Depends", "Imports")).split(","):
        name = re.split(r"[\s(]", x.strip())[0]
        if name: needs(name, seen)
    return seen

def fetch(p):
    f = os.path.join(tmp, f"{p}_{db[p]['Version']}.tgz")
    good = lambda: os.path.exists(f) and hashlib.md5(open(f, "rb").read()).hexdigest() == db[p]["MD5sum"]
    if not good(): curl(f"{REPO}/{os.path.basename(f)}", f)
    if not good(): raise SystemExit(f"{p} 的內容和 PACKAGES 的 MD5 不符")
    return f

placed, libs = set(), {}
for name, (want, deps) in GROUPS.items():
    pkgs = []
    for p in want.split(): needs(p, pkgs)
    pkgs = [p for p in pkgs if p not in placed]; placed |= set(pkgs)
    with cf.ThreadPoolExecutor(8) as ex: files = list(ex.map(fetch, pkgs))
    data, meta, cut = io.BytesIO(), [], 0
    for f in files:
        with tarfile.open(f) as t:
            for m in t:
                if not m.isfile(): continue
                path = m.name.removeprefix("./")
                if SKIP.match(path) or ".." in path.split("/") or path.startswith("/"): cut += m.size; continue
                a = data.tell(); data.write(t.extractfile(m).read()); meta.append({"filename": "/" + path, "start": a, "end": data.tell()})
    raw = data.getvalue(); z = gzip.compress(raw, 9, mtime=0)
    open(os.path.join(out, name + ".data.gz"), "wb").write(z)
    json.dump({"files": meta, "remote_package_size": len(raw)}, open(os.path.join(out, name + ".json"), "w"), separators=(",", ":"))
    libs[name] = {"pkgs": sorted(pkgs), "needs": deps, "v": hashlib.sha256(z).hexdigest()[:8]}
    print(f"{name}: {len(pkgs)} 個套件，{len(meta)} 個檔案，{len(raw) / 1e6:.1f} MB → 壓縮後 {len(z) / 1e6:.1f} MB（去掉 {cut / 1e6:.1f} MB）", flush=True)
json.dump(libs, open(os.path.join(out, "libs.json"), "w"), ensure_ascii=False, separators=(",", ":"))
