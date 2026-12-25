// 引擎檔案又大又不會變，下載一次就存進瀏覽器（Cache Storage）。鑰匙用「版本＋檔名」，網址換了也認得。
const BOX = "learn-engine-1";
const net = self.fetch.bind(self);

// claude.ai 的網頁只能讀常見的網頁檔案類型，讀不到 .zip、.whl、.py 這些。發佈時由 tools/stage.mjs 換成讀得到的格式：
// 文字檔加上 .txt；壓縮檔放進 .wasm 模組的自訂區段（前 25 個位元組是模組的標頭，後面就是原本的內容）。
let packed = false;
export const usePacked = (v) => { packed = !!v; };
export const at = (u) => !packed ? u : /\.(zip|whl|data\.gz)$/.test(u) ? u + ".pack.wasm" : /(asm|R)\.wasm$/.test(u) ? u + ".gz.pack.wasm" : /\.(py|R)$/.test(u) ? u + ".txt" : u;
async function unpack(src, blob) {
  if (!src.endsWith(".pack.wasm")) return blob;
  const b = blob.slice(25);
  return src.endsWith(".wasm.gz.pack.wasm") ? new Response(b.stream().pipeThrough(new DecompressionStream("gzip"))).blob() : b;
}

export const keyOf = (name) => "https://learn.local/" + name;

export async function open() {
  try {
    for (const k of await caches.keys()) if (k.startsWith("learn-engine-") && k !== BOX) caches.delete(k);
    return await caches.open(BOX);
  } catch { return null; }                       // 私密瀏覽或被擋時，就每次重新下載
}

// 換了新版本，就把同一種語言的舊檔案清掉
export async function prune(ver) {
  const box = await open(), kind = keyOf(ver).match(/\/(py|r)[^/]*$/)?.[1]; if (!box || !kind) return;
  for (const q of await box.keys()) { const m = /learn\.local\/((py|r)\d[^/]*)\//.exec(q.url); if (m && m[2] === kind && m[1] !== ver) await box.delete(q); }
}

// 回傳 Response。onBytes(這次收到幾個位元組) 用來畫進度條；從快取拿就不會叫。
export async function get(url, name, onBytes) {
  const box = await open();
  const hit = box && await box.match(keyOf(name)).catch(() => null);
  if (hit) return hit;
  const src = at(url), res = await net(src);
  if (!res.ok) throw new Error(`下載 ${name} 失敗（${res.status}）`);
  const type = /\.wasm$/.test(url) ? "application/wasm" : res.headers.get("content-type") || "application/octet-stream";
  let body;
  if (res.body) {
    const rd = res.body.getReader(), parts = [];
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); onBytes?.(value.length); }
    body = new Blob(parts, { type });
  } else body = await res.blob();
  body = await unpack(src, body);
  const out = new Response(body, { headers: { "content-type": type } });
  await box?.put(keyOf(name), out.clone()).catch(() => {});       // 空間不夠就算了，不影響使用
  return out;
}
