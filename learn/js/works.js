// 作品，和學習者自己放進來的檔案。
// 作品的標題和三句話在學習紀錄裡；圖和程式比較大，存在這台裝置的 IndexedDB，登入 Claude 時再各存一份到只有本人看得到的雲端。
// 自己放進來的資料檔只留在這台裝置，不會傳出去。
import { all, get, put, cloud, onChange } from "./store.js";

const mem = { works: new Map(), files: new Map() }; let opening;
const open = () => opening ||= new Promise((ok) => {
  try { const r = indexedDB.open("learn", 1); r.onupgradeneeded = () => { for (const s in mem) r.result.createObjectStore(s); }; r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ok(null); }
  catch { ok(null); }                                              // 有些無痕模式不能用，改放在記憶體，關掉就沒了
});
async function kv(store, op, key, val) {
  const d = await open(), m = mem[store];
  if (!d) return op === "get" ? m.get(key) : op === "put" ? void m.set(key, val) : void m.delete(key);
  return new Promise((ok, no) => {
    const t = d.transaction(store, op === "get" ? "readonly" : "readwrite"), s = t.objectStore(store), q = op === "get" ? s.get(key) : op === "put" ? s.put(val, key) : s.delete(key);
    t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error || new Error("這台裝置的空間不夠"));
  });
}

// ── 作品 ──
export const LIMIT = 60;
export const works = () => Object.entries(all("work")).filter(([, w]) => !w.x).map(([id, w]) => ({ ...w, id })).sort((a, b) => b.c - a.c);
export const workOf = (les) => works().filter((w) => w.les === les && w.main).at(-1) || null;     // 專題結尾收的那一件
const doc = (id) => cloud.db.doc(`data/users/${cloud.id}/work-${id}`), sending = new Set();
async function send(id) {                                          // 送一份到雲端；沒送成功，下次打開再試
  if (!cloud.db || sending.has(id)) return; sending.add(id);
  try {
    const w = get("work", id), b = !w.x && await kv("works", "get", id);
    if (w.x) { await doc(id).delete(); put("work", id, { x: 1, u: 1 }, true); }
    else if (b) { await doc(id).set(b); if (get("work", id)?.v === b.v) put("work", id, { ...get("work", id), u: 1 }, true); }
    sending.delete(id); if ((get("work", id)?.v || 0) > (w.v || 0) || get("work", id)?.x && !w.x) send(id);      // 傳到一半又改了，再傳一次新的
  } catch { sending.delete(id); /* 離線或空間滿了，先留在這台 */ }
}
let sent = false;
onChange(() => { if (!cloud.db) sent = false; else if (!sent) { sent = true; for (const [id, w] of Object.entries(all("work"))) if (!w.u) send(id); } });

export async function saveWork({ id, les, lang, title, say, main, img, code = "", out = "" }) {
  const old = id && get("work", id), key = id || Math.random().toString(36).slice(2, 10), v = Date.now();
  if (!old && works().length >= LIMIT) throw new Error(`最多存 ${LIMIT} 件作品，先刪掉不要的`);
  const body = { v, img: img ? await shrink(img) : "", code: code.slice(0, 15000), out: out.slice(0, 5000) };
  await kv("works", "put", key, body);
  put("work", key, { les, lang, title, say, ...(main && { main: 1 }), c: old?.c || v, v, i: body.img ? 1 : 0 });
  send(key); return key;
}
export const editWork = (id, more) => put("work", id, { ...get("work", id), ...more });
export async function loadWork(id) {
  const w = get("work", id), here = await kv("works", "get", id).catch(() => null);
  if (here && here.v >= (w?.v || 0) || !cloud.db) return here || null;
  try { const s = await doc(id).get(); if (s.exists) { const b = { ...s.data() }; await kv("works", "put", id, b).catch(() => {}); return b; } } catch { /* 連不上就用這台的 */ }
  return here || null;
}
export async function dropWork(id) { put("work", id, { x: 1 }); await kv("works", "delete", id).catch(() => {}); send(id); }
// 備份用：全部作品的圖和程式
export async function bodies() { const out = {}; for (const w of works()) { const b = await loadWork(w.id); if (b) out[w.id] = b; } return out; }
export async function putBodies(files) { for (const [id, b] of Object.entries(files || {})) { const w = get("work", id); if (w && !w.x && b?.v) { await kv("works", "put", id, b); if (w.v === b.v) { put("work", id, { ...w, u: 0 }, true); send(id); } } } }
export async function wipeWorks() { for (const id of Object.keys(all("work"))) { await kv("works", "delete", id).catch(() => {}); if (cloud.db) await doc(id).delete().catch(() => {}); } }

// 圖縮到一份雲端文件放得下的大小（上限 256 KB，圖用掉 17 萬個字）
export async function shrink(src, lim = 170000) {
  const im = new Image(); im.src = src; await im.decode();
  if (src.startsWith("data:image/") && src.length <= lim) return src;
  const c = document.createElement("canvas"), g = c.getContext("2d");
  for (const [w, q] of [[1300, .92], [1100, .86], [900, .8], [720, .72], [560, .6]]) {
    const k = Math.min(1, w / Math.max(im.naturalWidth, im.naturalHeight)); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
    for (const t of ["image/webp", "image/jpeg"]) { const u = c.toDataURL(t, q); if (u.startsWith("data:" + t) && u.length <= lim) return u; }
  }
  throw new Error("這張圖縮不到可以存的大小，換一張試試");
}

// ── 自己的檔案 ──
export const keepFile = (name, bytes, orig) => kv("files", "put", name, { bytes, orig, t: Date.now() });
export const myFile = (name) => kv("files", "get", name).catch(() => null);
// 讀進使用者選的檔案。Excel 存的中文 CSV 常是 Big5，轉成 UTF-8
export async function readUpload(f) {
  let bytes = new Uint8Array(await f.arrayBuffer()), big5 = false;
  try { new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { try { bytes = new TextEncoder().encode(new TextDecoder("big5").decode(bytes)); big5 = true; } catch { /* 照原樣放進去 */ } }
  return { name: f.name.replace(/[\\/:*?"<>|]/g, "_"), bytes, big5 };
}
