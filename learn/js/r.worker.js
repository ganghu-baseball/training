// R 引擎的外殼：webR 會來載入這支檔案。R.wasm 如果已經存在瀏覽器裡，就不再下載。
// 使用時由 tools/fetch_engines.mjs 複製成 engine/r/webr-worker.js，原本的檔案改名為 webr-core.js。
{
  const net = self.fetch.bind(self);
  self.fetch = async (u, o) => {
    if (/R\.wasm$/.test(String(u?.url || u))) {
      try {
        for (const k of await caches.keys()) {
          if (!k.startsWith("learn-engine-")) continue;
          const all = await (await caches.open(k)).keys(), hit = all.find((r) => r.url.endsWith("/R.wasm"));
          if (hit) return (await caches.open(k)).match(hit);
        }
      } catch { /* 沒有快取可用，照常下載 */ }
    }
    return net(u, o);
  };
}
importScripts("webr-core.js");
