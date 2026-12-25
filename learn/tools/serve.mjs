// 本機預覽：node tools/serve.mjs [埠號]，再打開 http://127.0.0.1:8000/
import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
const TYPE = { html: "text/html", js: "text/javascript", mjs: "text/javascript", css: "text/css", json: "application/json", wasm: "application/wasm", md: "text/plain", py: "text/plain", R: "text/plain", csv: "text/csv", svg: "image/svg+xml", png: "image/png" };
export const serve = (port = 0) => new Promise((ok) => {
  const s = createServer((q, r) => {
    let f = path.join(root, decodeURIComponent(q.url.split("?")[0]));
    if (existsSync(f) && statSync(f).isDirectory()) f = path.join(f, "index.html");
    if (!f.startsWith(root) || !existsSync(f)) { r.writeHead(404); return r.end(); }
    const t = TYPE[f.split(".").pop()] || "application/octet-stream";
    r.writeHead(200, { "content-type": /text|json|script|svg/.test(t) ? t + "; charset=utf-8" : t, "content-length": statSync(f).size, "cache-control": "no-cache" });
    createReadStream(f).pipe(r);
  }).listen(port, "127.0.0.1", () => ok({ url: `http://127.0.0.1:${s.address().port}/`, close: () => { s.close(); s.closeAllConnections(); } }));
});
if (import.meta.filename === process.argv[1]) console.log((await serve(+process.argv[2] || 8000)).url);
