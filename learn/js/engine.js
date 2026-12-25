// 執行引擎：把 Python（Pyodide）和 R（webR）包成同一種用法。
// 有自備的 engine/ 資料夾就用自己的檔案，沒有就向官方 CDN 要。
import { get, prune, at, usePacked, open } from "./cache.js";
const root = new URL("../", import.meta.url).href;
let man;
export const manifest = () => man ||= fetch(root + "engine/files.json").then((r) => r.ok ? r.json() : null).catch(() => null).then((m) => { usePacked(m?.packed); return m; });
const CDN = { py: "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/", r: "https://webr.r-wasm.org/v0.6.1/" };
const VER = { py: "py314.0.8", r: "r0.6.1" };
const small = () => matchMedia("(pointer:coarse)").matches;

class Engine extends EventTarget {
  constructor(lang) { super(); this.lang = lang; this.name = lang === "py" ? "Python" : "R"; this.state = "off"; this.got = 0; this.epoch = 0; this.note = ""; this.q = Promise.resolve(); }
  set(state, note = "") { this.state = state; this.note = note; this.dispatchEvent(new Event("state")); }
  bytes(n) { this.got += n; this.dispatchEvent(new Event("state")); }
  boot() {
    if (small()) (this.lang === "py" ? engines.r : engines.py).close();        // 手機記憶體有限，一次只開一個
    return this.booting ||= (this.set("load"), this._boot()).then(() => this.set("on"), (e) => { this.booting = null; this.set("fail", String(e.message || e)); throw e; });
  }
  // 工作排隊做；停止時，還沒做完的全部作廢
  job(fn) {
    const ep = this.epoch;
    const p = this.q.then(async () => {
      if (ep !== this.epoch) throw new Stopped();
      await this.boot();
      if (ep !== this.epoch) throw new Stopped();
      this.set("run");
      try { return await Promise.race([fn(), new Promise((_, no) => { this.abort = no; })]); }
      finally { if (this.state === "run") this.set("on"); }
    });
    this.q = p.catch(() => {});
    return p;
  }
  close() { if (this.state === "off") return; this.epoch++; this.booting = null; this._close(); this.abort?.(new Stopped()); this.q = Promise.resolve(); this.set("off"); }
  stop() { this.close(); this.boot().catch(() => {}); }

  // files：課程資料檔名。引擎重開後要重新放一次。
  async files(names) { for (const n of names || []) await this._file(n, root + "data/" + n); }
  // 趁學習者在讀課文，先把這一課會用到的套件載好
  prepare({ src = "", files = [] } = {}) { return this.job(async () => { await this.files(files); await this._need(src, true); }); }
  run(o) { return this.job(async () => { await this.files(o.files); return this._run({ kind: "run", ...o }); }); }
  check(o) { return this.job(async () => { await this.files(o.files); return this._run({ kind: "check", ...o }); }); }
}
export class Stopped extends Error { constructor() { super("已停止"); this.stopped = true; } }

class Py extends Engine {
  constructor() { super("py"); this.wait = new Map(); this.n = 0; }
  call(fn, arg, move) { return new Promise((ok, no) => { const id = ++this.n; this.wait.set(id, { ok, no }); this.w.postMessage({ id, fn, arg }, move || []); }); }
  async _boot() {
    const m = await manifest(), base = m?.py ? root + m.py.base : CDN.py, ver = m?.py ? "py" + m.py.ver : VER.py; await prune(ver).catch(() => {});
    this.w = new Worker(new URL("./py.worker.js", import.meta.url), { type: "module" });
    this.w.onmessage = ({ data }) => {
      if (data.got) return this.bytes(data.got);
      const p = this.wait.get(data.id); this.wait.delete(data.id);
      if (p) "err" in data ? p.no(new Error(data.err)) : p.ok(data.ok);
    };
    const dead = new Promise((_, no) => { this.w.onerror = (e) => no(new Error(e.message || "Python 沒有啟動")); });
    await Promise.race([this.call("boot", { base, ver, root, packed: m?.packed }), dead]);
  }
  _close() { this.w?.terminate(); this.w = null; for (const p of this.wait.values()) p.no(new Stopped()); this.wait.clear(); }
  _file(name, url, bytes) { return this.call("file", { name, url, bytes }); }
  _need(src, warm) { return this.call("need", { src, warm }); }
  async _run({ kind, sess = "main", src, check, setup }) {
    const r = JSON.parse(await this.call("run", { kind, sess, src, check, setup })), parts = [];
    if (r.stdout) parts.push({ k: "text", text: r.stdout });
    if (r.value?.html) parts.push({ k: "table", html: r.value.html, note: r.value.note });
    else if (r.value?.text) parts.push({ k: "value", text: r.value.text });
    for (const b of r.images || []) parts.push({ k: "img", src: "data:image/png;base64," + b });
    return { parts, error: r.error, checks: r.checks, passed: r.passed };
  }
  reset(sess) { return this.job(() => this.call("reset", { sess })); }
  async vars(sess) { return JSON.parse(await this.call("vars", { sess })); }
  put(name, bytes) { return this.job(() => this.call("file", { name, bytes })); }
  list() { return this.call("list"); }
  take(name) { return this.call("take", { name }); }
}

// webR 版的 RSQLite 會找兩個用不到的加密函式（X509_free、X509_INFO_free），找不到就整個載入失敗。先放兩個空的給它。
const X509 = "AGFzbQEAAAAADwhkeWxpbmsuMAEEAAAAAAEFAWABfwADAgEABx4CCVg1MDlfZnJlZQAADlg1MDlfSU5GT19mcmVlAAAKBAECAAs=";

class R extends Engine {
  constructor() { super("r"); this.have = new Set(); this.libs = new Set(); }
  async _boot() {
    const m = await manifest(), base = m?.r ? root + m.r.base : CDN.r; this.m = m?.r; this.ver = m?.r ? "r" + m.r.ver : VER.r; await prune(this.ver).catch(() => {}); this.have.clear(); this.libs.clear(); this.x509 = false;
    if (this.m && await open()) await get(base + "R.wasm", this.ver + "/R.wasm", (n) => this.bytes(n));      // 先抓進快取，worker 直接拿來用
    const { WebR, ChannelType } = await import(base + (this.m ? "webr.js" : "webr.mjs"));
    const w = this.w = new WebR({ baseUrl: base, channelType: ChannelType.PostMessage, interactive: false });
    await w.init();
    await w.evalRVoid(await (await fetch(at(root + "js/helpers.R"))).text());
    await w.evalRVoid(`.learn$prepare(); .learn_s <- new.env()
install.packages <- function(...) message("這裡已經裝好課程要用的套件，不用安裝。在自己的電腦上才需要這一行。")
help <- function(topic, package = NULL, ...) {
  t <- substitute(topic); t <- if (is.character(t)) t else deparse(t)[1]; t <- sub("^.*::", "", t)
  f <- get0(t, envir = globalenv(), mode = "function")
  if (is.null(f)) message("找不到「", t, "」這個函式。先檢查拼字，套件的函式要先 library() 才查得到。")
  else { a <- if (is.primitive(f)) args(f) else f; message(paste(c("用法：", sub("^function ", t, head(deparse(args(a)), -1))), collapse = "\n"), "\n\n這裡看得到有哪些參數。完整說明和範例：在 RStudio 打 ?", t, "，或到 rdrr.io 搜尋。") }
  invisible()
}
\`?\` <- function(e1, e2) eval(substitute(help(t), list(t = substitute(e1))))
.learn_go <- function(kind, sess, src, chk = "", setup = "") {
  if (kind == "check") return(.learn$json(.learn$check(src, chk, setup)))
  if (is.null(.learn_s[[sess]])) .learn_s[[sess]] <- new.env(parent = globalenv())
  .learn$json(.learn$run(src, .learn_s[[sess]]))
}`);
  }
  _close() { try { this.w?.close(); } catch { /* 已經關了 */ } this.w = null; }
  async _file(name, url, bytes) {
    if (!bytes && this.have.has(name)) return;
    await this.w.FS.writeFile("/home/web_user/" + name, bytes || new Uint8Array(await (await fetch(url)).arrayBuffer()));
    this.have.add(name);
  }
  // 從程式裡找出用到的套件，再把裝著它們的套件包掛上去
  async _need(src, warm) {
    const want = new Set([...src.matchAll(/(?:library|require|requireNamespace)\(\s*["']?([A-Za-z0-9.]+)/g), ...src.matchAll(/\b([A-Za-z][A-Za-z0-9.]*)::/g)].map((x) => x[1]));
    if (!this.x509 && (want.has("RSQLite") || want.has("dbplyr"))) {
      this.x509 = true; await this.w.FS.writeFile("/tmp/x509.so", Uint8Array.from(atob(X509), (c) => c.charCodeAt(0)));
      await this.w.evalRVoid('dyn.load("/tmp/x509.so", local = FALSE)');
    }
    const load = () => warm && want.size && this.w.evalRVoid("for (p in pk) try(suppressWarnings(suppressMessages(loadNamespace(p))), silent = TRUE)", { env: { pk: [...want] } });
    if (!this.m) {
      const miss = [...want].filter((p) => !this.libs.has(p));
      if (miss.length) { await this.w.installPackages(miss, { quiet: true, mount: true }).catch(() => {}); miss.forEach((p) => this.libs.add(p)); }
      return load();
    }
    const add = async (k) => {
      const lib = this.m.libs[k];
      if (!lib || this.libs.has(k)) return;
      this.libs.add(k);
      for (const d of lib.needs || []) await add(d);
      const base = root + this.m.base + "lib/", id = `${this.ver}/${lib.v}/${k}`;
      const [zip, metadata] = await Promise.all([get(base + k + ".data.gz", id + ".data.gz", (n) => this.bytes(n)), get(base + k + ".json", id + ".json").then((r) => r.json())]);
      const blob = await new Response(zip.body.pipeThrough(new DecompressionStream("gzip"))).blob();
      await this.w.FS.mkdir("/lib-" + k);
      await this.w.FS.mount("WORKERFS", { packages: [{ blob, metadata }] }, "/lib-" + k);
      await this.w.evalRVoid(`.libPaths(c(.libPaths(), "/lib-${k}"))`);
    };
    for (const [k, lib] of Object.entries(this.m.libs)) if (lib.pkgs.some((p) => want.has(p))) await add(k);
    await load();
  }
  async _run({ kind, sess = "main", src, check = "", setup = "" }) {
    await this._need([src, check, setup].join("\n"));
    const sh = await new this.w.Shelter();
    try {
      const o = await sh.captureR(".learn_go(kind, sess, src, chk, setup)", { env: { kind, sess, src, chk: check || "", setup: setup || "" }, captureGraphics: { width: 518, height: 346 } });
      const r = JSON.parse(await o.result.toString()), parts = r.parts || [];
      for (const b of o.images.slice(-6)) {
        const c = document.createElement("canvas"); c.width = b.width; c.height = b.height;
        // theme_void() 沒有底色，先鋪一層白的，深色模式才看得清楚
        const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0); b.close();
        parts.push({ k: "img", src: c.toDataURL("image/png") });
      }
      return { parts, error: r.error, checks: r.checks, passed: r.passed };
    } finally { await sh.purge().catch(() => {}); }
  }
  async text(code, env) { const sh = await new this.w.Shelter(); try { return await (await sh.evalR(code, { env })).toString(); } finally { await sh.purge(); } }
  reset(sess) { return this.job(() => this.w.evalRVoid("if (!is.null(.learn_s[[s]])) rm(list = s, envir = .learn_s)", { env: { s: sess } })); }
  async vars(sess) { return JSON.parse(await this.text("if (is.null(.learn_s[[s]])) '[]' else .learn$json(.learn$variables(.learn_s[[s]]))", { s: sess })); }
  put(name, bytes) { return this.job(() => this._file(name, null, bytes)); }
  async list() { return Object.keys((await this.w.FS.lookupPath("/home/web_user")).contents).filter((f) => !f.startsWith(".")); }
  take(name) { return this.w.FS.readFile("/home/web_user/" + name); }
}

export const engines = { py: new Py(), r: new R() };
