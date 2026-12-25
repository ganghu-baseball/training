// Python 引擎：在背景執行 Pyodide，不會卡住畫面。
import { get, at, usePacked } from "./cache.js";
let py, box = {}, q = Promise.resolve();
const net = self.fetch.bind(self), say = (m) => postMessage(m);

const api = {
  async boot({ base, ver, root, packed }) {
    usePacked(packed);
    // Pyodide 自己會用 fetch 抓檔案，這裡換成有快取、有進度的版本
    self.fetch = (u, o) => {
      const url = String(u?.url || u);
      return url.startsWith(base) && /\.(wasm|whl|zip|json)$/.test(url) ? get(url, `${ver}/${url.slice(base.length)}`, (n) => say({ got: n })) : net(u, o);
    };
    const { loadPyodide } = await import(base + "pyodide.mjs");
    py = await loadPyodide({ indexURL: base, env: { HOME: "/work", LEARN_FONTS: "/fonts", MPLCONFIGDIR: "/tmp/mpl", TZ: "Asia/Taipei" }, stdout() {}, stderr() {} });
    py.FS.mkdirTree("/lib/learn"); py.FS.mkdirTree("/fonts"); py.FS.mkdirTree("/work");
    py.FS.writeFile("/lib/learn/learn_helpers.py", await (await net(at(root + "js/helpers.py"))).text());
    py.runPython(`import sys, os, json
sys.path.insert(0, "/lib/learn"); os.chdir("/work")
import learn_helpers as _h
_S = {}
def _go(kind, sess, src, chk="", setup=""):
    if kind == "check": r = _h.check(src, chk, setup)
    else: r = _h.run(src, _S.setdefault(sess, {"__name__": "__main__"}))
    return json.dumps(r, ensure_ascii=False, default=str)
def _warm(src):
    import re, importlib
    for m in dict.fromkeys(re.findall(r"^\\s*(?:from|import)\\s+([\\w.]+)", src, re.M)):
        try: importlib.import_module(m)
        except Exception: pass
    if "matplotlib" in sys.modules and not _h._HELP.get("mpl"): _h._setup_mpl()`);
    box.root = root;
  },
  // 只裝這段程式用得到的套件
  async need({ src, warm }) {
    let s = src;
    if (/\.plot\b|\.hist\(|\.boxplot\(/.test(s)) s += "\nimport matplotlib";
    const heavy = /\b(matplotlib|sklearn|statsmodels)\b/.test(s);
    let bad = "";
    await py.loadPackagesFromImports(s, { messageCallback() {}, errorCallback(m) { bad = m; } });
    if (bad) throw new Error(bad);
    if (heavy && !box.font && /matplotlib/.test(s)) {
      box.font = 1;
      for (const f of ["NotoSansTC.ttf", "NotoSansTC-Bold.ttf"]) py.FS.writeFile("/fonts/" + f, new Uint8Array(await (await get(box.root + "fonts/" + f, "font2/" + f, (n) => say({ got: n }))).arrayBuffer()));
    }
    if (warm) { const f = py.globals.get("_warm"); f(s); f.destroy(); }
  },
  async file({ name, url, bytes }) {
    if (!bytes && py.FS.analyzePath("/work/" + name).exists) return;
    py.FS.writeFile("/work/" + name, bytes || new Uint8Array(await (await net(url)).arrayBuffer()));
  },
  async run({ kind, sess, src, check, setup }) {
    let ast = src + "\n" + (setup || "") + "\n" + (check || "");
    try { await api.need({ src: ast }); } catch (e) { if (kind !== "check" && !/^\s*(import|from)\s/m.test(src)) throw e; box.miss = String(e.message || e); }
    const f = py.globals.get("_go"), r = f(kind, sess, src, check || "", setup || ""); f.destroy();
    return r;
  },
  reset({ sess }) { py.globals.set("_k", sess); py.runPython("_S.pop(_k, None)"); },
  vars({ sess }) { py.globals.set("_k", sess); return py.runPython("json.dumps(_h.variables(_S.get(_k, {})), ensure_ascii=False, default=str)"); },
  list() { return py.FS.readdir("/work").filter((f) => !f.startsWith(".")); },
  take({ name }) { return py.FS.readFile("/work/" + name); },
};

onmessage = ({ data: m }) => {
  q = q.then(async () => {
    try { say({ id: m.id, ok: await api[m.fn](m.arg || {}) }); }
    catch (e) { say({ id: m.id, err: String(e?.message || e) }); }
  });
};
