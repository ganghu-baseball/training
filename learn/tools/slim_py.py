"""把 Pyodide 的標準函式庫和套件先編譯成 .pyc，拿掉測試和開發用的檔案，讓瀏覽器載入更快。

用法：<Python 3.14> -I tools/slim_py.py <engine/py 資料夾>
要用和 Pyodide 相同版號（3.14）的 Python 執行，編譯出來的檔案才讀得進去。授權檔案都保留。
"""
import hashlib, importlib.util, io, json, marshal, os, re, sys, zipfile

if sys.version_info[:2] != (3, 14): raise SystemExit(f"需要 Python 3.14，現在是 {sys.version.split()[0]}")
DROP = re.compile(r"(^|/)(tests?|testing/tests|sphinxext|_pyinstaller)/|\.(pyi|pyx|pxd|pxi|tp|h|hpp|c|cpp|a|in|build|f|f90|pyc|typed)$|/sample_data/|^statsmodels/(datasets/[^/]+/.*\.(csv|txt|dat)|sandbox/.*\.(csv|txt))$")
KEEP = re.compile(r"dist-info/|licen[cs]e|copying", re.I)


def pyc(src: bytes, name: str) -> bytes:
    code = compile(src, name, "exec", dont_inherit=True, optimize=0)
    return importlib.util.MAGIC_NUMBER + (1).to_bytes(4, "little") + importlib.util.source_hash(src) + marshal.dumps(code)     # 1 = 用雜湊、不檢查原始檔


def slim(path: str, prefix: str) -> None:
    out, n = io.BytesIO(), 0
    with zipfile.ZipFile(path) as z, zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as w:
        for i in z.infolist():
            if i.is_dir() or (DROP.search(i.filename) and not KEEP.search(i.filename)): continue
            data, name = z.read(i), i.filename
            if name.endswith(".py"):
                try: data, name, n = pyc(data, prefix + name), name[:-3] + ".pyc", n + 1
                except SyntaxError: pass                                  # 少數範本檔不是合法的 Python，照原樣留著
            info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0)); info.compress_type = zipfile.ZIP_DEFLATED; info.external_attr = i.external_attr
            w.writestr(info, data)
    old = os.path.getsize(path); open(path, "wb").write(out.getvalue())
    print(f"{os.path.basename(path)[:34]:36}{old / 1e6:6.2f} → {len(out.getvalue()) / 1e6:5.2f} MB，編譯 {n} 個檔案", flush=True)


root = sys.argv[1]; lock = json.load(open(os.path.join(root, "pyodide-lock.json"), encoding="utf-8"))
if lock.get("slim"): raise SystemExit("已經處理過了")
slim(os.path.join(root, "python_stdlib.zip"), "/lib/python314.zip/")
for p in lock["packages"].values():
    f = os.path.join(root, p["file_name"]); slim(f, "/lib/python3.14/site-packages/"); p["sha256"] = hashlib.sha256(open(f, "rb").read()).hexdigest()
lock["slim"] = 1; json.dump(lock, open(os.path.join(root, "pyodide-lock.json"), "w"), separators=(",", ":"))
