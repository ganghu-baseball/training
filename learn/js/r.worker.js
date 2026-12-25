// R 引擎的外殼：webR 會來載入這支檔案。R.wasm 如果已經存在瀏覽器裡，就不再下載。
// 使用時由 tools/fetch_engines.mjs 複製成 engine/r/webr-worker.js，原本的檔案改名為 webr-core.js。
{
  const net = self.fetch.bind(self);
  // 發佈到 claude.ai 的版本有些檔案換了格式（見 js/cache.js 的說明），這裡把 R 要的檔名對應過去
  const at = (u) => !self.learnPacked ? u : /R\.wasm$/.test(u) ? u + ".gz.pack.wasm" : /\.(data\.gz|cache-\d+)$/.test(u) ? u + ".pack.wasm" : /\.so$/.test(u) ? u + ".wasm" : /\.js\.metadata$/.test(u) ? u + ".json" : /\.conf$/.test(u) ? u + ".xml" : /\/(DESCRIPTION|[A-Z]+\.TAG)$/.test(u) ? u + ".txt" : u;
  self.fetch = async (u, o) => {
    const url = String(u?.url || u);
    if (/R\.wasm$/.test(url)) {
      try {
        for (const k of await caches.keys()) {
          if (!k.startsWith("learn-engine-")) continue;
          const all = await (await caches.open(k)).keys(), hit = all.find((r) => r.url.endsWith("/R.wasm"));
          if (hit) return (await caches.open(k)).match(hit);
        }
      } catch { /* 沒有快取可用，照常下載 */ }
    }
    const src = at(url); if (src === url) return net(u, o);
    const r = await net(src, o); if (!r.ok || !src.endsWith(".pack.wasm")) return r;
    let b = (await r.blob()).slice(25); if (src.endsWith(".wasm.gz.pack.wasm")) b = b.stream().pipeThrough(new DecompressionStream("gzip"));
    return new Response(b, { headers: { "content-type": "application/wasm" } });
  };

  // R 要用到自己的小檔案（字型、時區）時，會用同步的 XMLHttpRequest 先問大小（HEAD）再下載。
  // 這裡改成第一次就下載，第二次直接給，也不依賴伺服器支援 HEAD。
  if (self.learnPacked) {
    const Net = self.XMLHttpRequest, kept = new Map();
    self.XMLHttpRequest = class extends Net {
      open(how, url, wait = true, ...more) {
        const src = at(String(url)); this.src = /\/vfs\//.test(src) && !wait ? src : ""; this.ask = how === "HEAD"; this.hit = null;
        super.open(this.src ? "GET" : how, src, wait, ...more);
        if (this.src) super.responseType = "arraybuffer";
      }
      send(body) {
        if (this.src && kept.has(this.src)) { this.hit = kept.get(this.src); if (!this.ask) kept.delete(this.src); return; }
        super.send(body); if (this.src && this.ask && super.status === 200) kept.set(this.src, super.response);
      }
      get status() { return this.hit ? 200 : super.status; }
      get response() { const r = this.hit || super.response; return this.src.endsWith(".pack.wasm") && r instanceof ArrayBuffer ? r.slice(25) : r; }
      getResponseHeader(n) { return !this.src ? super.getResponseHeader(n) : /^content-length$/i.test(n) ? String(this.response?.byteLength || 0) : null; }
    };
  }
}
importScripts("webr-core.js");
