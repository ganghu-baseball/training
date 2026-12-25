{
const $ = s => document.querySelector(s);
const now = () => Date.now();
// 修改時間只會往後走：就算這台的時鐘曾經跑太快，後來的修改也一定比較新
const stamp = old => Math.max(now(), (old || 0) + 1);
const today = () => SRS.dayNo(now());

// 建立畫面元素；文字一律用文字節點，不會被當成 HTML
function h(tag, a, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else if (k === 'checked') e.checked = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter(x => x != null && x !== false));
  return e;
}
const ICON = {
  home: 'M4 7h13v13H4zM8 7V4h12v13h-3', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  stats: 'M5 20v-7M12 20V5M19 20v-10', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  close: 'M6 6l12 12M18 6L6 18', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3', more: 'M5 12h.01M12 12h.01M19 12h.01',
  sound: 'M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 010 7M19 6a9 9 0 010 12'
};
function icon(n, size = 24) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of [['viewBox', '0 0 24 24'], ['width', size], ['height', size], ['aria-hidden', 'true']]) s.setAttribute(k, v);
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICON[n]);
  if (n === 'more') p.setAttribute('stroke-width', 3.5);
  s.append(p); return s;
}

/* ---------- 單字與進度 ---------- */
const LV = 500, KEY = 'wordcards:v1';
const BASE = window.WORDS || [];
const LEVELS = Math.ceil(BASE.length / LV);
const LEVEL_NAMES = ['最基礎', '基礎', '常用', '進階', '日常補充 上', '日常補充 下', '口語片語', '日常話題', '聊得更深', '出國生活', '職場基本', '職場進階', '面試與履歷', '進階詞彙'];
const SCENES = window.SCENES || [], SC = 50, SC0 = 3000;
const TRACKS = [
  { k: 'base', n: '基礎 3,000 字', d: '最常用的字。先做程度測驗，已經會的等級可以直接跳過。', lv: [1, 2, 3, 4, 5, 6] },
  { k: 'talk', n: '日常口說', d: '聊天會用到的片語、話題和慣用語。', lv: [7, 8, 9] },
  { k: 'life', n: '出國生活', d: '機場、租房子、銀行、看醫生、點餐、打客服電話。', lv: [10] },
  { k: 'work', n: '職場英文', d: '開會、寫信、簡報、談合約，也有運動科學和棒球。', lv: [11, 12] },
  { k: 'job', n: '面試與履歷', d: '看徵才廣告、寫履歷、回答面試官、談薪水。', lv: [13] },
  { k: 'adv', n: '進階詞彙', d: '看新聞、讀報告、深入討論時會遇到的字。', lv: [14] }
].map(t => ({ ...t, lv: t.lv.filter(l => l <= LEVELS) })).filter(t => t.lv.length);
const POS = new Map(BASE.map((w, n) => [w[0].toLowerCase(), n]));
const { bag, okId, okDay, okDev, okCard, okLog, okItem, LIM } = SRS;
const MAXOWN = 5000;   // 自己新增的卡片上限

// 設定：只收認得的項目，型別或範圍不對的改回預設
function okPrefs(v) {
  const o = { new: 20, rev: 200, level: 1, dir: 'auto', auto: true, m: 0 };
  if (!v || typeof v !== 'object') return o;
  const int = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi, num = (x, hi) => typeof x === 'number' && x >= 0 && x <= hi;
  if (int(v.new, 0, 9999)) o.new = v.new;
  if (int(v.rev, 0, 9999)) o.rev = v.rev;
  if (int(v.level, 1, LEVELS)) o.level = v.level;
  if (['auto', 'en', 'zh'].includes(v.dir)) o.dir = v.dir;
  if (typeof v.auto === 'boolean') o.auto = v.auto;
  if (num(v.m, 1e15)) o.m = v.m;
  if (v.v === 2) o.v = 2;
  if (Array.isArray(v.off)) o.off = [...new Set(v.off.filter(l => int(l, 1, LEVELS)))].sort((a, b) => a - b);
  if (Array.isArray(v.first)) o.first = v.first.filter(x => typeof x === 'string' && POS.has(x)).slice(0, 200);
  if (TRACKS.some(t => t.k === v.only)) o.only = v.only;
  if (int(v.sc, 0, SCENES.length - 1)) o.sc = v.sc;
  if (v.test && int(v.test.day, 0, 1e7) && num(v.test.est, 1e5)) o.test = { day: v.test.day, est: v.test.est };
  if (v.extra && int(v.extra.day, 0, 1e7) && int(v.extra.n, 0, 99999)) o.extra = { day: v.extra.day, n: v.extra.n };
  if (v.mine === 'mix' || v.mine === 'off') o.mine = v.mine;
  if (v.sch && typeof v.sch === 'object') o.sch = SRS.clean(v.sch);
  return o;
}
// 存檔、雲端、備份讀進來的內容先檢查：不合格的項目丟掉，其他照用
function tidy(d) {
  const o = { cards: bag(), log: bag(), custom: bag(), prefs: okPrefs(d?.prefs) };
  const each = (x, fn) => { if (x && typeof x === 'object' && !Array.isArray(x)) for (const k of Object.keys(x)) fn(k, x[k]); };
  each(d?.cards, (id, a) => { const c = okId(id) && okCard(a); if (c) o.cards[id] = c; });
  each(d?.log, (day, devs) => { if (okDay(day)) each(devs, (dev, a) => { const l = okDev(dev) && okLog(a); if (l) (o.log[day] = o.log[day] || bag())[dev] = l; }); });
  each(d?.custom, (id, v) => { const it = okId(id) && okItem(v); if (it) o.custom[id] = it; });
  return o;
}
const asDocs = b => [['cards-all', { c: b.cards }], ['log', { days: b.log }], ['custom', { items: b.custom }], ['prefs', b.prefs]].map(([id, v]) => ({ id, data: () => v }));

// bk：上次下載備份是哪一天
// uid：這份進度屬於哪個帳號（只有接上雲端時才有）
const S = { cards: bag(), log: bag(), custom: bag(), prefs: okPrefs(), dev: '', bk: 0, uid: '' };
let store = true, broken = false, lastRaw = null, loaded = false;
const applySch = () => SRS.setup(S.prefs.sch);

function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { store = false; }
  if (raw) try {
    const d = JSON.parse(raw);
    Object.assign(S, tidy(d)); S.dev = okDev(d?.dev) ? d.dev : ''; S.bk = Number.isInteger(d?.bk) && d.bk > 0 ? d.bk : 0; S.uid = okDev(d?.uid) ? d.uid : ''; lastRaw = raw;
  } catch { broken = true; try { localStorage.setItem(KEY + ':bad', raw); } catch {} }   // 存檔壞了：另外留一份，不直接蓋掉
  if (!S.dev) S.dev = Math.random().toString(36).slice(2, 6) || 'dev';
  applySch(); loaded = true;
}
// 把瀏覽器裡存的那一份合併進來（另一個分頁剛存過的時候）。不同帳號的不合併
function fromStore(raw) {
  try { const d = JSON.parse(raw); if ((okDev(d?.uid) ? d.uid : '') !== S.uid) return false; lastRaw = raw; return mergeIn(asDocs(tidy(d)), false); } catch { return false; }
}
function pull() { try { const cur = localStorage.getItem(KEY); if (loaded && cur && cur !== lastRaw && fromStore(cur)) afterSync(); } catch {} }
let saveT;
function saveLocal() {
  clearTimeout(saveT); saveT = 0;
  if (!loaded) return;   // 還沒讀完存檔就不能寫，不然會把原本的進度蓋成空的
  try {
    // 另一個分頁剛存過：先把它的內容合併進來再存，才不會互相蓋掉
    const cur = localStorage.getItem(KEY);
    if (cur && cur !== lastRaw) { fromStore(cur); clearTimeout(saveT); saveT = 0; }
    lastRaw = JSON.stringify(S); localStorage.setItem(KEY, lastRaw); store = true;
  } catch { store = false; }
}
const saveSoon = () => { saveT = saveT || setTimeout(saveLocal, 300); };

function word(id) {
  const c = S.custom[id], b = BASE[POS.get(id)];
  if (c && !c.x) return c;
  return b && { w: b[0], p: b[1], i: b[2], z: b[3], e: b[4], t: b[5] };
}
const mineIds = () => Object.keys(S.custom).filter(id => id.startsWith('u:') && !S.custom[id].x);
let idN = 0;
const newId = () => { let id; do id = 'u:' + now().toString(36) + S.dev + (idN++).toString(36); while (S.custom[id]); return id; };
const allIds = () => [...mineIds(), ...POS.keys()];
const card = id => S.cards[id] ? SRS.unpack(S.cards[id]) : SRS.fresh();
const levelOf = id => POS.has(id) ? Math.floor(POS.get(id) / LV) + 1 : 0;
const sceneOf = id => POS.has(id) && POS.get(id) >= SC0 ? Math.floor((POS.get(id) - SC0) / SC) : -1;
const tagOf = id => { const s = sceneOf(id); return s < 0 ? '' : `${LEVEL_NAMES[levelOf(id) - 1]}・${SCENES[s]}`; };
const plain = e => (e || '').replaceAll('*', '');
// 跳過的等級；舊版只記「從哪一級開始」，換算過來
const offs = () => S.prefs.off || Array.from({ length: S.prefs.level - 1 }, (_, k) => k + 1);
// 卡片正面：自動＝先看英文，間隔到 7 天以上改成看中文說英文。舊版沒改過設定的人也用自動
const dirPref = () => S.prefs.v !== 2 && S.prefs.dir === 'en' ? 'auto' : S.prefs.dir;
const dirOf = id => { const d = dirPref(), a = S.cards[id]; return d !== 'auto' ? d : a && a[0] === 2 && a[2] >= 7 ? 'zh' : 'en'; };
// 雲端一份文件放一小批：內建的字每 100 張一份，自己新增的分成 32 份，單一文件才不會太大
const bucket = id => Math.floor(SRS.hash(id) * 32);
const docOf = id => POS.has(id) ? 'cards-' + Math.floor(POS.get(id) / 100) : 'cards-u' + bucket(id);
const customDoc = id => 'custom-' + bucket(id);
const logDoc = day => 'log-' + Math.floor(day / 32);   // 每天的紀錄大約一個月放一份
function put(id, c) { c.m = stamp(S.cards[id]?.[8]); S.cards[id] = SRS.pack(c); touch(docOf(id)); }

// 每天的紀錄：[新字, 複習, 複習答對, 作答次數, 花費毫秒, 修改時間]，分裝置存，同步時才不會互相蓋掉
function logEntry(day = today()) { return ((S.log[day] = S.log[day] || bag())[S.dev] = S.log[day][S.dev] || [0, 0, 0, 0, 0, 0]); }
function logSum(day) { const o = [0, 0, 0, 0, 0]; for (const a of Object.values(S.log[day] || {})) for (let k = 0; k < 5; k++) o[k] += a[k] || 0; return o; }
function streak() { let d = today(), n = 0; if (!logSum(d)[3]) d--; while (logSum(d)[3]) { n++; d--; } return n; }

/* ---------- 雲端同步（沒有雲端時只存這台裝置） ---------- */
// synced：已經拿到過雲端完整的內容；base：這台開啟時設定的修改時間；early：還沒同步前就改過的設定
const cloud = { state: 'local', col: null, dirty: new Set(), busy: false, timer: 0, synced: false, base: 0, early: new Set() };
function touch(doc) { cloud.dirty.add(doc); saveSoon(); clearTimeout(cloud.timer); cloud.timer = setTimeout(flush, 700); }
const waiting = () => cloud.state === 'loading';

function docBody(name) {
  if (name.startsWith('log-')) { const days = {}; for (const day in S.log) if (logDoc(day) === name) days[day] = S.log[day]; return { days }; }
  if (name === 'prefs') return { ...S.prefs };
  if (name.startsWith('custom-')) { const items = {}; for (const id in S.custom) if (customDoc(id) === name) items[id] = S.custom[id]; return { items }; }
  const c = {}; for (const id in S.cards) if (docOf(id) === name) c[id] = S.cards[id];
  return { c };
}
async function flush() {
  if (cloud.busy || cloud.state !== 'ok') return;
  cloud.busy = true;
  try {
    while (cloud.dirty.size) {
      const name = cloud.dirty.values().next().value;
      cloud.dirty.delete(name);
      try { await cloud.col.doc(name).set(JSON.parse(JSON.stringify(docBody(name)))); cloud.fail = ''; }
      catch (e) {
        cloud.dirty.add(name); cloud.fail = e?.code || 'unavailable';
        if (cloud.fail === 'unavailable' || cloud.fail === 'resource_exhausted') cloud.timer = setTimeout(flush, 8000);
        if (view === 'settings') render();
        break;
      }
    }
  } finally { cloud.busy = false; }
}
// 每張卡片各自比修改時間，較新的留下。進來的每一筆都先檢查，壞的跳過
// complete：這次拿到的是雲端完整的內容，這台比較新、或放錯文件的，要寫回去
function mergeIn(docs, complete) {
  const seen = bag(), at = bag(), days = bag(), from = bag(), items = bag(), where = bag(); let changed = false, prefsM = 0;
  const each = (x, fn) => { if (x && typeof x === 'object' && !Array.isArray(x)) for (const k of Object.keys(x)) fn(k, x[k]); };
  for (const d of docs) {
    const v = d.data() || {};
    if (d.id.startsWith('cards-')) each(v.c, (id, raw) => {
      const a = okId(id) && okCard(raw); if (!a) return;
      if (!seen[id] || a[8] > seen[id][8] || (a[8] === seen[id][8] && d.id === docOf(id))) { seen[id] = a; at[id] = d.id; }
    });
    if (d.id === 'log' || d.id.startsWith('log-')) each(v.days, (day, devs) => { if (okDay(day)) each(devs, (dev, raw) => {
      const a = okDev(dev) && okLog(raw), old = days[day]?.[dev]; if (!a) return;
      if (!old || a[5] > old[5] || (a[5] === old[5] && d.id === logDoc(day))) { (days[day] = days[day] || bag())[dev] = a; from[day + '/' + dev] = d.id; }
    }); });
    if (d.id === 'custom' || d.id.startsWith('custom-')) each(v.items, (id, raw) => {
      const a = okId(id) && okItem(raw); if (!a) return;
      if (!items[id] || a.m > items[id].m || (a.m === items[id].m && d.id === customDoc(id))) { items[id] = a; where[id] = d.id; }
    });
    if (d.id === 'prefs') {
      const p = okPrefs(v), mine = S.prefs; prefsM = p.m;
      // 第一次拿到雲端的設定，而且比這台開啟時的新：以雲端為準。全新的裝置整份照用（就算剛剛連不上時先設定過），
      // 用過的裝置只保留同步前剛改的那幾項，不會把帳號裡其他設定蓋掉
      if (complete && !cloud.synced && p.m > cloud.base) {
        S.prefs = p; if (cloud.base && cloud.early.size) { for (const k of cloud.early) S.prefs[k] = mine[k]; S.prefs.m = stamp(Math.max(p.m, mine.m)); }
        applySch(); changed = true;
      } else if (p.m > S.prefs.m) { S.prefs = p; applySch(); changed = true; }
    }
  }
  for (const id in seen) if (!S.cards[id] || seen[id][8] > S.cards[id][8]) { S.cards[id] = seen[id]; changed = true; }
  for (const day in days) for (const dev in days[day]) {
    const a = days[day][dev], mine = (S.log[day] = S.log[day] || bag())[dev];
    if (!mine || a[5] > mine[5]) { S.log[day][dev] = a; changed = true; }
  }
  for (const id in items) if (!S.custom[id] || items[id].m > S.custom[id].m) { S.custom[id] = items[id]; changed = true; }
  if (complete) {
    for (const id in S.cards) if (!seen[id] || S.cards[id][8] > seen[id][8] || at[id] !== docOf(id)) touch(docOf(id));
    for (const day in S.log) for (const dev in S.log[day]) { const a = days[day]?.[dev]; if (!a || S.log[day][dev][5] > a[5] || from[day + '/' + dev] !== logDoc(day)) touch(logDoc(day)); }
    for (const id in S.custom) if (!items[id] || S.custom[id].m > items[id].m || where[id] !== customDoc(id)) touch(customDoc(id));
    if (S.prefs.m > prefsM) touch('prefs');
  }
  if (changed) saveSoon();
  return changed;
}
// 別台裝置或另一個分頁送來新進度之後，更新畫面
function afterSync() { if ($('#dlg').open) return; if (view === 'study') refreshStudy(); else if (view === 'home' || view === 'stats' || view === 'done') render(); }
// 同一個瀏覽器換了 Claude 帳號：上一個帳號的進度另外收好，不會混進這個帳號
function switchUser(id) {
  const tag = Math.round(SRS.hash(id) * 4294967296).toString(36);
  if (S.uid && S.uid !== tag) {
    let d = null;
    try { localStorage.setItem(KEY + ':' + S.uid, JSON.stringify(S)); d = JSON.parse(localStorage.getItem(KEY + ':' + tag) || 'null'); lastRaw = localStorage.getItem(KEY); } catch {}
    Object.assign(S, tidy(d), { bk: 0 }); applySch(); cloud.base = S.prefs.m; cloud.dirty.clear(); cloud.early.clear();
    if (view === 'study') view = 'home';
  }
  if (S.uid !== tag) { S.uid = tag; saveLocal(); }
}
async function startCloud() {
  if (!window.claude?.use) return;
  cloud.state = 'loading'; cloud.base = S.prefs.m;
  // 這台已經有進度就不用等太久；全新的裝置多等一下，先看帳號裡有沒有進度
  const slow = setTimeout(() => { if (cloud.state === 'loading') { cloud.state = 'slow'; render(); } }, Object.keys(S.cards).length ? 3000 : 10000);
  const off = () => { clearTimeout(slow); cloud.state = 'local'; render(); };
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    const id = db && await user?.id();
    if (!id) return off();
    switchUser(String(id));
    cloud.col = db.collection('data/users/' + id);
    cloud.col.onSnapshot(snap => {
      const sure = !snap.metadata.fromCache, first = sure && cloud.state !== 'ok';
      const changed = mergeIn(snap.docs, sure);
      if (sure) { clearTimeout(slow); cloud.state = 'ok'; cloud.synced = true; if (cloud.dirty.size) { clearTimeout(cloud.timer); cloud.timer = setTimeout(flush, 700); } }
      if (first && !$('#dlg').open) return view === 'study' ? refreshStudy() : render();
      if (changed) afterSync();
    }, () => { clearTimeout(slow); cloud.state = 'error'; render(); });
  } catch { off(); }
}

/* ---------- 今天要學的字 ---------- */
const isNew = id => { const a = S.cards[id]; return !a || (!a[0] && !a[7]); };
// 新字：自己加的、指定先學的情境、測驗答錯的優先，其他從每個開啟的主題輪流拿
function freshIds(left, turn) {
  const out = new Set(), take = id => { if (out.size < left && word(id) && isNew(id)) out.add(id); };
  const off = new Set(offs()), ids = freshIds.ids = freshIds.ids || [...POS.keys()], sc = S.prefs.sc;
  const mine = S.prefs.mine === 'off' ? [] : mineIds(), mixMine = S.prefs.mine === 'mix';
  if (!mixMine) mine.forEach(take);
  if (sc >= 0 && !off.has(Math.floor((SC0 + sc * SC) / LV) + 1)) ids.slice(SC0 + sc * SC, SC0 + (sc + 1) * SC).forEach(take);
  if (!S.prefs.only) (S.prefs.first || []).forEach(take);
  const lanes = only => {
    const ls = TRACKS.filter(t => !only || t.k === only).map(t => {
      const spans = t.lv.filter(l => !off.has(l)).map(l => [(l - 1) * LV, l * LV]);
      let s = 0, at = spans.length ? spans[0][0] : 0;
      return () => {
        while (s < spans.length) {
          while (at < spans[s][1]) { const id = ids[at++]; if (id && !out.has(id) && isNew(id)) return id; }
          if (++s < spans.length) at = spans[s][0];
        }
      };
    });
    if (mixMine && !only && mine.length) { let at = 0; ls.unshift(() => { while (at < mine.length) { const id = mine[at++]; if (!out.has(id) && isNew(id)) return id; } }); }
    return ls;
  };
  for (const only of S.prefs.only ? [S.prefs.only, ''] : ['']) {
    let ls = lanes(only), k = turn; const before = out.size;
    while (out.size < left && ls.length) { const f = ls[k % ls.length], id = f(); if (id) { out.add(id); k++; } else ls = ls.filter(x => x !== f); }
    if (out.size > before) break;
  }
  return [...out];
}
// 目前路線裡還沒學的張數
function leftCount() { const off = new Set(offs()); let n = 0; for (const id of POS.keys()) if (!off.has(levelOf(id)) && isNew(id)) n++; return n; }
const paceText = (n, per) => { const m = n / Math.max(1, per) / 30.4; return m < 1.5 ? `約 ${Math.max(1, Math.round(m * 4.3))} 週` : `約 ${Math.round(m)} 個月`; };
function queues() {
  const t = today(), log = logSum(t), learn = [], rev = [];
  for (const id in S.cards) {
    const a = S.cards[id];
    if (a[7] || !a[0] || !word(id)) continue;
    if (a[0] === 2) { if (a[1] <= t) rev.push(id); } else if (SRS.dayNo(a[1]) <= t) learn.push(id);   // 步驟超過一天的，到那天才算
  }
  learn.sort((a, b) => S.cards[a][1] - S.cards[b][1]);
  rev.sort((a, b) => S.cards[a][1] - S.cards[b][1] || SRS.hash(a + t) - SRS.hash(b + t));
  const extra = S.prefs.extra?.day === t ? S.prefs.extra.n : 0, revs = rev.slice(0, Math.max(0, S.prefs.rev - log[1]));
  // 和 Anki 一樣：新字也算在每天的複習上限裡，複習快滿的那天新字會變少。自己按「再學 10 個」的不受限
  const want = Math.max(0, S.prefs.new - log[0]), room = Math.max(0, S.prefs.rev - log[1] - log[0] - revs.length);
  const left = extra ? Math.max(0, S.prefs.new + extra - log[0]) : Math.min(want, room);
  return { learn, rev: revs, fresh: left ? freshIds(left, log[0]) : [], held: extra ? 0 : want - left };
}
function pickNext(q, last) {
  const t = now(), due = q.learn.filter(id => S.cards[id][1] <= t), mix = SRS.C.mix;
  if (due.length) return due[0];
  if (q.fresh.length && q.rev.length && mix !== 'mix') return mix === 'rev' ? q.rev[0] : q.fresh[0];
  if (q.fresh.length && q.rev.length) {
    const every = Math.max(2, Math.floor((q.fresh.length + q.rev.length) / q.fresh.length));
    return logSum(today())[3] % every === every - 1 ? q.fresh[0] : q.rev[0];
  }
  if (q.rev.length || q.fresh.length) return q.rev[0] || q.fresh[0];
  const soon = q.learn.filter(id => S.cards[id][1] <= t + SRS.C.ahead * 6e4);
  return soon.find(id => id !== last) || soon[0] || null;
}

/* ---------- 發音 ---------- */
let voice = null, tts;
function pickVoice() {
  const v = window.speechSynthesis?.getVoices?.().filter(x => /^en[-_]US/i.test(x.lang)) || [];
  voice = ['Samantha', 'Ava', 'Google US English', 'Microsoft Aria', 'Microsoft Jenny', 'Allison'].map(n => v.find(x => x.name.includes(n))).find(Boolean) || v.find(x => x.default) || v[0] || null;
}
if (window.speechSynthesis) { pickVoice(); speechSynthesis.addEventListener?.('voiceschanged', pickVoice); }
async function speak(text) {
  text = text.replace(/^Mr\.$/, 'Mister').replace(/^Mrs\.$/, 'Missus');
  if (window.speechSynthesis) {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = .9; if (voice) u.voice = voice;
    return speechSynthesis.speak(u);
  }
  try { tts = tts ?? await window.claude?.use?.('tts') ?? false; if (tts) await tts.speak(text, { language: 'en', rate: .9 }); } catch {}
}
const hush = () => window.speechSynthesis?.cancel();
const soundBtn = (text, label) => h('button', { class: 'icon', 'aria-label': label, onclick: e => { e.stopPropagation(); speak(text); } }, icon('sound', 22));

/* ---------- 共用 ---------- */
let view = 'home', toastT;
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2600); }
function show(...kids) { $('#main').replaceChildren(...kids.flat()); }
function go(v) { hush(); view = v; if (['home', 'deck', 'words', 'stats', 'settings', 'sched'].includes(v)) $('#main').scrollTop = 0; render(); }
function setPref(k, v) { S.prefs[k] = v; S.prefs.m = stamp(S.prefs.m); if (!cloud.synced) cloud.early.add(k); touch('prefs'); }
const sr = t => { $('#sr').textContent = t; };   // 給螢幕報讀軟體念的
const TABS = [['home', '學習'], ['words', '單字'], ['stats', '統計'], ['settings', '設定']];
function render() {
  if (view === 'home' && !waiting() && !S.prefs.m && !Object.keys(S.cards).length) view = 'setup';
  if (view === 'setup' && S.prefs.m) view = 'home';
  const tab = { deck: 'home', sched: 'settings' }[view] || view, nav = $('#nav'); nav.hidden = !TABS.some(t => t[0] === tab);
  nav.replaceChildren(...TABS.map(([k, n]) => h('button', { 'aria-current': k === tab ? 'page' : null, onclick: () => go(k) }, icon({ home: 'home', words: 'list', stats: 'stats', settings: 'gear' }[k]), n)));
  ({ home, setup, quiz, deck, study, done, words, stats, settings, sched })[view]();
}
function openDlg(...kids) { const d = $('#dlg'); d.replaceChildren(...kids.flat()); if (!d.open) d.showModal(); }
const closeDlg = () => $('#dlg').close();
{
  const d = $('#dlg'); let down = false;
  const outside = e => { const r = d.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  d.addEventListener('pointerdown', e => { down = e.target === d && outside(e); });
  d.addEventListener('click', e => { if (e.target === d && down && outside(e)) closeDlg(); });
}
function ask(title, text, yes, fn, danger) {
  openDlg(h('h2', { style: 'font-size:22px' }, title), h('p', { class: 'mute', style: 'margin-top:8px' }, text),
    h('div', { class: 'col' }, h('button', { class: 'line' + (danger ? ' danger' : ''), onclick: () => { closeDlg(); fn(); } }, yes), h('button', { class: 'line', onclick: closeDlg }, '取消')));
}

/* ---------- 第一次使用 ---------- */
const su = { step: 1, n: 20 };
const pickBtn = (on, fn, a, b) => h('button', { 'aria-pressed': on == null ? null : String(on), onclick: fn }, h('div', {}, h('b', {}, a), h('span', {}, b)));
function setup() {
  const next = off => { su.off = off; su.step = 2; setup(); };
  if (su.step === 1) return show(h('div', { class: 'center' },
    h('h1', {}, '先看看你會多少'), h('p', { class: 'mute' }, `用 ${QUIZ_N} 題選擇題估計你的字彙量，已經會的等級就不用重背。`),
    h('button', { class: 'big', onclick: startQuiz }, '開始測驗，約 3 分鐘'),
    h('div', { class: 'pick' }, pickBtn(null, () => next([]), '不測，從最基礎開始', `${BASE.length.toLocaleString()} 張全部都學`),
      pickBtn(null, () => next([1, 2, 3, 4, 5, 6]), '不測，我大約會 3,000 字', '直接學口說、出國生活、職場和面試')),
    h('button', { class: 'text', onclick: () => $('#file').click() }, '我有備份檔，直接讀取')));
  const left = BASE.length - (su.off || []).length * LV;
  show(h('div', { class: 'center' },
    h('h1', {}, '一天學幾個新字？'), h('p', { class: 'mute' }, '複習的量會慢慢變多，剛開始選 10 或 20 個比較容易持續。'),
    h('div', { class: 'pick' }, [5, 10, 20, 30].map(n => pickBtn(su.n === n, () => { su.n = n; setup(); }, `${n} 個`, `每天學，${paceText(left, n)}看完 ${left.toLocaleString()} 張`))),
    h('button', { class: 'big', onclick: () => { setPref('off', su.off || []); setPref('new', su.n); setPref('v', 2); view = 'home'; startStudy(); } }, '開始第一張'),
    h('button', { class: 'text', onclick: () => { su.step = 1; setup(); } }, '上一步')));
}

/* ---------- 程度測驗 ---------- */
// 每一級抽幾題：基礎抽多一點，用來決定要不要跳過；後面的等級只用來估計總字彙量
const QUIZ = [4, 4, 6, 6, 6, 6, 2, 2, 2, 2, 2, 2, 2, 2].slice(0, LEVELS), QUIZ_N = QUIZ.reduce((a, b) => a + b, 0);
let qz = null;
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function startQuiz() {
  const list = [];
  QUIZ.forEach((n, k) => {
    const pool = shuffle(BASE.slice(k * LV, (k + 1) * LV));
    for (const w of pool.slice(0, n)) {
      const parts = new Set(w[3].split('、')), pos = x => x[1].split('/')[0], same = pool.filter(x => x !== w && pos(x) === pos(w)), opts = [w[3]];
      for (const x of [...same, ...pool]) { if (opts.length === 4) break; if (!x[3].split('、').some(p => parts.has(p))) { opts.push(x[3]); x[3].split('、').forEach(p => parts.add(p)); } }
      list.push({ w: w[0], z: w[3], lv: k + 1, opts: shuffle(opts), ok: null });
    }
  });
  qz = { list, at: 0, back: S.prefs.m ? 'home' : 'setup' }; hush(); view = 'quiz'; render();
}
function answerQuiz(z) { const q = qz.list[qz.at]; if (!q) return; q.ok = z === q.z; qz.at++; quiz(); }
const wordSize = w => w.length > 18 ? ' xl' : w.length > 10 ? ' long' : '';
function quiz() {
  if (!qz) { view = 'home'; return render(); }
  const q = qz.list[qz.at]; if (!q) return quizDone();
  show(h('div', { class: 'study' },
    h('header', {}, h('button', { class: 'icon', 'aria-label': '離開測驗', onclick: () => { const b = qz.back; qz = null; go(b); } }, icon('close')), h('span', { class: 'mute' }, `${qz.at + 1} / ${qz.list.length}`), h('span', { style: 'width:44px' })),
    h('div', { class: 'face' }, h('div', { class: 'word' + wordSize(q.w), lang: 'en' }, q.w), h('div', { class: 'ipa' }, soundBtn(q.w, '播放發音'))),
    h('div', { class: 'foot' }, h('p', { class: 'hint' }, qz.at < 3 ? '不確定就選「不知道」，不要用猜的，結果比較準' : null),
      h('div', { class: 'pick' }, q.opts.map(z => h('button', { onclick: () => answerQuiz(z) }, h('b', {}, z)))),
      h('button', { class: 'text', style: 'width:100%;min-height:52px', onclick: () => answerQuiz(null) }, '不知道'))));
}
function quizResult() {
  const by = QUIZ.map((n, k) => { const a = qz.list.filter(q => q.lv === k + 1); return a.filter(q => q.ok).length / a.length; });
  let skip = 0; for (const l of TRACKS[0].lv) { if (by[l - 1] >= .75) skip = l; else break; }
  return { by, est: Math.round(by.reduce((a, p) => a + p * LV, 0) / 100) * 100, off: Array.from({ length: skip }, (_, k) => k + 1), miss: qz.list.filter(q => !q.ok && q.lv <= 6).map(q => q.w.toLowerCase()) };
}
function quizDone() {
  const r = quizResult(), n = r.off.length;
  const apply = off => { const back = qz.back; qz = null; setTest(r); if (back === 'setup') { su.off = off; su.step = 2; view = 'setup'; return setup(); } setPref('off', [...new Set([...off, ...offs().filter(l => !TRACKS[0].lv.includes(l))])].sort((a, b) => a - b)); go('home'); toast('已更新學習路線'); };
  show(h('div', { class: 'center' },
    h('p', { class: 'mute' }, '測驗估計'), h('h1', { style: 'word-break:keep-all' }, `你大約認得 ${r.est.toLocaleString()} 個字`),
    h('p', { class: 'mute' }, r.est < 3000 ? '下一站是 3,000，日常對話大多聽得懂。再來是 7,000，看影集、聊各種話題會輕鬆很多。' : '日常對話大多聽得懂了。下一站是 7,000，看影集、聊各種話題會輕鬆很多。'),
    h('div', {}, TRACKS.map(t => { const p = t.lv.reduce((a, l) => a + r.by[l - 1], 0) / t.lv.length; return h('div', { class: 'lv' }, h('span', {}, t.n), h('span', { class: 'mute' }, t.k === 'base' ? `約 ${Math.round(p * 100)}%` : p < .3 ? '大多還不會' : p < .75 ? '會一部分' : '大多會'), h('div', { class: 'bar' }, h('i', { style: `width:${p * 100}%` }))); })),
    h('p', {}, n ? `第 1${n > 1 ? ` 到第 ${n}` : ''} 級你幾乎都會，建議跳過。${r.miss.length ? `答錯的 ${r.miss.length} 個基礎字會排在最前面。` : ''}` : '基礎字還有不少可以補，建議從第 1 級開始，熟的字按「簡單」很快就過。'),
    h('button', { class: 'big', onclick: () => apply(r.off) }, n ? '照建議開始' : '開始學'),
    n > 0 && h('button', { class: 'line', onclick: () => apply([]) }, '不要跳過，全部都學')));
}
// 第一次使用時先不寫 prefs.m，才會接著問每天學幾個
function setTest(r) { const v = { day: today(), est: r.est }; if (S.prefs.m) { setPref('test', v); setPref('first', r.miss); } else { S.prefs.test = v; S.prefs.first = r.miss; } }

/* ---------- 主題頁 ---------- */
let dk = 'base';
const learned = a => a && (a[0] === 2 || a[0] === 3 || a[7] === 2);
function sceneCount(s) { let n = 0; for (let k = SC0 + s * SC; k < SC0 + (s + 1) * SC; k++) if (BASE[k] && learned(S.cards[BASE[k][0].toLowerCase()])) n++; return n; }
const scenesOf = l => l > SC0 / LV ? Array.from({ length: LV / SC }, (_, k) => ((l - 1) * LV - SC0) / SC + k) : [];
const showWords = (level, scene = '') => { Object.assign(wf, { level: String(level), scene: String(scene), q: '', status: '', n: 60 }); go('words'); };
function deck() {
  const t = TRACKS.find(x => x.k === dk) || TRACKS[0], p = progress(), off = new Set(offs()), only = S.prefs.only === t.k;
  const flip = l => { const o = new Set(offs()); if (o.has(l)) o.delete(l); else o.add(l); setPref('off', [...o].sort((a, b) => a - b)); deck(); };
  const focus = () => { setPref('only', only ? '' : t.k); if (!only) setPref('sc', -1); if (!only && t.lv.every(l => off.has(l))) setPref('off', offs().filter(l => !t.lv.includes(l))); toast(only ? '新字恢復成各主題輪流' : `新字先只出「${t.n}」`); deck(); };
  show(h('div', { class: 'page' },
    h('button', { class: 'text', onclick: () => go('home') }, '回首頁'),
    h('h1', { style: 'margin:8px 0 8px' }, t.n), h('p', { class: 'mute', style: 'margin-bottom:16px' }, t.d),
    h('button', { class: 'line', style: 'width:100%', onclick: focus }, only ? '改回各主題輪流學' : '先專心學這個主題'),
    t.lv.map(l => [h('div', { class: 'set', style: 'margin-top:20px' }, h('div', {}, h('b', {}, `第 ${l} 級 ${LEVEL_NAMES[l - 1]}`), h('p', {}, off.has(l) ? '跳過，不會出新字' : `學會 ${p.lv[l - 1]} / ${LV}`)),
      h('input', { type: 'checkbox', class: 'sw', role: 'switch', 'aria-label': `第 ${l} 級加入學習`, checked: !off.has(l), onchange: () => flip(l) })),
      !scenesOf(l).length && h('button', { class: 'text', onclick: () => showWords(l) }, '看這一級的單字'),
      scenesOf(l).map(s => { const n = sceneCount(s); return h('button', { class: 'lv', onclick: () => sceneMenu(s, l) }, h('span', {}, SCENES[s], S.prefs.sc === s && n < SC && h('span', { class: 'mute small', style: 'margin-left:10px' }, '先學')), h('span', { class: 'mute' }, `${n} / ${SC}`), h('div', { class: 'bar' }, h('i', { style: `width:${n / SC * 100}%` }))); })])));
}
function sceneMenu(s, l) {
  openDlg(h('h2', { style: 'font-size:22px' }, SCENES[s]), h('p', { class: 'mute', style: 'margin-top:8px' }, [3, 14, 27, 41].map(k => BASE[SC0 + s * SC + k]?.[0]).filter(Boolean).join(', ')),
    h('div', { class: 'col' }, h('button', { class: 'line', onclick: () => { closeDlg(); setPref('sc', s); if (offs().includes(l)) setPref('off', offs().filter(x => x !== l)); toast(`新字會先出「${SCENES[s]}」`); deck(); } }, '先學這個情境'),
      h('button', { class: 'line', onclick: () => { closeDlg(); showWords(l, s); } }, '看這 50 張'), h('button', { class: 'line', onclick: closeDlg }, '取消')));
}

/* ---------- 首頁 ---------- */
function progress() {
  const lv = Array.from({ length: LEVELS }, () => 0); let known = 0;
  for (const [id, a] of Object.entries(S.cards)) if (POS.has(id) && learned(a)) { lv[levelOf(id) - 1]++; known++; }
  return { lv, known };
}
function home() {
  badge();
  const q = queues(), next = pickNext(q), w = next && word(next), total = q.fresh.length + q.learn.length + q.rev.length, st = streak(), p = progress(), wait = waiting();
  const zh = next && dirOf(next) === 'zh', off = new Set(offs()), only = TRACKS.find(t => t.k === S.prefs.only);
  const own = mineIds(), ownKnown = own.filter(id => learned(S.cards[id])).length;
  show(h('div', { class: 'home' },
    h('section', { class: 'field' },
      h('header', {}, h('h1', {}, '英文單字卡'), st > 0 && h('span', {}, `連續 ${st} 天`)),
      h('div', { class: 'stack' }, h('i'), h('i'), h('button', { disabled: wait || !w, onclick: startStudy },
        wait ? h('span', { class: 'mute' }, '正在讀取你的進度…') : w ? [h('b', { class: zh ? 'zh' : w.w.length > 12 ? 'sm' : null }, zh ? w.z : w.w), h('span', { class: 'mute small' }, tagOf(next) || '下一張')] : [h('b', { class: 'zh' }, '今天完成了'), h('span', { class: 'mute small' }, `明天有 ${dueTomorrow()} 張要複習`)])),
      h('div', { class: 'counts' }, [['新單字', q.fresh.length], ['學習中', q.learn.length], ['要複習', q.rev.length]].map(([a, n]) => h('div', {}, h('strong', {}, String(n)), h('span', {}, a))))),
    h('section', { class: 'below' },
      w || wait ? h('button', { class: 'big', disabled: wait, onclick: startStudy }, logSum(today())[3] ? '繼續學習' : '開始學習')
        : h('button', { class: 'big', onclick: learnMore }, '再學 10 個新字'),
      q.held > 0 && h('p', { class: 'note' }, q.fresh.length ? `今天要複習的比較多，新字先少出 ${q.held} 個。` : '今天要複習的已經到每天上限，新字先不出。'),
      broken && h('p', { class: 'note' }, '上次存的進度讀不出來，已經另外留了一份。有備份檔的話，可以到設定讀取備份。'),
      cloud.state === 'slow' && h('p', { class: 'note' }, '現在連不到雲端，先使用這台裝置上的進度。'),
      cloud.state === 'error' && h('p', { class: 'note' }, '雲端同步中斷了，進度先存在這台裝置。重新整理頁面可以再試一次。'),
      !store && cloud.state === 'local' && h('p', { class: 'note' }, '進度存不進這個瀏覽器（不允許儲存，或空間滿了），關掉頁面後會消失。'),
      store && cloud.state === 'local' && navigator.standalone === false && h('p', { class: 'note' }, '建議加到主畫面：按 Safari 的分享鈕，選「加入主畫面」。只在 Safari 裡用的話，太久沒開，進度可能被系統清掉。'),
      store && cloud.state === 'local' && p.known >= 50 && (!S.bk || today() - S.bk >= 30) && h('p', { class: 'note' }, '進度只存在這台裝置。', h('button', { class: 'text', onclick: () => go('settings') }, S.bk ? `已經 ${today() - S.bk} 天沒備份，去下載` : '去下載一份備份')),
      deskButton() && h('div', { style: 'margin-top:10px' }, deskButton()),
      !S.prefs.test && !wait && h('button', { class: 'line quizbtn', onclick: startQuiz }, h('b', {}, '先測程度，約 3 分鐘'), h('span', {}, '估計你會多少字，已經會的等級直接跳過')),
      h('h2', {}, `已學會 ${p.known.toLocaleString()} / ${BASE.length.toLocaleString()} 張`),
      (S.prefs.test || only) && h('p', { class: 'mute small' }, [S.prefs.test && `測驗估計你認得約 ${S.prefs.test.est.toLocaleString()} 個字`, only && `現在只出「${only.n}」的新字`].filter(Boolean).join('，')),
      TRACKS.map(t => {
        const on = t.lv.some(l => !off.has(l)), n = t.lv.reduce((a, l) => a + p.lv[l - 1], 0), all = t.lv.length * LV;
        return h('button', { class: 'lv', onclick: () => { dk = t.k; go('deck'); } }, h('span', {}, t.n), h('span', { class: 'mute' }, on ? `${n.toLocaleString()} / ${all.toLocaleString()}` : '跳過'),
          h('div', { class: 'bar' }, h('i', { style: `width:${n / all * 100}%` })));
      }),
      own.length > 0 && h('button', { class: 'lv', onclick: () => showWords(0) }, h('span', {}, '我新增的'), h('span', { class: 'mute' }, S.prefs.mine === 'off' ? '先不出新的' : `${ownKnown.toLocaleString()} / ${own.length.toLocaleString()}`),
        h('div', { class: 'bar' }, h('i', { style: `width:${ownKnown / own.length * 100}%` }))))));
}
const more = n => { const t = today(), x = S.prefs.extra; setPref('extra', { day: t, n: (x?.day === t ? x.n : 0) + Math.max(0, logSum(t)[0] - S.prefs.new - (x?.day === t ? x.n : 0)) + n }); };
function learnMore() { if (!freshIds(1, 0).length) return toast('開著的主題都沒有新字了，可以到首頁打開其他主題'); more(10); startStudy(); }
// 明天要看的張數：到期的複習（含今天沒看完的，最多到每天上限）加上明天到期的學習步驟
function dueTomorrow() {
  const t = today() + 1; let r = 0, l = 0;
  for (const id in S.cards) { const a = S.cards[id]; if (a[7] || !a[0] || !word(id)) continue; if (a[0] === 2) { if (a[1] <= t) r++; } else if (SRS.dayNo(a[1]) <= t) l++; }
  return Math.min(r, S.prefs.rev) + l;
}

/* ---------- 學習 ---------- */
const st = { id: null, open: false, at: 0, undo: [], n: 0, ok: 0, ms: 0, seen: 0 };
let waitT;
function startStudy() { Object.assign(st, { id: null, open: false, undo: [], n: 0, ok: 0, ms: 0 }); view = 'study'; nextCard(); }
function nextCard(force) {
  const last = st.id; st.id = (force && word(force) ? force : null) || pickNext(queues(), last); st.open = false; st.at = now(); st.seen = st.id ? S.cards[st.id]?.[8] || 0 : 0;
  if (!st.id) view = 'done';
  render();
  const w = st.id && view === 'study' && word(st.id); if (!w) return;
  const en = dirOf(st.id) === 'en'; sr(en ? w.w : w.z);
  if (S.prefs.auto && en) speak(w.w);
}
// 別台裝置剛好也複習了這張、或把這張刪掉時，換下一張
function refreshStudy() { if (st.id && (!word(st.id) || (S.cards[st.id]?.[8] || 0) !== st.seen)) nextCard(); }

// 例句裡的目標字用 * 標出來；自己新增的字沒有標，就用字首去找
function exampleParts(w) {
  if ((w.e || '').includes('*')) return w.e.split('*').map((t, k) => [t, k % 2 === 1]);
  const stem = w.w.toLowerCase().replace(/\.$/, ''), toks = (w.e || '').split(/([A-Za-z']+)/), low = toks.map(t => t.toLowerCase());
  let hit = low.indexOf(stem);
  if (hit < 0 && stem.length > 2) hit = low.findIndex(p => p.startsWith(stem.slice(0, Math.max(3, stem.length - 1))) && p.length <= stem.length + 4);
  return toks.map((t, k) => [t, k === hit]);
}
const exampleNodes = w => exampleParts(w).map(([t, on]) => on ? h('b', {}, t) : t);
// 填空：每個字只留第一個字母。找不到目標字時不顯示，免得直接露出答案
function clozeNodes(w) { const p = exampleParts(w); return p.some(x => x[1]) ? p.map(([t, on]) => on ? h('b', {}, t.replace(/[A-Za-z0-9][A-Za-z0-9'’]*/g, m => m[0] + '___')) : t) : null; }
const kind = id => { const s = S.cards[id]?.[0] || 0; return s === 0 ? 0 : s === 2 ? 2 : 1; };
function study() {
  if (!st.id || !word(st.id)) { st.id = null; view = 'done'; return render(); }
  const id = st.id, w = word(id), q = queues(), zh = dirOf(id) === 'zh', k = kind(id), t = now(), c = card(id);
  const enWord = h('div', { class: 'word' + wordSize(w.w), lang: 'en' }, w.w);
  const say = h('div', { class: 'ipa' }, w.i ? `/${w.i}/` : null, soundBtn(w.w, '播放單字發音'));
  const ex = w.e && [h('p', { class: 'ex', lang: 'en' }, exampleNodes(w)), h('p', { class: 'exz' }, w.t), h('div', { style: 'display:grid;justify-items:center;color:var(--mute)' }, soundBtn(plain(w.e), '播放例句'))];
  const gap = zh && !st.open && w.e && clozeNodes(w), tag = tagOf(id);
  const front = [tag && h('p', { class: 'tag' }, tag), zh ? [h('div', { class: 'word zh' }, w.z), h('p', { class: 'mute' }, w.p), gap && [h('p', { class: 'ex', lang: 'en' }, gap), h('p', { class: 'exz' }, w.t)]] : [enWord, say]];
  const back = zh ? [enWord, say, ex] : [h('p', { class: 'mean' }, h('small', {}, w.p), w.z), ex];
  const answers = Object.values(S.log).reduce((n, d) => n + Object.values(d).reduce((m, a) => m + a[3], 0), 0);
  show(h('div', { class: 'study' },
    h('header', {}, h('div', {}, h('button', { class: 'icon', 'aria-label': '結束學習', onclick: () => go('home') }, icon('close')), h('span', { style: 'width:44px' })),
      h('div', { class: 'tri' }, [['新單字', q.fresh.length], ['學習中', q.learn.length], ['要複習', q.rev.length]].map(([a, n], j) => h('span', { class: `c${j}${j === k ? ' on' : ''}`, title: a, 'aria-label': `${a} ${n}` }, String(n)))),
      h('div', {}, h('button', { class: 'icon', 'aria-label': '回到上一張', disabled: !st.undo.length, onclick: undo }, icon('undo')), h('button', { class: 'icon', 'aria-label': '更多', onclick: cardMenu }, icon('more')))),
    h('div', { class: 'face', onclick: () => { if (!st.open && !getSelection()?.toString()) reveal(); } }, front, st.open && h('div', { class: 'ans' }, back)),
    h('div', { class: 'foot' },
      h('p', { class: 'hint' }, !st.open && zh ? '說出英文，再看答案' : answers < 8 ? (st.open ? '想不起來按「重來」，想起來了按「良好」' : '先在心裡想意思，再看答案') : null),
      st.open ? h('div', { class: 'rate' }, ['重來', '困難', '良好', '簡單'].map((n, j) => h('button', { class: 'r' + (j + 1), onclick: () => rate(j + 1) }, h('small', {}, SRS.fmt(SRS.answer(c, j + 1, t, id), t)), n)))
        : h('button', { class: 'big', style: 'min-height:68px', onclick: reveal }, '顯示答案'))));
}
function reveal() {
  const w = st.id && word(st.id); if (!w) return;
  const zh = dirOf(st.id) === 'zh'; st.open = true; study(); sr(zh ? w.w : `${w.z}。${plain(w.e)}`);
  if (S.prefs.auto && zh) speak(w.w);
}
function rate(g) {
  const id = st.id; if (!id || !word(id)) return nextCard();
  const c = card(id), t = now(), day = today(), L = logEntry(day), spent = Math.min(6e4, Math.max(0, t - st.at));
  st.undo.push({ id, card: S.cards[id] ? [...S.cards[id]] : null, day, log: [...L], n: st.n, ok: st.ok, ms: st.ms }); if (st.undo.length > 30) st.undo.shift();
  if (c.s === 0) L[0]++; if (c.s === 2) { L[1]++; if (g > 1) L[2]++; }
  L[3]++; L[4] += spent; L[5] = stamp(L[5]); st.n++; st.ms += spent; if (g > 1) st.ok++;
  const o = SRS.answer(c, g, t, id);
  put(id, o); touch(logDoc(day));
  // 常忘記的卡：預設只提醒（和 Anki 一樣），設定成暫停的才會停
  if (o.leech) toast(o.x ? `「${word(id).w}」已經忘了 ${o.l} 次，先暫停。可以在單字頁放回學習。` : `「${word(id).w}」已經忘了 ${o.l} 次。可以按右上角的「更多」修改內容，換個好記的例句。`);
  nextCard();
}
function undo() {
  const u = st.undo.pop(); if (!u) return;
  const t = now(); put(u.id, Object.assign(u.card ? SRS.unpack(u.card) : SRS.fresh(), { m: t }));
  S.log[u.day] = S.log[u.day] || bag(); S.log[u.day][S.dev] = Object.assign(u.log, { 5: stamp(S.log[u.day][S.dev]?.[5]) }); touch(logDoc(u.day));
  Object.assign(st, { n: u.n, ok: u.ok, ms: u.ms }); view = 'study'; nextCard(u.id);
}
function setAside(id, x) { put(id, Object.assign(card(id), { x, m: now() })); }
function cardMenu() {
  const id = st.id, w = word(id), act = (x, msg) => { st.undo.push({ id, card: S.cards[id] ? [...S.cards[id]] : null, day: today(), log: [...logEntry()], n: st.n, ok: st.ok, ms: st.ms }); setAside(id, x); closeDlg(); toast(msg); nextCard(); };
  openDlg(h('h2', {}, w.w), h('div', { class: 'col' },
    h('button', { class: 'line', onclick: () => act(2, '已標成學會，不會再出現') }, '我早就會了，不用再出現'),
    h('button', { class: 'line', onclick: () => act(1, '已暫停這張') }, '先暫停這張'),
    h('button', { class: 'line', onclick: () => editWord(id) }, '修改內容'),
    h('button', { class: 'line', onclick: closeDlg }, '取消')));
}
function done() {
  clearTimeout(waitT);
  const q = queues(), L = logSum(today()), n = st.n, first = q.learn.length > 0;
  if (pickNext(q)) { view = 'study'; return nextCard(); }
  // 還有今天要再看的學習卡：算出要等多久，時間到自動回來
  const ms = first ? S.cards[q.learn[0]][1] - now() - SRS.C.ahead * 6e4 : 0, mins = Math.max(1, Math.ceil(ms / 6e4));
  if (first) waitT = setTimeout(() => view === 'done' && render(), Math.min(3e4, Math.max(1000, ms)));
  show(h('div', { class: 'center' },
    h('h1', {}, first ? '先休息一下' : '今天的單字完成了'),
    h('p', { class: 'mute' }, first ? `還有 ${q.learn.length} 張剛學的字，約 ${mins < 90 ? `${mins} 分鐘` : `${+(mins / 60).toFixed(1)} 小時`}後再看一次。` : `明天有 ${dueTomorrow()} 張要複習。`),
    h('div', { class: 'nums' }, [[L[0], '今天新學'], [n ? Math.round(st.ok / n * 100) + '%' : '–', '這次記得'], [Math.max(1, Math.round(L[4] / 6e4)), '今天分鐘']].map(([a, b]) => h('div', {}, h('strong', {}, String(a)), h('span', {}, b)))),
    h('button', { class: 'big', onclick: () => go('home') }, '回首頁'),
    h('button', { class: 'line', onclick: learnMore }, '再學 10 個新字'),
    st.undo.length > 0 && h('button', { class: 'text', onclick: undo }, '回到上一張')));
}

/* ---------- 單字庫 ---------- */
const wf = { q: '', level: '', scene: '', status: '', n: 60 };
const STATUS = [['', '全部狀態'], ['new', '還沒學'], ['learn', '學習中'], ['rev', '複習中'], ['mature', '記熟了'], ['known', '早就會'], ['off', '暫停'], ['leech', '常忘記']];
function statusOf(id) { const a = S.cards[id]; if (!a) return 'new'; if (a[7]) return a[7] === 2 ? 'known' : 'off'; return a[0] === 0 ? 'new' : a[0] !== 2 ? 'learn' : a[2] >= 21 ? 'mature' : 'rev'; }
function statusText(id) {
  const s = statusOf(id), a = S.cards[id]; if (s !== 'rev' && s !== 'mature') return STATUS.find(x => x[0] === s)[1];
  const d = a[1] - today(); return d <= 0 ? '今天複習' : d === 1 ? '明天複習' : `${d} 天後複習`;
}
function words() {
  const list = h('div'), info = h('p', { class: 'mute small', style: 'margin:12px 0 4px' });
  const draw = () => {
    const q = wf.q.trim().toLowerCase();
    let ids = allIds().filter(id => (!wf.level || String(levelOf(id)) === wf.level) && (!wf.scene || String(sceneOf(id)) === wf.scene) && (!wf.status || (wf.status === 'leech' ? (S.cards[id]?.[6] || 0) >= SRS.C.leech : statusOf(id) === wf.status)));
    if (q) ids = ids.map(id => { const w = word(id), e = w.w.toLowerCase(); return [id, e === q ? 0 : e.startsWith(q) ? 1 : e.includes(q) ? 2 : w.z.includes(q) ? 3 : 9]; }).filter(x => x[1] < 9).sort((a, b) => a[1] - b[1]).map(x => x[0]);
    info.textContent = `${ids.length.toLocaleString()} 個字`;
    list.replaceChildren(...ids.slice(0, wf.n).map(id => { const w = word(id); return h('button', { class: 'row', onclick: () => detail(id) }, h('div', {}, h('b', { lang: 'en' }, w.w), h('span', {}, w.z)), h('em', {}, statusText(id))); }),
      ...(ids.length > wf.n ? [h('button', { class: 'text', style: 'width:100%;margin-top:12px', onclick: () => { wf.n += 100; draw(); } }, '顯示更多')] : []),
      ...(ids.length ? [] : [h('p', { class: 'note' }, q ? '找不到這個字，可以自己新增。' : '這裡目前沒有單字。')]));
  };
  const sel = (id, k, opts, label) => { const e = h('select', { id, 'aria-label': label, onchange: ev => { wf[k] = ev.target.value; wf.n = 60; if (k === 'level') { wf.scene = ''; return words(); } draw(); } }, opts.map(([v, n, sub]) => sub ? h('optgroup', { label: n }, sub.map(([a, b]) => h('option', { value: a }, b))) : h('option', { value: v }, n))); e.value = wf[k]; return e; };
  words.draw = draw;
  show(h('div', { class: 'page' }, h('h1', {}, '單字'),
    h('div', { class: 'tools' }, h('input', { type: 'search', id: 'q', placeholder: '搜尋英文或中文', 'aria-label': '搜尋單字', autocapitalize: 'off', autocomplete: 'off', value: wf.q, oninput: e => { wf.q = e.target.value; wf.n = 60; draw(); } }),
      h('div', {}, sel('f-level', 'level', [['', '全部等級'], ...TRACKS.map(t => ['', t.n, t.lv.map(l => [String(l), `第 ${l} 級 ${LEVEL_NAMES[l - 1]}`])]), ['0', '我新增的']], '等級'), sel('f-status', 'status', STATUS, '狀態')),
      scenesOf(+wf.level).length > 0 && sel('f-scene', 'scene', [['', '全部情境'], ...scenesOf(+wf.level).map(s => [String(s), SCENES[s]])], '情境'),
      h('div', {}, h('button', { class: 'line', onclick: () => editWord(null) }, '新增單字'), h('button', { class: 'line', onclick: importCards }, '一次加很多張'))), info, list));
  draw();
}
const afterEdit = () => { if (view === 'words') words.draw(); else if (view === 'study') study(); else if (view === 'settings' || view === 'home') render(); };
function detail(id) {
  const w = word(id), c = card(id), s = statusOf(id);
  const act = (fn, msg) => () => { fn(); toast(msg); words.draw(); detail(id); };
  openDlg(h('h2', { lang: 'en' }, w.w), h('div', { class: 'ipa', style: 'margin:0' }, w.i ? `/${w.i}/` : null, soundBtn(w.w, '播放單字發音')),
    h('p', { style: 'font-size:20px;font-weight:600' }, h('span', { class: 'mute', style: 'font-weight:400;font-size:16px;margin-right:8px' }, w.p), w.z),
    w.e && h('p', { style: 'margin-top:12px', lang: 'en' }, exampleNodes(w)), w.t && h('p', { class: 'mute' }, w.t),
    h('dl', {}, [['狀態', statusText(id)], levelOf(id) ? ['等級', `第 ${levelOf(id)} 級 ${LEVEL_NAMES[levelOf(id) - 1]}`] : null, sceneOf(id) >= 0 ? ['情境', SCENES[sceneOf(id)]] : null, c.r ? ['看過', `${c.r} 次`] : null, c.l ? ['忘記', `${c.l} 次`] : null, c.s === 2 ? ['間隔', `${c.i} 天`] : null, c.s >= 2 && c.e ? ['輕鬆度', `${Math.round(c.e * 100)}%`] : null].filter(Boolean).map(([a, b]) => [h('dt', {}, a), h('dd', {}, b)])),
    h('div', { class: 'col' },
      s === 'known' || s === 'off' ? h('button', { class: 'line', onclick: act(() => setAside(id, 0), '已放回學習') }, '放回學習')
        : [h('button', { class: 'line', onclick: act(() => setAside(id, 2), '已標成學會') }, '我早就會了'), h('button', { class: 'line', onclick: act(() => setAside(id, 1), '已暫停') }, '暫停這張')],
      c.s > 0 && h('button', { class: 'line', onclick: act(() => put(id, Object.assign(SRS.fresh(), { m: now() })), '已重新開始') }, '從頭學這個字'),
      h('button', { class: 'line', onclick: () => editWord(id) }, '修改內容'), h('button', { class: 'line', onclick: closeDlg }, '關閉')));
}
let draft = null;
function editWord(id, keep) {
  const raw = id && word(id)?.e, w = keep || (id ? { ...word(id), e: plain(raw) } : { w: wf.q && /^[a-z' -]+$/i.test(wf.q) ? wf.q : '', p: '', i: '', z: '', e: '', t: '' });
  const F = [['w', '英文', true], ['z', '中文意思', true], ['p', '詞性，例如 n.'], ['i', '音標'], ['e', '英文例句'], ['t', '例句翻譯']];
  draft = { id, w: { ...w } };
  openDlg(h('h2', { style: 'font-size:22px' }, id ? '修改單字' : '新增單字'), h('form', {
    onsubmit: e => {
      e.preventDefault(); const v = {}; for (const [k] of F) v[k] = $('#ed-' + k).value.trim();
      if (!v.w || !v.z) return;
      if (raw && v.e === plain(raw)) v.e = raw;
      const low = v.w.toLowerCase();
      if (!id && mineIds().length >= MAXOWN) return toast(`自己新增的卡片最多 ${MAXOWN.toLocaleString()} 張`);
      if (!id && (POS.has(low) || mineIds().some(x => S.custom[x].w.toLowerCase() === low)) && !keep?.dup) { toast('這個字已經有了，再按一次就照樣新增'); keep = { dup: true }; return; }
      const key = id || newId(); S.custom[key] = { ...v, m: stamp(S.custom[key]?.m) }; touch(customDoc(key)); draft = null; closeDlg(); toast(id ? '已儲存' : S.prefs.mine === 'off' ? '已新增' : '已新增，會排進新單字'); afterEdit();
    }
  }, F.map(([k, n, req]) => h('label', {}, n, h('input', { type: 'text', id: 'ed-' + k, required: req, maxlength: LIM[k], value: w[k] || '', autocomplete: 'off', autocapitalize: 'off', oninput: e => { draft.w[k] = e.target.value; } }))),
    h('button', { class: 'big' }, '儲存'),
    id && S.custom[id] && h('button', { type: 'button', class: 'line danger', onclick: () => { S.custom[id] = { ...S.custom[id], x: 1, m: stamp(S.custom[id].m) }; touch(customDoc(id)); closeDlg(); toast(id.startsWith('u:') ? '已刪除' : '已改回原本內容'); if (view === 'study' && !word(id)) nextCard(); else afterEdit(); } }, id.startsWith('u:') ? '刪除這個字' : '改回原本內容'),
    h('button', { type: 'button', class: 'line', onclick: closeDlg }, '取消')));
}
$('#dlg').addEventListener('close', () => { draft = null; imp = null; });

/* ---------- 一次加很多張、匯出 ---------- */
let imp = null;
function importCards() {
  const info = h('p', { class: 'mute small', role: 'status' }), list = h('div', { class: 'small' }), btn = h('button', { class: 'big', disabled: true, onclick: addImported }, '加入');
  let t;
  const scan = () => {
    const r = SRS.parseCards(area.value), have = new Set(mineIds().map(id => S.custom[id].w.toLowerCase())), room = MAXOWN - have.size, rows = []; let dup = 0, over = 0;
    for (const x of r.rows) { const k = x.w.toLowerCase(); if (POS.has(k) || have.has(k)) { dup++; continue; } have.add(k); if (rows.length >= room) over++; else rows.push(x); }
    imp = { rows };
    info.textContent = area.value.trim() ? [`讀到 ${rows.length.toLocaleString()} 張新卡片`, dup && `${dup.toLocaleString()} 張已經有了，會跳過`, r.bad && `${r.bad.toLocaleString()} 行看不懂，會跳過`, over && `超過上限 ${MAXOWN.toLocaleString()} 張的 ${over.toLocaleString()} 張不會加入`].filter(Boolean).join('；') + '。' : '';
    list.replaceChildren(...rows.slice(0, 3).map(x => h('p', {}, h('b', { lang: 'en' }, x.w), '　', x.z, x.e ? h('span', { class: 'mute' }, '　' + x.e) : null)), ...(rows.length > 3 ? [h('p', { class: 'mute' }, `…還有 ${(rows.length - 3).toLocaleString()} 張`)] : []));
    btn.disabled = !rows.length; btn.textContent = rows.length ? `加入 ${rows.length.toLocaleString()} 張` : '加入';
  };
  const area = h('textarea', { id: 'im-text', rows: 7, 'aria-label': '要加入的卡片', placeholder: 'apple 蘋果\ntake off 起飛\nbreak a leg 祝你好運', autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false', oninput: () => { clearTimeout(t); t = setTimeout(scan, 250); } });
  const file = h('input', { type: 'file', accept: '.txt,.tsv,.csv,text/plain,text/csv,text/tab-separated-values', hidden: true, onchange: async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (f.size > 3e6) return toast('檔案太大了，請分幾次加入'); try { area.value = await f.text(); scan(); } catch { toast('讀不到這個檔案'); } } });
  openDlg(h('h2', { style: 'font-size:22px' }, '一次加很多張'),
    h('p', { class: 'mute', style: 'margin-top:8px' }, '一行一張，英文在前、中文在後。可以直接貼「apple 蘋果」，或用 Tab、逗號分開；後面還能接詞性、音標、例句、例句翻譯。也可以選 .txt、.csv 檔，Anki 匯出的文字檔也行。'),
    h('div', { class: 'col' }, area, h('button', { class: 'line', onclick: () => file.click() }, '從檔案讀取'), file, info, list, btn, h('button', { class: 'line', onclick: closeDlg }, '取消')));
}
function addImported() {
  const rows = imp?.rows || []; if (!rows.length) return;
  for (const x of rows) { const id = newId(); S.custom[id] = { ...x, m: stamp(0) }; touch(customDoc(id)); }
  closeDlg(); toast(`已加入 ${rows.length.toLocaleString()} 張${S.prefs.mine === 'off' ? '' : '，會排進新單字'}`); afterEdit();
}
// 存成檔案：Claude 裡用它的下載，iPhone 用分享（可以存到「檔案」），其他瀏覽器直接下載
async function saveFile(filename, data, type) {
  if (window.claude?.use) { try { const d = await claude.use('downloads'); if (!d) { toast('這裡不能下載檔案'); return false; } await d.save({ filename, data }); return true; } catch { toast('沒有下載'); return false; } }
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (ios && typeof File === 'function' && navigator.canShare) {
    const f = new File([data], filename, { type });
    if (navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e?.name === 'AbortError') return false; } }
  }
  const a = h('a', { href: URL.createObjectURL(new Blob([data], { type })), download: filename, hidden: true }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); return true;
}
// 匯出自己新增的卡片：用 Tab 分開的文字檔，可以再匯進來，也可以匯進 Anki
async function exportMine() {
  const ids = mineIds(); if (!ids.length) return toast('還沒有自己新增的卡片');
  const cell = v => /["\t\n]/.test(v) ? '"' + v.replaceAll('"', '""') + '"' : v;
  const data = ids.map(id => { const w = S.custom[id]; return [w.w, w.z, w.p, w.i, plain(w.e), w.t].map(cell).join('\t'); }).join('\n') + '\n';
  if (await saveFile(`我的單字卡-${new Date().toLocaleDateString('sv')}.txt`, data, 'text/plain')) toast(`已匯出 ${ids.length.toLocaleString()} 張`);
}

/* ---------- 統計 ---------- */
function dateText(day) { const d = new Date(day * 864e5); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; }
function chart(data, unit, labels) {
  const max = Math.max(1, ...data.map(d => d[1])), top = data.findIndex(d => d[1] === max), tip = h('p', { class: 'tip' }, ' ');
  const say = d => { tip.textContent = `${d[0]}：${d[1]} ${unit}`; };
  return h('div', { class: 'chart' }, tip, h('div', { class: 'cols' }, data.map((d, k) => h('div', { tabindex: 0, role: 'img', 'aria-label': `${d[0]} ${d[1]} ${unit}`, onpointerenter: () => say(d), onclick: () => say(d), onfocus: () => say(d) }, k === top && d[1] > 0 ? String(d[1]) : null, h('i', { style: `height:${d[1] ? Math.max(3, d[1] / max * 84) : 0}%` })))),
    h('div', { class: 'axis' }, labels.map(l => h('span', {}, l))),
    h('details', {}, h('summary', {}, '看每天的數字'), h('table', {}, data.filter(d => d[1]).map(d => h('tr', {}, h('td', {}, d[0]), h('td', {}, `${d[1]} ${unit}`))))));
}
function stats() {
  const t = today(), L = logSum(t), days = Array.from({ length: 30 }, (_, k) => t - 29 + k), sums = days.map(logSum);
  const r = sums.reduce((a, x) => a + x[1], 0), ok = sums.reduce((a, x) => a + x[2], 0), cnt = { new: 0, learn: 0, rev: 0, mature: 0, known: 0, off: 0 };
  for (const id of allIds()) cnt[statusOf(id)]++;
  const fc = Array.from({ length: 14 }, (_, k) => [k === 0 ? '今天' : k === 1 ? '明天' : dateText(t + k), 0]);
  for (const id in S.cards) { const a = S.cards[id]; if (!a[0] || a[7] || !word(id)) continue; const k = Math.max(0, (a[0] === 2 ? a[1] : SRS.dayNo(a[1])) - t); if (k < 14) fc[k][1]++; }
  const seg = [['學習中', cnt.learn, 'var(--s1)'], ['複習中', cnt.rev, 'var(--s2)'], ['記熟了或早就會', cnt.mature + cnt.known, 'var(--s3)'], ['還沒學', cnt.new, 'var(--line)']];
  show(h('div', { class: 'page' }, h('h1', {}, '統計'),
    h('div', { class: 'nums' }, [[L[3], '今天作答次數'], [streak(), '連續天數'], [r ? Math.round(ok / r * 100) + '%' : '–', '30 天複習記得']].map(([a, b]) => h('div', {}, h('strong', {}, String(a)), h('span', {}, b)))),
    h('h2', {}, '所有單字'),
    h('div', { class: 'seg', role: 'img', 'aria-label': seg.map(s => s[0] + s[1]).join('、') }, seg.filter(s => s[1]).map(s => h('i', { style: `flex:${s[1]} 0 0;background:${s[2]}`, title: `${s[0]} ${s[1]}` }))),
    h('div', { class: 'key' }, seg.map(s => h('div', {}, h('i', { style: 'background:' + s[2] }), h('span', { class: 'small' }, s[0]), h('strong', {}, s[1].toLocaleString())))),
    h('p', { class: 'mute small', style: 'margin-top:10px' }, '間隔到 21 天以上算記熟了。'),
    h('h2', {}, '最近 30 天作答次數'), sums.some(x => x[3]) ? chart(days.map((d, k) => [dateText(d), sums[k][3]]), '次', [dateText(t - 29), '今天']) : h('p', { class: 'mute' }, '學過第一張卡片之後，這裡會出現每天的次數。'),
    h('h2', {}, '接下來 14 天要複習'), fc.some(x => x[1]) ? chart(fc, '張', ['今天', dateText(t + 13)]) : h('p', { class: 'mute' }, '有單字進入複習後，這裡會顯示每天的張數。')));
}

/* ---------- 設定 ---------- */
function settings() {
  const row = (title, sub, ctl) => h('div', { class: 'set' }, h('div', {}, h('b', {}, title), sub && h('p', {}, sub)), ctl);
  const step = (k, by, lo, hi, name) => { const o = h('output', {}, String(S.prefs[k])), f = d => () => { setPref(k, Math.min(hi, Math.max(lo, S.prefs[k] + d))); if (k === 'new') settings(); else o.textContent = S.prefs[k]; }; return h('div', { class: 'step' }, h('button', { 'aria-label': name + '減少', onclick: f(-by) }, '−'), o, h('button', { 'aria-label': name + '增加', onclick: f(by) }, '+')); };
  const dirSel = () => { const e = h('select', { id: 'p-dir', 'aria-label': '卡片正面', onchange: ev => { setPref('v', 2); setPref('dir', ev.target.value); } }, [['auto', '自動'], ['en', '英文，想中文'], ['zh', '中文，想英文']].map(([v, n]) => h('option', { value: v }, n))); e.value = dirPref(); return e; };
  const mineSel = () => { const e = h('select', { id: 'p-mine', 'aria-label': '我新增的卡片什麼時候出現', onchange: ev => setPref('mine', ev.target.value === 'first' ? undefined : ev.target.value) }, [['first', '排在最前面'], ['mix', '和其他主題輪流'], ['off', '先不出新的']].map(([v, n]) => h('option', { value: v }, n))); e.value = S.prefs.mine || 'first'; return e; };
  const own = mineIds().length, ago = today() - S.bk;
  const sync = { ok: cloud.fail ? '同步遇到問題，進度先存在這台裝置，會再試一次。' : '進度會自動存到你的 Claude 帳號，手機和電腦看到的一樣。', loading: '正在讀取雲端進度…', slow: '現在連不到雲端，進度先存在這台裝置。', error: '雲端同步中斷了，重新整理頁面可以再試。', local: store ? '進度存在這個瀏覽器裡，換裝置請用下面的備份。' : '進度存不進這個瀏覽器（不允許儲存，或空間滿了），關掉頁面後會消失。' }[cloud.state];
  show(h('div', { class: 'page' }, h('h1', {}, '設定'),
    row('每天新單字', S.prefs.new ? `路線裡還有 ${leftCount().toLocaleString()} 張沒學，${paceText(leftCount(), S.prefs.new)}學完` : '現在不出新字，只複習', step('new', 5, 0, 200, '每天新單字')),
    row('每天最多複習', '新字也算在裡面，複習多的那天新字會自動少出', step('rev', 50, 50, 9950, '每天最多複習')),
    row('複習時間', '學習步驟、間隔怎麼算、忘記後怎麼排。預設和 Anki 一樣', h('button', { class: 'line', onclick: () => go('sched') }, '調整')),
    row('學習路線', '在首頁點主題，可以跳過等級，或指定先學哪個情境', h('button', { class: 'line', onclick: () => go('home') }, '去首頁')),
    row('程度測驗', S.prefs.test ? `上次估計約 ${S.prefs.test.est.toLocaleString()} 個字` : `${QUIZ_N} 題，約 3 分鐘`, h('button', { class: 'line', onclick: startQuiz }, S.prefs.test ? '再測一次' : '開始測驗')),
    row('卡片正面', '自動：新字先看英文，熟了改成看中文說英文', dirSel()),
    row('自動念出單字', null, h('input', { type: 'checkbox', class: 'sw', id: 'p-auto', role: 'switch', 'aria-label': '自動念出單字', checked: S.prefs.auto, onchange: e => setPref('auto', e.target.checked) })),
    h('h2', {}, '我的卡片'), h('p', { class: 'mute' }, own ? `你新增了 ${own.toLocaleString()} 張，會和內建的單字一起排複習。` : '除了內建的單字，也可以加入自己的卡片，一起排複習。'),
    own > 0 && row('新卡片什麼時候出現', null, mineSel()),
    h('div', { class: 'btns', style: 'margin-top:12px' }, h('button', { class: 'line', onclick: () => editWord(null) }, '新增一張'), h('button', { class: 'line', onclick: importCards }, '一次加很多張'), own > 0 && h('button', { class: 'line', onclick: exportMine }, '匯出我新增的')),
    h('h2', {}, '進度'), h('p', { class: 'mute' }, sync),
    cloud.state === 'local' && store && h('p', { class: 'mute small', style: 'margin-top:6px' }, S.bk ? `上次下載備份：${ago <= 0 ? '今天' : `${ago} 天前`}。` : '還沒有下載過備份。建議每隔一陣子存一份。'),
    h('div', { class: 'btns', style: 'margin-top:12px' }, h('button', { class: 'line', onclick: backup }, '下載備份'), h('button', { class: 'line', onclick: () => $('#file').click() }, '讀取備份'), h('button', { class: 'line danger', onclick: () => ask('清除全部進度？', '所有單字會回到還沒學，統計也會歸零。你新增的單字會留著。清除前建議先下載備份，之後可以用「完全換成備份」救回來。', '清除進度', reset, true) }, '清除進度')),
    deskButton() && [h('h2', {}, '電腦 App'), h('p', { class: 'mute', style: 'margin-bottom:12px' }, '有自己的圖示和視窗，進度和這裡同步。'), deskButton()],
    h('h2', {}, '電腦快捷鍵'), h('p', { class: 'mute' }, '空白鍵看答案，再按一次是「良好」。1 到 4 是四個按鈕，Z 回上一張，R 再念一次。'),
    h('div', { style: 'margin-top:28px' }, h('claude-share'))));
}
async function backup() {
  const data = JSON.stringify({ app: 'wordcards', ver: 2, at: now(), cards: S.cards, log: S.log, custom: S.custom, prefs: S.prefs });
  if (await saveFile(`單字卡備份-${new Date().toLocaleDateString('sv')}.json`, data, 'application/json')) { S.bk = today(); saveSoon(); if (view === 'settings') render(); }
}
// 讀取備份：先整份檢查過再用。可以選「合併」或「完全換成備份」；這台還沒有進度時直接換
async function restore(e) {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let d;
  try { if (f.size > 2e7) throw 0; d = JSON.parse(await f.text()); if (!d || d.app !== 'wordcards') throw 0; } catch { return toast('讀不懂這個檔案，請選「下載備份」存下的 .json'); }
  const b = tidy(d), t = now();
  // 備份裡的時間如果比現在還晚（存檔那台的時鐘不準），一律當成現在，免得永遠蓋過之後的進度
  for (const a of Object.values(b.cards)) a[8] = Math.min(a[8], t);
  for (const day in b.log) for (const a of Object.values(b.log[day])) a[5] = Math.min(a[5], t);
  for (const v of Object.values(b.custom)) v.m = Math.min(v.m, t);
  b.prefs.m = Math.min(b.prefs.m, t);
  const n = Object.values(b.cards).filter(a => a[0] || a[7]).length, own = Object.keys(b.custom).filter(id => id.startsWith('u:') && !b.custom[id].x).length;
  if (!Object.keys(S.cards).length && !mineIds().length) return useBackup(b, true);
  openDlg(h('h2', { style: 'font-size:22px' }, '讀取備份'),
    h('p', { class: 'mute', style: 'margin-top:8px' }, `這份備份有 ${n.toLocaleString()} 張學過的卡片${own ? `、${own.toLocaleString()} 張自己新增的` : ''}${Number.isFinite(d.at) ? `，存於 ${new Date(d.at).toLocaleDateString('zh-TW')}` : ''}。`),
    h('p', { class: 'mute', style: 'margin-top:8px' }, '合併：每張卡各自留比較新的那一份，適合把另一台裝置的進度帶過來。完全換成備份：回到備份當時的樣子，適合誤按清除進度之後救回來。'),
    h('div', { class: 'col' },
      h('button', { class: 'line', onclick: () => { closeDlg(); useBackup(b, false); } }, '合併'),
      h('button', { class: 'line danger', onclick: () => ask('完全換成備份的內容？', '現在的進度、統計、設定和自己新增的卡片，都會變成備份當時的樣子。備份之後才學的會不見，而且無法復原。', '換成備份', () => useBackup(b, true), true) }, '完全換成備份'),
      h('button', { class: 'line', onclick: closeDlg }, '取消')));
}
function useBackup(b, replace) {
  const t = now();
  if (replace) {
    // 每一筆都蓋上現在的時間，雲端和其他裝置才會跟著換；備份裡沒有的卡片回到還沒學
    for (const id in S.cards) if (!b.cards[id]) S.cards[id] = [0, 0, 0, 0, 0, 0, 0, 0, stamp(S.cards[id][8])];
    for (const id in b.cards) S.cards[id] = [...b.cards[id].slice(0, 8), stamp(S.cards[id]?.[8])];
    for (const day in S.log) for (const dev in S.log[day]) if (!b.log[day]?.[dev]) S.log[day][dev] = [0, 0, 0, 0, 0, stamp(S.log[day][dev][5])];
    for (const day in b.log) for (const dev in b.log[day]) { const old = (S.log[day] = S.log[day] || bag())[dev]; S.log[day][dev] = [...b.log[day][dev].slice(0, 5), stamp(old?.[5])]; }
    for (const id in S.custom) if (!b.custom[id]) S.custom[id] = { ...S.custom[id], x: 1, m: stamp(S.custom[id].m) };
    for (const id in b.custom) S.custom[id] = { ...b.custom[id], m: stamp(S.custom[id]?.m) };
    S.prefs = { ...b.prefs, m: stamp(S.prefs.m) }; applySch();
  } else mergeIn(asDocs(b), false);
  for (const id in S.cards) touch(docOf(id)); for (const id in S.custom) touch(customDoc(id)); for (const day in S.log) touch(logDoc(day)); touch('prefs');
  cloud.early.clear(); saveLocal(); st.id = null; st.undo = []; view = view === 'setup' ? 'home' : 'settings';
  render(); toast(replace ? '已換成備份的內容' : '已合併備份裡的進度');
}
function reset() {
  const t = now();
  for (const id in S.cards) put(id, Object.assign(SRS.fresh(), { m: t }));
  for (const day in S.log) { for (const k in S.log[day]) S.log[day][k] = [0, 0, 0, 0, 0, stamp(S.log[day][k][5])]; touch(logDoc(day)); }
  if (S.prefs.extra) setPref('extra', { day: 0, n: 0 }); st.undo = []; toast('進度已清除'); render();
}

/* ---------- 複習時間：比照 Anki 的牌組選項，預設值和可填範圍都一樣 ---------- */
// [設定名稱, 標題, 說明, 單位或選項]；只有一格的是小標題
const SCH = [
  ['新卡片'],
  ['steps', '學習步驟', '新字按「重來」回到第一步，按「良好」前進到下一步，走完才進入複習。用空白分開，m 是分鐘、h 是小時、d 是天。'],
  ['grad', '畢業間隔', '走完學習步驟後，隔幾天第一次複習。', '天'],
  ['easyIvl', '簡單間隔', '新字直接按「簡單」時，隔幾天複習。', '天'],
  ['mix', '新字和複習的順序', '', [['mix', '混在一起'], ['rev', '先複習'], ['new', '先學新字']]],
  ['忘記的卡片'],
  ['relearn', '重新學習步驟', '複習時按「重來」，要先照這幾步重新學過才回到複習。留空白就直接排回複習。'],
  ['minIvl', '最短間隔', '忘記的卡片重新學會後，至少隔幾天再複習。', '天'],
  ['lapse', '忘記後保留的間隔', '0 是從頭算起，0.5 是保留原本間隔的一半。'],
  ['leech', '常忘記的門檻', '同一張卡忘記這麼多次就提醒你，之後每多忘一半的次數再提醒一次。', '次'],
  ['leechAct', '常忘記的卡片', '', [['tag', '只提醒'], ['off', '提醒並暫停']]],
  ['間隔怎麼算'],
  ['ease', '起始輕鬆度', '按「良好」時，下次間隔大約是這次的幾倍。之後每張卡會依你的作答自己升降。'],
  ['easyBonus', '簡單加成', '按「簡單」時，間隔再多乘的倍數。'],
  ['hard', '困難間隔', '按「困難」時，下次間隔是這次的幾倍。'],
  ['im', '間隔倍率', '所有複習間隔一起乘上這個數。想記得更牢就調低（例如 0.9），想少複習就調高。'],
  ['maxIvl', '最長間隔', '再熟的卡，最久也會在這麼多天內出現一次。', '天'],
  ['每天的時間'],
  ['rollover', '幾點換日', '過了這個時間才算新的一天，熬夜到半夜仍算同一天。', '點'],
  ['ahead', '提前學習', '沒有別的卡可學時，幾分鐘內到期的學習卡會提早出現。填 0 就一定等到時間。', '分鐘']
];
// 用目前的設定試算，讓人看得出改了之後卡片會怎麼出現
function schedPreview() {
  let c = SRS.fresh(), t = now(); const a = [];
  for (let k = 0; k < 12; k++) {
    const o = SRS.answer(c, 3, t, '', .5); a.push(SRS.fmt(o, t));
    if (o.s === 2 && (a.filter(x => x.includes('天') || x.includes('月') || x.includes('年')).length >= 6 || o.i >= SRS.C.maxIvl)) break;
    t = o.s === 2 ? SRS.dayStart(o.d) + 36e5 : o.d; c = o;
  }
  const f = SRS.answer({ ...SRS.fresh(), s: 2, i: 30, e: SRS.C.ease, d: today(), r: 5 }, 1, now(), '', .5);
  return [`新字每次都按「良好」：${a.join(' → ')} …`, `隔 30 天的卡按「重來」：${f.s === 3 ? `${SRS.fmt(f, now())}後再看，學回來之後隔 ${f.i} 天複習` : `隔 ${f.i} 天複習`}`];
}
function sched() {
  let cur = SRS.clean(S.prefs.sch);
  const pv = h('div', { class: 'pv', role: 'status' }), back = h('button', { class: 'line', onclick: () => ask('恢復預設值？', '這一頁的設定會全部改回和 Anki 一樣的預設值。已經排好的卡片日期不會變。', '恢復預設值', () => { setPref('sch', SRS.clean()); applySch(); sched(); toast('已恢復預設值'); }) }, '恢復預設值');
  // 改完只更新試算，不重畫整頁，才不會打斷正在填的下一格
  const fresh = () => { pv.replaceChildren(...schedPreview().map(x => h('p', {}, x))); back.disabled = JSON.stringify(cur) === JSON.stringify(SRS.clean()); };
  const save = (k, v) => { cur = SRS.clean({ ...cur, [k]: v }); setPref('sch', cur); applySch(); fresh(); return cur[k]; };
  const field = ([k, name, sub, x]) => {
    if (!name) return h('h2', {}, k);
    const text = h('div', {}, h('b', {}, name), sub && h('p', {}, sub));
    if (Array.isArray(x)) { const e = h('select', { id: 's-' + k, 'aria-label': name, onchange: ev => save(k, ev.target.value) }, x.map(([v, n]) => h('option', { value: v }, n))); e.value = cur[k]; return h('div', { class: 'set' }, text, e); }
    if (!SRS.RANGE[k]) return h('div', { class: 'set wide' }, text, h('input', { type: 'text', id: 's-' + k, 'aria-label': name, value: cur[k], placeholder: '沒有步驟', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', onchange: e => {
      const typed = e.target.value.trim().split(/[\s,，、]+/).filter(Boolean).length, got = save(k, e.target.value); e.target.value = got;
      if (SRS.parseSteps(got).length !== typed) toast(got ? `有看不懂的步驟，已整理成「${got}」` : '看不懂這些步驟，已清空');
    } }));
    const [lo, hi] = SRS.RANGE[k];
    return h('div', { class: 'set' }, text, h('div', { class: 'num' }, h('input', { type: 'text', inputmode: 'decimal', id: 's-' + k, 'aria-label': `${name}，可以填 ${lo} 到 ${hi}`, value: String(cur[k]), autocomplete: 'off', onchange: e => {
      const v = Number(e.target.value.trim().replace(',', '.'));
      if (!e.target.value.trim() || !Number.isFinite(v)) { e.target.value = String(cur[k]); return toast('請填數字'); }
      const got = save(k, v); e.target.value = String(got);
      if (got !== v) toast(`可以填 ${lo} 到 ${hi}，已改成 ${got}`);
    } }), x && h('span', {}, x)));
  };
  show(h('div', { class: 'page' },
    h('button', { class: 'text', onclick: () => go('settings') }, '回設定'),
    h('h1', { style: 'margin:8px 0 8px' }, '複習時間'),
    h('p', { class: 'mute' }, '預設值和 Anki 一樣，不確定就不用改。改了以後只影響之後作答的卡片，已經排好的日期不會變。'),
    pv, SCH.map(field), h('div', { style: 'margin-top:28px' }, back)));
  fresh();
}

/* ---------- 桌面 App ---------- */
// 圖示：藍底加一疊白色字卡。mac 要自己留邊和圓角，手機由系統裁切
function drawIcon(size, mac) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), k = size / 1024, box = (a, b, w, hh, r, fill) => { x.fillStyle = fill; x.beginPath(); x.roundRect(a * k, b * k, w * k, hh * k, r * k); x.fill(); };
  if (mac) { box(100, 100, 824, 824, 186, '#2457f5'); x.translate(100 * k, 100 * k); x.scale(.8047, .8047); } else box(0, 0, 1024, 1024, 0, '#2457f5');
  box(282, 640, 460, 190, 56, '#8ea8fa'); box(232, 560, 560, 220, 64, '#c3d0fd'); box(182, 214, 660, 516, 76, '#ffffff');
  x.fillStyle = '#121212'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = `600 ${330 * k}px Lexend, "SF Pro Rounded", system-ui, sans-serif`; x.fillText('Aa', 512 * k, 588 * k);
  return c.toDataURL('image/png');
}
window.drawIcon = drawIcon;
let desk = null, deskState = '';
async function startDesktop() {
  try {
    desk = await window.claude?.use?.('desktop'); if (!desk) return;
    if (desk.app) {
      await document.fonts?.load?.('600 80px Lexend').catch(() => {});
      desk.app.dock.setIcon(drawIcon(512, true)).catch(() => {});
      desk.window.setOptions({ width: 460, height: 820, minWidth: 360, minHeight: 600 }).catch(() => {});
      badge(); return;
    }
    deskState = await desk.install.state();
    if (deskState !== 'unavailable' && (view === 'home' || view === 'settings')) render();
  } catch {}
}
function badge() { if (!desk?.app) return; const q = queues(), n = q.fresh.length + q.learn.length + q.rev.length; desk.app.dock.setBadge(n ? String(n) : '').catch(() => {}); }
function deskButton() {
  if (deskState !== 'available' && !(deskState === 'installed' && desk.install.open)) return null;
  const has = deskState === 'installed';
  return h('button', { class: 'line', style: 'width:100%', onclick: async () => { try { const r = await desk.install[has ? 'open' : 'request'](); if (r === 'installed') { deskState = r; render(); } else if (r === 'failed') toast('沒有成功，請再試一次'); } catch { toast('沒有成功，請再試一次'); } } }, has ? '打開電腦 App' : '裝成電腦 App');
}

/* ---------- 鍵盤與啟動 ---------- */
document.addEventListener('keydown', e => {
  if (view === 'quiz') { const q = qz?.list[qz.at]; if (!q || e.metaKey || e.ctrlKey) return; if ('1234'.includes(e.key)) answerQuiz(q.opts[+e.key - 1]); else if (e.key === '0') answerQuiz(null); return; }
  if (view !== 'study' || $('#dlg').open || e.ctrlKey || e.altKey || (e.metaKey && e.key !== 'z')) return;
  const k = e.key.toLowerCase();
  if ((k === ' ' || k === 'enter') && e.target instanceof Element && e.target.closest('button,a,input,select,textarea,summary')) return;
  if (k === ' ' || k === 'enter') { e.preventDefault(); if (!e.repeat) st.open ? rate(3) : reveal(); }
  else if (st.open && '1234'.includes(k)) rate(+k);
  else if (k === 'z') { e.preventDefault(); undo(); } else if (k === 'r') { const w = st.id && word(st.id); if (w) speak(w.w); } else if (k === 'escape') go('home');
});
addEventListener('pagehide', saveLocal);
document.addEventListener('visibilitychange', () => { if (document.hidden) { saveLocal(); clearTimeout(cloud.timer); flush(); } else { pull(); if (loaded && (view === 'home' || view === 'done')) render(); } });
// 同一個瀏覽器開了兩個分頁（或同時開著 App 和網頁）：另一邊一存檔，這邊就把它的進度合併進來
addEventListener('storage', e => { if (loaded && e.key === KEY && e.newValue && e.newValue !== lastRaw && fromStore(e.newValue)) afterSync(); });
addEventListener('pageshow', e => { if (e.persisted) pull(); });

function start(d) {
  if (!BASE.length) return show(h('div', { class: 'center' }, h('h1', {}, '單字沒有載入'), h('p', { class: 'mute' }, '請確認網路之後，重新整理這一頁。')));
  // 字型另外載入，連不到字型網站時不會卡住畫面
  if (!$('#file')) {
    document.head.append(h('link', { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Lexend:wght@400;500;600&display=swap' }));
    document.body.append(h('input', { type: 'file', id: 'file', accept: '.json,application/json', hidden: true, onchange: restore }));
  }
  load(); startCloud(); startDesktop();
  if (d?.wf) Object.assign(wf, d.wf);
  if (d?.view && d.view !== 'done' && d.view !== 'setup' && d.view !== 'quiz') view = d.view;
  if (d?.dk) dk = d.dk;
  if (view === 'study') { if (d.id && word(d.id)) { st.id = d.id; st.at = now(); st.seen = S.cards[d.id]?.[8] || 0; st.open = !!d.open; } else view = 'home'; }
  render();
  if (d?.draft) editWord(d.draft.id, d.draft.w);
}
window.claude?.hot?.snapshot?.(() => ({ view, wf, dk, id: st.id, open: st.open, draft }));
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
}
