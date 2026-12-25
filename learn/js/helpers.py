# 平台的 Python 執行與批改函式庫。瀏覽器（Pyodide）和 tools/verify.py 用同一份。
import ast, builtins, difflib, io, json, os, re, sys, traceback, warnings

NAME = "你的程式"
_HELP = {}
_res = []


class _Stop(Exception):
    pass


def _short(v, n=80):
    if type(v).__module__ == "numpy" and getattr(v, "ndim", 1) == 0:
        v = v.item()
    try:
        s = f"{v:.4g}" if isinstance(v, float) else repr(v)
    except Exception:
        s = f"<{type(v).__name__}>"
    s = re.sub(r"\s+", " ", s)
    return s if len(s) <= n else s[: n - 1] + "…"


# ── 批改用的小工具（@check 裡面可以直接叫）──────────────────────────────

def _rec(good, msg):
    _res.append([bool(good), msg])
    return bool(good)


def ok(cond, good, bad=None):
    """條件成立就過關。good：過關時的說明；bad：沒過時給學生看的提示。"""
    return _rec(cond, good if cond else (bad or good))


def need(name, kind=None):
    """變數一定要存在，不存在就停在這裡。"""
    ns = _HELP["ns"]
    if name not in ns:
        near = difflib.get_close_matches(name, [k for k in ns if not k.startswith("_")], 1, 0.6)
        _rec(False, f"找不到 {name}" + (f"，你是不是寫成 {near[0]} 了？" if near else "，請把結果存進這個名字"))
        raise _Stop
    v = ns[name]
    if v is Ellipsis:
        _rec(False, f"{name} 還是 ...，把 ... 換成你的答案")
        raise _Stop
    if kind is not None and not isinstance(v, kind):
        want = kind.__name__ if isinstance(kind, type) else "／".join(k.__name__ for k in kind)
        _rec(False, f"{name} 應該是 {want}，現在是 {type(v).__name__}")
        raise _Stop
    return v


def _plain(v):
    if hasattr(v, "to_list"):
        return v.to_list()
    if hasattr(v, "tolist"):
        return v.tolist()
    return v


def _same(a, b, tol):
    a, b = _plain(a), _plain(b)
    if isinstance(b, bool) or isinstance(a, bool):
        return a == b and isinstance(a, bool) == isinstance(b, bool)
    if isinstance(b, (int, float)) and isinstance(a, (int, float)):
        return (a != a and b != b) or abs(a - b) <= tol
    if isinstance(b, (list, tuple)) and isinstance(a, (list, tuple)):
        return len(a) == len(b) and all(_same(x, y, tol) for x, y in zip(a, b))
    if isinstance(b, dict) and isinstance(a, dict):
        return set(a) == set(b) and all(_same(a[k], b[k], tol) for k in b)
    try:
        return bool(a == b)
    except Exception:
        return False


def eq(name, want, tol=1e-6, msg=None):
    """name 是變數名稱（字串）或直接給值。"""
    v = need(name) if isinstance(name, str) and name.isidentifier() else name
    label = name if isinstance(name, str) and name.isidentifier() else "結果"
    good = _same(v, want, tol)
    return _rec(good, msg or (f"{label} 正確：{_short(v)}" if good else f"{label} 現在是 {_short(v)}，跟答案不一樣"))


def fn(name, args, want, tol=1e-6):
    """叫學生寫的函式，比對回傳值。"""
    f = need(name)
    if not callable(f):
        _rec(False, f"{name} 要是一個函式，用 def {name}(...): 開頭")
        raise _Stop
    args = args if isinstance(args, tuple) else (args,)
    shown = f"{name}({', '.join(_short(a, 40) for a in args)})"
    try:
        got = f(*args)
    except Exception as e:
        _rec(False, f"{shown} 執行時出錯：{type(e).__name__}: {e}")
        raise _Stop
    if got is None and want is not None:
        _rec(False, f"{shown} 沒有回傳東西，函式最後要有 return")
        raise _Stop
    good = _same(got, want, tol)
    return _rec(good, f"{shown} → {_short(got)}" if good else f"{shown} 得到 {_short(got)}，應該是 {_short(want)}")


def printed(*texts):
    out = re.sub(r"\s+", "", _HELP["out"])
    good = True
    for t in texts:
        hit = re.sub(r"\s+", "", str(t)) in out
        good &= _rec(hit, f"印出了「{t}」" if hit else f"畫面上還沒看到「{t}」")
    return good


def uses(pattern, what):
    """程式裡要用到某個寫法。"""
    src = re.sub(r"#.*", "", _HELP["src"])
    hit = re.search(pattern, src) is not None
    return _rec(hit, f"有用到 {what}" if hit else f"這題要練習用 {what}")


def tbl(name, rows=None, cols=None):
    """name 要是資料表；可以順便檢查列數和欄位。"""
    d = need(name)
    if not hasattr(d, "columns"):
        _rec(False, f"{name} 應該是資料表（DataFrame），現在是 {type(d).__name__}")
        raise _Stop
    miss = [c for c in (cols or []) if c not in d.columns]
    if miss:
        _rec(False, f"{name} 少了欄位 {', '.join(miss)}；現在有 {', '.join(map(str, d.columns))}")
        raise _Stop
    if rows is not None and len(d) != rows:
        _rec(False, f"{name} 應該有 {rows} 列，現在有 {len(d)} 列")
        raise _Stop
    _rec(True, f"{name}：{len(d)} 列 × {len(d.columns)} 欄")
    return d


def cell(name, i, col, want, tol=1e-6):
    d = need(name)
    v = d[col].iloc[i]
    good = _same(v, want, tol)
    return _rec(good, f"第 {i + 1} 列的 {col} 是 {_short(want)}" if good else f"第 {i + 1} 列的 {col} 現在是 {_short(v)}，跟答案不一樣")


def col(name, c, want, tol=1e-6, msg=None):
    """整欄比對，兩邊都是空值也算相同。want 可以是另一個欄位算出來的結果。"""
    import pandas as pd
    d = need(name)
    if not hasattr(d, "columns") or c not in d.columns:
        _rec(False, f"{name} 裡還沒有 {c} 這一欄")
        raise _Stop
    a, b = d[c].reset_index(drop=True), pd.Series(want).reset_index(drop=True)
    if len(a) != len(b):
        return _rec(False, f"{name} 應該有 {len(b)} 列，現在有 {len(a)} 列")
    if pd.api.types.is_numeric_dtype(b) and not pd.api.types.is_bool_dtype(b):
        a = pd.to_numeric(a, errors="coerce")
        same = (a.isna() & b.isna()) | ((a - b).abs() <= tol) | (a == b)
    else:
        same = (a.isna() & b.isna()) | (a.astype(str) == b.astype(str))
    if same.all():
        return _rec(True, f"{c} 這一欄 {len(b):,} 列都正確")
    i = int((~same).to_numpy().argmax())
    return _rec(False, f"{c} 有 {int((~same).sum()):,} 列不對，例如第 {i + 1} 列現在是 {_short(d[c].iloc[i])}，應該是 {_short(b.iloc[i])}" + (f"。{msg}" if msg else ""))


def fig(kind=None):
    """拿到學生畫的最後一張圖的座標軸。"""
    axes = [a for f in _HELP.get("figs", []) for a in f.axes]
    if not axes:
        _rec(False, "還沒有畫出圖來")
        raise _Stop
    return axes[0]


# ── 錯誤訊息的白話說明 ──────────────────────────────────────────────

_CJK = {"，": ",", "。": ".", "：": ":", "；": ";", "（": "(", "）": ")", "「": '"', "」": '"', "“": '"', "”": '"', "‘": "'", "’": "'", "＝": "=", "　": " ", "＋": "+", "－": "-", "！": "!", "＜": "<", "＞": ">"}


def _explain(e, src, ns):
    t, m = type(e).__name__, str(e)
    lines = src.split("\n")
    if isinstance(e, SyntaxError):
        ln = (lines[e.lineno - 1] if e.lineno and e.lineno <= len(lines) else "") or ""
        code = re.sub(r"(\"[^\"]*\"|'[^']*'|#.*)", "", ln)
        full = [c for c in code if c in _CJK]
        if full:
            return f"這一行有全形符號「{full[0]}」。程式只認得半形的 {_CJK[full[0]]}，把輸入法切到英文再打一次。"
        if isinstance(e, IndentationError):
            if "expected an indented block" in m:
                return "冒號 : 的下一行要往右縮 4 格，告訴 Python 哪幾行屬於它。"
            if "unexpected indent" in m:
                return "這一行前面多了空格。沒有要歸在別人底下的程式，要從最左邊開始寫。"
            return "這一行的縮排跟上下不一致，同一組的程式要對齊同一條線。"
        if "was never closed" in m:
            return "有括號只開沒關。從這一行開始數，每個 ( [ { 都要有另一半。"
        if "unterminated string" in m:
            return "文字的引號只有開頭沒有結尾，補上另一個引號。"
        if "expected ':'" in m:
            return "if、for、def 這幾種開頭的行，最後要加冒號 :。"
        if "Maybe you meant '=='" in m or "cannot assign to" in m:
            return "= 是「存進去」，== 才是「有沒有相等」。變數名稱要寫在 = 的左邊。"
        if "forgot a comma" in m:
            return "兩個東西中間少了逗號或運算符號。"
        if "unmatched" in m:
            return "右括號比左括號多，刪掉多的那一個，或補上前面缺的。"
        return "Python 看不懂這一行的寫法。常見原因：少了括號、引號、冒號或逗號，也可能是上一行沒寫完。"
    if "ellipsis" in m.lower():
        return "程式裡還有 ... 沒有換掉，把它改成你的答案。"
    if isinstance(e, ModuleNotFoundError):
        return f"沒有 {e.name} 這個套件。先檢查有沒有拼錯；在自己的電腦上要先 pip install {e.name}。"
    if isinstance(e, NameError):
        n = getattr(e, "name", None) or (re.findall(r"'([^']+)'", m) or [""])[0]
        pool = [k for k in list(ns) + dir(builtins) if not k.startswith("_")]
        near = difflib.get_close_matches(n, pool, 1, 0.6)
        tail = f"最像的名字是 {near[0]}，是不是打錯了？" if near else "如果它是文字，要加引號；如果是變數，要先用 = 存過才能用。"
        return f"Python 不認得「{n}」這個名字。{tail}"
    if isinstance(e, KeyError):
        k = e.args[0] if e.args else ""
        cols = next((list(map(str, v.columns)) for v in ns.values() if hasattr(v, "columns") and hasattr(v, "iloc")), [])
        near = difflib.get_close_matches(str(k), cols, 1, 0.5)
        tail = f"最像的欄位是「{near[0]}」。" if near else (f"現在有的欄位：{'、'.join(cols[:14])}{'…' if len(cols) > 14 else ''}。" if cols else "用 .keys() 看看有哪些鍵。")
        return f"找不到「{k}」這個欄位或鍵，大小寫和空格都要一模一樣。{tail}"
    if isinstance(e, FileNotFoundError):
        have = [f for f in os.listdir(".") if f.endswith((".csv", ".json"))]
        near = difflib.get_close_matches(str(e.filename or ""), have, 1, 0.5)
        return "找不到這個檔案。" + (f"是不是要打開 {near[0]}？" if near else f"現在可以用的檔案：{'、'.join(sorted(have))}")
    if isinstance(e, ZeroDivisionError):
        return "除以 0 了。算比率之前先確認分母不是 0，例如 0 打數的人不能算打擊率。"
    if isinstance(e, IndexError):
        return "位置超出範圍。清單從 0 開始數，有 5 個東西時，最後一個是 [4] 或 [-1]。"
    if isinstance(e, AttributeError):
        near = getattr(e, "obj", None)
        return "這種資料沒有這個功能或欄位，可能拼錯了，也可能它不是你以為的型態。" + (f"它現在是 {type(near).__name__}，可以用 type() 檢查。" if near is not None else "")
    if isinstance(e, TypeError):
        if "can only concatenate str" in m or ("unsupported operand" in m and "'str'" in m):
            return "把文字和數字直接拿來算了。先用 float() 或 int() 把文字轉成數字，或用 f-string 把數字放進句子。"
        if "not callable" in m:
            return "你在不是函式的東西後面加了 ( )。可能是變數名稱跟函式撞名，或中間少了運算符號。"
        if "missing" in m and "argument" in m:
            return "函式少給了參數，看看括號裡還缺哪一個。"
        if "takes" in m and "argument" in m:
            return "給函式的東西數量不對，跟定義時的參數對一下。"
        if "NoneType" in m:
            return "有個東西是 None（空的）。常見原因是函式忘了 return，或前一步沒有結果。"
        return "資料型態不對，例如拿文字去做數字的事。用 type() 看看每個東西是什麼。"
    if isinstance(e, ValueError):
        if "could not convert string to float" in m or "invalid literal for int" in m:
            return "這段文字沒辦法直接變成數字，裡面可能有單位、空白或逗號，要先清掉。"
        if "truth value of a" in m:
            return "資料表的條件要用 &（而且）和 |（或者），不能用 and、or；每個條件外面各加一組括號。"
        if "must be same length" in m or "Length of values" in m or "same first dimension" in m:
            return "兩邊的資料數量不一樣，先用 len() 看看各有幾筆。"
        return "型態是對的，但內容不合規定。讀一下最後一行英文，通常會說是哪個值有問題。"
    if isinstance(e, AssertionError):
        return "程式裡的檢查站（assert）擋下來了：它後面的條件不成立。先看冒號後面的說明，再回頭檢查資料。"
    if t in ("DatabaseError", "OperationalError"):
        near = re.findall(r'near "([^"]+)"', m)
        return "資料庫看不懂這句 SQL" + (f"，問題出在「{near[0]}」附近。檢查逗號、引號和關鍵字的順序。" if near else "。檢查表格和欄位的名字，還有關鍵字的順序。")
    if isinstance(e, KeyboardInterrupt):
        return "已經停止。"
    return "讀最後一行英文：冒號前面是錯誤種類，後面是原因。看不懂可以按「問助教」。"


def _error(e, src, ns):
    line = None
    if isinstance(e, SyntaxError):
        line = e.lineno
        text = f"{type(e).__name__}: {e.msg}"
    else:
        for f in traceback.extract_tb(e.__traceback__):
            if f.filename == NAME:
                line = f.lineno
        last = traceback.format_exception_only(type(e), e)[-1].strip()
        text = last if len(last) < 600 else last[:600] + "…"
    lines = src.split("\n")
    code = lines[line - 1].strip() if line and 0 < line <= len(lines) else ""
    return {"type": type(e).__name__, "text": text, "line": line, "code": code, "zh": _explain(e, src, ns)}


# ── 執行 ───────────────────────────────────────────────────────

def _show(v):
    if v is None:
        return None
    mod = type(v).__module__
    if mod.startswith("pandas") and hasattr(v, "to_html"):
        n = len(v)
        html = v.to_html(max_rows=16, border=0, na_rep="NaN")
        return {"html": html, "note": f"{n:,} 列 × {len(v.columns)} 欄" if n > 16 else ""}
    if mod.startswith("pandas") and hasattr(v, "to_frame") and hasattr(v, "index") and hasattr(v, "iloc"):
        d = v.to_frame(name=v.name if v.name is not None else "值")
        return {"html": d.to_html(max_rows=16, border=0, na_rep="NaN"), "note": f"{len(v):,} 筆" if len(v) > 16 else ""}
    if mod.startswith("matplotlib"):
        return None
    if isinstance(v, (list, tuple)) and v and all(type(x).__module__.startswith("matplotlib") for x in v):
        return None
    s = repr(v)
    return {"text": s if len(s) < 6000 else s[:6000] + "…"}


def _setup_mpl():
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib import font_manager
    d = os.environ.get("LEARN_FONTS", "/fonts")
    for f in ("NotoSansTC.ttf", "NotoSansTC-Bold.ttf"):
        if os.path.exists(os.path.join(d, f)):
            font_manager.fontManager.addfont(os.path.join(d, f))
            plt.rcParams["font.family"] = ["Noto Sans TC", "DejaVu Sans"]
    plt.rcParams.update({"axes.unicode_minus": False, "figure.figsize": (6.4, 4.2), "figure.dpi": 100, "axes.spines.top": False, "axes.spines.right": False, "font.size": 11})
    plt.show = lambda *a, **k: None
    _HELP["mpl"] = True


def run(src, ns, want_images=True):
    """像 Jupyter 一樣執行：最後一行如果是運算式就顯示它的值。"""
    out = {"stdout": "", "value": None, "error": None, "images": []}
    buf, old = io.StringIO(), (sys.stdout, sys.stderr)
    _HELP["figs"] = []
    if re.search(r"\bmatplotlib\b|\bplt\b|\.plot\b|\.hist\b", src) and not _HELP.get("mpl"):
        try:
            _setup_mpl()
        except ImportError:
            pass
    sys.stdout = sys.stderr = buf
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            tree = ast.parse(src, NAME)
            last = tree.body.pop() if tree.body and isinstance(tree.body[-1], ast.Expr) else None
            exec(compile(tree, NAME, "exec"), ns)
            if last is not None:
                v = eval(compile(ast.Expression(last.value), NAME, "eval"), ns)
                out["value"] = _show(v)
    except _Stop:
        raise
    except BaseException as e:
        out["error"] = _error(e, src, ns)
    finally:
        sys.stdout, sys.stderr = old
    text = buf.getvalue()
    out["stdout"] = text if len(text) < 40000 else text[:40000] + "\n…（太長，只顯示前面）"
    if "matplotlib.pyplot" in sys.modules:
        plt = sys.modules["matplotlib.pyplot"]
        _HELP["figs"] = [plt.figure(n) for n in plt.get_fignums()]
        if want_images:
            import base64
            for f in _HELP["figs"][:6]:
                b = io.BytesIO()
                try:
                    plain = tuple(f.get_facecolor()[:3]) == (1.0, 1.0, 1.0)      # 有底色的當成圖卡，照原尺寸不裁邊
                    f.savefig(b, format="png", dpi=max(170, f.dpi), bbox_inches="tight" if plain else None, facecolor=f.get_facecolor())
                    out["images"].append(base64.b64encode(b.getvalue()).decode())
                except Exception as e:
                    out["error"] = out["error"] or _error(e, src, ns)
        plt.close("all")
    return out


def check(src, check_src, setup, want_images=True):
    """跑學生的程式，再跑檢查。回傳執行結果加上每一項檢查的對錯。"""
    global _res
    ns = {"__name__": "__main__"}
    if setup:
        pre = run(setup, ns, False)
        if pre["error"]:
            return pre | {"checks": [], "passed": False}
    r = run(src, ns, want_images)
    if r["error"]:
        return r | {"checks": [], "passed": False}
    _res = []
    _HELP.update(ns=ns, out=r["stdout"] + ("\n" + (r["value"].get("text") or r["value"].get("html") or "") if r["value"] else ""), src=src)
    tools = dict(ok=ok, need=need, eq=eq, fn=fn, printed=printed, uses=uses, tbl=tbl, cell=cell, col=col, fig=fig, src=src, out=_HELP["out"])
    env = {**ns, **tools}
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            exec(compile(check_src, "check", "exec"), env)
    except _Stop:
        pass
    except Exception as e:
        _res.append([False, f"還不能檢查這一題：{type(e).__name__}: {e}"])
    r["checks"] = _res
    r["passed"] = bool(_res) and all(x[0] for x in _res)
    return r


def variables(ns):
    """列出目前有哪些變數，給練習場的變數表用。"""
    rows = []
    for k, v in list(ns.items()):
        if k.startswith("_") or type(v).__name__ in ("module", "function", "type", "builtin_function_or_method"):
            continue
        shape = f"{len(v):,} 列 × {len(v.columns)} 欄" if hasattr(v, "columns") and hasattr(v, "iloc") else (f"{len(v):,} 筆" if hasattr(v, "__len__") and not isinstance(v, str) else "")
        rows.append([k, type(v).__name__, shape or _short(v, 40)])
    return rows
