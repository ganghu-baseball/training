// 學習進度。每一筆都有時間 t，兩台裝置的紀錄合併時，較新的那一筆獲勝。
// 先存在這個瀏覽器；在 Claude 裡登入時，再同步到只有本人看得到的雲端資料。
import { use, day } from "./ui.js";
const KEY = "learn-v1", MAPS = ["done", "ex", "quiz", "card", "say", "code", "days", "one", "run", "note", "work"];
const blank = () => Object.fromEntries(MAPS.map((m) => [m, {}]));
export function merge(a, b) {
  const out = blank(), cut = Math.max(a?.one?.reset?.t || 0, b?.one?.reset?.t || 0);      // 清除紀錄的時間點以前的，全部不要
  for (const m of MAPS) for (const src of [a?.[m], b?.[m]]) for (const k in src || {}) {
    const r = src[k];
    if (r && typeof r === "object" && r.t >= cut && (!out[m][k] || r.t > out[m][k].t)) out[m][k] = r;
  }
  return out;
}
let data = blank(), ref = null, ready = false, writing = false, dirty = false, timer = 0, saveT = 0;
export const cloud = { db: null, id: "" };                                                  // 讀到雲端紀錄之後才有值，作品的圖用它來存
export const sync = { state: "local", at: 0 };                                               // local 只存這台／wait 連線中／ok 已同步／off 無法同步
const subs = new Set(), ping = () => subs.forEach((f) => f());
export const onChange = (f) => { subs.add(f); return () => subs.delete(f); };

try { data = merge(data, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch { /* 讀不到就從頭開始 */ }
const local = () => { clearTimeout(saveT); saveT = setTimeout(flushLocal, 250); };
export function flushLocal() { clearTimeout(saveT); try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* 空間不足或被擋 */ } }
addEventListener("pagehide", flushLocal);
addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") { flushLocal(); push(); } });

export const get = (m, k) => data[m][k];
export const all = (m) => data[m];
export function put(m, k, rec, quiet) { data[m][k] = { ...rec, t: Date.now() }; local(); later(); if (!quiet) ping(); }
export const one = (k) => data.one[k]?.v;
export const setOne = (k, v, quiet) => put("one", k, { v }, quiet);
export const code = (k) => data.code[k]?.s ?? null;
export const setCode = (k, s) => put("code", k, { s: s === null ? undefined : s.slice(0, 20000) }, true);

// 今天學了幾分鐘：畫面開著、而且一分鐘內有動作才算
let acted = Date.now();
for (const ev of ["pointerdown", "keydown", "scroll"]) addEventListener(ev, () => { acted = Date.now(); }, { passive: true, capture: true });
setInterval(() => { if (document.visibilityState === "visible" && Date.now() - acted < 90000) { const k = day(), d = data.days[k] || {}; put("days", k, { m: (d.m || 0) + 0.5, n: d.n || 0 }, true); } }, 30000);
export const tick = () => { const k = day(), d = data.days[k] || {}; put("days", k, { m: d.m || 0, n: (d.n || 0) + 1 }, true); };

// ── 雲端 ──
const later = () => { dirty = true; if (ready) { clearTimeout(timer); timer = setTimeout(push, 1800); } };
function trimmed() {                                                                        // 單一文件上限 256 KB，太大時先放掉最舊的草稿
  const d = { ...data, code: { ...data.code } }, size = () => new Blob([JSON.stringify(d)]).size;
  const old = Object.entries(d.code).sort((a, b) => a[1].t - b[1].t);
  while (old.length && size() > 230000) for (const [k] of old.splice(0, 10)) delete d.code[k];
  return JSON.parse(JSON.stringify(d));
}
async function push(again) {
  if (!ready || !ref || writing || !dirty) return;
  writing = true; dirty = false; clearTimeout(timer);
  try { await ref.set(trimmed()); sync.state = "ok"; sync.at = Date.now(); }
  catch (e) {
    dirty = true;
    if (e?.code === "unavailable" && !again) { writing = false; setTimeout(() => push(true), 3000 + Math.random() * 3000); return; }
    if (e?.code !== "resource_exhausted") { ready = e?.code === "unavailable"; sync.state = "off"; }
  }
  writing = false; ping();
  if (dirty && ready && sync.state === "ok") later();
}
export async function connect() {
  const [db, user] = await Promise.all([use("db"), use("user")]), id = db && user && await user.id().catch(() => null);
  if (!db || !id) return;
  sync.state = "wait"; ping();
  const t = setTimeout(() => { if (!ready) { sync.state = "off"; ping(); } }, 10000);
  ref = db.doc(`data/users/${id}/progress`);
  ref.onSnapshot((snap) => {
    const there = snap.exists ? snap.data() : null, was = JSON.stringify(data);
    if (there && !snap.metadata.hasPendingWrites) data = merge(data, there);
    if (JSON.stringify(data) !== was) { flushLocal(); ping(); }
    if (!snap.metadata.fromCache && !ready) {                                                // 確定讀到雲端版本之後，才可以寫回去
      clearTimeout(t); ready = true; cloud.db = db; cloud.id = id; sync.state = "ok"; sync.at = Date.now(); ping();
      if (MAPS.some((m) => Object.keys(data[m]).some((k) => (there?.[m]?.[k]?.t || 0) < data[m][k].t))) { dirty = true; push(); }
    }
  }, () => { clearTimeout(t); ready = false; ref = null; cloud.db = null; sync.state = "off"; ping(); });
}

// ── 備份 ──
export const dump = (files) => JSON.stringify({ app: "learn", v: 1, saved: new Date().toString(), data, files }, null, 1);
export function restore(text) { const j = JSON.parse(text); if (j.app !== "learn" || !j.data) throw new Error("這不是學習紀錄的備份檔"); data = merge(data, j.data); flushLocal(); later(); ping(); return j.files || {}; }
export function wipe() { data = blank(); data.one.reset = { t: Date.now(), v: 1 }; flushLocal(); later(); ping(); }
