// 啟動、換頁、導覽列。
import { h, $, icon, inClaude, day } from "./ui.js";
import { connect, onChange, flushLocal } from "./store.js";
import { loadIndex, I, dueCount, trackOf } from "./course.js";
import { mainTrack } from "./journey.js";

const main = $("main");
const VIEW = {
  home: () => import("./views/home.js"), track: () => import("./views/track.js"), lesson: () => import("./views/lesson.js"), review: () => import("./views/review.js"),
  lab: () => import("./views/lab.js"), ref: () => import("./views/ref.js"), plan: () => import("./views/plan.js"), folio: () => import("./views/folio.js"), judge: () => import("./views/judge.js"), about: () => import("./views/about.js"),
};
// 網址 #p05 是第 5 課，#p05-2 是第 5 課的第 2 題，#py-3 是 Python 第 3 局，#x01 是真實資料作品
function parse() {
  const x = location.hash.slice(1); let m;
  if ((m = /^([prx]\d\d)(?:-([a-z0-9]+))?$/.exec(x)) && I.lessons[m[1]]) return { view: "lesson", id: m[1], at: m[2] };
  if ((m = /^(py|r|x)(?:-(\d))?$/.exec(x))) return { view: "track", id: m[1], at: m[2] };
  if (/^(ref|stats|data|links)$/.test(x)) return { view: "ref", id: x };
  if ((m = /^stats-([a-z0-9]+)$/.exec(x))) return { view: "ref", id: "stats", at: m[1] };
  return { view: VIEW[x] ? x : "home" };
}
let cur = null, off = null, turn = 0;
const spots = {};                                                   // 每一頁離開時捲到哪裡，按上一頁時還原
let back = false; addEventListener("popstate", () => { back = true; });
async function go() {
  const r = parse(), key = r.view + (r.id || ""), my = ++turn, was = back; back = false;
  if (cur?.key === key && cur.jump) { cur.jump(r.at); nav(r); return; }
  if (cur) spots[cur.hash] = scrollY;
  const mod = await VIEW[r.view]().catch((e) => { console.error(e); return null; });
  if (my !== turn) return;
  const page = h("div");
  let v; try { v = mod ? await mod.default(page, r) : null; if (!mod) throw new Error("這一頁沒有載入成功"); }
  catch (e) { console.error(e); page.replaceChildren(h("div.wrap", h("div.empty", { style: "margin-top:40px" }, h("h1", "這一頁沒有打開"), h("p", String(e.message || e)), h("button.btn", { type: "button", onclick: () => location.reload() }, "重新整理")))); }
  if (my !== turn) { v?.off?.(); return; }
  off?.(); off = v?.off; cur = { key, hash: location.hash, jump: v?.jump };
  main.replaceChildren(page); v?.on?.(); nav(r);
  document.title = (v?.title ? v.title + "｜" : "") + "棒球數據教室";
  if (r.at && v?.jump) v.jump(r.at); else scrollTo(0, was ? spots[location.hash] || 0 : 0);
  if (go.ready) main.focus({ preventScroll: true }); go.ready = true;
}
const ITEMS = [["home", "首頁", "home"], ["plan", "學習歷程", "path"], ["py", "Python", "book"], ["r", "R", "book"], ["review", "複習", "cards"], ["lab", "實作室", "flask"], ["ref", "工具書", "tool"]];
const MORE = [["judge", "答辯練習"], ["about", "關於與備份"]];
function nav(r = parse()) {
  const at = r.view === "lesson" ? trackOf(r.id) : r.view === "track" ? r.id : r.view === "folio" ? "plan" : r.view, due = dueCount();
  const sig = [at, due, mainTrack()].join(); if (nav.sig === sig) return; nav.sig = sig;
  const link = ([id, name, ic], cls) => h("a" + (cls || ""), { href: "#" + id, "aria-current": id === at ? "page" : null }, ic ? icon(ic, 23) : "", name, id === "review" && due ? h("span.badge", { title: `${due} 張待複習` }, String(due)) : "");
  $("#nav").replaceChildren(...ITEMS.map(([a, b]) => link([a, b])), h("span.gap"), ...MORE.map((x) => link(x, ".more")));
  const t = /^(py|r|x)$/.test(at) ? at : mainTrack();
  $("#tabs").replaceChildren(...[ITEMS[0], ["plan", "歷程", "path"], [t, "課程", "book"], ...ITEMS.slice(4)].map((x) => link(x)));
}
async function start(saved) {
  await loadIndex();
  addEventListener("hashchange", go);
  let t; onChange(() => { clearTimeout(t); t = setTimeout(() => { nav(); cur && dispatchEvent(new Event("progress")); }, 60); });
  let was = day(); addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && day() !== was) { was = day(); nav.sig = ""; nav(); dispatchEvent(new Event("progress")); } });      // 放著過夜，隔天回來要換成新的一天
  await go();
  if (saved?.y) scrollTo(0, saved.y);
  connect();
}
if (!inClaude) document.head.append(h("link", { rel: "manifest", href: "manifest.webmanifest" }));      // 一般網站可以「加到主畫面」
$("#foot").append(...[["plan", "學習歷程"], ...MORE, ["py", "Python 課程"], ["r", "R 課程"], ["x", "真實資料作品"]].map(([a, b]) => h("a", { href: "#" + a }, b)));
window.claude?.hot?.snapshot?.(() => { flushLocal(); return { y: scrollY }; });
const hot = window.claude?.hot;
hot?.ready ? hot.ready(start) : start(hot?.data);
