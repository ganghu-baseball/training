{
const $ = s => document.querySelector(s);
const now = () => Date.now();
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
const S = { cards: {}, log: {}, custom: {}, prefs: { new: 20, rev: 200, level: 1, dir: 'auto', auto: true, m: 0 }, dev: '' };
let store = true;

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (d) { S.cards = d.cards || {}; S.log = d.log || {}; S.custom = d.custom || {}; Object.assign(S.prefs, d.prefs); S.dev = d.dev || ''; }
  } catch { store = false; }
  if (!S.dev) S.dev = Math.random().toString(36).slice(2, 6);
}
let saveT;
function saveLocal() {
  clearTimeout(saveT); saveT = 0;
  try { localStorage.setItem(KEY, JSON.stringify(S)); store = true; } catch { store = false; }
}
const saveSoon = () => { saveT = saveT || setTimeout(saveLocal, 300); };

function word(id) {
  const c = S.custom[id], b = BASE[POS.get(id)];
  if (c && !c.x) return c;
  return b && { w: b[0], p: b[1], i: b[2], z: b[3], e: b[4], t: b[5] };
}
const mineIds = () => Object.keys(S.custom).filter(id => id.startsWith('u:') && !S.custom[id].x);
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
const docOf = id => POS.has(id) ? 'cards-' + Math.floor(POS.get(id) / 100) : 'cards-u';
function put(id, c) { S.cards[id] = SRS.pack(c); touch(docOf(id)); }

// 每天的紀錄：[新字, 複習, 複習答對, 作答次數, 花費毫秒, 修改時間]，分裝置存，同步時才不會互相蓋掉
function logEntry(day = today()) { return ((S.log[day] = S.log[day] || {})[S.dev] = S.log[day][S.dev] || [0, 0, 0, 0, 0, 0]); }
function logSum(day) { const o = [0, 0, 0, 0, 0]; for (const a of Object.values(S.log[day] || {})) for (let k = 0; k < 5; k++) o[k] += a[k] || 0; return o; }
function streak() { let d = today(), n = 0; if (!logSum(d)[3]) d--; while (logSum(d)[3]) { n++; d--; } return n; }

/* ---------- 雲端同步（沒有雲端時只存這台裝置） ---------- */
const cloud = { state: 'local', col: null, dirty: new Set(), busy: false, timer: 0 };
function touch(doc) { cloud.dirty.add(doc); saveSoon(); clearTimeout(cloud.timer); cloud.timer = setTimeout(flush, 700); }
const waiting = () => cloud.state === 'loading';

function docBody(name) {
  if (name === 'log') return { days: S.log };
  if (name === 'prefs') return { ...S.prefs };
  if (name === 'custom') return { items: S.custom };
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
// 每張卡片各自比修改時間，較新的留下
function mergeIn(docs, complete) {
  const seen = {}, days = {}, items = {}; let changed = false, prefsM = 0;
  for (const d of docs) {
    const v = d.data() || {};
    if (d.id.startsWith('cards-')) for (const [id, a] of Object.entries(v.c || {})) {
      if (!Array.isArray(a)) continue;
      if (!seen[id] || a[8] > seen[id][8]) seen[id] = a;
    }
    if (d.id === 'log') Object.assign(days, v.days);
    if (d.id === 'custom') Object.assign(items, v.items);
    if (d.id === 'prefs') { prefsM = v.m || 0; if (prefsM > S.prefs.m) { Object.assign(S.prefs, v); changed = true; } }
  }
  for (const [id, a] of Object.entries(seen)) if (!S.cards[id] || a[8] > S.cards[id][8]) { S.cards[id] = [...a]; changed = true; }
  for (const [day, devs] of Object.entries(days)) for (const [dev, a] of Object.entries(devs || {})) {
    const mine = (S.log[day] = S.log[day] || {})[dev];
    if (!mine || a[5] > mine[5]) { S.log[day][dev] = [...a]; changed = true; }
  }
  for (const [id, a] of Object.entries(items)) if (!S.custom[id] || a.m > S.custom[id].m) { S.custom[id] = { ...a }; changed = true; }
  if (complete) {
    for (const [id, a] of Object.entries(S.cards)) if (!seen[id] || a[8] > seen[id][8]) touch(docOf(id));
    for (const [day, devs] of Object.entries(S.log)) for (const [dev, a] of Object.entries(devs)) if (a[5] > (days[day]?.[dev]?.[5] || 0)) touch('log');
    for (const [id, a] of Object.entries(S.custom)) if (a.m > (items[id]?.m || 0)) touch('custom');
    if (S.prefs.m > prefsM) touch('prefs');
  }
  if (changed) saveSoon();
  return changed;
}
async function startCloud() {
  if (!window.claude?.use) return;
  cloud.state = 'loading';
  const slow = setTimeout(() => { if (cloud.state === 'loading') { cloud.state = 'slow'; render(); } }, 10000);
  const off = () => { clearTimeout(slow); cloud.state = 'local'; render(); };
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    const id = db && await user?.id();
    if (!id) return off();
    cloud.col = db.collection('data/users/' + id);
    cloud.col.onSnapshot(snap => {
      const sure = !snap.metadata.fromCache, first = sure && cloud.state !== 'ok';
      const changed = mergeIn(snap.docs, sure);
      if (sure) { clearTimeout(slow); cloud.state = 'ok'; if (cloud.dirty.size) { clearTimeout(cloud.timer); cloud.timer = setTimeout(flush, 700); } }
      if (first && !$('#dlg').open) return view === 'study' ? refreshStudy() : render();
      if (changed && !$('#dlg').open) { if (view === 'study') refreshStudy(); else if (view === 'home' || view === 'stats') render(); }
    }, () => { clearTimeout(slow); cloud.state = 'error'; render(); });
  } catch { off(); }
}

/* ---------- 今天要學的字 ---------- */
const isNew = id => { const a = S.cards[id]; return !a || (!a[0] && !a[7]); };
// 新字：自己加的、指定先學的情境、測驗答錯的優先，其他從每個開啟的主題輪流拿
function freshIds(left, turn) {
  const out = new Set(), take = id => { if (out.size < left && word(id) && isNew(id)) out.add(id); };
  const off = new Set(offs()), ids = freshIds.ids = freshIds.ids || [...POS.keys()], sc = S.prefs.sc;
  mineIds().forEach(take);
  if (sc >= 0 && !off.has(Math.floor((SC0 + sc * SC) / LV) + 1)) ids.slice(SC0 + sc * SC, SC0 + (sc + 1) * SC).forEach(take);
  if (!S.prefs.only) (S.prefs.first || []).forEach(take);
  const lanes = only => TRACKS.filter(t => !only || t.k === only).map(t => {
    const spans = t.lv.filter(l => !off.has(l)).map(l => [(l - 1) * LV, l * LV]);
    let s = 0, at = spans.length ? spans[0][0] : 0;
    return () => {
      while (s < spans.length) {
        while (at < spans[s][1]) { const id = ids[at++]; if (id && !out.has(id) && isNew(id)) return id; }
        if (++s < spans.length) at = spans[s][0];
      }
    };
  });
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
    if (a[0] === 2) { if (a[1] <= t) rev.push(id); } else learn.push(id);
  }
  learn.sort((a, b) => S.cards[a][1] - S.cards[b][1]);
  rev.sort((a, b) => S.cards[a][1] - S.cards[b][1] || SRS.hash(a + t) - SRS.hash(b + t));
  const extra = S.prefs.extra?.day === t ? S.prefs.extra.n : 0;
  const left = Math.max(0, S.prefs.new + extra - log[0]), fresh = left ? freshIds(left, log[0]) : [];
  return { learn, rev: rev.slice(0, Math.max(0, S.prefs.rev - log[1])), fresh };
}
function pickNext(q, last) {
  const t = now(), due = q.learn.filter(id => S.cards[id][1] <= t);
  if (due.length) return due[0];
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
function go(v) { hush(); view = v; if (['home', 'deck', 'words', 'stats', 'settings'].includes(v)) $('#main').scrollTop = 0; render(); }
function setPref(k, v) { S.prefs[k] = v; S.prefs.m = now(); touch('prefs'); }
const TABS = [['home', '學習'], ['words', '單字'], ['stats', '統計'], ['settings', '設定']];
function render() {
  if (view === 'home' && !waiting() && !S.prefs.m && !Object.keys(S.cards).length) view = 'setup';
  if (view === 'setup' && S.prefs.m) view = 'home';
  const nav = $('#nav'); nav.hidden = view !== 'deck' && !TABS.some(t => t[0] === view);
  nav.replaceChildren(...TABS.map(([k, n]) => h('button', { 'aria-current': k === (view === 'deck' ? 'home' : view) ? 'page' : null, onclick: () => go(k) }, icon({ home: 'home', words: 'list', stats: 'stats', settings: 'gear' }[k]), n)));
  ({ home, setup, quiz, deck, study, done, words, stats, settings })[view]();
}
function openDlg(...kids) { const d = $('#dlg'); d.replaceChildren(...kids.flat()); if (!d.open) d.showModal(); }
const closeDlg = () => $('#dlg').close();
$('#dlg').addEventListener('click', e => { if (e.target === e.currentTarget) closeDlg(); });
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
      pickBtn(null, () => next([1, 2, 3, 4, 5, 6]), '不測，我大約會 3,000 字', '直接學口說、出國生活、職場和面試'))));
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
  let skip = 0, sum = 0; TRACKS[0].lv.forEach((l, k) => { sum += by[k]; if (by[k] >= .8 && sum / (k + 1) >= .8) skip = l; });
  return { by, est: Math.round(by.reduce((a, p) => a + p * LV, 0) / 100) * 100, off: Array.from({ length: skip }, (_, k) => k + 1), miss: qz.list.filter(q => !q.ok && q.lv <= 6).map(q => q.w.toLowerCase()) };
}
function quizDone() {
  const r = quizResult(), n = r.off.length;
  const apply = off => { const back = qz.back; qz = null; setTest(r); if (back === 'setup') { su.off = off; su.step = 2; view = 'setup'; return setup(); } setPref('off', off); go('home'); toast('已更新學習路線'); };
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
  show(h('div', { class: 'home' },
    h('section', { class: 'field' },
      h('header', {}, h('h1', {}, '英文單字卡'), st > 0 && h('span', {}, `連續 ${st} 天`)),
      h('div', { class: 'stack' }, h('i'), h('i'), h('button', { disabled: wait || !w, onclick: startStudy },
        wait ? h('span', { class: 'mute' }, '正在讀取你的進度…') : w ? [h('b', { class: zh ? 'zh' : w.w.length > 12 ? 'sm' : null }, zh ? w.z : w.w), h('span', { class: 'mute small' }, tagOf(next) || '下一張')] : [h('b', { class: 'zh' }, '今天完成了'), h('span', { class: 'mute small' }, `明天有 ${dueOn(1)} 張要複習`)])),
      h('div', { class: 'counts' }, [['新單字', q.fresh.length], ['學習中', q.learn.length], ['要複習', q.rev.length]].map(([a, n]) => h('div', {}, h('strong', {}, String(n)), h('span', {}, a))))),
    h('section', { class: 'below' },
      w || wait ? h('button', { class: 'big', disabled: wait, onclick: startStudy }, logSum(today())[3] ? '繼續學習' : '開始學習')
        : h('button', { class: 'big', onclick: () => { more(10); startStudy(); } }, '再學 10 個新字'),
      cloud.state === 'slow' && h('p', { class: 'note' }, '現在連不到雲端，先使用這台裝置上的進度。'),
      cloud.state === 'error' && h('p', { class: 'note' }, '雲端同步中斷了，進度先存在這台裝置。重新整理頁面可以再試一次。'),
      !store && cloud.state === 'local' && h('p', { class: 'note' }, '這個瀏覽器不允許儲存資料，關掉頁面後進度會消失。'),
      deskButton() && h('div', { style: 'margin-top:10px' }, deskButton()),
      !S.prefs.test && !wait && h('button', { class: 'line quizbtn', onclick: startQuiz }, h('b', {}, '先測程度，約 3 分鐘'), h('span', {}, '估計你會多少字，已經會的等級直接跳過')),
      h('h2', {}, `已學會 ${p.known.toLocaleString()} / ${BASE.length.toLocaleString()} 張`),
      (S.prefs.test || only) && h('p', { class: 'mute small' }, [S.prefs.test && `測驗估計你認得約 ${S.prefs.test.est.toLocaleString()} 個字`, only && `現在只出「${only.n}」的新字`].filter(Boolean).join('，')),
      TRACKS.map(t => {
        const on = t.lv.some(l => !off.has(l)), n = t.lv.reduce((a, l) => a + p.lv[l - 1], 0), all = t.lv.length * LV;
        return h('button', { class: 'lv', onclick: () => { dk = t.k; go('deck'); } }, h('span', {}, t.n), h('span', { class: 'mute' }, on ? `${n.toLocaleString()} / ${all.toLocaleString()}` : '跳過'),
          h('div', { class: 'bar' }, h('i', { style: `width:${n / all * 100}%` })));
      }))));
}
const more = n => { const t = today(), x = S.prefs.extra; setPref('extra', { day: t, n: (x?.day === t ? x.n : 0) + Math.max(0, logSum(t)[0] - S.prefs.new - (x?.day === t ? x.n : 0)) + n }); };
function dueOn(k) { const t = today() + k; let n = 0; for (const a of Object.values(S.cards)) if (!a[7] && (a[0] === 2 && (k === 1 ? a[1] <= t && a[1] > t - 1 : a[1] === t))) n++; return n; }

/* ---------- 學習 ---------- */
const st = { id: null, open: false, at: 0, undo: [], n: 0, ok: 0, ms: 0, seen: 0 };
let waitT;
function startStudy() { Object.assign(st, { id: null, open: false, undo: [], n: 0, ok: 0, ms: 0 }); view = 'study'; nextCard(); }
function nextCard(force) {
  const last = st.id; st.id = force || pickNext(queues(), last); st.open = false; st.at = now(); st.seen = st.id ? S.cards[st.id]?.[8] || 0 : 0;
  if (!st.id) view = 'done';
  render();
  if (st.id && S.prefs.auto && dirOf(st.id) === 'en') speak(word(st.id).w);
}
// 別台裝置剛好也複習了這張時，換下一張
function refreshStudy() { if (st.id && (S.cards[st.id]?.[8] || 0) !== st.seen) nextCard(); }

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
  if (!st.id) { view = 'done'; return render(); }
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
function reveal() { st.open = true; study(); if (S.prefs.auto && dirOf(st.id) === 'zh') speak(word(st.id).w); }
function rate(g) {
  const id = st.id, c = card(id), t = now(), day = today(), L = logEntry(day), spent = Math.min(6e4, t - st.at);
  st.undo.push({ id, card: S.cards[id] ? [...S.cards[id]] : null, day, log: [...L], n: st.n, ok: st.ok, ms: st.ms }); if (st.undo.length > 30) st.undo.shift();
  if (c.s === 0) L[0]++; if (c.s === 2) { L[1]++; if (g > 1) L[2]++; }
  L[3]++; L[4] += spent; L[5] = t; st.n++; st.ms += spent; if (g > 1) st.ok++;
  const o = SRS.answer(c, g, t, id);
  put(id, o); touch('log');
  if (o.x && !c.x) toast(`「${word(id).w}」忘了 ${o.l} 次，先暫停。可以在單字頁恢復。`);
  nextCard();
}
function undo() {
  const u = st.undo.pop(); if (!u) return;
  const t = now(); put(u.id, Object.assign(u.card ? SRS.unpack(u.card) : SRS.fresh(), { m: t }));
  S.log[u.day] = S.log[u.day] || {}; S.log[u.day][S.dev] = Object.assign(u.log, { 5: t }); touch('log');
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
  const q = queues(), L = logSum(today()), n = st.n, first = q.learn[0] && Math.max(1, Math.ceil((S.cards[q.learn[0]][1] - now()) / 6e4 - SRS.C.ahead));
  if (pickNext(q)) { view = 'study'; return nextCard(); }
  if (first) waitT = setTimeout(() => view === 'done' && render(), 3e4);
  show(h('div', { class: 'center' },
    h('h1', {}, first ? '先休息一下' : '今天的單字完成了'),
    h('p', { class: 'mute' }, first ? `還有 ${q.learn.length} 張剛學的字，約 ${first} 分鐘後再看一次。` : `明天有 ${dueOn(1)} 張要複習。`),
    h('div', { class: 'nums' }, [[L[0], '今天新學'], [n ? Math.round(st.ok / n * 100) + '%' : '–', '這次記得'], [Math.max(1, Math.round(L[4] / 6e4)), '今天分鐘']].map(([a, b]) => h('div', {}, h('strong', {}, String(a)), h('span', {}, b)))),
    h('button', { class: 'big', onclick: () => go('home') }, '回首頁'),
    h('button', { class: 'line', onclick: () => { more(10); startStudy(); } }, '再學 10 個新字'),
    st.undo.length > 0 && h('button', { class: 'text', onclick: undo }, '回到上一張')));
}

/* ---------- 單字庫 ---------- */
const wf = { q: '', level: '', scene: '', status: '', n: 60 };
const STATUS = [['', '全部狀態'], ['new', '還沒學'], ['learn', '學習中'], ['rev', '複習中'], ['mature', '記熟了'], ['known', '早就會'], ['off', '暫停']];
function statusOf(id) { const a = S.cards[id]; if (!a) return 'new'; if (a[7]) return a[7] === 2 ? 'known' : 'off'; return a[0] === 0 ? 'new' : a[0] !== 2 ? 'learn' : a[2] >= 21 ? 'mature' : 'rev'; }
function statusText(id) {
  const s = statusOf(id), a = S.cards[id]; if (s !== 'rev' && s !== 'mature') return STATUS.find(x => x[0] === s)[1];
  const d = a[1] - today(); return d <= 0 ? '今天複習' : d === 1 ? '明天複習' : `${d} 天後複習`;
}
function words() {
  const list = h('div'), info = h('p', { class: 'mute small', style: 'margin:12px 0 4px' });
  const draw = () => {
    const q = wf.q.trim().toLowerCase();
    let ids = allIds().filter(id => (!wf.level || String(levelOf(id)) === wf.level) && (!wf.scene || String(sceneOf(id)) === wf.scene) && (!wf.status || statusOf(id) === wf.status));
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
      h('button', { class: 'line', onclick: () => editWord(null) }, '新增單字')), info, list));
  draw();
}
const afterEdit = () => { if (view === 'words') words.draw(); else if (view === 'study') study(); };
function detail(id) {
  const w = word(id), c = card(id), s = statusOf(id);
  const act = (fn, msg) => () => { fn(); toast(msg); words.draw(); detail(id); };
  openDlg(h('h2', { lang: 'en' }, w.w), h('div', { class: 'ipa', style: 'margin:0' }, w.i ? `/${w.i}/` : null, soundBtn(w.w, '播放單字發音')),
    h('p', { style: 'font-size:20px;font-weight:600' }, h('span', { class: 'mute', style: 'font-weight:400;font-size:16px;margin-right:8px' }, w.p), w.z),
    w.e && h('p', { style: 'margin-top:12px', lang: 'en' }, exampleNodes(w)), w.t && h('p', { class: 'mute' }, w.t),
    h('dl', {}, [['狀態', statusText(id)], levelOf(id) ? ['等級', `第 ${levelOf(id)} 級 ${LEVEL_NAMES[levelOf(id) - 1]}`] : null, sceneOf(id) >= 0 ? ['情境', SCENES[sceneOf(id)]] : null, c.r ? ['看過', `${c.r} 次`] : null, c.l ? ['忘記', `${c.l} 次`] : null, c.s === 2 ? ['間隔', `${c.i} 天`] : null].filter(Boolean).map(([a, b]) => [h('dt', {}, a), h('dd', {}, b)])),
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
      if (!id && POS.has(v.w.toLowerCase()) && !keep?.dup) { toast('這個字已經在單字庫裡，再按一次就照樣新增'); keep = { dup: true }; return; }
      S.custom[id || 'u:' + now().toString(36)] = { ...v, m: now() }; touch('custom'); draft = null; closeDlg(); toast(id ? '已儲存' : '已新增，會排在新單字最前面'); afterEdit();
    }
  }, F.map(([k, n, req]) => h('label', {}, n, h('input', { type: 'text', id: 'ed-' + k, required: req, value: w[k] || '', autocomplete: 'off', autocapitalize: 'off', oninput: e => { draft.w[k] = e.target.value; } }))),
    h('button', { class: 'big' }, '儲存'),
    id && S.custom[id] && h('button', { type: 'button', class: 'line danger', onclick: () => { S.custom[id] = { ...S.custom[id], x: 1, m: now() }; touch('custom'); closeDlg(); toast(id.startsWith('u:') ? '已刪除' : '已改回原本內容'); if (view === 'study' && !word(id)) nextCard(); else afterEdit(); } }, id.startsWith('u:') ? '刪除這個字' : '改回原本內容'),
    h('button', { type: 'button', class: 'line', onclick: closeDlg }, '取消')));
}
$('#dlg').addEventListener('close', () => { draft = null; });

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
  for (const a of Object.values(S.cards)) if (a[0] === 2 && !a[7]) { const k = Math.max(0, a[1] - t); if (k < 14) fc[k][1]++; }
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
  const sync = { ok: cloud.fail ? '同步遇到問題，進度先存在這台裝置，會再試一次。' : '進度會自動存到你的 Claude 帳號，手機和電腦看到的一樣。', loading: '正在讀取雲端進度…', slow: '現在連不到雲端，進度先存在這台裝置。', error: '雲端同步中斷了，重新整理頁面可以再試。', local: store ? '進度存在這個瀏覽器裡，換裝置請用下面的備份。' : '這個瀏覽器不允許儲存資料，關掉頁面後進度會消失。' }[cloud.state];
  show(h('div', { class: 'page' }, h('h1', {}, '設定'),
    row('每天新單字', S.prefs.new ? `路線裡還有 ${leftCount().toLocaleString()} 張沒學，${paceText(leftCount(), S.prefs.new)}學完` : '現在不出新字，只複習', step('new', 5, 0, 200, '每天新單字')),
    row('每天最多複習', null, step('rev', 50, 50, 9950, '每天最多複習')),
    row('學習路線', '在首頁點主題，可以跳過等級，或指定先學哪個情境', h('button', { class: 'line', onclick: () => go('home') }, '去首頁')),
    row('程度測驗', S.prefs.test ? `上次估計約 ${S.prefs.test.est.toLocaleString()} 個字` : `${QUIZ_N} 題，約 3 分鐘`, h('button', { class: 'line', onclick: startQuiz }, S.prefs.test ? '再測一次' : '開始測驗')),
    row('卡片正面', '自動：新字先看英文，熟了改成看中文說英文', dirSel()),
    row('自動念出單字', null, h('input', { type: 'checkbox', class: 'sw', id: 'p-auto', role: 'switch', 'aria-label': '自動念出單字', checked: S.prefs.auto, onchange: e => setPref('auto', e.target.checked) })),
    h('h2', {}, '進度'), h('p', { class: 'mute' }, sync),
    h('div', { class: 'btns', style: 'margin-top:12px' }, h('button', { class: 'line', onclick: backup }, '下載備份'), h('button', { class: 'line', onclick: () => $('#file').click() }, '讀取備份'), h('button', { class: 'line danger', onclick: () => ask('清除全部進度？', '所有單字會回到還沒學，統計也會歸零，而且無法復原。你新增的單字會留著。', '清除進度', reset, true) }, '清除進度')),
    h('input', { type: 'file', id: 'file', accept: '.json,application/json', hidden: true, onchange: restore }),
    deskButton() && [h('h2', {}, '電腦 App'), h('p', { class: 'mute', style: 'margin-bottom:12px' }, '有自己的圖示和視窗，進度和這裡同步。'), deskButton()],
    h('h2', {}, '電腦快捷鍵'), h('p', { class: 'mute' }, '空白鍵看答案，再按一次是「良好」。1 到 4 是四個按鈕，Z 回上一張，R 再念一次。'),
    h('div', { style: 'margin-top:28px' }, h('claude-share'))));
}
async function backup() {
  const data = JSON.stringify({ app: 'wordcards', ...S, dev: undefined }), filename = `單字卡備份-${new Date().toLocaleDateString('sv')}.json`;
  if (window.claude?.use) { try { const d = await claude.use('downloads'); if (!d) return toast('這裡不能下載檔案'); await d.save({ filename, data }); } catch { toast('沒有下載'); } return; }
  const a = h('a', { href: URL.createObjectURL(new Blob([data], { type: 'application/json' })), download: filename }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function restore(e) {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const d = JSON.parse(await f.text()); if (d.app !== 'wordcards') throw 0;
    const doc = (id, v) => ({ id, data: () => v });
    mergeIn([doc('cards-all', { c: d.cards }), doc('log', { days: d.log }), doc('custom', { items: d.custom }), doc('prefs', d.prefs)], false);
    for (const id in S.cards) touch(docOf(id)); for (const n of ['log', 'custom', 'prefs']) touch(n);
    render(); toast('已合併備份裡的進度');
  } catch { toast('讀不懂這個檔案，請選「下載備份」存下的 .json'); }
}
function reset() {
  const t = now();
  for (const id in S.cards) put(id, Object.assign(SRS.fresh(), { m: t }));
  for (const d of Object.values(S.log)) for (const k in d) d[k] = [0, 0, 0, 0, 0, t];
  touch('log'); if (S.prefs.extra) setPref('extra', { day: 0, n: 0 }); toast('進度已清除'); render();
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
  if (k === ' ' || k === 'enter') { e.preventDefault(); if (!e.repeat) st.open ? rate(3) : reveal(); }
  else if (st.open && '1234'.includes(k)) rate(+k);
  else if (k === 'z') { e.preventDefault(); undo(); } else if (k === 'r') speak(word(st.id).w); else if (k === 'escape') go('home');
});
addEventListener('pagehide', saveLocal);
document.addEventListener('visibilitychange', () => { if (document.hidden) { saveLocal(); clearTimeout(cloud.timer); flush(); } else if (view === 'home' || view === 'done') render(); });

function start(d) {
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
