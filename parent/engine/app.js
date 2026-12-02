/* 港湖訓練平台（測試版）— 教練後台
   全部資料存在這台電腦的瀏覽器（localStorage），不會上傳到網路。 */
'use strict';

// ---------- 小工具 ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const clone = o => JSON.parse(JSON.stringify(o));
const pad = n => String(n).padStart(2, '0');
const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const today = () => fmt(new Date());
const WD = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
const WD1 = ['日', '一', '二', '三', '四', '五', '六'];
const md = s => { const d = parseD(s); return `${d.getMonth() + 1}/${d.getDate()}（${WD1[d.getDay()]}）`; };
const round = (v, n = 1) => (v == null || isNaN(v)) ? '' : Number(v).toFixed(n);
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const num = v => { if (v === '' || v == null) return null; const n = Number(String(v).replace(/[^\d.\-]/g, '')); return isNaN(n) ? null : n; };
const has = v => v !== '' && v != null;

// 放進教練 App 測試版（?embed=1）時用另一份資料，不會動到單獨開的測試版
const KEY = /[?&]embed=1/.test(location.search) ? 'haguh_coach_embed_v1' : 'haguh_coach_v1';
const P = window.PLATFORM_DATA;
const TAGS = window.DAY_TAGS;
const tagInfo = t => TAGS.find(x => x.tag === t) || TAGS[TAGS.length - 1];
function textOn(hex) { const h = hex.replace('#', ''); const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16); return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62 ? '#2a1a00' : '#ffffff'; }

// ---------- 圖示（線條風格） ----------
const ICONS = {
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  chart: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8"/>',
  folder: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2z"/>',
  video: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m22 8-6 4 6 4V8z"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  chevL: '<path d="m15 18-6-6 6-6"/>', chevR: '<path d="m9 18 6-6-6-6"/>', chevD: '<path d="m6 9 6 6 6-6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  play: '<polygon points="7 4 20 12 7 20 7 4" fill="currentColor" stroke="none"/>',
  pencil: '<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  grip: '<circle cx="9" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="18" r="1"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  ball: '<circle cx="12" cy="12" r="10"/><path d="M5.6 5.6c2.3 2.3 2.3 10.5 0 12.8M18.4 5.6c-2.3 2.3-2.3 10.5 0 12.8"/>',
  bat: '<path d="m3 21 3-3M6.5 17.5l11-11a2.5 2.5 0 0 1 3.5 3.5l-11 11"/><path d="M5 19l2 2"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  person: '<circle cx="12" cy="4.5" r="2"/><path d="M12 7v7M8 22l4-8 4 8M5 10l7 2 7-2"/>',
  gauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
  mic: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>',
  heart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/>',
  export: '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 21h14"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  arrowUp: '<path d="m18 15-6-6-6 6"/>', arrowDown: '<path d="m6 9 6 6 6-6"/>'
};
const ic = (n, s = 18) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[n] || ''}</svg>`;

const METRICS = {
  打擊: [
    { k: 'batSpeed', n: '揮棒速度', u: 'mph' }, { k: 'handSpeed', n: '手腕速度', u: 'mph' },
    { k: 'attackAngle', n: '攻擊角度', u: '°' }, { k: 'swingTime', n: '揮擊時間', u: 's', low: true, d: 3 },
    { k: 'exitVelo', n: '擊球初速', u: 'mph' }, { k: 'launchAngle', n: '仰角', u: '°' },
    { k: 'earlyConnection', n: 'Early Connection', u: '°', d: 0 }, { k: 'rotAccel', n: '旋轉加速度', u: 'g' }
  ],
  投球: [{ k: 'velo', n: '球速', u: 'km/h' }, { k: 'spin', n: '轉速', u: 'rpm', d: 0 }]
};
const metricInfo = k => [...METRICS.打擊, ...METRICS.投球].find(m => m.k === k);

// ---------- 資料 ----------
let S = load();
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1) { s.rules = mergeRules(s.rules); ensureBuiltins(s); return s; } } catch (e) { /* 讀不到就用示範資料 */ }
  const s = seed(); ensureBuiltins(s); return s;
}
function mergeRules(r) {
  const d = clone(window.DEFAULT_RULES);
  if (!r || r.version !== d.version) return d; // 規則版本更新時用新的預設
  ['week', 'hitting', 'pitching', 'norms', 'normsInfo', 'screen'].forEach(k => { d[k] = Object.assign(d[k], r[k] || {}); });
  if ('restDay' in r) d.restDay = r.restDay;
  return d;
}
// 內建的港湖範本：週六球隊練習（只是標記，不另外排內容）
function ensureBuiltins(s) {
  if (!s.personal.find(c => c.id === 'h_team')) s.personal.push({ id: 'h_team', name: '週六球隊練習', tag: '球隊練習', color: '', source: 'haguh', desc: '球隊常規練習，這裡只是標記，不另外排內容。投手當天算一次投擲日，排課時會避開連續兩天高強度。', items: [] });
}
// 學員的一週：幾號特訓、哪天球隊練習、哪幾天回家功課
function weekOf(p) {
  const W = S.rules.week;
  return { trainDays: p.trainDays || W.trainDays, teamDay: p.teamDay ?? W.teamDay, homeDays: p.homeDays || W.homeDays };
}
function canSpeedDay(p) {
  const R = S.rules.pitching, age = +p.age || 0;
  if (p.pain) return false;
  return age >= R.speedMinAge || (!!p.speedOK && age >= R.speedExceptionAge);
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('存檔失敗：' + e.message, 'alert'); } }

function seed() {
  const s = { v: 1, players: [], schedules: {}, personal: [], customActions: [], records: [], reports: [], goals: [], pose: [], rules: clone(window.DEFAULT_RULES) };
  s.players = [
    { id: 'p1', name: '示範球員A', email: 'a@example.test', team: '港湖特訓班', level: '高中', age: 16, role: '打擊', bats: '右', throws: '右', pain: false, note: '示範資料' },
    { id: 'p2', name: '示範球員B', email: 'b@example.test', team: '港湖特訓班', level: '國中', age: 14, role: '投打', bats: '左', throws: '右', pain: false, note: '示範資料' },
    { id: 'p3', name: '示範球員C', email: 'c@example.test', team: '港湖特訓班', level: '大專', age: 19, role: '投球', bats: '右', throws: '右', pain: false, note: '示範資料' }
  ];
  const act = n => (P.actions.find(a => a.name === n) || {}).id || null;
  const vid = n => (P.actions.find(a => a.name === n) || {}).video || null;
  s.personal.push({
    id: 'h01', name: '實戰日（港湖自訂範例）', tag: '打_實戰日', color: '', source: 'haguh',
    desc: '平台沒有實戰日的範本，這是港湖自訂的範例：好壞球比例要像比賽，大量面對特定球種與球速。',
    items: [
      { actionId: act('動態伸展'), name: '動態伸展', main: '非投打', sub: '投_手臂照護', sets: '1', reps: '10', intensity: '60%', aux: '', extra: '', video: vid('動態伸展') },
      { actionId: act('正常打擊 拋打'), name: '正常打擊 拋打', main: '打擊', sub: '打_揮棒速度', sets: '1', reps: '5', intensity: '80%', aux: '', extra: '情境 拋打 球棒 木棒', video: vid('正常打擊 拋打') },
      { actionId: act('正常打擊 發球機'), name: '正常打擊 發球機', main: '打擊', sub: '打_揮棒速度', sets: '2', reps: '8', intensity: '90%', aux: '', extra: '情境 發球機直球 球棒 木棒', video: vid('正常打擊 發球機') },
      { actionId: act('正常打擊 發球機'), name: '混合球種打擊（好壞球都有）', main: '打擊', sub: '打_實戰', sets: '3', reps: '8', intensity: '100%', aux: '', extra: '情境 發球機混合球種 球棒 木棒', video: null },
      { actionId: null, name: '球數情境打擊（兩好球、二壘有人）', main: '打擊', sub: '打_實戰', sets: '3', reps: '6', intensity: '100%', aux: '', extra: '情境 實戰 球棒 木棒', video: null }
    ]
  });
  const t0 = parseD(today());
  let r = 1; const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
  for (let w = 9; w >= 1; w--) {
    const date = fmt(addDays(t0, -w * 7 + 1));
    const base = 58 + (9 - w) * 0.6;
    for (let i = 0; i < 8; i++) {
      const fake = w === 3; // 示範「假棒速」：這一天揮擊時間特別長、棒速特別快
      const bs = base + rnd() * 3 + (fake ? 3 : 0);
      s.records.push({ id: uid(), pid: 'p1', date, kind: '打擊', env: i < 4 ? '拋打' : '發球機直球', bat: '木棒', move: '正常打擊', batSpeed: +bs.toFixed(1), handSpeed: +(bs * 0.33 + rnd()).toFixed(1), attackAngle: +(6 + rnd() * 10).toFixed(1), swingTime: +(fake ? 0.178 : 0.148 + rnd() * 0.01).toFixed(3), exitVelo: +(bs * (0.98 + rnd() * 0.12)).toFixed(1), launchAngle: +(5 + rnd() * 25).toFixed(1), src: '示範' });
    }
    for (let i = 0; i < 6; i++) {
      s.records.push({ id: uid(), pid: 'p3', date, kind: '投球', move: i < 2 ? '跑投' : '正常投擲', ball: '5oz', velo: +(124 + (9 - w) * 0.8 + rnd() * 3 + (i < 2 ? 3 : 0)).toFixed(1), spin: Math.round(2050 + rnd() * 150), src: '示範' });
    }
  }
  s.reports.push({
    id: 'r1', pid: 'p1', type: '打擊', date: fmt(addDays(t0, -6)), levels: ['高中', '大專'],
    cps: { 髖內旋: 'bad', 髖屈: 'good', 後腳外扭: 'bad', 前腳回拉: 'good', 手臂拖延: 'good', '翻&延伸': '' },
    data: { batSpeed: 63.4, handSpeed: 21.2, attackAngle: 11.5, swingTime: 0.152, exitVelo: 66.1, launchAngle: 14 },
    summary: '（示範）後腳在蓄力期幾乎沒有內旋，跨步時腳掌直接滑開。先從髖內旋的非打擊動作開始，把蓄力位置做穩。',
    reply: '', charts: ['level', 'scatter', 'trend'], created: today()
  });
  s.goals.push({ id: uid(), pid: 'p1', name: '揮棒速度 65', kind: '打擊', metric: 'batSpeed', calc: 'avg', cond: '>=', value: 65, start: fmt(addDays(t0, -60)), end: fmt(addDays(t0, 30)) });
  s.goals.push({ id: uid(), pid: 'p3', name: '球速 135', kind: '投球', metric: 'velo', calc: 'max', cond: '>=', value: 135, start: fmt(addDays(t0, -60)), end: fmt(addDays(t0, 60)) });
  // 示範課表：讓月曆一打開就有東西
  const sch = (pid, off, name) => { const c = P.courses.find(x => x.name === name); if (!c) return; const d = fmt(addDays(t0, off)); ((s.schedules[pid] = s.schedules[pid] || {})[d] = s.schedules[pid][d] || []).push({ uid: uid(), courseId: c.id, items: null }); };
  sch('p3', -5, '髖絞鍊B日'); sch('p3', -3, '髖絞鍊非投擲複習'); sch('p3', -1, '髖絞鍊A日'); sch('p3', 2, '髖絞鍊B日'); sch('p3', 4, '手臂照護訓練');
  sch('p2', -4, '髖內旋 機制日'); sch('p2', 1, '前腳閉合 非投擲'); sch('p2', 3, '髖內旋 非打擊複習');
  return s;
}

// ---------- 查詢 ----------
const allActions = () => [...P.actions, ...S.customActions];
const actionById = id => allActions().find(a => a.id === id);
const allCourses = () => [...P.courses, ...S.personal, ...(ui.tempCourses || [])];
const courseById = id => allCourses().find(c => c.id === id);
const courseByName = n => allCourses().find(c => c.name === n);
const player = id => S.players.find(p => p.id === id);
const courseColor = c => c ? (c.color || tagInfo(c.tag).color) : '#94a3b8';
const entryItems = e => e.items || (courseById(e.courseId) || { items: [] }).items;
const initials = n => (n || '?').replace(/^示範球員/, '').slice(-1) || n.slice(0, 1);

// ---------- 介面共用 ----------
const ui = { page: 'schedule', pid: 'p1', sp: '', ym: null, edit: null, pick: null, tplTab: 'public', tplOpen: {}, tplQ: '', recKind: null, recMetric: null, recRange: 3, recDay: null, libQ: '', libMain: '', libSub: '', upType: 'hit', cmp: null, preview: null, genForm: null, rFilter: { from: '', to: '', type: '', pid: '' }, playersQ: '', rulesTab: 'week', goalHist: false, tempCourses: [] };
function toast(msg, icon = 'check') { $$('.toast').forEach(t => t.remove()); const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = ic(icon, 16) + esc(msg); document.body.appendChild(t); setTimeout(() => t.remove(), 2400); }
function modal(title, body, foot, onMount) {
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal"><div class="mh"><h2>${title}</h2><button class="btn icon ghost sm" data-mx>${ic('x')}</button></div><div class="mb">${body}</div>${foot ? `<div class="mf">${foot}</div>` : ''}</div>`;
  bg.addEventListener('mousedown', e => { if (e.target === bg) close(); });
  document.body.appendChild(bg);
  function close() { bg.remove(); }
  $('[data-mx]', bg).onclick = close;
  if (onMount) onMount(bg.firstChild, close);
  return close;
}
function confirmBox(msg, ok, okText = '確定') {
  modal('請確認', `<p style="margin:0">${esc(msg)}</p>`, `<button class="btn" data-c>取消</button><button class="btn pri" data-ok>${okText}</button>`,
    (m, close) => { $('[data-c]', m).onclick = close; $('[data-ok]', m).onclick = () => { close(); ok(); }; });
}
function drawer(title, body, foot, onMount, opts = {}) {
  const root = $('#drawerRoot'), fresh = !root.innerHTML;
  root.innerHTML = `${opts.noDim ? '' : `<div class="dr-bg" style="${fresh ? '' : 'animation:none'}"></div>`}<aside class="drawer ${opts.wide ? 'wide' : ''} ${fresh ? 'anim' : ''}"><div class="dr-h"><div class="dr-t">${title}</div><button class="btn icon ghost" data-close title="關閉">${ic('x')}</button></div><div class="dr-b">${body}</div>${foot ? `<div class="dr-f">${foot}</div>` : ''}</aside>`;
  if ($('.dr-bg', root)) $('.dr-bg', root).onclick = closeDrawer;
  $('[data-close]', root).onclick = closeDrawer;
  document.body.classList.toggle('push', !!opts.noDim);
  ui.drawerKind = opts.kind || 'x';
  if (onMount) onMount($('.drawer', root));
}
function closeDrawer() {
  const root = $('#drawerRoot'); if (!root.innerHTML) return;
  root.innerHTML = ''; ui.drawerKind = null; document.body.classList.remove('push');
  if (ui.preview) { ui.preview = null; ui.tempCourses = []; if (ui.page === 'schedule') renderCal(); }
}
function playVideo(file, title) {
  if (!file) { toast('這個動作沒有影片', 'info'); return; }
  modal(esc(title), `<video src="videos/${encodeURI(file)}" controls autoplay playsinline style="width:100%"></video>`, '', null);
}
function srcBadge(s) { return s ? `<span class="src ${s}">${{ platform: '平台看得到', handout: 'C級講義', driveline: 'Driveline', haguh: '港湖暫定' }[s]}</span>` : ''; }
function emptyBox(icon, text, sub = '') { return `<div class="empty">${ic(icon, 34)}<div>${esc(text)}</div>${sub ? `<div class="small" style="margin-top:4px">${sub}</div>` : ''}</div>`; }

// 學員搜尋選單（像平台上方的「全部學員」）
function playerPicker(id, val, opts = {}) {
  const p = player(val);
  const label = p ? `${p.name}（${p.level}・${p.role}）` : (opts.all ? '全部學員' : '選擇學員');
  return `<div class="pick" id="${id}"><button type="button" ${opts.disabled ? 'disabled' : ''}>${ic('search', 16)}<span>${esc(label)}</span>${ic('chevD', 16)}</button></div>`;
}
function bindPicker(id, val, opts, onChange) {
  const box = $('#' + id); if (!box) return;
  const btn = $('button', box);
  btn.onclick = e => {
    e.stopPropagation();
    if ($('.menu', box)) { $('.menu', box).remove(); return; }
    const m = document.createElement('div'); m.className = 'menu';
    m.innerHTML = `<input type="search" placeholder="搜尋學員姓名">${''}<div class="opts"></div>`;
    box.appendChild(m);
    const draw = q => {
      const list = S.players.filter(p => !q || p.name.includes(q) || (p.team || '').includes(q) || p.level.includes(q));
      $('.opts', m).innerHTML = (opts.all ? `<div class="o ${!val ? 'on' : ''}" data-v="">${ic('users', 16)}全部學員</div>` : '') +
        list.map(p => `<div class="o ${p.id === val ? 'on' : ''}" data-v="${p.id}"><span class="av" style="width:26px;height:26px;font-size:12px">${esc(initials(p.name))}</span>${esc(p.name)}<small>${esc(p.level)}・${esc(p.role)}</small></div>`).join('');
      $$('.o', m).forEach(o => o.onclick = ev => { ev.stopPropagation(); m.remove(); onChange(o.dataset.v); });
    };
    const inp = $('input', m); inp.oninput = () => draw(inp.value.trim()); inp.onclick = ev => ev.stopPropagation();
    draw(''); inp.focus();
  };
}
document.addEventListener('click', () => { $$('.pick .menu').forEach(m => m.remove()); $$('.pop').forEach(p => p.remove()); });
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if ($('.modal-bg')) { $$('.modal-bg').forEach(m => m.remove()); return; }
  if (ui.pick) { ui.pick = null; renderTplList(); renderPickBar(); return; }
  closeDrawer();
});

// ---------- 導覽 ----------
const NAV = [
  ['schedule', '課表管理', 'calendar'], ['records', '訓練紀錄', 'activity'], ['reports', '檢測報告', 'file'], ['screen', '動作篩選', 'person'], ['upload', '資料上傳', 'upload'],
  ['players', '學員管理', 'users'], ['compare', '層級比較', 'chart'], ['sep'], ['public', '公用範本', 'layers'], ['personal', '個人範本', 'folder'],
  ['library', '訓練動作庫', 'video'], ['rules', 'AI 課表設定', 'sliders'], ['sep'], ['guide', '使用說明', 'help']
];
const TITLES = Object.fromEntries(NAV.filter(n => n[1]).map(n => [n[0], n[1]]));
function renderNav() {
  const map = { entry: 'schedule', course: 'public', 'personal-edit': 'personal', report: 'reports', 'report-new': 'reports', ai: 'schedule' };
  const on = map[ui.page] || ui.page;
  $('#nav').innerHTML = NAV.map(([k, n, i]) => k === 'sep' ? '<div class="sep"></div>' : `<a href="#/${k}" class="${on === k ? 'on' : ''}" title="${n}">${ic(i, 19)}<span>${n}</span></a>`).join('');
}
function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  ui.page = parts[0] || 'schedule'; ui.args = parts.slice(1);
  if (ui.page !== 'schedule') { ui.edit = null; ui.pick = null; }
  $('#drawerRoot').innerHTML = ''; ui.preview = null; document.body.classList.remove('push');
  $$('.pickbar').forEach(x => x.remove());
  renderNav();
  $('#topActions').innerHTML = '';
  $('#title').textContent = TITLES[ui.page] || '';
  (PAGES[ui.page] || PAGES.schedule)();
  window.scrollTo(0, 0);
  renderBell();
}
window.addEventListener('hashchange', route);
const go = h => { if (location.hash === h) route(); else location.hash = h; };
const PAGES = {};

// ---------- 提醒（右上角鈴鐺） ----------
function alerts() {
  const out = [], td = today(), from = fmt(addDays(parseD(td), -30));
  S.players.forEach(p => {
    ((S.schedules[p.id] || {})[td] || []).forEach(e => { const c = courseById(e.courseId); out.push({ i: 'calendar', t: `今天：${p.name}・${c ? c.name : ''}`, go: () => { ui.sp = p.id; go('#/schedule'); } }); });
    if (p.pain) out.push({ i: 'alert', tone: 'bad', t: `${p.name} 目前有疼痛或不舒服`, go: () => go('#/players') });
    Object.keys(fakeSpeedFlags(p.id)).filter(d => d >= from).forEach(d => out.push({ i: 'alert', tone: 'warn', t: `${p.name} ${d} 的揮棒速度可能不準（揮擊時間偏長）`, go: () => { ui.pid = p.id; ui.recKind = '打擊'; ui.recDay = d; go('#/records'); } }));
  });
  S.goals.forEach(g => { const pr = goalProgress(g); if (pr.done && g.end >= td) out.push({ i: 'check', tone: 'good', t: `${player(g.pid)?.name || ''} 達成目標「${g.name}」`, go: () => { ui.pid = g.pid; ui.recKind = g.kind; go('#/records'); } }); });
  return out;
}
function renderBell() {
  const n = alerts().length;
  $('#bellBtn').innerHTML = ic('bell', 19) + (n ? `<span class="dotn">${n}</span>` : '');
}

// ---------- 課表管理 ----------
PAGES.ai = function () { ui.openAI = true; go('#/schedule'); };
PAGES.schedule = function () {
  if (!ui.ym) { const d = new Date(); ui.ym = [d.getFullYear(), d.getMonth()]; }
  if (ui.sp && !player(ui.sp)) ui.sp = '';
  const editing = !!ui.edit;
  const [y, m] = ui.ym;
  const years = []; for (let i = y - 2; i <= y + 2; i++) years.push(i);
  $('#topActions').innerHTML = editing
    ? `<span class="small muted" id="dirtyMark"></span><button class="btn" id="cancelEdit">取消</button><button class="btn" id="saveEdit">儲存變更</button><button class="btn pri" id="doneEdit">${ic('check', 16)}完成</button>`
    : `<button class="btn" id="exportBtn">${ic('download', 16)}匯出課表</button>`;
  $('#view').innerHTML = `
  <div class="sched ${editing ? 'editing' : ''}">
    ${editing ? `<div class="card tpl"><div class="row" style="justify-content:space-between"><b style="font-size:15px">訓練項目</b><span class="small muted">點一下或拖曳</span></div>
      <input type="search" id="tplQ" placeholder="搜尋範本…" value="${esc(ui.tplQ)}" style="margin-top:10px;width:100%">
      <div class="seg" style="margin-top:10px;width:100%"><button data-tt="public" class="${ui.tplTab === 'public' ? 'on' : ''}" style="flex:1;justify-content:center">公用範本</button><button data-tt="personal" class="${ui.tplTab === 'personal' ? 'on' : ''}" style="flex:1;justify-content:center">個人範本</button></div>
      <div class="list" id="tplList"></div></div>` : ''}
    <div style="min-width:0">
      <div class="toolbar">
        <div class="tb">${playerPicker('spPick', ui.sp, { all: !editing, disabled: editing })}
          ${editing ? `<span class="badge pri">${ic('pencil', 13)}正在編輯：${esc(player(ui.sp)?.name)}</span>`
            : `<button class="btn pri" id="startEdit" ${ui.sp ? '' : 'disabled title="先選一位學員"'}>${ic('pencil', 16)}編輯課表</button><button class="btn" id="aiBtn">${ic('sparkles', 16)}AI 生成課表</button>`}</div>
        <div class="tb"><button class="btn icon" id="prevM">${ic('chevL')}</button>
          <select id="ySel">${years.map(v => `<option value="${v}" ${v === y ? 'selected' : ''}>${v}年</option>`).join('')}</select>
          <select id="mSel">${Array.from({ length: 12 }, (_, i) => `<option value="${i}" ${i === m ? 'selected' : ''}>${i + 1}月</option>`).join('')}</select>
          <button class="btn icon" id="nextM">${ic('chevR')}</button><button class="btn" id="todayBtn">今天</button></div>
      </div>
      <div class="card cal ${editing && ui.pick ? 'picking' : ''}" id="cal"></div>
      <div class="legend">${TAGS.filter(t => t.tag !== '自訂').map(t => `<span><i class="dot" style="background:${t.color}"></i>${t.tag}</span>`).join('')}</div>
      ${!editing ? `<div class="small muted" style="margin-top:8px">${ui.sp ? '點日期可以直接加課表；點課表看內容、改組數次數。' : '先在上面選一位學員，才能加課表或編輯。'}</div>` : ''}
    </div>
  </div>`;
  bindPicker('spPick', ui.sp, { all: true }, v => { ui.sp = v; if (v) ui.pid = v; PAGES.schedule(); });
  const setYM = (yy, mm) => { const d = new Date(yy, mm, 1); ui.ym = [d.getFullYear(), d.getMonth()]; $('#ySel').innerHTML = [...Array(5)].map((_, i) => { const v = ui.ym[0] - 2 + i; return `<option value="${v}" ${v === ui.ym[0] ? 'selected' : ''}>${v}年</option>`; }).join(''); $('#mSel').value = ui.ym[1]; renderCal(); };
  $('#prevM').onclick = () => setYM(ui.ym[0], ui.ym[1] - 1); $('#nextM').onclick = () => setYM(ui.ym[0], ui.ym[1] + 1);
  $('#ySel').onchange = e => setYM(+e.target.value, ui.ym[1]); $('#mSel').onchange = e => setYM(ui.ym[0], +e.target.value);
  $('#todayBtn').onclick = () => { const d = new Date(); setYM(d.getFullYear(), d.getMonth()); };
  if (!editing) {
    $('#startEdit').onclick = () => { ui.edit = { draft: clone(S.schedules[ui.sp] || {}), dirty: false }; ui.pick = null; closeDrawer(); PAGES.schedule(); };
    $('#aiBtn').onclick = () => openAIDrawer();
    $('#exportBtn').onclick = exportMonth;
  } else {
    const doSave = () => { S.schedules[ui.sp] = clone(ui.edit.draft); save(); ui.edit.dirty = false; markDirty(); toast('已儲存'); };
    $('#saveEdit').onclick = doSave;
    $('#doneEdit').onclick = () => { if (ui.edit.dirty) doSave(); ui.edit = null; ui.pick = null; $$('.pickbar').forEach(x => x.remove()); PAGES.schedule(); };
    $('#cancelEdit').onclick = () => { const leave = () => { ui.edit = null; ui.pick = null; $$('.pickbar').forEach(x => x.remove()); PAGES.schedule(); }; if (ui.edit.dirty) confirmBox('還有沒儲存的變更，確定要放棄嗎？', leave, '放棄變更'); else leave(); };
    $('#tplQ').oninput = e => { ui.tplQ = e.target.value; renderTplList(); };
    $$('[data-tt]').forEach(b => b.onclick = () => { ui.tplTab = b.dataset.tt; PAGES.schedule(); });
    if (!Object.keys(ui.tplOpen).length) { const p = player(ui.sp); ui.tplOpen[p && p.role === '投球' ? '投_A日' : '打_機制日'] = true; }
    renderTplList(); markDirty(); renderPickBar();
  }
  renderCal();
  if (ui.openAI) { ui.openAI = false; openAIDrawer(); }
};
function markDirty() { const el = $('#dirtyMark'); if (el) el.textContent = ui.edit && ui.edit.dirty ? '● 有變更尚未儲存' : ''; }
function groupCourses(list, role) {
  const groups = {}; list.forEach(c => (groups[c.tag] = groups[c.tag] || []).push(c));
  let order = TAGS.map(t => t.tag).filter(t => groups[t]);
  Object.keys(groups).forEach(t => { if (!order.includes(t)) order.push(t); });
  if (role === '投球') order = [...order.filter(t => t.startsWith('投_')), ...order.filter(t => !t.startsWith('投_'))];
  return order.map(t => [t, groups[t]]);
}
function renderTplList() {
  const box = $('#tplList'); if (!box) return;
  const q = ui.tplQ.trim();
  const src = ui.tplTab === 'public' ? P.courses : S.personal;
  const list = src.filter(c => !q || c.name.includes(q) || c.tag.includes(q));
  const groups = groupCourses(list, player(ui.sp)?.role);
  box.innerHTML = groups.length ? groups.map(([t, cs]) => {
    const open = q || ui.tplOpen[t];
    return `<div class="grp ${open ? 'open' : ''}"><div class="gh" data-g="${esc(t)}"><span class="row" style="gap:7px"><i class="dot" style="background:${tagInfo(t).color}"></i>${esc(t)}</span><span class="row" style="gap:4px"><span style="font-weight:400">${cs.length}</span>${ic('chevR', 15)}</span></div>
      ${open ? cs.map(c => `<div class="chip ${ui.pick === c.id ? 'picked' : ''}" draggable="true" data-cid="${c.id}"><i class="dot" style="background:${courseColor(c)}"></i>${esc(c.name)}<span class="h">${ic('grip', 15)}</span></div>`).join('') : ''}</div>`;
  }).join('') : emptyBox('folder', ui.tplTab === 'personal' ? '還沒有個人範本' : '找不到符合的範本');
  $$('.gh', box).forEach(g => g.onclick = () => { ui.tplOpen[g.dataset.g] = !ui.tplOpen[g.dataset.g]; renderTplList(); });
  $$('.chip', box).forEach(ch => {
    ch.onclick = () => { ui.pick = ui.pick === ch.dataset.cid ? null : ch.dataset.cid; renderTplList(); renderPickBar(); $('#cal').classList.toggle('picking', !!ui.pick); };
    ch.ondragstart = e => { e.dataTransfer.setData('text/plain', JSON.stringify({ t: 'tpl', id: ch.dataset.cid })); e.dataTransfer.effectAllowed = 'copy'; };
  });
}
function renderPickBar() {
  $$('.pickbar').forEach(x => x.remove());
  const cal = $('#cal'); if (cal) cal.classList.toggle('picking', !!(ui.edit && ui.pick));
  if (!ui.edit || !ui.pick) return;
  const c = courseById(ui.pick);
  const bar = document.createElement('div'); bar.className = 'pickbar';
  bar.innerHTML = `<i class="dot" style="background:${courseColor(c)}"></i><span>已選「${esc(c.name)}」：點月曆上的日期加入，可以連續點好幾天</span><button class="btn sm">取消選取</button>`;
  $('button', bar).onclick = () => { ui.pick = null; renderTplList(); renderPickBar(); };
  document.body.appendChild(bar);
}
function calEvents(ds) {
  // 回傳這一天要顯示的課表：[{pid, e, ghost}]
  const out = [];
  if (ui.sp) ((ui.edit ? ui.edit.draft : (S.schedules[ui.sp] || {}))[ds] || []).forEach(e => out.push({ pid: ui.sp, e }));
  else S.players.forEach(p => ((S.schedules[p.id] || {})[ds] || []).forEach(e => out.push({ pid: p.id, e })));
  if (ui.preview && (!ui.sp || ui.sp === ui.preview.p.id)) ui.preview.sessions.filter(s => s.date === ds && s.courseId).forEach(s => out.push({ pid: ui.preview.p.id, e: { uid: 'g', courseId: s.courseId }, ghost: true }));
  return out;
}
function renderCal() {
  const box = $('#cal'); if (!box) return;
  const [y, m] = ui.ym;
  const first = new Date(y, m, 1), off = first.getDay();
  const rows = Math.ceil((off + new Date(y, m + 1, 0).getDate()) / 7);
  const start = addDays(first, -off), td = today();
  let h = `<div class="cal-head">${WD.map(w => `<div>${w}</div>`).join('')}</div><div class="cal-grid">`;
  for (let i = 0; i < rows * 7; i++) {
    const d = addDays(start, i), ds = fmt(d);
    h += `<div class="cell ${d.getMonth() !== m ? 'out' : ''} ${ds === td ? 'today' : ''}" data-date="${ds}"><span class="dn">${d.getDate()}</span>
      ${calEvents(ds).map(({ pid, e, ghost }) => {
        const c = courseById(e.courseId), col = courseColor(c);
        const sub = ui.sp ? (ghost ? 'AI 建議（還沒套用）' : (e.items ? '已客製化' : tagInfo(c ? c.tag : '').tag)) : (player(pid)?.name || '');
        return `<div class="ev ${ghost ? 'ghost' : ''}" style="${ghost ? `border-color:${col};color:${col}` : `background:${col};color:${textOn(col)}`}" ${ui.edit && !ghost ? 'draggable="true"' : ''} data-uid="${e.uid}" data-pid="${pid}" data-from="${ds}" title="${esc(c ? c.name : '')}"><b>${esc(c ? c.name : '（已刪除的範本）')}</b><small>${esc(sub)}</small>${ui.edit && !ghost ? `<span class="x" data-x="${e.uid}">${ic('x', 12)}</span>` : ''}</div>`;
      }).join('')}</div>`;
  }
  box.innerHTML = h + '</div>';
  $$('.ev', box).forEach(ev => {
    ev.onclick = e => {
      e.stopPropagation();
      if (ev.classList.contains('ghost')) return;
      const x = e.target.closest('[data-x]');
      if (x && ui.edit) { const ds = ev.dataset.from, dr = ui.edit.draft; dr[ds] = dr[ds].filter(q => q.uid !== x.dataset.x); if (!dr[ds].length) delete dr[ds]; ui.edit.dirty = true; markDirty(); renderCal(); return; }
      if (ui.edit) return;
      openSessionDrawer(ev.dataset.pid, ev.dataset.from, ev.dataset.uid);
    };
    if (ui.edit) ev.ondragstart = e => { e.dataTransfer.setData('text/plain', JSON.stringify({ t: 'ev', uid: ev.dataset.uid, from: ev.dataset.from })); e.dataTransfer.effectAllowed = 'move'; };
  });
  $$('.cell', box).forEach(cell => {
    cell.onclick = () => {
      const ds = cell.dataset.date;
      if (ui.edit) { if (ui.pick) { const dr = ui.edit.draft; (dr[ds] = dr[ds] || []).push({ uid: uid(), courseId: ui.pick, items: null }); ui.edit.dirty = true; markDirty(); renderCal(); } else toast('先在左邊點一張課表，再點日期', 'info'); return; }
      openDayDrawer(ui.sp, ds);
    };
    if (!ui.edit) return;
    cell.ondragover = e => { e.preventDefault(); cell.classList.add('over'); };
    cell.ondragleave = () => cell.classList.remove('over');
    cell.ondrop = e => {
      e.preventDefault(); cell.classList.remove('over');
      let d; try { d = JSON.parse(e.dataTransfer.getData('text/plain')); } catch (er) { return; }
      const to = cell.dataset.date, dr = ui.edit.draft;
      if (d.t === 'tpl') (dr[to] = dr[to] || []).push({ uid: uid(), courseId: d.id, items: null });
      else if (d.t === 'ev' && d.from !== to) {
        const it = (dr[d.from] || []).find(x => x.uid === d.uid); if (!it) return;
        dr[d.from] = dr[d.from].filter(x => x.uid !== d.uid); if (!dr[d.from].length) delete dr[d.from];
        (dr[to] = dr[to] || []).push(it);
      } else return;
      ui.edit.dirty = true; markDirty(); renderCal();
    };
  });
}
function exportMonth() {
  const [y, m] = ui.ym; const pre = `${y}-${pad(m + 1)}`;
  const rows = [['日期', '星期', '學員', '課表', '類型', '動作', '組數', '次數', '強度', '輔具']];
  S.players.filter(p => !ui.sp || p.id === ui.sp).forEach(p => Object.entries(S.schedules[p.id] || {}).filter(([d]) => d.startsWith(pre)).sort().forEach(([d, es]) => es.forEach(e => {
    const c = courseById(e.courseId); entryItems(e).forEach(it => rows.push([d, WD[parseD(d).getDay()], p.name, c ? c.name : '', c ? c.tag : '', it.name, it.sets, it.reps, it.intensity, it.aux])); })));
  if (rows.length === 1) { toast('這個月沒有課表', 'info'); return; }
  downloadText(`課表_${ui.sp ? player(ui.sp).name : '全部學員'}_${pre}.csv`, rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n'));
}

// 右側抽屜：某一天
function openDayDrawer(pid, ds) {
  const p = player(pid);
  const list = pid ? ((S.schedules[pid] || {})[ds] || []).map(e => ({ pid, e })) : S.players.flatMap(pp => ((S.schedules[pp.id] || {})[ds] || []).map(e => ({ pid: pp.id, e })));
  let q = '', tab = 'public';
  const open = {}; open[p && p.role === '投球' ? '投_A日' : '打_機制日'] = true;
  const body = () => `
    <div class="dr-sec">這天的課表（${list.length}）</div>
    ${list.length ? list.map(({ pid: ppid, e }) => { const c = courseById(e.courseId); return `<div class="chip" data-open="${ppid}|${e.uid}"><i class="dot" style="background:${courseColor(c)}"></i><span>${esc(c ? c.name : '（已刪除的範本）')}${pid ? '' : `<span class="small muted">・${esc(player(ppid)?.name)}</span>`}</span><span class="n">${entryItems(e).length} 個動作 ›</span></div>`; }).join('') : '<div class="small muted">這天還沒有課表。</div>'}
    ${pid ? `<div class="dr-sec" style="margin-top:22px">加課表（點一下就加入）</div>
      <input type="search" id="dq" placeholder="搜尋範本，例如：髖內旋、B日" value="${esc(q)}" style="width:100%">
      <div class="seg" style="margin:10px 0;width:100%"><button data-dt="public" class="${tab === 'public' ? 'on' : ''}" style="flex:1;justify-content:center">公用範本</button><button data-dt="personal" class="${tab === 'personal' ? 'on' : ''}" style="flex:1;justify-content:center">個人範本</button></div>
      <div id="dlist"></div>` : '<div class="note" style="margin-top:16px">' + ic('info', 16) + '<div>在上方選一位學員，就可以直接點日期加課表。</div></div>'}`;
  drawer(`${ic('calendar', 19)}<span class="tt">${md(ds)}${p ? `・${esc(p.name)}` : '・全部學員'}</span>`, body(), '', dr => {
    const bind = () => {
      $$('[data-open]', dr).forEach(ch => ch.onclick = () => { const [a, b] = ch.dataset.open.split('|'); openSessionDrawer(a, ds, b); });
      if (!pid) return;
      const drawList = () => {
        const src = tab === 'public' ? P.courses : S.personal;
        const groups = groupCourses(src.filter(c => !q || c.name.includes(q) || c.tag.includes(q)), p.role);
        $('#dlist', dr).innerHTML = groups.length ? groups.map(([t, cs]) => { const o = q || open[t]; return `<div class="grp ${o ? 'open' : ''}"><div class="gh" data-g="${esc(t)}"><span class="row" style="gap:7px"><i class="dot" style="background:${tagInfo(t).color}"></i>${esc(t)}</span><span class="row" style="gap:4px"><span style="font-weight:400">${cs.length}</span>${ic('chevR', 15)}</span></div>${o ? cs.map(c => `<div class="chip" data-add="${c.id}"><i class="dot" style="background:${courseColor(c)}"></i>${esc(c.name)}<span class="n">${ic('plus', 15)}</span></div>`).join('') : ''}</div>`; }).join('') : emptyBox('folder', '找不到符合的範本');
        $$('#dlist .gh', dr).forEach(g => g.onclick = () => { open[g.dataset.g] = !open[g.dataset.g]; drawList(); });
        $$('[data-add]', dr).forEach(ch => ch.onclick = () => {
          const sch = S.schedules[pid] = S.schedules[pid] || {}; const e = { uid: uid(), courseId: ch.dataset.add, items: null };
          (sch[ds] = sch[ds] || []).push(e); save(); list.push({ pid, e }); renderCal(); renderBell();
          toast(`已加入 ${md(ds)}：${courseById(ch.dataset.add).name}`);
          $('.dr-b', dr).innerHTML = body(); bind();
        });
      };
      $('#dq', dr).oninput = e => { q = e.target.value.trim(); drawList(); };
      $$('[data-dt]', dr).forEach(b => b.onclick = () => { tab = b.dataset.dt; $('.dr-b', dr).innerHTML = body(); bind(); });
      drawList();
    };
    bind();
  });
}

// 右側抽屜：某一張課表
function itemRow(it, i, color, editable) {
  const a = it.actionId ? actionById(it.actionId) : null;
  const video = it.video || (a && a.video);
  if (editable) return `<div class="irow"><span class="n" style="background:${color};color:${textOn(color)}">${i + 1}</span><div style="flex:1;min-width:0">
    <div class="row" style="justify-content:space-between"><span class="nm">${esc(it.name)}</span><span class="row" style="gap:2px"><button class="btn icon sm ghost" data-up="${i}" title="上移">${ic('arrowUp', 15)}</button><button class="btn icon sm ghost" data-down="${i}" title="下移">${ic('arrowDown', 15)}</button><button class="btn icon sm ghost danger" data-del="${i}" title="刪除">${ic('trash', 15)}</button></span></div>
    <div class="row" style="gap:8px;margin-top:6px">${[['sets', '組數'], ['reps', '次數'], ['intensity', '強度'], ['aux', '輔具']].map(([k, l]) => `<label class="f" style="width:${k === 'aux' ? '130px' : '70px'}">${l}<input data-i="${i}" data-k="${k}" value="${esc(it[k])}" style="height:32px"></label>`).join('')}</div></div></div>`;
  const extra = (it.extra || '').trim();
  return `<div class="irow"><span class="n" style="background:${color};color:${textOn(color)}">${i + 1}</span><div style="min-width:0">
    <div class="nm">${esc(it.name)}</div>
    <div class="ps">${esc(it.sets)} 組 × ${esc(it.reps)} 次・強度 <b>${esc(it.intensity)}</b>${it.aux ? `・${esc(it.aux)}` : ''}</div>
    ${extra ? `<div class="ps">${esc(extra)}</div>` : ''}
    ${video ? `<button class="playbtn" data-v="${esc(video)}" data-vt="${esc(it.name)}">${ic('play', 12)}觀看影片</button>` : ''}</div></div>`;
}
function bindVideos(root = document) { $$('[data-v]', root).forEach(a => a.onclick = e => { e.preventDefault(); e.stopPropagation(); playVideo(a.dataset.v, a.dataset.vt); }); }
function bindItemEditor(root, items, rerender) {
  $$('input[data-k]', root).forEach(inp => inp.oninput = () => { items[+inp.dataset.i][inp.dataset.k] = inp.value; });
  $$('[data-up]', root).forEach(b => b.onclick = () => { const i = +b.dataset.up; if (i > 0) { [items[i - 1], items[i]] = [items[i], items[i - 1]]; rerender(); } });
  $$('[data-down]', root).forEach(b => b.onclick = () => { const i = +b.dataset.down; if (i < items.length - 1) { [items[i + 1], items[i]] = [items[i], items[i + 1]]; rerender(); } });
  $$('[data-del]', root).forEach(b => b.onclick = () => { items.splice(+b.dataset.del, 1); rerender(); });
}
function openSessionDrawer(pid, ds, euid, editItems = null) {
  const list = (S.schedules[pid] || {})[ds] || [];
  const e = list.find(x => x.uid === euid); if (!e) { closeDrawer(); return; }
  const c = courseById(e.courseId) || { name: '（已刪除的範本）', tag: '自訂', items: [] };
  const color = courseColor(c), editing = !!editItems, items = editing ? editItems : entryItems(e);
  const body = `<div class="row" style="gap:6px;margin-bottom:12px"><span class="badge">${ic('calendar', 13)}${md(ds)}</span><span class="badge">${ic('person', 13)}${esc(player(pid)?.name)}</span><span class="badge" style="color:${color}">${esc(c.tag)}</span>${e.items ? '<span class="badge pri">已客製化</span>' : ''}${e.by === 'AI' ? '<span class="badge">AI 排的</span>' : ''}</div>
    ${c.desc ? `<div class="note" style="margin-bottom:12px">${ic('info', 16)}<div>${esc(c.desc)}</div></div>` : ''}
    ${editing ? '<div class="small muted" style="margin-bottom:6px">只會改這位學員這一天的內容，不會動到範本。</div>' : ''}
    <div class="dr-sec">訓練動作（${items.length} 個）</div>${items.map((it, i) => itemRow(it, i, color, editing)).join('')}
    ${editing ? `<button class="btn block" id="addAct" style="margin-top:10px">${ic('plus', 16)}加一個動作</button>` : ''}`;
  const foot = editing ? `<div class="grow"></div><button class="btn" id="cancelE">取消</button><button class="btn pri" id="saveE">${ic('check', 16)}儲存</button>`
    : `<button class="btn ghost danger" id="delE">${ic('trash', 16)}移除</button>${e.items ? '<button class="btn ghost" id="resetE">還原成範本</button>' : ''}<div class="grow"></div><button class="btn pri" id="editE">${ic('pencil', 16)}改這天的內容</button>`;
  drawer(`<i class="dot" style="background:${color};width:12px;height:12px"></i><span class="tt">${esc(c.name)}</span>`, body, foot, dr => {
    bindVideos(dr);
    if (editing) {
      const re = () => openSessionDrawer(pid, ds, euid, editItems);
      bindItemEditor(dr, editItems, re);
      $('#addAct', dr).onclick = () => pickAction(a => { editItems.push(actToItem(a)); re(); });
      $('#cancelE', dr).onclick = () => openSessionDrawer(pid, ds, euid);
      $('#saveE', dr).onclick = () => { e.items = clone(editItems); save(); toast('已更新這一天的課表'); renderCal(); openSessionDrawer(pid, ds, euid); };
    } else {
      $('#editE', dr).onclick = () => openSessionDrawer(pid, ds, euid, clone(entryItems(e)));
      $('#delE', dr).onclick = () => confirmBox(`要把「${c.name}」從 ${md(ds)} 移除嗎？`, () => { const sch = S.schedules[pid]; sch[ds] = list.filter(x => x.uid !== euid); if (!sch[ds].length) delete sch[ds]; save(); closeDrawer(); renderCal(); renderBell(); toast('已移除'); }, '移除');
      if ($('#resetE', dr)) $('#resetE', dr).onclick = () => { e.items = null; save(); renderCal(); openSessionDrawer(pid, ds, euid); };
    }
  });
}

// 課表內容整頁（舊連結相容）
PAGES.entry = function () {
  const [pid, date, euid] = ui.args; ui.sp = pid;
  const d = parseD(date); ui.ym = [d.getFullYear(), d.getMonth()];
  go('#/schedule'); setTimeout(() => openSessionDrawer(pid, date, euid), 120);
};
const actToItem = a => ({ actionId: a.id, name: a.name, main: a.main, sub: a.sub, sets: a.sets || '1', reps: a.reps || '10', intensity: a.intensity || '70%', aux: a.aux || '', extra: '', video: a.video || null });
function pickAction(cb) {
  let q = '', main = '';
  modal('選擇訓練動作', `<div class="row"><input type="search" id="pq" placeholder="搜尋動作名稱或部位" class="grow"><div class="seg" id="pm">${['', '打擊', '投球', '非投打'].map(x => `<button data-m="${x}" class="${x === main ? 'on' : ''}">${x || '全部'}</button>`).join('')}</div></div><div id="pl" style="margin-top:12px;max-height:55vh;overflow:auto"></div>`, '', (m, close) => {
    const draw = () => {
      const list = allActions().filter(a => (!main || a.main === main) && (!q || a.name.includes(q) || a.sub.includes(q))).slice(0, 150);
      $('#pl', m).innerHTML = list.map(a => `<div class="chip" data-pick="${a.id}"><div style="min-width:0"><div>${esc(a.name)}</div><div class="small muted">${esc(a.sub)}・${esc(a.sets)}組×${esc(a.reps)}・${esc(a.intensity)}</div></div><span class="n">${ic('plus', 16)}</span></div>`).join('') || emptyBox('search', '找不到動作');
      $$('[data-pick]', m).forEach(b => b.onclick = () => { cb(actionById(b.dataset.pick)); close(); });
    };
    $('#pq', m).oninput = e => { q = e.target.value.trim(); draw(); };
    $$('#pm button', m).forEach(b => b.onclick = () => { main = b.dataset.m; $$('#pm button', m).forEach(x => x.classList.toggle('on', x === b)); draw(); });
    draw(); $('#pq', m).focus();
  });
}

// ---------- AI 生成課表（右側面板） ----------
const DT = { rest: '休息', train: '特訓', team: '球隊', home: '回家' };
const DT_NEXT = { rest: 'train', train: 'team', team: 'home', home: 'rest' };
function dayTypesOf(p) { const w = weekOf(p); return [0, 1, 2, 3, 4, 5, 6].map(d => w.trainDays.includes(d) ? 'train' : d === w.teamDay ? 'team' : w.homeDays.includes(d) ? 'home' : 'rest'); }
function openAIDrawer() {
  const f = ui.genForm || (ui.genForm = {});
  if (!f.pid || !player(f.pid)) f.pid = ui.sp || ui.pid || S.players[0]?.id;
  const p = player(f.pid); if (!p) { toast('先到「學員管理」新增學員', 'info'); return; }
  if (!f.kind) f.kind = p.role === '投球' ? '投球' : '打擊';
  if (!f.start) { const t = parseD(today()); f.start = fmt(addDays(t, (8 - t.getDay()) % 7 || 7)); }
  if (!f.weeks) f.weeks = 4; if (!f.season) f.season = '休賽季';
  if (!f.days || f.daysFor !== f.pid) { f.days = dayTypesOf(p); f.daysFor = f.pid; }
  const RK = f.kind === '打擊' ? S.rules.hitting : S.rules.pitching;
  const reports = S.reports.filter(r => r.pid === f.pid && r.type === f.kind).sort((a, b) => a.date < b.date ? 1 : -1);
  if (f.reportId && !reports.find(r => r.id === f.reportId)) f.reportId = '';
  const res = ui.preview;
  const seg = (k, opts) => `<div class="seg" data-f="${k}">${opts.map(o => `<button data-v="${o}" class="${String(f[k]) === String(o) ? 'on' : ''}">${o}${k === 'weeks' ? ' 週' : ''}</button>`).join('')}</div>`;
  const form = `<div class="note" style="margin-bottom:16px">${ic('sparkles', 16)}<div>系統照「AI 課表設定」的規則，從檢測報告和數據排出建議課表：特訓日排場館課表，回家功課自動換成家裡做得到的版本。月曆上會先用虛線顯示，看過再按「套用到課表」。</div></div>
    <div class="grid2"><label class="f">學員<select id="aP">${S.players.map(x => `<option value="${x.id}" ${x.id === f.pid ? 'selected' : ''}>${esc(x.name)}（${esc(x.level)}・${esc(x.age)} 歲）</option>`).join('')}</select></label>
    <label class="f">開始日期<input type="date" id="aS" value="${f.start}"></label></div>
    <div class="dr-sec" style="margin-top:16px">項目</div>${seg('kind', ['打擊', '投球'])}
    <div class="dr-sec">這位學員的一週（點一下切換：特訓 → 球隊 → 回家 → 休息）</div>
    <div class="daytype" id="aD">${WD1.map((w, i) => `<button data-d="${i}" class="${f.days[i]}">${w}<small>${DT[f.days[i]]}</small></button>`).join('')}</div>
    <label class="row small muted" style="gap:6px;margin-top:8px"><input type="checkbox" id="aKeep"> 記成這位學員固定的一週（下次自動帶入）</label>
    <div class="dr-sec">排幾週</div>${seg('weeks', [2, 4, 6])}
    <div class="dr-sec">時期</div>${seg('season', ['休賽季', '季前', '賽季中'])}
    <details class="adv" style="margin-top:14px" ${f.focus || f.phase || f.reportId || f.goal ? 'open' : ''}><summary>${ic('chevR', 14)}進階設定（不改就由系統判斷）</summary>
      <div class="grid2" style="margin-top:8px">
        <label class="f">依據的檢測報告<select id="aR"><option value="">最新一份${reports[0] ? `（${reports[0].date}）` : '（還沒有）'}</option>${reports.map(r => `<option value="${r.id}" ${r.id === f.reportId ? 'selected' : ''}>${r.date}</option>`).join('')}</select></label>
        <label class="f">主要練的查核點<select id="aF"><option value="">系統判斷</option>${RK.priority.map(x => `<option ${x === f.focus ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        <label class="f">時期類型<select id="aPh"><option value="">系統判斷</option>${Object.keys(RK.phases).map(x => `<option ${x === f.phase ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
        ${f.kind === '打擊' ? `<label class="f">教練目標<select id="aG"><option value="">沒有特別</option><option value="棒速" ${f.goal === '棒速' ? 'selected' : ''}>提高揮棒速度</option><option value="品質" ${f.goal === '品質' ? 'selected' : ''}>打得準</option></select></label>` : ''}
      </div></details>
    <button class="btn pri block" id="genBtn" style="margin-top:18px;height:42px">${ic('sparkles', 17)}${res ? '重新產生' : '產生建議課表'}</button>
    <div id="genOut">${res ? renderGen(res) : ''}</div>`;
  const nApply = res ? res.sessions.filter(s => s.courseId && s.type !== 'team').length : 0;
  const foot = res ? `<label class="row small" style="gap:6px"><input type="checkbox" id="clearOld">先清掉這段期間原本的課表</label><label class="row small" style="gap:6px"><input type="checkbox" id="withTeam" checked>球隊練習也標在月曆上</label><div class="grow"></div><button class="btn pri" id="applyGen">${ic('check', 16)}套用到課表（${nApply} 次）</button>` : '';
  const keepScroll = $('#drawerRoot .dr-b') ? $('#drawerRoot .dr-b').scrollTop : 0;
  drawer(`${ic('sparkles', 19)}<span class="tt">AI 生成課表</span>`, form, foot, dr => {
    $('.dr-b', dr).scrollTop = keepScroll;
    const re = (resetResult) => { if (resetResult) { ui.preview = null; ui.tempCourses = []; } renderCal(); openAIDrawer(); };
    $('#aP', dr).onchange = e => { f.pid = e.target.value; const np = player(f.pid); f.kind = np.role === '投球' ? '投球' : np.role === '打擊' ? '打擊' : f.kind; f.reportId = ''; f.focus = ''; f.phase = ''; f.days = null; re(true); };
    $('#aS', dr).onchange = e => { f.start = e.target.value; };
    $$('[data-f]', dr).forEach(sg => $$('button', sg).forEach(b => b.onclick = () => { const k = sg.dataset.f; f[k] = k === 'weeks' ? +b.dataset.v : b.dataset.v; if (k === 'kind') { f.reportId = ''; f.focus = ''; f.phase = ''; re(true); } else { $$('button', sg).forEach(x => x.classList.toggle('on', x === b)); } }));
    $$('#aD button', dr).forEach(b => b.onclick = () => { const i = +b.dataset.d; f.days[i] = DT_NEXT[f.days[i]]; b.className = f.days[i]; $('small', b).textContent = DT[f.days[i]]; });
    const readAdv = () => { f.reportId = $('#aR', dr).value; f.focus = $('#aF', dr).value; f.phase = $('#aPh', dr).value; f.goal = $('#aG', dr) ? $('#aG', dr).value : ''; };
    $('#genBtn', dr).onclick = () => {
      readAdv(); f.start = $('#aS', dr).value;
      if (!f.days.some(t => t === 'train' || t === 'home')) { toast('一週至少要有一天特訓或回家功課', 'info'); return; }
      if (!f.start) { toast('請選開始日期', 'info'); return; }
      if ($('#aKeep', dr).checked) { p.trainDays = f.days.map((t, i) => t === 'train' ? i : -1).filter(i => i >= 0); p.homeDays = f.days.map((t, i) => t === 'home' ? i : -1).filter(i => i >= 0); const tm = f.days.indexOf('team'); p.teamDay = tm >= 0 ? tm : null; save(); toast(`已記成 ${p.name} 固定的一週`); }
      ui.preview = generatePlan(clone(f));
      const d0 = parseD(ui.preview.sessions[0]?.date || f.start); ui.ym = [d0.getFullYear(), d0.getMonth()];
      if (ui.sp && ui.sp !== f.pid && !ui.edit) ui.sp = f.pid;
      if (ui.page === 'schedule' && !ui.edit) { const s = ui.preview; PAGES.schedule(); ui.preview = s; renderCal(); }
      openAIDrawer();
      setTimeout(() => { const o = $('#genOut'); if (o) o.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
    };
    if (res) {
      $$('[data-gs]', dr).forEach(sel => sel.onchange = () => { const s = res.sessions[+sel.dataset.gs]; s.courseId = sel.value || null; s.note = '教練手動換課'; renderCal(); });
      $('#applyGen', dr).onclick = () => {
        const sch = S.schedules[res.p.id] = S.schedules[res.p.id] || {};
        const withTeam = $('#withTeam', dr).checked;
        if ($('#clearOld', dr).checked) { const ds = res.sessions.map(s => s.date).sort(); Object.keys(sch).forEach(d => { if (d >= ds[0] && d <= ds[ds.length - 1]) delete sch[d]; }); }
        let n = 0;
        res.sessions.forEach(s => {
          if (!s.courseId || (s.type === 'team' && !withTeam)) return;
          const tc = (ui.tempCourses || []).find(c => c.id === s.courseId);
          if (tc && !S.personal.find(c => c.id === tc.id)) S.personal.push(clone(tc));
          (sch[s.date] = sch[s.date] || []).push({ uid: uid(), courseId: s.courseId, items: null, by: 'AI' }); if (s.type !== 'team') n++;
        });
        save(); ui.preview = null; ui.tempCourses = []; ui.sp = res.p.id; closeDrawer();
        if (ui.page === 'schedule') PAGES.schedule(); else go('#/schedule');
        toast(`已排進 ${n} 次課表（回家功課也存成個人範本，可以再改）`); renderBell();
      };
    }
  }, { noDim: true, wide: true, kind: 'ai' });
}
function renderGen(res) {
  const missing = res.sessions.filter(s => !s.courseId);
  const weeks = [...new Set(res.sessions.map(s => s.week))];
  const cnt = t => res.sessions.filter(s => s.type === t).length;
  return `<div class="card flat" style="margin:18px 0 12px;padding:16px;background:var(--panel2)">
      <div class="row" style="gap:6px;margin-bottom:8px"><span class="badge pri">主要練：${esc(res.focus)}</span><span class="badge pri">${esc(res.phase)}</span>${srcBadge(res.ph.source)}</div>
      <div class="small" style="margin-bottom:6px">${esc(res.ph.note)}</div>
      <div class="small muted" style="margin-bottom:6px">共 ${res.sessions.length} 天：特訓 ${cnt('train')}、回家功課 ${cnt('home')}、球隊練習 ${cnt('team')}</div>
      <details class="adv"><summary>${ic('chevR', 14)}看判斷過程（${res.why.length} 步）</summary><ol class="small" style="margin:6px 0 0;padding-left:20px">${res.why.map(w => `<li style="margin-bottom:4px">${esc(w)}</li>`).join('')}</ol></details>
      ${res.warn.map(w => `<div class="warnbox" style="margin-top:8px">${ic('alert', 16)}<div>${esc(w)}</div></div>`).join('')}
      ${missing.length ? `<div class="warnbox" style="margin-top:8px">${ic('alert', 16)}<div>有 ${missing.length} 天找不到對應的範本，套用時會略過。</div></div>` : ''}</div>
    ${weeks.map(w => `<div class="dr-sec">第 ${w} 週</div>${res.sessions.filter(s => s.week === w).map(s => {
      const k = res.sessions.indexOf(s), c = s.courseId ? courseById(s.courseId) : null, col = courseColor(c);
      const pick = s.type === 'team' ? `<div style="font-weight:600;margin-top:2px">週六球隊練習</div>`
        : `<select data-gs="${k}">${s.type === 'home' && c ? `<option value="${c.id}" selected>${esc(c.name)}</option>` : ''}${courseOptions(res.kind, s.type === 'home' ? '' : s.courseId)}${s.courseId ? '' : `<option selected value="">（找不到：${esc(s.courseName)}）</option>`}</select>`;
      return `<div class="gen-item"><div class="d"><b>${md(s.date).replace(/（.）/, '')}</b><span>${WD[parseD(s.date).getDay()]}</span></div>
        <div><span class="kindtag ${s.type}">${DT[s.type]}</span>${s.type === 'team' ? '' : `<span class="code" style="background:${col};color:${textOn(col)}">${esc(s.code)}</span>`}${pick}
        <div class="small muted" style="margin-top:4px">${esc(s.reason)}${s.note ? `<br><span style="color:var(--warn)">${esc(s.note)}</span>` : ''}</div></div></div>`;
    }).join('')}`).join('')}`;
}
function courseOptions(kind, sel) {
  const pre = kind === '打擊' ? '打_' : '投_';
  const list = allCourses().filter(x => (x.tag.startsWith(pre) || x.source !== 'platform') && x.id !== 'h_team');
  return groupCourses(list, kind === '投球' ? '投球' : '打擊').map(([t, cs]) => `<optgroup label="${esc(t)}">${cs.map(x => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</optgroup>`).join('');
}

// ---------- 回家功課：把場館課表改成家裡做得到的版本 ----------
function homeItem(it) {
  if (it.main === '投球' || it.main === '打擊') return null; // 要球、球棒的動作在家不做
  const aux = (it.aux || '').trim();
  if (!aux) return { ...it, extra: '在家：不用器材' };
  const subs = [];
  for (const req of aux.split(/、|，|,/).map(x => x.trim()).filter(Boolean)) {
    let got = null, blocked = true;
    for (const alt of req.split(/\/|或|\bor\b/).map(x => x.trim()).filter(Boolean)) {
      const m = HOME_SUB.find(h => alt.includes(h.k));
      if (!m) { got = `${alt}（家裡沒有就跳過這個動作）`; blocked = false; break; }
      if (m.sub) { got = m.sub; blocked = false; break; }
    }
    if (blocked) return null;
    subs.push(got);
  }
  const u = [...new Set(subs)].join('、');
  return { ...it, aux: u, extra: `場館原本用：${aux}` };
}
function homeCourse(name) {
  const src = courseByName(name); if (!src) return null;
  const id = 'hm_' + [...name].reduce((h, c) => ((h * 31 + c.charCodeAt(0)) >>> 0), 7).toString(36);
  const ex = S.personal.find(c => c.id === id) || (ui.tempCourses || []).find(c => c.id === id); if (ex) return ex;
  const items = src.items.map(homeItem).filter(Boolean);
  if (src.tag.startsWith('打_')) items.push({ actionId: null, name: '空揮（家裡空曠處，用球棒或捲起來的毛巾）', main: '打擊', sub: '打_回家', sets: '2', reps: '10', intensity: '70%', aux: '', extra: '先慢後快，想著這週特訓練的動作；周圍要有足夠空間', video: null });
  const c = { id, name: `${name}（回家版）`, tag: '回家功課', color: '', source: 'home', desc: `由「${name}」自動改成在家做得到的版本：去掉要用球、球棒和場館器材的動作，器材換成家裡有的東西。替代方式是港湖暫定，請教練確認安全再給選手。`, items };
  (ui.tempCourses = ui.tempCourses || []).push(c);
  return c;
}

// ---------- 排課規則引擎 ----------
function decide(form) {
  const p = player(form.pid), R = S.rules, kind = form.kind;
  const why = [], warn = [];
  const report = form.reportId ? S.reports.find(r => r.id === form.reportId) : S.reports.filter(r => r.pid === form.pid && r.type === kind).sort((a, b) => a.date < b.date ? 1 : -1)[0];
  const RK = kind === '打擊' ? R.hitting : R.pitching;
  const bad = report ? RK.priority.filter(k => report.cps[k] === 'bad') : [];
  if (report) why.push(`依據 ${report.date} 的${kind}檢測報告：不好的查核點 ${bad.length ? bad.join('、') : '沒有'}。`);
  else warn.push(`這位學員還沒有${kind}檢測報告，系統只能用預設順序選查核點。建議先做檢測。`);
  const focus = form.focus || bad[0] || RK.priority[0];
  if (form.focus) why.push(`主要練「${focus}」：教練指定。`);
  else if (bad[0]) why.push(`主要練「${focus}」：照「AI 課表設定」的查核點順序，挑第一個不好的。一次只練一個，3–6 週把它練深（C級講義：4 週教 4 個常常每個都半生不熟）。${bad.length > 1 ? `其他不好的（${bad.slice(1).join('、')}）等這個穩了再排。` : ''}`);
  else why.push(`沒有不好的查核點，先用順序第一個「${focus}」的模組維持。`);
  let phase = form.phase; const level = p.level;
  if (kind === '打擊') {
    const bs = report && has(report.data.batSpeed) ? +report.data.batSpeed : latestValue(p.id, '打擊', 'batSpeed');
    const ev = report && has(report.data.exitVelo) ? +report.data.exitVelo : latestValue(p.id, '打擊', 'exitVelo');
    const ce = bs && ev ? ev / bs : null;
    const nb = R.norms.batSpeed[level], nc = R.norms.smash[level], rng = ((R.normsInfo.batSpeed || {}).ranges || {})[level];
    const powerLow = bs != null && nb != null ? bs < nb : null, contactLow = ce != null && nc != null ? ce < nc : null;
    if (bs != null) why.push(`揮棒速度 ${round(bs)} mph，${level}一般範圍 ${rng || nb}（低於 ${nb} 算偏低）→ ${powerLow ? '偏低' : '夠'}。`);
    if (ce != null) why.push(`碰撞效率 ${round(ce, 2)}，${level}門檻 ${nc} → ${contactLow ? '偏低' : '夠'}。`);
    if (!phase) {
      if (form.season === '季前') { phase = '實戰期'; why.push('時期：季前 → 以實戰日為主（C級講義）。'); }
      else if (bad.length) { phase = '動作模式期'; why.push('時期：有不好的查核點 → 動作模式期，先建立動作（C級講義：有明顯模式缺陷時以動作模式日為主）。'); }
      else if (powerLow) { phase = '棒速期'; why.push(`時期：揮棒速度偏低${contactLow ? '，碰撞效率也偏低；兩個都差先練揮棒速度（C級講義、Driveline 都這樣建議）' : ''} → 棒速期。`); }
      else if (contactLow) { phase = '品質期'; why.push('時期：揮棒速度夠、碰撞效率偏低 → 品質期，練打得準、打得巧（Driveline：棒速夠但接觸不好的打者，排 Bat to Ball）。'); }
      else if (form.goal === '棒速') { phase = '棒速期'; why.push('時期：數據都夠，教練目標是提高揮棒速度 → 棒速期。'); }
      else { phase = '品質期'; why.push('時期：數據都夠 → 品質期維持（也可以讓強項更強）。'); }
    } else why.push(`時期：${phase}（教練指定）。`);
    if (phase === '棒速期') {
      const d = byDate(recs(p.id, '打擊'), 'batSpeed', 'max').slice(-(R.hitting.stalledSessions + 1));
      if (d.length > R.hitting.stalledSessions && d.slice(1).every(x => x.y <= d[0].y)) warn.push(`最近 ${R.hitting.stalledSessions} 次揮棒速度都沒有超過 ${d[0].x} 的 ${round(d[0].y)} mph。講義：棒速日連續沒進步就停，可以考慮改成品質期。`);
    }
  } else {
    const velo = report && has(report.data.velo) ? +report.data.velo : latestValue(p.id, '投球', 'velo');
    const rng = ((R.normsInfo.pitchVelo || {}).ranges || {})[level];
    if (velo != null) why.push(`球速 ${round(velo)} km/h，${level}參考範圍 ${rng || R.norms.pitchVelo[level]}。`);
    const canSpeed = canSpeedDay(p), age = +p.age || 0;
    const ageNote = p.speedOK && age < R.pitching.speedMinAge ? `（未滿 ${R.pitching.speedMinAge} 歲，但教練勾了「身體素質好」）` : '';
    if (!phase) {
      if (p.pain) { phase = '疼痛處理'; warn.push('學員資料勾了「有疼痛或不舒服」：不排投擲，只排手臂照護。請先確認狀況，必要時就醫。'); }
      else if (!report) { phase = '動作調整期'; why.push('時期：還沒有檢測報告，不知道動作穩不穩 → 先排動作調整期，不排速度日。'); }
      else if (bad.length || !canSpeed) { phase = '動作調整期'; why.push(`時期：${bad.length ? '有不好的查核點' : `未滿 ${R.pitching.speedMinAge} 歲，也沒有勾「身體素質好」`} → 動作調整期，B日（中強度）和 A日（高強度）交替。`); }
      else { phase = '速度期'; why.push(`時期：查核點都好、沒有疼痛${ageNote} → 速度期（每週一次速度日，Driveline 速度期的排法）。`); }
    } else why.push(`時期：${phase}（教練指定）。`);
    if (phase === '速度期' && !canSpeed) warn.push(`這位學員${p.pain ? '有疼痛' : `未滿 ${R.pitching.speedMinAge} 歲、也沒有勾「身體素質好」`}，速度日會換成 A日。`);
    if (phase === '速度期' && canSpeed && age < R.pitching.speedFullAge) why.push(`${age} 歲未滿 ${R.pitching.speedFullAge} 歲，速度日一律用縮減版（重球 6oz→4oz）。`);
  }
  return { p, kind, report, bad, focus, phase, why, warn };
}
function generatePlan(form) {
  const d = decide(form), R = S.rules, kind = form.kind;
  const RK = kind === '打擊' ? R.hitting : R.pitching;
  const ph = RK.phases[d.phase];
  const split = s => String(s || '').split(/[、,，\s]+/).filter(Boolean);
  const seq = split(ph.seq), loop = split(ph.loop), home = split(ph.home);
  const trainCode = i => i < seq.length ? seq[i] : loop.length ? loop[(i - seq.length) % loop.length] : (seq[seq.length - 1] || '');
  const days = form.days.slice();
  if (kind === '打擊' && form.season === '賽季中') {
    const cap = R.hitting.inSeasonMaxDays;
    for (let i = 6; i >= 0 && days.filter(t => t !== 'rest').length > cap; i--) if (days[i] === 'home') days[i] = 'rest';
    if (form.days.filter(t => t !== 'rest').length > cap) d.warn.push(`賽季中每週最多排 ${cap} 天（港湖暫定），先拿掉部分回家功課。`);
  }
  const out = []; let ti = 0, hi = 0;
  const start = parseD(form.start);
  for (let w = 0; w < form.weeks; w++) for (let i = 0; i < 7; i++) {
    const dd = addDays(start, w * 7 + i), t = days[dd.getDay()];
    if (t === 'rest') continue;
    if (t === 'home' && ti === 0 && days.includes('train')) continue; // 第一次特訓學會動作之前，先不排回家功課
    const s = { date: fmt(dd), week: w + 1, type: t };
    if (t === 'train') s.code = trainCode(ti++);
    else if (t === 'home') s.code = home.length ? home[hi++ % home.length] : (kind === '打擊' ? '非打擊複習' : '恢復');
    else s.code = '球隊';
    out.push(s);
  }
  const full = (+d.p.age || 0) >= R.pitching.speedFullAge, canSpeed = canSpeedDay(d.p);
  let lastSpeed = null;
  out.forEach(s => {
    if (s.type !== 'train' || kind !== '投球' || !['速度', '速度縮'].includes(s.code)) return;
    const nextToTeam = out.some(x => x.type === 'team' && Math.abs(parseD(x.date) - parseD(s.date)) === 864e5);
    if (!canSpeed) { s.note = '不符合速度日條件（年齡或疼痛），改成 A日'; s.code = 'A'; }
    else if (R.pitching.noHighNextToTeam && nextToTeam) { s.note = '跟球隊練習是連續兩天，速度日改成 B日（Driveline：避免連續兩天高強度投擲）'; s.code = 'B'; }
    else if (lastSpeed && (parseD(s.date) - parseD(lastSpeed)) / 864e5 < R.pitching.speedMinGap) { s.note = `離上一次速度日（${lastSpeed}）不到 ${R.pitching.speedMinGap} 天，改成 A日`; s.code = 'A'; }
    else lastSpeed = s.date;
  });
  ui.tempCourses = [];
  out.forEach(s => {
    if (s.type === 'team') { s.courseId = 'h_team'; s.courseName = '週六球隊練習'; s.reason = '球隊常規練習（只是標記，投手算一次投擲日）。'; return; }
    const fn = CODE_TO_COURSE[kind][s.code], name = fn ? fn(d.focus, full) : s.code;
    if (s.type === 'home') { const hc = homeCourse(name); s.courseId = hc ? hc.id : null; s.courseName = hc ? hc.name : `${name}（回家版）`; s.reason = `回家功課：用「${name}」裡在家做得到的動作，器材換成家裡有的東西，量比特訓少。`; }
    else { const c = courseByName(name); s.courseId = c ? c.id : null; s.courseName = name; s.reason = DAY_REASON[s.code] || ''; }
  });
  const trainN = days.filter(t => t === 'train').length;
  if (kind === '投球') { const throwDays = days.filter(t => t === 'train' || t === 'team').length; if (throwDays > R.pitching.maxThrowDays) d.warn.push(`一週有 ${throwDays} 天投擲，超過 ${R.pitching.maxThrowDays} 天（Driveline 青少年：一週不超過 3–4 次）。`); }
  if (R.restDay && days.every(t => t !== 'rest')) d.warn.push('一週七天都有安排，沒有休息日（Driveline：休息日就是休息，不要投）。');
  if (kind === '打擊' && d.phase === '棒速期' && RK.bothDaysNote && trainN < 2) d.warn.push('C級講義建議棒速日每週至少 2 次。目前每週只有 1 天特訓，第二次可以放在週六球隊練習的打擊時段（請和球隊教練協調）。');
  if (!trainN) d.warn.push('這週沒有特訓日，只排了回家功課。');
  return { ...d, sessions: out, ph, days };
}
const DAY_REASON = {
  '非打擊': '先用非打擊動作練身體能力（故意沒有球），讓身體做得出來。',
  '非打擊複習': '低強度複習，維持動作、讓身體恢復。',
  '機制': '動作模式日：非打擊 → 限制引導打擊（T座→拋打）→ 正常打擊，把能力接回真的打擊。',
  '棒速A': '棒速日 A：正常球棒逐步加到 100%，只回饋揮棒速度和初速，同時看揮擊時間。',
  '棒速B': '棒速日 B：加重棒、減輕棒交替，80%→90%→100%。',
  '品質A': '品質日 A：重棒輕棒加上內外側、開放關閉的差異化打擊，成功率抓 40–60%。',
  '品質B': '品質日 B：仰角梯、淺中深、兩塊本壘板等，練打得準、打得巧。',
  '實戰': '實戰日：好壞球比例像比賽，大量面對特定球種和球速。',
  '非投擲': '非投擲日：不投球，完整學這個模組的身體動作。',
  '恢復': '恢復日：非投擲動作減量複習，加手臂照護。',
  'A': 'A日（高強度）：組數少、強度高的模組投擲。',
  'B': 'B日（中強度）：強度較低、量比較多的模組投擲（像 Driveline 的 Hybrid B）。',
  '手臂照護': '手臂照護訓練：低強度的肩肘照護和放鬆。',
  '速度': '速度日：加重球（7oz→3oz）全力投擲，一週最多一次。',
  '速度縮': '速度日縮減版：重球 6oz→4oz，先讓身體適應最大出力。'
};

// ---------- 公用範本／個人範本 ----------
function courseGrid(list) {
  return groupCourses(list).map(([t, cs]) => `<div class="card"><div class="card-h"><h3><i class="dot" style="background:${tagInfo(t).color};width:11px;height:11px"></i>${esc(t)}<span class="small muted" style="font-weight:400">${cs.length} 個課程</span></h3></div>
    <div class="cgrid">${cs.map(c => `<a href="#/course/${c.id}" class="ccard"><i style="background:${courseColor(c)}"></i><div><b>${esc(c.name)}</b><span class="small muted">${c.items.length} 個動作${c.desc ? '・有備註' : ''}</span></div></a>`).join('')}</div></div>`).join('');
}
PAGES.public = function () {
  $('#view').innerHTML = `<div class="note" style="margin-bottom:18px">${ic('info', 16)}<div>測試用的公用範本：${P.courses.length} 個課程、${P.actions.length} 個動作，從平台整理下來，只在這台電腦上看。正式上線前要換成港湖自己的課表和示範影片。</div></div>${courseGrid(P.courses)}`;
};
function itemCard(it, i, color) {
  const a = it.actionId ? actionById(it.actionId) : null, video = it.video || (a && a.video), extra = (it.extra || '').trim();
  const kv = (k, l, cls = '') => it[k] ? `<span class="kv">${l}<b class="${cls}">${esc(it[k])}</b></span>` : '';
  return `<div class="course-card"><div class="numc" style="background:${color};color:${textOn(color)}">${i + 1}</div><div class="body">
    <div class="row" style="gap:6px"><span class="badge">${esc(it.main)}</span><span class="badge">${esc(it.sub)}</span></div>
    <div style="font-weight:650;font-size:15.5px;margin-top:8px">${esc(it.name)}</div>
    <div>${kv('sets', '組數')}${kv('reps', '次數')}${kv('intensity', '強度', 'blue')}${kv('aux', '輔具')}</div>
    ${extra ? `<div class="small muted" style="margin-top:6px">${esc(extra)}</div>` : ''}
    ${a && a.notes && a.notes.length ? `<div class="small muted" style="margin-top:4px">提醒：${esc(a.notes.join('；'))}</div>` : ''}
    ${video ? `<button class="playbtn" data-v="${esc(video)}" data-vt="${esc(it.name)}">${ic('play', 12)}觀看影片</button>` : ''}</div></div>`;
}
PAGES.course = function () {
  const c = courseById(ui.args[0]);
  if (!c) { $('#view').innerHTML = `<div class="card">${emptyBox('folder', '找不到這個課程')}</div>`; return; }
  const plat = c.source === 'platform';
  $('#title').textContent = plat ? '公用範本' : '個人範本';
  $('#topActions').innerHTML = plat ? `<button class="btn" id="dup">${ic('copy', 16)}複製成個人範本</button>` : `<button class="btn" onclick="go('#/personal-edit/${c.id}')">${ic('pencil', 16)}編輯</button>`;
  $('#view').innerHTML = `<div class="small muted"><a href="#/${plat ? 'public' : 'personal'}">${plat ? '公用範本' : '個人範本'}</a> › ${esc(c.tag)}</div>
    <div class="row" style="margin:12px 0 6px"><i class="dot" style="background:${courseColor(c)};width:14px;height:14px"></i><h2 style="margin:0;font-size:22px">${esc(c.name)}</h2><span class="badge">${esc(c.tag)}</span></div>
    <div class="muted" style="margin-bottom:14px">訓練動作 ${c.items.length} 個</div>
    ${c.desc ? `<div class="note" style="margin-bottom:14px">${ic('info', 16)}<div>${esc(c.desc)}</div></div>` : ''}
    <div style="max-width:900px">${c.items.map((it, i) => itemCard(it, i, courseColor(c))).join('')}</div>`;
  bindVideos();
  if ($('#dup')) $('#dup').onclick = () => { const n = clone(c); n.id = 'u' + uid(); n.name = c.name + '（港湖版）'; n.source = 'personal'; S.personal.push(n); save(); toast('已複製到個人範本'); go('#/personal-edit/' + n.id); };
};
PAGES.personal = function () {
  $('#topActions').innerHTML = `<button class="btn pri" onclick="go('#/personal-edit/new')">${ic('plus', 16)}新增個人課程</button>`;
  $('#view').innerHTML = S.personal.length ? courseGrid(S.personal) : `<div class="card">${emptyBox('folder', '還沒有個人範本', '可以從公用範本「複製成個人範本」再改，或按右上角新增。')}</div>`;
};
PAGES['personal-edit'] = function () {
  const id = ui.args[0];
  if (!ui.pEdit || ui.pEdit.key !== id) {
    const base = id === 'new' ? { id: 'u' + uid(), name: '', tag: '投_B日', color: '', desc: '', items: [], source: 'personal' } : clone(courseById(id));
    if (!base) { go('#/personal'); return; }
    ui.pEdit = { key: id, c: base };
  }
  const c = ui.pEdit.c, col = c.color || tagInfo(c.tag).color;
  $('#title').textContent = id === 'new' ? '新增個人課程' : '編輯個人課程';
  $('#topActions').innerHTML = `${id !== 'new' ? `<button class="btn ghost danger" id="delC">${ic('trash', 16)}刪除</button>` : ''}<button class="btn pri" id="saveC">${ic('check', 16)}${id === 'new' ? '新增課程' : '儲存'}</button>`;
  $('#view').innerHTML = `<div style="max-width:900px"><div class="card"><div class="grid2">
      <label class="f">課程名稱<input type="text" id="cn" value="${esc(c.name)}" placeholder="例如：髖絞鍊B日（港湖版）"></label>
      <label class="f">訓練日類型<select id="ct">${TAGS.map(t => `<option ${t.tag === c.tag ? 'selected' : ''}>${t.tag}</option>`).join('')}</select></label>
      <label class="f">訓練日的顏色<input type="color" id="cc" value="${col}" style="height:36px;padding:3px;width:100%"></label>
      <label class="f">備註<input type="text" id="cd" value="${esc(c.desc)}" placeholder="例如：每個打擊動作先 T座 1 組再拋打"></label></div></div>
    <div class="card"><div class="card-h"><h3>訓練動作<span class="small muted" style="font-weight:400">${c.items.length} 個</span></h3><button class="btn" id="addAct">${ic('plus', 16)}加動作</button></div>
      <div id="items">${c.items.map((it, i) => itemRow(it, i, col, true)).join('') || emptyBox('video', '還沒有動作', '按「加動作」從動作庫挑。')}</div></div></div>`;
  bindItemEditor($('#items'), c.items, () => PAGES['personal-edit']());
  $('#cn').oninput = e => c.name = e.target.value; $('#cd').oninput = e => c.desc = e.target.value;
  $('#ct').onchange = e => { c.tag = e.target.value; if (!c.colorSet) c.color = ''; PAGES['personal-edit'](); };
  $('#cc').oninput = e => { c.color = e.target.value; c.colorSet = true; };
  $('#addAct').onclick = () => pickAction(a => { c.items.push(actToItem(a)); PAGES['personal-edit'](); });
  $('#saveC').onclick = () => {
    if (!c.name.trim()) { toast('請輸入課程名稱', 'info'); return; }
    if (!c.items.length) { toast('至少要有一個動作', 'info'); return; }
    const i = S.personal.findIndex(x => x.id === c.id); if (i >= 0) S.personal[i] = clone(c); else S.personal.push(clone(c));
    save(); ui.pEdit = null; toast('已儲存個人範本'); go('#/course/' + c.id);
  };
  if ($('#delC')) $('#delC').onclick = () => confirmBox(`刪除「${c.name}」？已經排進課表的日子會顯示「已刪除的範本」。`, () => { S.personal = S.personal.filter(x => x.id !== c.id); save(); ui.pEdit = null; go('#/personal'); }, '刪除');
};

// ---------- 訓練動作庫 ----------
PAGES.library = function () {
  $('#topActions').innerHTML = `<button class="btn pri" id="newAct">${ic('plus', 16)}新增訓練動作</button>`;
  const subs = [...new Set(allActions().filter(a => !ui.libMain || a.main === ui.libMain).map(a => a.sub))].sort();
  $('#view').innerHTML = `<div class="card" style="padding:14px 16px"><div class="row">
      <div class="seg" id="lm">${['', '打擊', '投球', '非投打'].map(x => `<button data-m="${x}" class="${x === ui.libMain ? 'on' : ''}">${x || '全部'}</button>`).join('')}</div>
      <select id="ls" style="min-width:180px"><option value="">全部部位</option>${subs.map(x => `<option ${x === ui.libSub ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
      <input type="search" id="lq" placeholder="搜尋動作名稱" value="${esc(ui.libQ)}" class="grow" style="min-width:200px"><span class="small muted" id="lc"></span></div></div>
    <div class="cgrid" id="lt" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))"></div>`;
  const draw = () => {
    const list = allActions().filter(a => (!ui.libMain || a.main === ui.libMain) && (!ui.libSub || a.sub === ui.libSub) && (!ui.libQ || a.name.includes(ui.libQ) || a.sub.includes(ui.libQ)));
    $('#lc').textContent = `${list.length} 個動作`;
    $('#lt').innerHTML = list.map(a => `<div class="acard">
      ${a.video ? `<div class="vthumb" data-v="${esc(a.video)}" data-vt="${esc(a.name)}"><video preload="none" muted playsinline data-src="videos/${encodeURI(a.video)}#t=1.5"></video><span class="pl">${ic('play', 16)}</span></div>` : `<div class="vthumb" style="background:var(--panel2);color:var(--faint);cursor:default">${a.link ? `<a href="${esc(a.link)}" target="_blank" rel="noopener">開啟影片連結</a>` : '沒有示範影片'}</div>`}
      <div class="t">${esc(a.name)}${a.custom ? ' <span class="badge pri">港湖新增</span>' : ''}</div>
      <div class="row" style="gap:5px"><span class="badge">${esc(a.main)}</span><span class="badge">${esc(a.sub)}</span></div>
      <div class="small muted">${esc(a.sets)} 組 × ${esc(a.reps)} 次・強度 ${esc(a.intensity)}${a.aux ? `・${esc(a.aux)}` : ''}</div>
      ${a.notes && a.notes.length ? `<div class="small muted">提醒：${esc(a.notes.join('；'))}</div>` : ''}</div>`).join('') || `<div class="card" style="grid-column:1/-1">${emptyBox('search', '找不到符合的動作')}</div>`;
    bindVideos($('#lt'));
    // 只在卡片捲到畫面裡才載入影片第一格當縮圖
    const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { const v = en.target; v.preload = 'metadata'; v.src = v.dataset.src; io.unobserve(v); } }), { rootMargin: '200px' });
    $$('#lt video[data-src]').forEach(v => io.observe(v));
  };
  $('#lq').oninput = e => { ui.libQ = e.target.value.trim(); draw(); };
  $$('#lm button').forEach(b => b.onclick = () => { ui.libMain = b.dataset.m; ui.libSub = ''; PAGES.library(); });
  $('#ls').onchange = e => { ui.libSub = e.target.value; draw(); };
  $('#newAct').onclick = () => modal('新增訓練動作', `<div class="grid2">
      <label class="f">動作名稱<input type="text" id="an"></label>
      <label class="f">項目<select id="am"><option>打擊</option><option>投球</option><option>非投打</option></select></label>
      <label class="f">部位（例如 打_髖內旋）<input type="text" id="as" list="subList"><datalist id="subList">${[...new Set(allActions().map(a => a.sub))].map(s => `<option value="${esc(s)}">`).join('')}</datalist></label>
      <label class="f">輔具<input type="text" id="aa"></label>
      <label class="f">組數<input type="text" id="aS" value="3"></label><label class="f">次數<input type="text" id="aR" value="10"></label>
      <label class="f">強度<input type="text" id="aI" value="70%"></label><label class="f">影片連結（YouTube、雲端都可以）<input type="text" id="aL"></label></div>
      <label class="f" style="margin-top:12px">提醒<input type="text" id="aN"></label>`, `<button class="btn" data-c>取消</button><button class="btn pri" data-ok>新增動作</button>`, (m, close) => {
    $('[data-c]', m).onclick = close;
    $('[data-ok]', m).onclick = () => {
      const name = $('#an', m).value.trim(); if (!name) { toast('請輸入動作名稱', 'info'); return; }
      S.customActions.push({ id: 'x' + uid(), name, main: $('#am', m).value, sub: $('#as', m).value.trim() || '未分類', sets: $('#aS', m).value, reps: $('#aR', m).value, intensity: $('#aI', m).value, aux: $('#aa', m).value, notes: $('#aN', m).value ? [$('#aN', m).value] : [], video: null, link: $('#aL', m).value.trim(), custom: true });
      save(); close(); toast('已新增動作'); draw();
    };
  });
  draw();
};

// ---------- 學員管理 ----------
PAGES.players = function () {
  $('#topActions').innerHTML = `<button class="btn pri" id="addP">${ic('plus', 16)}新增學員</button>`;
  const q = ui.playersQ;
  const list = S.players.filter(p => !q || p.name.includes(q) || (p.team || '').includes(q) || p.level.includes(q));
  $('#view').innerHTML = `<div class="card" style="padding:14px 16px"><div class="row"><input type="search" id="pq" placeholder="搜尋姓名、球隊、層級" value="${esc(q)}" class="grow"><span class="small muted">${S.players.length} 位學員</span></div></div>
    <div class="card tight"><table class="t"><tr><th>學員</th><th>層級</th><th>年齡</th><th>項目</th><th>打／投</th><th>每週</th><th>狀況</th><th>最近課表</th><th></th></tr>
    ${list.map(p => { const ds = Object.keys(S.schedules[p.id] || {}).filter(d => d >= today()).sort()[0]; const wk = weekOf(p); return `<tr class="click" data-ep="${p.id}"><td><div class="row" style="gap:10px;flex-wrap:nowrap"><span class="av">${esc(initials(p.name))}</span><div><b>${esc(p.name)}</b><div class="small muted">${esc(p.team || '')}・${esc(p.email)}</div></div></div></td><td>${esc(p.level)}</td><td>${esc(p.age)}${p.speedOK ? ' <span class="badge pri" title="身體素質好，可以排速度日">速</span>' : ''}</td><td><span class="badge">${esc(p.role)}</span></td><td>${esc(p.bats)}打／${esc(p.throws)}投</td><td class="small">${wk.trainDays.length ? `<span class="kindtag train">特訓 ${wk.trainDays.map(d => WD1[d]).join('')}</span>` : ''}${wk.teamDay != null ? `<span class="kindtag team">球隊 ${WD1[wk.teamDay]}</span>` : ''}${wk.homeDays.length ? `<span class="kindtag home">回家 ${wk.homeDays.map(d => WD1[d]).join('')}</span>` : ''}</td><td>${p.pain ? '<span class="badge bad">有不舒服</span>' : '<span class="badge good">正常</span>'}</td><td class="small">${ds ? md(ds) : '<span class="muted">—</span>'}</td>
      <td style="white-space:nowrap"><button class="btn sm" data-go="s|${p.id}">${ic('calendar', 14)}課表</button> <button class="btn sm" data-go="r|${p.id}">${ic('activity', 14)}紀錄</button></td></tr>`; }).join('') || `<tr><td colspan="9">${emptyBox('users', '找不到學員')}</td></tr>`}</table></div>
    <div class="small muted">點一列可以編輯。Email 是上傳 Excel／CSV 數據時用來對應人的（和平台一樣用「Email＋日期」）。示範球員的 Email 是假的。</div>`;
  $('#pq').oninput = e => { ui.playersQ = e.target.value.trim(); PAGES.players(); const i = $('#pq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); };
  $$('[data-go]').forEach(b => b.onclick = e => { e.stopPropagation(); const [k, id] = b.dataset.go.split('|'); if (k === 's') { ui.sp = id; go('#/schedule'); } else { ui.pid = id; go('#/records'); } });
  $$('[data-ep]').forEach(r => r.onclick = () => editPlayer(player(r.dataset.ep)));
  $('#addP').onclick = () => editPlayer(null);
};
function editPlayer(p) {
  const isNew = !p; p = p || { id: 'p' + uid(), name: '', email: '', team: '港湖特訓班', level: '高中', age: 15, role: '打擊', bats: '右', throws: '右', pain: false, note: '' };
  const wk = weekOf(p);
  const segH = (id, opts, v) => `<div class="seg" id="${id}">${opts.map(o => `<button data-v="${o}" class="${o === v ? 'on' : ''}">${o}</button>`).join('')}</div>`;
  const daySeg = (id, v) => `<div class="seg" id="${id}">${['沒有', ...WD1].map((w, i) => `<button data-v="${i - 1}" class="${(v ?? -1) === i - 1 ? 'on' : ''}">${w}</button>`).join('')}</div>`;
  drawer(`${ic('person', 19)}<span class="tt">${isNew ? '新增學員' : esc(p.name)}</span>`, `<div class="grid2">
      <label class="f">姓名<input type="text" id="pn" value="${esc(p.name)}"></label><label class="f">Email<input type="email" id="pe" value="${esc(p.email)}"></label>
      <label class="f">球隊／班別<input type="text" id="pt" value="${esc(p.team)}"></label><label class="f">年齡<input type="number" id="pa" value="${esc(p.age)}"></label></div>
    <div class="dr-sec" style="margin-top:16px">層級</div>${segH('pl', LEVELS, p.level)}
    <div class="dr-sec">項目</div>${segH('pr', ['打擊', '投球', '投打'], p.role)}
    <div class="grid2" style="margin-top:4px"><div><div class="dr-sec">打擊</div>${segH('pb', ['右', '左', '左右開弓'], p.bats)}</div><div><div class="dr-sec">投球</div>${segH('pw', ['右', '左'], p.throws)}</div></div>
    <div class="dr-sec" style="margin-top:20px">${ic('calendar', 14)} 每週固定的時間（AI 排課會照這個排）</div>
    <div class="small muted" style="margin-bottom:4px">特訓日</div>${daySeg('ptd', wk.trainDays[0] ?? -1)}
    <div class="small muted" style="margin:10px 0 4px">球隊練習</div>${daySeg('ptm', wk.teamDay ?? -1)}
    <div class="small muted" style="margin:10px 0 4px">回家功課（可以選好幾天）</div><div class="toggles" id="phd">${WD1.map((w, i) => `<button data-d="${i}" class="${wk.homeDays.includes(i) ? 'on' : ''}">${w}</button>`).join('')}</div>
    <label class="row" style="margin-top:18px;gap:8px"><input type="checkbox" id="pso" ${p.speedOK ? 'checked' : ''}> 身體素質好，未滿 ${S.rules.pitching.speedMinAge} 歲也可以排速度日（最小 ${S.rules.pitching.speedExceptionAge} 歲）</label>
    <label class="row" style="margin-top:10px;gap:8px"><input type="checkbox" id="pp" ${p.pain ? 'checked' : ''}> 目前有疼痛或不舒服（AI 排課只排手臂照護）</label>
    <label class="f" style="margin-top:14px">備註<textarea id="po" style="min-height:70px">${esc(p.note)}</textarea></label>`,
  `${isNew ? '' : `<button class="btn ghost danger" id="delP">${ic('trash', 16)}刪除</button>`}<div class="grow"></div><button class="btn" data-close2>取消</button><button class="btn pri" id="saveP">${ic('check', 16)}儲存</button>`, dr => {
    $$('.seg', dr).forEach(sg => $$('button', sg).forEach(b => b.onclick = () => $$('button', sg).forEach(x => x.classList.toggle('on', x === b))));
    $$('#phd button', dr).forEach(b => b.onclick = () => b.classList.toggle('on'));
    $('[data-close2]', dr).onclick = closeDrawer;
    const val = id => ($(`#${id} button.on`, dr) || {}).dataset?.v;
    if ($('#delP', dr)) $('#delP', dr).onclick = () => confirmBox(`刪除「${p.name}」和這位學員的課表、紀錄、報告？`, () => { S.players = S.players.filter(x => x.id !== p.id); delete S.schedules[p.id]; S.records = S.records.filter(r => r.pid !== p.id); S.reports = S.reports.filter(r => r.pid !== p.id); S.goals = S.goals.filter(r => r.pid !== p.id); save(); closeDrawer(); PAGES.players(); }, '刪除');
    $('#saveP', dr).onclick = () => {
      const name = $('#pn', dr).value.trim(); if (!name) { toast('請輸入姓名', 'info'); return; }
      const td = +val('ptd'), tm = +val('ptm');
      if (td >= 0 && td === tm) { toast('特訓和球隊練習不能排在同一天', 'info'); return; }
      const homeDays = $$('#phd button.on', dr).map(b => +b.dataset.d).filter(d => d !== td && d !== tm);
      Object.assign(p, { name, email: $('#pe', dr).value.trim().toLowerCase(), team: $('#pt', dr).value, level: val('pl'), age: +$('#pa', dr).value || '', role: val('pr'), bats: val('pb'), throws: val('pw'), pain: $('#pp', dr).checked, speedOK: $('#pso', dr).checked, note: $('#po', dr).value, trainDays: td >= 0 ? [td] : [], teamDay: tm >= 0 ? tm : null, homeDays });
      if (isNew) S.players.push(p);
      save(); closeDrawer(); toast('已儲存'); PAGES.players(); renderBell();
    };
  });
}

// ---------- 圖表（SVG） ----------
function lineChart(series, opts = {}) {
  const W = 760, H = 250, L = 46, R = 16, T = 16, B = 34;
  const all = series.flatMap(s => s.pts);
  if (!all.length) return emptyBox('chart', '這段期間沒有資料');
  const xs = all.map(p => parseD(p.x).getTime()), ys = all.map(p => p.y).concat(opts.target != null ? [opts.target] : []);
  let x0 = Math.min(...xs), x1 = Math.max(...xs); if (x0 === x1) { x0 -= 864e5 * 3; x1 += 864e5 * 3; }
  let y0 = Math.min(...ys), y1 = Math.max(...ys); const pd = (y1 - y0) * 0.15 || 1; y0 -= pd; y1 += pd;
  const X = t => L + (t - x0) / (x1 - x0) * (W - L - R), Y = v => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = y0 + (y1 - y0) * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="var(--muted)">${round(v, opts.d ?? 1)}</text>`; }
  const dates = [...new Set(all.map(p => p.x))].sort(); const step = Math.ceil(dates.length / 6);
  dates.forEach((d, i) => { if (i % step === 0) g += `<text x="${X(parseD(d).getTime())}" y="${H - 10}" font-size="11" text-anchor="middle" fill="var(--muted)">${d.slice(5).replace('-', '/')}</text>`; });
  if (opts.target != null) g += `<line x1="${L}" x2="${W - R}" y1="${Y(opts.target)}" y2="${Y(opts.target)}" stroke="var(--warn)" stroke-dasharray="5 4"/><text x="${W - R}" y="${Y(opts.target) - 5}" font-size="11" text-anchor="end" fill="var(--warn)">目標 ${opts.target}</text>`;
  series.forEach((s, si) => {
    const pts = s.pts.slice().sort((a, b) => a.x < b.x ? -1 : 1);
    const path = pts.map(p => `${X(parseD(p.x).getTime())},${Y(p.y)}`).join(' ');
    if (si === 0 && pts.length > 1) g += `<polygon fill="${s.color}" opacity=".08" points="${X(parseD(pts[0].x).getTime())},${H - B} ${path} ${X(parseD(pts[pts.length - 1].x).getTime())},${H - B}"/>`;
    g += `<polyline fill="none" stroke="${s.color}" stroke-width="${si === 0 ? 2.5 : 1.5}" ${si ? 'stroke-dasharray="4 3"' : ''} points="${path}"/>`;
    g += pts.map(p => `<circle cx="${X(parseD(p.x).getTime())}" cy="${Y(p.y)}" r="${p.flag ? 6 : si === 0 ? 4 : 3}" fill="${p.flag ? 'var(--warn)' : si === 0 ? 'var(--panel)' : s.color}" stroke="${p.flag ? 'var(--warn)' : s.color}" stroke-width="2"><title>${p.x}：${round(p.y, opts.d ?? 1)}${p.flag ? '（' + p.flag + '）' : ''}</title></circle>`).join('');
  });
  const legend = series.length > 1 ? `<div class="row small muted" style="gap:14px;margin-bottom:4px">${series.map(s => `<span class="row" style="gap:5px"><i class="dot" style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>` : '';
  return `${legend}<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">${g}</svg>`;
}
function scatterChart(pts, xl, yl) {
  const W = 760, H = 270, L = 50, R = 16, T = 16, B = 44;
  if (!pts.length) return emptyBox('chart', '檢測當天沒有逐球數據');
  let x0 = Math.min(...pts.map(p => p.x)), x1 = Math.max(...pts.map(p => p.x)), y0 = Math.min(...pts.map(p => p.y)), y1 = Math.max(...pts.map(p => p.y));
  const px = (x1 - x0) * .15 || .01, py = (y1 - y0) * .15 || 1; x0 -= px; x1 += px; y0 -= py; y1 += py;
  const X = v => L + (v - x0) / (x1 - x0) * (W - L - R), Y = v => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = y0 + (y1 - y0) * i / 4, u = x0 + (x1 - x0) * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${Y(v) + 4}" font-size="11" text-anchor="end" fill="var(--muted)">${round(v, 0)}</text><text x="${X(u)}" y="${H - 24}" font-size="11" text-anchor="middle" fill="var(--muted)">${round(u, 3)}</text>`; }
  g += `<text x="${(W + L) / 2}" y="${H - 4}" font-size="12" text-anchor="middle" fill="var(--muted)">${xl}</text><text x="14" y="${H / 2}" font-size="12" fill="var(--muted)" transform="rotate(-90 14 ${H / 2})" text-anchor="middle">${yl}</text>`;
  g += pts.map(p => `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="5" fill="var(--pri)" opacity=".75"/>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">${g}</svg>`;
}

// ---------- 紀錄計算 ----------
function recs(pid, kind, from, to) { return S.records.filter(r => r.pid === pid && r.kind === kind && (!from || r.date >= from) && (!to || r.date <= to)); }
function byDate(rows, k, how = 'avg') {
  const m = {}; rows.forEach(r => { if (has(r[k])) (m[r.date] = m[r.date] || []).push(+r[k]); });
  return Object.keys(m).sort().map(d => ({ x: d, y: how === 'max' ? Math.max(...m[d]) : how === 'min' ? Math.min(...m[d]) : avg(m[d]), n: m[d].length }));
}
function fakeSpeedFlags(pid) {
  const thr = S.rules.hitting.fakeSpeedSwingTime;
  const days = byDate(recs(pid, '打擊'), 'swingTime');
  if (days.length < 3) return {};
  const base = days.map(d => d.y).sort((a, b) => a - b)[Math.floor(days.length / 2)];
  const flags = {}; days.forEach(d => { if (d.y - base >= thr) flags[d.x] = `揮擊時間比平常長 ${round(d.y - base, 3)} 秒，棒速可能是用時間換來的`; });
  return flags;
}
function latestValue(pid, kind, k, days = 45) {
  const from = fmt(addDays(parseD(today()), -days));
  const rows = recs(pid, kind, from).filter(r => has(r[k]));
  if (!rows.length) return null;
  const last = rows.map(r => r.date).sort().pop();
  return avg(rows.filter(r => r.date === last).map(r => +r[k]));
}
function goalProgress(g) {
  const rows = recs(g.pid, g.kind, g.start, g.end).filter(r => has(r[g.metric]) && (!g.move || r.move === g.move));
  if (!rows.length) return { val: null, pct: 0 };
  const vals = rows.map(r => +r[g.metric]);
  const val = g.calc === 'max' ? Math.max(...vals) : g.calc === 'min' ? Math.min(...vals) : byDate(rows, g.metric).slice(-1)[0].y;
  const done = g.cond === '>=' ? val >= g.value : val <= g.value;
  const raw = g.cond === '>=' ? val / g.value * 100 : g.value / val * 100;
  return { val, pct: done ? 100 : Math.min(99, raw), done };
}

// ---------- 訓練紀錄 ----------
PAGES.records = function () {
  if (!player(ui.pid)) ui.pid = S.players[0]?.id;
  const p = player(ui.pid);
  if (!p) { $('#view').innerHTML = `<div class="card">${emptyBox('users', '還沒有學員')}</div>`; return; }
  if (!ui.recKind) ui.recKind = p.role === '投球' ? '投球' : '打擊';
  const kind = ui.recKind, ms = METRICS[kind];
  if (!ms.find(m => m.k === ui.recMetric)) ui.recMetric = ms[0].k;
  const mi = metricInfo(ui.recMetric);
  const allRows = recs(ui.pid, kind);
  const sessions = [...new Set(allRows.map(r => r.date))].sort().reverse();
  if (!sessions.includes(ui.recDay)) ui.recDay = sessions[0] || null;
  const flags = kind === '打擊' ? fakeSpeedFlags(ui.pid) : {};
  const goals = S.goals.filter(g => g.pid === ui.pid && g.kind === kind && (ui.goalHist || g.end >= today()));
  // 1. 紀錄總表：每個動作 × 情境（或球重）的歷史最高 vs 最近一次
  const key = kind === '打擊' ? r => `${r.move || '—'}｜${r.env || r.bat || '—'}` : r => `${r.move || '—'}｜${r.ball || '—'}`;
  const mainK = kind === '打擊' ? 'batSpeed' : 'velo', mainI = metricInfo(mainK);
  const groups = {}; allRows.filter(r => has(r[mainK])).forEach(r => (groups[key(r)] = groups[key(r)] || []).push(r));
  const summary = Object.entries(groups).map(([k, rs]) => { const last = rs.map(r => r.date).sort().pop(); const lastVals = rs.filter(r => r.date === last).map(r => +r[mainK]); return { k, best: Math.max(...rs.map(r => +r[mainK])), last, lastMax: Math.max(...lastVals), n: rs.length }; });
  // 2. 單次訓練摘要
  const dayRows = allRows.filter(r => r.date === ui.recDay);
  const daySched = ((S.schedules[ui.pid] || {})[ui.recDay] || []);
  const dayPose = S.pose.filter(x => x.pid === ui.pid && x.date === ui.recDay);
  // 3. 趨勢
  const from = fmt(addDays(parseD(today()), -ui.recRange * 30));
  const rows = recs(ui.pid, kind, from);
  const g = goals.find(x => x.metric === ui.recMetric);
  const dayAvg = byDate(rows, ui.recMetric).map(d => ({ ...d, flag: ui.recMetric === 'batSpeed' ? flags[d.x] : null }));
  const dayMax = byDate(rows, ui.recMetric, mi.low ? 'min' : 'max');
  $('#topActions').innerHTML = '';
  $('#view').innerHTML = `
    <div class="toolbar" style="align-items:stretch"><div class="row" style="justify-content:space-between">
      ${playerPicker('rp', ui.pid)}
      <div class="seg"><button class="${kind === '投球' ? 'on' : ''}" data-k="投球">${ic('ball', 16)}投球面板</button><button class="${kind === '打擊' ? 'on' : ''}" data-k="打擊">${ic('bat', 16)}打擊面板</button></div></div></div>
    <div class="card"><div class="card-h"><h3>${ic('target', 18)}訓練目標</h3><div class="row"><button class="btn sm ${ui.goalHist ? 'pri' : ''}" id="gHist">${ic('history', 15)}歷史</button><button class="btn sm pri" id="addGoal">${ic('plus', 15)}設定目標</button></div></div>
      ${goals.length ? `<div class="grid2">${goals.map(g => { const pr = goalProgress(g); const m = metricInfo(g.metric); return `<div class="stat"><div class="row" style="justify-content:space-between"><b>${esc(g.name)}</b><button class="btn icon sm ghost" data-dg="${g.id}" title="刪除">${ic('trash', 14)}</button></div>
        <div class="small muted">${m.n}・${{ avg: '單次平均', max: '歷史最高', min: '歷史最低' }[g.calc]} ${g.cond === '>=' ? '≥' : '≤'} ${g.value} ${m.u}・${g.start.slice(5)} ～ ${g.end.slice(5)}</div>
        <div class="row" style="margin-top:10px;gap:10px;flex-wrap:nowrap"><div class="bar grow"><i style="width:${pr.pct}%;${pr.done ? 'background:var(--good)' : ''}"></i></div><b style="white-space:nowrap">${pr.val == null ? '還沒有數據' : `${round(pr.val, m.d ?? 1)}（${Math.round(pr.pct)}%）`}</b>${pr.done ? '<span class="badge good">達成</span>' : ''}</div></div>`; }).join('')}</div>`
        : `<div class="small muted" style="text-align:center;padding:10px">尚無進行中目標 — 點「設定目標」開始追蹤一個數據。</div>`}</div>
    <div class="card numcard"><div class="card-h"><div class="row"><span class="num">1</span><div><h3>${ic('chart', 17)}${kind === '打擊' ? '揮棒速度' : '球速'}紀錄總表</h3><div class="sub">跨期比較：每個動作 × ${kind === '打擊' ? '情境' : '球重'}的歷史最高 vs. 最近一次</div></div></div></div>
      ${summary.length ? `<table class="t"><tr><th>動作｜${kind === '打擊' ? '情境' : '球重'}</th><th>歷史最高</th><th>最近一次（最高）</th><th>差距</th><th>筆數</th></tr>${summary.map(s => `<tr><td>${esc(s.k)}</td><td><b>${round(s.best)}</b> <span class="small muted">${mainI.u}</span></td><td>${round(s.lastMax)} <span class="small muted">${s.last.slice(5)}</span></td><td style="color:${s.lastMax >= s.best ? 'var(--good)' : 'var(--muted)'}">${s.lastMax >= s.best ? '新高' : round(s.lastMax - s.best)}</td><td class="small muted">${s.n}</td></tr>`).join('')}</table>` : emptyBox('chart', '尚無訓練紀錄', '到「資料上傳」匯入測速槍或揮棒感測器的數據。')}</div>
    <div class="card numcard" style="border-top-color:#f97316"><div class="card-h"><div class="row"><span class="num" style="background:#fff1e6;color:#c2410c">2</span><div><h3>${ic('file', 17)}單次訓練摘要</h3><div class="sub">當天數據、當天課表、骨架分析</div></div></div>
      ${sessions.length ? `<select id="rDay">${sessions.map(d => `<option value="${d}" ${d === ui.recDay ? 'selected' : ''}>${d}${flags[d] ? '  ⚠' : ''}</option>`).join('')}</select>` : ''}</div>
      ${ui.recDay ? `${flags[ui.recDay] ? `<div class="warnbox" style="margin-bottom:12px">${ic('alert', 16)}<div>${esc(flags[ui.recDay])}（上課筆記：揮擊時間差 0.02 秒以上就當作不準）。</div></div>` : ''}
        <div class="grid4">${ms.map(m => { const v = dayRows.filter(r => has(r[m.k])).map(r => +r[m.k]); return `<div class="stat"><div class="l">${m.n}</div><div class="v">${v.length ? round(avg(v), m.d ?? 1) : '—'}<small>${m.u}</small></div><div class="small muted">${v.length ? `${m.low ? '最短' : '最高'} ${round((m.low ? Math.min : Math.max)(...v), m.d ?? 1)}・${v.length} 筆` : '沒有資料'}</div></div>`; }).join('')}</div>
        <div class="grid2" style="margin-top:14px"><div><div class="dr-sec">當天課表</div>${daySched.length ? daySched.map(e => { const c = courseById(e.courseId); return `<div class="chip" data-open="${e.uid}"><i class="dot" style="background:${courseColor(c)}"></i>${esc(c ? c.name : '')}<span class="n">›</span></div>`; }).join('') : '<div class="small muted">這天沒有排課表</div>'}</div>
        <div><div class="dr-sec">骨架分析</div>${dayPose.length ? dayPose.map(x => `<div class="small">${ic('person', 14)} ${esc(x.view)}・${esc(x.file)}<br><span class="muted">${esc(x.summary)}</span></div>`).join('') : '<div class="small muted">這天沒有骨架資料</div>'}</div></div>` : emptyBox('file', '尚無訓練紀錄')}</div>
    <div class="card numcard" style="border-top-color:#16a34a"><div class="card-h"><div class="row"><span class="num" style="background:var(--good-soft);color:var(--good)">3</span><div><h3>${ic('activity', 17)}歷史趨勢</h3><div class="sub">每天平均和每天${mi.low ? '最短' : '最高'}，虛線是目標</div></div></div>
      <div class="row"><select id="rm">${ms.map(m => `<option value="${m.k}" ${m.k === ui.recMetric ? 'selected' : ''}>${m.n}（${m.u}）</option>`).join('')}</select>
      <div class="seg">${[1, 3, 6, 12].map(n => `<button class="${n === ui.recRange ? 'on' : ''}" data-r="${n}">${n} 個月</button>`).join('')}</div></div></div>
      ${lineChart([{ name: '每天平均', color: 'var(--pri)', pts: dayAvg }, { name: mi.low ? '每天最短' : '每天最高', color: '#94a3b8', pts: dayMax }], { target: g ? g.value : null, d: mi.d })}
      ${Object.keys(flags).length && ui.recMetric === 'batSpeed' ? `<div class="small muted" style="margin-top:6px">橘色的點：揮擊時間偏長，棒速可能不準。</div>` : ''}</div>`;
  bindPicker('rp', ui.pid, {}, v => { ui.pid = v; ui.recDay = null; const np = player(v); ui.recKind = np.role === '投球' ? '投球' : np.role === '打擊' ? '打擊' : ui.recKind; PAGES.records(); });
  $$('[data-k]').forEach(b => b.onclick = () => { ui.recKind = b.dataset.k; ui.recDay = null; PAGES.records(); });
  $$('[data-r]').forEach(b => b.onclick = () => { ui.recRange = +b.dataset.r; PAGES.records(); });
  $('#rm').onchange = e => { ui.recMetric = e.target.value; PAGES.records(); };
  if ($('#rDay')) $('#rDay').onchange = e => { ui.recDay = e.target.value; PAGES.records(); };
  $$('[data-open]').forEach(ch => ch.onclick = () => openSessionDrawer(ui.pid, ui.recDay, ch.dataset.open));
  $$('[data-dg]').forEach(b => b.onclick = () => confirmBox('刪除這個目標？', () => { S.goals = S.goals.filter(x => x.id !== b.dataset.dg); save(); PAGES.records(); renderBell(); }, '刪除'));
  $('#gHist').onclick = () => { ui.goalHist = !ui.goalHist; PAGES.records(); };
  $('#addGoal').onclick = () => modal('設定訓練目標', `
    <label class="f">目標名稱<input type="text" id="gn" placeholder="例如：球速 140"></label>
    <div class="grid2" style="margin-top:12px"><label class="f">追蹤類別<select id="gk"><option ${kind === '打擊' ? 'selected' : ''}>打擊</option><option ${kind === '投球' ? 'selected' : ''}>投球</option></select></label>
    <label class="f">數據項<select id="gm"></select></label>
    <label class="f">計算方式<select id="gc"><option value="avg">單次平均</option><option value="max">歷史最高</option><option value="min">歷史最低</option></select></label>
    <label class="f">達成條件<select id="gd"><option value=">=">≥ 大於等於</option><option value="<=">≤ 小於等於</option></select></label>
    <label class="f">目標值<input type="number" id="gv" step="any"></label><label class="f">限定動作（可空白）<input type="text" id="gmv" placeholder="例如：正常投擲"></label>
    <label class="f">開始日期<input type="date" id="gs" value="${today()}"></label><label class="f">結束日期<input type="date" id="ge" value="${fmt(addDays(parseD(today()), 30))}"></label></div>`,
  `<button class="btn" data-c>取消</button><button class="btn pri" data-ok>建立目標</button>`, (m, close) => {
    const fill = () => { $('#gm', m).innerHTML = METRICS[$('#gk', m).value].map(x => `<option value="${x.k}">${x.n}（${x.u}）</option>`).join(''); };
    $('#gk', m).onchange = fill; fill(); $('[data-c]', m).onclick = close;
    $('[data-ok]', m).onclick = () => {
      const v = num($('#gv', m).value); if (v == null) { toast('請輸入目標值', 'info'); return; }
      S.goals.push({ id: uid(), pid: ui.pid, name: $('#gn', m).value.trim() || '未命名目標', kind: $('#gk', m).value, metric: $('#gm', m).value, calc: $('#gc', m).value, cond: $('#gd', m).value, value: v, move: $('#gmv', m).value.trim(), start: $('#gs', m).value, end: $('#ge', m).value });
      save(); close(); toast('已建立目標'); PAGES.records(); renderBell();
    };
  });
};

// ---------- 檢測報告 ----------
PAGES.reports = function () {
  $('#topActions').innerHTML = `<button class="btn pri" onclick="ui.rDraft=null;go('#/report-new')">${ic('plus', 16)}新增報告</button>`;
  const F = ui.rFilter;
  const list = S.reports.filter(r => (!F.from || r.date >= F.from) && (!F.to || r.date <= F.to) && (!F.type || r.type === F.type) && (!F.pid || r.pid === F.pid)).sort((a, b) => a.date < b.date ? 1 : -1);
  $('#view').innerHTML = `<div class="card"><div class="card-h"><h3>篩選條件</h3></div>
      <div class="row"><input type="date" id="fFrom" value="${F.from}" title="從"><span class="muted">～</span><input type="date" id="fTo" value="${F.to}" title="到">
      <select id="fType"><option value="">全部項目</option><option ${F.type === '打擊' ? 'selected' : ''}>打擊</option><option ${F.type === '投球' ? 'selected' : ''}>投球</option></select>
      <select id="fP"><option value="">全部學員</option>${S.players.map(p => `<option value="${p.id}" ${p.id === F.pid ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      <button class="btn ghost" id="fClr">${ic('x', 15)}清除篩選</button></div></div>
    <div class="card tight"><div style="padding:18px 20px 10px"><h3 style="margin:0;font-size:16px">檢測報告列表</h3><div class="small muted">共找到 ${list.length} 份報告</div></div>
      <table class="t"><tr><th>報告日期</th><th>學員</th><th>層級</th><th>檢測項目</th><th>需要調整的查核點</th><th style="text-align:right">下載</th></tr>
      ${list.map(r => { const p = player(r.pid); const bad = Object.entries(r.cps).filter(([, v]) => v === 'bad').map(([k]) => k); return `<tr class="click" data-r="${r.id}"><td>${r.date.replace(/-/g, '/')}</td><td><b>${esc(p?.name || '（已刪除）')}</b></td><td>${esc(p?.level || '')}</td><td><span class="badge ${r.type === '打擊' ? 'good' : 'pri'}">● ${r.type}</span></td><td>${bad.map(k => `<span class="badge bad">${esc(k)}</span>`).join(' ') || '<span class="muted small">無</span>'}</td><td style="text-align:right"><button class="btn icon sm ghost" data-print="${r.id}" title="列印／存成 PDF">${ic('download', 16)}</button></td></tr>`; }).join('') || `<tr><td colspan="6">${emptyBox('file', '沒有符合的報告')}</td></tr>`}</table></div>`;
  const upd = () => { F.from = $('#fFrom').value; F.to = $('#fTo').value; F.type = $('#fType').value; F.pid = $('#fP').value; PAGES.reports(); };
  ['#fFrom', '#fTo', '#fType', '#fP'].forEach(s => $(s).onchange = upd);
  $('#fClr').onclick = () => { ui.rFilter = { from: '', to: '', type: '', pid: '' }; PAGES.reports(); };
  $$('[data-r]').forEach(tr => tr.onclick = () => go('#/report/' + tr.dataset.r));
  $$('[data-print]').forEach(b => b.onclick = e => { e.stopPropagation(); go('#/report/' + b.dataset.print); setTimeout(() => window.print(), 300); });
};
const CHARTS = { level: '學員個人及層級數據分佈圖', scatter: '攻擊角度／揮擊時間散佈圖', trend: '揮棒速度（或球速）趨勢圖' };
PAGES['report-new'] = function () {
  $('#title').textContent = '新增檢測報告';
  const d = ui.rDraft || (ui.rDraft = { type: player(ui.pid)?.role === '投球' ? '投球' : '打擊', pid: ui.pid, date: today(), levels: [player(ui.pid)?.level || '高中'], cps: {}, data: {}, summary: '', reply: '', charts: ['level', 'scatter', 'trend'] });
  const fill = () => { METRICS[d.type].forEach(m => { const rows = S.records.filter(r => r.pid === d.pid && r.kind === d.type && r.date === d.date && has(r[m.k])); if (rows.length) d.data[m.k] = +round(avg(rows.map(r => +r[m.k])), m.d ?? 1); }); };
  const hasDay = S.records.some(r => r.pid === d.pid && r.kind === d.type && r.date === d.date);
  $('#topActions').innerHTML = `<button class="btn" id="rcancel">取消</button><button class="btn pri" id="rsave">${ic('check', 16)}產生報告</button>`;
  $('#view').innerHTML = `<div style="max-width:980px">
    <div class="card"><div class="card-h"><div class="row"><span class="num">1</span><h3>基本資料</h3></div></div><div class="grid3">
      <div><div class="dr-sec" style="margin-top:0">報告類型</div><div class="seg" id="rt"><button data-v="打擊" class="${d.type === '打擊' ? 'on' : ''}">${ic('bat', 15)}打擊</button><button data-v="投球" class="${d.type === '投球' ? 'on' : ''}">${ic('ball', 15)}投球</button></div></div>
      <label class="f">學員<select id="rpid">${S.players.map(p => `<option value="${p.id}" ${p.id === d.pid ? 'selected' : ''}>${esc(p.name)}（${esc(p.level)}）</option>`).join('')}</select></label>
      <label class="f">檢測日期<input type="date" id="rd" value="${d.date}"></label></div>
      <div class="dr-sec">比較層級（可以選好幾個）</div><div class="toggles" id="rl">${LEVELS.map(l => `<button style="width:auto;padding:0 12px" data-l="${l}" class="${d.levels.includes(l) ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div class="card"><div class="card-h"><div class="row"><span class="num">2</span><h3>數據</h3></div><button class="btn sm" id="fillR" ${hasDay ? '' : 'disabled title="這天沒有訓練紀錄"'}>${ic('download', 14)}從訓練紀錄帶入當天平均</button></div>
      <div class="grid3">${METRICS[d.type].map(m => `<label class="f">${m.n}（${m.u}）<input type="number" step="any" data-dk="${m.k}" value="${esc(d.data[m.k] ?? '')}"></label>`).join('')}</div></div>
    <div class="card"><div class="card-h"><div class="row"><span class="num">3</span><div><h3>動作查核點</h3><div class="sub">看很多球的平均樣態。「不好」的查核點會放進報告，也是 AI 排課的依據。再點一次可以取消。</div></div></div></div>
      ${CHECKPOINTS[d.type].map(c => `<div class="cp-row"><div><b>${esc(c.key)}</b><div class="small muted">${esc(c.phase)}</div></div><div class="small muted">${esc(c.look)}</div>
        <div class="seg good-bad" data-cp="${esc(c.key)}"><button class="g ${d.cps[c.key] === 'good' ? 'on' : ''}" data-v="good">${ic('check', 14)}好</button><button class="b ${d.cps[c.key] === 'bad' ? 'on' : ''}" data-v="bad">${ic('x', 14)}不好</button></div></div>`).join('')}</div>
    <div class="card"><div class="card-h"><div class="row"><span class="num">4</span><div><h3>教練總結與回覆</h3><div class="sub">平台是上傳錄音由 AI 整理；測試版先直接打字。</div></div></div></div>
      <label class="f">教練總結<textarea id="rs">${esc(d.summary)}</textarea></label>
      <label class="f" style="margin-top:12px">教練回覆（給選手看的）<textarea id="rr">${esc(d.reply)}</textarea></label></div>
    <div class="card"><div class="card-h"><div class="row"><span class="num">5</span><h3>圖表模組（${d.charts.length}/${Object.keys(CHARTS).length}）</h3></div></div>
      <div class="grid2"><div><div class="dr-sec" style="margin-top:0">可選圖表</div>${Object.entries(CHARTS).map(([k, n]) => `<div class="chip" data-addc="${k}" style="${d.charts.includes(k) ? 'opacity:.5' : ''}">${ic('chart', 15)}${n}<span class="n">${d.charts.includes(k) ? '已選' : ic('plus', 15)}</span></div>`).join('')}</div>
      <div class="sel-list"><div class="dr-sec" style="margin-top:0">已選圖表（可排序）</div>${d.charts.map((k, i) => `<div class="si"><span class="muted">${i + 1}.</span><span class="grow">${CHARTS[k]}</span><button class="btn icon sm ghost" data-cu="${i}">${ic('arrowUp', 14)}</button><button class="btn icon sm ghost" data-cd="${i}">${ic('arrowDown', 14)}</button><button class="btn icon sm ghost" data-cx="${i}">${ic('x', 14)}</button></div>`).join('') || '<div class="small muted">沒有選圖表</div>'}</div></div></div></div>`;
  const keep = () => { d.pid = $('#rpid').value; d.date = $('#rd').value; $$('[data-dk]').forEach(i => d.data[i.dataset.dk] = i.value === '' ? '' : +i.value); d.summary = $('#rs').value; d.reply = $('#rr').value; };
  const re = () => { keep(); PAGES['report-new'](); };
  $$('#rt button').forEach(b => b.onclick = () => { keep(); if (d.type !== b.dataset.v) { d.type = b.dataset.v; d.cps = {}; d.data = {}; } PAGES['report-new'](); });
  $('#rpid').onchange = re; $('#rd').onchange = re;
  $$('#rl button').forEach(b => b.onclick = () => { const l = b.dataset.l; d.levels = d.levels.includes(l) ? d.levels.filter(x => x !== l) : [...d.levels, l]; b.classList.toggle('on'); });
  $('#fillR').onclick = () => { keep(); fill(); PAGES['report-new'](); toast('已帶入當天平均'); };
  $$('.seg[data-cp] button').forEach(b => b.onclick = () => { const k = b.parentNode.dataset.cp; d.cps[k] = d.cps[k] === b.dataset.v ? '' : b.dataset.v; $$('button', b.parentNode).forEach(x => x.classList.toggle('on', d.cps[k] === x.dataset.v)); });
  $$('[data-addc]').forEach(c => c.onclick = () => { if (!d.charts.includes(c.dataset.addc)) { d.charts.push(c.dataset.addc); re(); } });
  $$('[data-cu]').forEach(b => b.onclick = () => { const i = +b.dataset.cu; if (i > 0) { [d.charts[i - 1], d.charts[i]] = [d.charts[i], d.charts[i - 1]]; re(); } });
  $$('[data-cd]').forEach(b => b.onclick = () => { const i = +b.dataset.cd; if (i < d.charts.length - 1) { [d.charts[i + 1], d.charts[i]] = [d.charts[i], d.charts[i + 1]]; re(); } });
  $$('[data-cx]').forEach(b => b.onclick = () => { d.charts.splice(+b.dataset.cx, 1); re(); });
  $('#rcancel').onclick = () => { ui.rDraft = null; go('#/reports'); };
  $('#rsave').onclick = () => { keep(); if (!d.date) { toast('請選檢測日期', 'info'); return; } const r = clone(d); r.id = 'r' + uid(); r.created = today(); S.reports.push(r); save(); ui.rDraft = null; toast('已產生報告'); go('#/report/' + r.id); };
};
PAGES.report = function () {
  const r = S.reports.find(x => x.id === ui.args[0]);
  if (!r) { $('#view').innerHTML = `<div class="card">${emptyBox('file', '找不到報告')}</div>`; return; }
  const p = player(r.pid) || { name: '（已刪除）', level: '' };
  $('#title').textContent = '檢測報告';
  $('#topActions').innerHTML = `<button class="btn ghost danger" id="delR">${ic('trash', 16)}刪除</button><button class="btn" onclick="window.print()">${ic('printer', 16)}列印／存成 PDF</button><button class="btn pri" id="toPlan">${ic('sparkles', 16)}用這份報告排課</button>`;
  const N = S.rules.norms;
  const bad = CHECKPOINTS[r.type].filter(c => r.cps[c.key] === 'bad'), good = CHECKPOINTS[r.type].filter(c => r.cps[c.key] === 'good');
  const ce = r.data.exitVelo && r.data.batSpeed ? r.data.exitVelo / r.data.batSpeed : null;
  const rows = S.records.filter(x => x.pid === r.pid && x.kind === r.type);
  const levelBars = () => {
    const k = r.type === '打擊' ? 'batSpeed' : 'velo', nk = r.type === '打擊' ? 'batSpeed' : 'pitchVelo', v = r.data[k], m = metricInfo(k);
    if (!has(v)) return emptyBox('chart', '沒有填數據');
    const rg = ((S.rules.normsInfo[nk] || {}).ranges || {});
    const items = [{ n: p.name, v, me: true }, ...r.levels.map(l => ({ n: `${l}${rg[l] ? `（一般 ${rg[l].replace(/（.*$/, '')}）` : '（下限）'}`, v: N[nk][l] }))].filter(i => i.v != null);
    const mx = Math.max(...items.map(i => i.v)) * 1.08;
    return items.map(i => `<div class="row" style="margin-bottom:10px;flex-wrap:nowrap"><span style="width:130px" class="small ${i.me ? '' : 'muted'}">${esc(i.n)}</span><div class="bar grow" style="height:14px"><i style="width:${i.v / mx * 100}%;${i.me ? '' : 'background:var(--line2)'}"></i></div><b style="width:90px;text-align:right">${round(i.v)} <span class="small muted">${m.u}</span></b></div>`).join('') + `<div class="small muted">灰色條是各層級的下限（低於就算偏低）。來源：${esc((S.rules.normsInfo[nk] || {}).source || '')}</div>`;
  };
  const plan = decide({ pid: r.pid, kind: r.type, reportId: r.id, weekdays: [2, 4, 6], weeks: 4, season: '休賽季', start: today() });
  const chartHtml = { level: () => `<h3 class="row" style="margin:0 0 14px;font-size:15px">${ic('chart', 17)}學員個人及層級數據分佈</h3>${levelBars()}`,
    scatter: () => r.type === '打擊' ? `<h3 class="row" style="margin:0 0 10px;font-size:15px">${ic('chart', 17)}攻擊角度／揮擊時間散佈圖（檢測當天）</h3>${scatterChart(rows.filter(x => x.date === r.date && has(x.swingTime) && has(x.attackAngle)).map(x => ({ x: +x.swingTime, y: +x.attackAngle })), '揮擊時間 (s)', '攻擊角度 (°)')}` : '',
    trend: () => `<h3 class="row" style="margin:0 0 10px;font-size:15px">${ic('activity', 17)}${r.type === '打擊' ? '揮棒速度' : '球速'}趨勢</h3>${lineChart([{ name: '每天平均', color: 'var(--pri)', pts: byDate(rows, r.type === '打擊' ? 'batSpeed' : 'velo') }])}` };
  const charts = r.charts.map(k => chartHtml[k] && chartHtml[k]()).filter(Boolean);
  $('#view').innerHTML = `<div class="report"><div class="rhead"><div><div class="k">港湖特訓班 · ASSESSMENT REPORT</div><div style="font-size:22px;font-weight:700;margin-top:4px">${esc(p.name)}・${r.type}檢測</div></div><div style="text-align:right;font-size:13px;opacity:.95">檢測日期 ${r.date.replace(/-/g, '/')}<br>${esc(p.level)}${p.bats ? `・${esc(p.bats)}打` : ''}</div></div>
    <div class="card" style="border-radius:0 0 var(--r) var(--r);border-top:0"><h3 style="margin:0 0 12px;font-size:15px">數據</h3><div class="grid3">${METRICS[r.type].map(m => `<div class="stat"><div class="l">${m.n}</div><div class="v">${has(r.data[m.k]) ? round(r.data[m.k], m.d ?? 1) : '—'}<small>${m.u}</small></div></div>`).join('')}
      ${r.type === '打擊' ? `<div class="stat"><div class="l">碰撞效率（初速 ÷ 棒速）</div><div class="v">${ce ? round(ce, 2) : '—'}</div></div>` : ''}</div></div>
    ${charts.map((h, i) => `<div class="card"><div class="small muted" style="margin-bottom:6px">圖表分析（${i + 1}/${charts.length}）</div>${h}</div>`).join('')}
    <div class="card"><h3 style="margin:0 0 12px;font-size:15px">動作查核點</h3>
      ${bad.length ? `<div class="small muted" style="margin-bottom:8px">需要調整（${bad.length}）</div>${bad.map(c => `<div class="cpbox"><b>${esc(c.phase)}・${esc(c.key)}</b><div class="small" style="margin-top:3px">常見問題：${esc(c.bad)}</div><div class="small muted">為什麼重要：${esc(c.why)}</div></div>`).join('')}` : ''}
      ${good.length ? `<div class="small muted" style="margin:12px 0 8px">做得好（${good.length}）</div>${good.map(c => `<div class="cpbox good"><b>${esc(c.phase)}・${esc(c.key)}</b></div>`).join('')}` : ''}
      ${!bad.length && !good.length ? emptyBox('check', '沒有勾選查核點') : ''}</div>
    ${r.summary ? `<div class="card"><h3 style="margin:0 0 10px;font-size:15px">${ic('mic', 17)}教練總結</h3><div style="white-space:pre-wrap">${esc(r.summary)}</div></div>` : ''}
    ${r.reply ? `<div class="card"><h3 style="margin:0 0 10px;font-size:15px">教練回覆</h3><div style="white-space:pre-wrap">${esc(r.reply)}</div></div>` : ''}
    <div class="card noprint"><h3 class="row" style="margin:0 0 10px;font-size:15px">${ic('sparkles', 17)}建議訓練方向</h3>
      <div class="row" style="gap:6px;margin-bottom:8px"><span class="badge pri">主要練：${esc(plan.focus)}</span><span class="badge pri">${esc(plan.phase)}</span></div>
      <ul class="small" style="margin:0;padding-left:18px">${plan.why.map(w => `<li style="margin-bottom:3px">${esc(w)}</li>`).join('')}</ul>
      ${plan.warn.map(w => `<div class="warnbox" style="margin-top:8px">${ic('alert', 16)}<div>${esc(w)}</div></div>`).join('')}
      <button class="btn pri" id="toPlan2" style="margin-top:14px">${ic('sparkles', 16)}照這個方向排課</button></div></div>`;
  $('#delR').onclick = () => confirmBox('刪除這份報告？', () => { S.reports = S.reports.filter(x => x.id !== r.id); save(); go('#/reports'); }, '刪除');
  const toPlan = () => { ui.genForm = { pid: r.pid, kind: r.type, reportId: r.id }; ui.sp = r.pid; ui.openAI = true; go('#/schedule'); };
  $('#toPlan').onclick = toPlan; $('#toPlan2').onclick = toPlan;
};

// ---------- 資料上傳 ----------
const UP = {
  hit: { name: '打擊訓練數據', icon: 'chart', note: '和平台同一個格式', kind: '打擊', cols: ['Name_Client', 'Email', 'Date', 'HittingEnvironment', 'Bat', 'Movement_Hitting', 'BatSpeed'], zh: ['姓名', 'Email', '日期', '打擊情境', '球棒', '訓練動作', '揮棒速度'], sample: ['示範球員A', 'a@example.test', today().replace(/-/g, '/'), '拋打', '木棒', '正常打擊', '63.2'] },
  sensor: { name: '揮棒感測器', icon: 'bat', note: '棒速、手速、攻擊角度、揮擊時間', kind: '打擊', cols: ['Name_Client', 'Email', 'Date', 'HittingEnvironment', 'Bat', 'Movement_Hitting', 'BatSpeed', 'HandSpeed', 'AttackAngle', 'TimeToContact', 'EarlyConnection', 'RotationalAcceleration'], zh: ['姓名', 'Email', '日期', '打擊情境', '球棒', '訓練動作', '揮棒速度', '手腕速度', '攻擊角度', '揮擊時間', 'Early Connection', '旋轉加速度'], sample: ['示範球員A', 'a@example.test', today().replace(/-/g, '/'), '發球機直球', '木棒', '正常打擊', '64.0', '21.5', '10.2', '0.151', '96', '13.2'] },
  radar: { name: '測速槍', icon: 'gauge', note: '投球球速、擊球初速', kind: '', cols: ['Name_Client', 'Email', 'Date', 'Type', 'Movement', 'Ball', 'Velocity', 'Unit'], zh: ['姓名', 'Email', '日期', '類型', '動作', '球重或球棒', '速度', '單位'], sample: ['示範球員C', 'c@example.test', today().replace(/-/g, '/'), '投球', '正常投擲', '5oz', '132', 'km/h'] },
  pose: { name: '骨架 CSV', icon: 'person', note: 'MediaPipe 33 點', kind: '', cols: [], zh: [], sample: [] },
  audio: { name: '錄音', icon: 'mic', note: '之後做', off: true },
  video: { name: '影片', icon: 'video', note: '之後做', off: true }
};
const HDR = { name_client: 'name', 姓名: 'name', email: 'email', date: 'date', 日期: 'date', 訓練日期: 'date', hittingenvironment: 'env', 打擊情境: 'env', 情境: 'env', bat: 'bat', 球棒: 'bat', movement_hitting: 'move', 訓練動作: 'move', 動作: 'move', movement: 'move', batspeed: 'batSpeed', 揮棒速度: 'batSpeed', handspeed: 'handSpeed', 手腕速度: 'handSpeed', attackangle: 'attackAngle', 攻擊角度: 'attackAngle', timetocontact: 'swingTime', 揮擊時間: 'swingTime', type: 'type', 類型: 'type', ball: 'ball', 球重或球棒: 'ball', 球重: 'ball', velocity: 'velo', 速度: 'velo', 球速: 'velo', unit: 'unit', 單位: 'unit', exitvelocity: 'exitVelo', 擊球初速: 'exitVelo', launchangle: 'launchAngle', 仰角: 'launchAngle', spin: 'spin', 轉速: 'spin', earlyconnection: 'earlyConnection', 'early connection': 'earlyConnection', rotationalacceleration: 'rotAccel', 'rotational acceleration': 'rotAccel', 旋轉加速度: 'rotAccel' };
function parseCSV(text) {
  const rows = []; let row = [], cur = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
}
function normDate(s) {
  s = String(s || '').trim(); if (!s) return '';
  if (/^\d{5}$/.test(s)) { const d = new Date(Date.UTC(1899, 11, 30) + (+s) * 864e5); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; }
  const m = s.match(/(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/); return m ? `${m[1]}-${pad(m[2])}-${pad(m[3])}` : '';
}
function downloadText(name, text, type = 'text/csv') {
  const b = new Blob(['﻿' + text], { type: type + ';charset=utf-8' }); const a = document.createElement('a');
  a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
PAGES.upload = function () {
  const t = UP[ui.upType];
  $('#view').innerHTML = `<div style="max-width:1100px"><div class="card"><div class="card-h"><div class="row"><span class="num">1</span><h3>選擇上傳類型</h3></div></div>
    <div class="tiles">${Object.entries(UP).map(([k, v]) => `<div class="tile ${k === ui.upType ? 'on' : ''} ${v.off ? 'off' : ''}" data-ut="${k}"><div class="tic">${ic(v.icon, 22)}</div>${v.name}<small>${v.note}</small></div>`).join('')}</div></div>
    <div class="card"><div class="card-h"><div class="row"><span class="num">2</span><div><h3>上傳檔案：${t.name}</h3><div class="sub">${ui.upType === 'pose' ? '檢查影格速度、時間軸、關節點有沒有跳錯，再算幾個參考角度（只有平面 x、y，所以只當參考）。' : '用 Email＋日期自動對到學員，重複的資料自動跳過。Excel 請先另存成 CSV（UTF-8）。'}</div></div></div>
      ${ui.upType !== 'pose' ? `<button class="btn" id="tplDl">${ic('download', 16)}下載範本</button>` : ''}</div>
      ${ui.upType === 'pose' ? `<div class="grid3" style="margin-bottom:14px"><label class="f">學員<select id="poseP">${S.players.map(p => `<option value="${p.id}" ${p.id === ui.pid ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label><label class="f">拍攝日期<input type="date" id="poseD" value="${today()}"></label><label class="f">拍攝角度<select id="poseV"><option>側面</option><option>正面</option><option>背面</option></select></label></div>` : ''}
      <label class="drop" id="drop">${ic('upload', 30)}<div><b>把檔案拖到這裡</b>，或點一下選擇檔案</div><div class="small" style="margin-top:4px">${ui.upType === 'pose' ? 'landmarks CSV（frame, timestamp_ms, nose_x …）' : `CSV 欄位：${t.cols.join('、')}`}</div><input type="file" id="upFile" accept=".csv,text/csv" hidden></label>
      ${ui.upType === 'radar' ? '<div class="small muted" style="margin-top:10px">類型填「投球」或「擊球」；單位填 km/h 或 mph（投球存成 km/h，擊球初速存成 mph）。</div>' : ''}</div>
    <div id="upOut"></div></div>`;
  $$('[data-ut]').forEach(b => b.onclick = () => { if (UP[b.dataset.ut].off) { toast('錄音和影片上傳之後再做', 'info'); return; } ui.upType = b.dataset.ut; PAGES.upload(); });
  if ($('#tplDl')) $('#tplDl').onclick = () => downloadText(`港湖_${t.name}_範本.csv`, [t.cols.join(','), t.zh.join(','), t.sample.join(',')].join('\n'));
  const handle = f => { if (!f) return; const rd = new FileReader(); rd.onload = () => ui.upType === 'pose' ? showPose(rd.result, f.name) : previewUpload(rd.result, f.name); rd.readAsText(f); };
  $('#upFile').onchange = e => handle(e.target.files[0]);
  const drop = $('#drop');
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); handle(e.dataTransfer.files[0]); };
};
function previewUpload(text, fname) {
  const rows = parseCSV(text); if (rows.length < 2) { toast('檔案沒有資料', 'alert'); return; }
  const head = rows[0].map(h => HDR[h.trim().toLowerCase()] || HDR[h.trim()] || null);
  let body = rows.slice(1);
  if (body[0] && body[0].some(c => HDR[c.trim()]) && !body[0].some(c => /\d{4}[\/\-]/.test(c))) body = body.slice(1);
  const byEmail = Object.fromEntries(S.players.map(p => [String(p.email).toLowerCase(), p]));
  const seen = new Set();
  const parsed = body.map(r => {
    const o = {}; head.forEach((k, i) => { if (k) o[k] = (r[i] || '').trim(); });
    const p = byEmail[(o.email || '').toLowerCase()];
    const date = normDate(o.date);
    let rec = null, status = '';
    if (!p) status = '找不到 Email 對應的學員';
    else if (!date) status = '日期看不懂';
    else if (ui.upType === 'radar') {
      const isPitch = /投/.test(o.type || '') || (!o.type && p.role === '投球');
      let v = num(o.velo); const unit = (o.unit || (isPitch ? 'km/h' : 'mph')).toLowerCase();
      if (v == null) status = '沒有速度';
      else if (isPitch) { if (unit.includes('mph')) v = v * 1.609; rec = { kind: '投球', move: o.move || '正常投擲', ball: o.ball || '', velo: +v.toFixed(1) }; }
      else { if (unit.includes('km')) v = v / 1.609; rec = { kind: '打擊', move: o.move || '正常打擊', bat: o.ball || '', exitVelo: +v.toFixed(1) }; }
    } else {
      const bs = num(o.batSpeed);
      if (bs == null && num(o.exitVelo) == null) status = '沒有揮棒速度';
      else rec = { kind: '打擊', env: o.env || '', bat: o.bat || '', move: o.move || '', batSpeed: bs, handSpeed: num(o.handSpeed), attackAngle: num(o.attackAngle), swingTime: num(o.swingTime), exitVelo: num(o.exitVelo), launchAngle: num(o.launchAngle), earlyConnection: num(o.earlyConnection), rotAccel: num(o.rotAccel) };
    }
    if (rec) {
      Object.keys(rec).forEach(k => { if (rec[k] == null) delete rec[k]; });
      Object.assign(rec, { pid: p.id, date, src: fname });
      const dup = S.records.some(x => x.pid === rec.pid && x.date === rec.date && x.kind === rec.kind && (x.move || '') === (rec.move || '') && ['batSpeed', 'exitVelo', 'velo'].every(k => (x[k] ?? null) === (rec[k] ?? null)) && (x.swingTime ?? null) === (rec.swingTime ?? null));
      const key = JSON.stringify(rec);
      status = dup ? '重複，跳過' : seen.has(key) ? '檔案裡重複，跳過' : '新增';
      seen.add(key);
    }
    return { o, p, date, rec, status };
  });
  const ok = parsed.filter(x => x.status === '新增').length;
  $('#upOut').innerHTML = `<div class="card"><div class="card-h"><div class="row"><span class="num">3</span><div><h3>確認匯入：${esc(fname)}</h3><div class="sub"><span style="color:var(--good)">新增 ${ok} 筆</span>・跳過 ${parsed.length - ok} 筆</div></div></div><button class="btn pri" id="doImp" ${ok ? '' : 'disabled'}>${ic('check', 16)}確認匯入</button></div>
    <div style="overflow:auto;max-height:420px;border:1px solid var(--line);border-radius:10px"><table class="t"><tr><th>狀態</th><th>學員</th><th>日期</th><th>動作</th><th>數值</th></tr>${parsed.map(x => `<tr><td><span class="badge ${x.status === '新增' ? 'good' : 'warn'}">${esc(x.status)}</span></td><td>${esc(x.p ? x.p.name : x.o.email)}</td><td>${esc(x.date || x.o.date)}</td><td>${esc(x.rec ? x.rec.move : x.o.move || '')}</td><td class="small">${x.rec ? Object.entries(x.rec).filter(([k]) => metricInfo(k)).map(([k, v]) => `${metricInfo(k).n} ${v}`).join('、') : ''}</td></tr>`).join('')}</table></div></div>`;
  $('#doImp').onclick = () => { let n = 0; parsed.forEach(x => { if (x.status === '新增') { S.records.push({ id: uid(), ...x.rec }); n++; } }); save(); toast(`已匯入 ${n} 筆`); renderBell(); $('#upOut').innerHTML = `<div class="card"><div class="row">${ic('check', 20)}<b>已匯入 ${n} 筆。</b><a href="#/records">到訓練紀錄看 ›</a></div></div>`; };
}
function analyzePose(text) {
  const rows = parseCSV(text); const h = rows[0].map(x => x.trim()); const ix = n => h.indexOf(n);
  if (ix('timestamp_ms') < 0 || ix('left_knee_x') < 0) return { error: '欄位不對：需要 timestamp_ms 和 MediaPipe 的 33 個關節點（例如 left_knee_x）。' };
  const data = rows.slice(1).map(r => r.map(Number));
  const P2 = (r, n) => [r[ix(n + '_x')], r[ix(n + '_y')]];
  const ang = (a, b, c) => { const v1 = [a[0] - b[0], a[1] - b[1]], v2 = [c[0] - b[0], c[1] - b[1]]; const d = Math.hypot(...v1) * Math.hypot(...v2); return d ? Math.acos(Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / d))) * 180 / Math.PI : NaN; };
  const segs = [[data[0]]]; let jumps = 0;
  for (let i = 1; i < data.length; i++) { const dt = data[i][ix('timestamp_ms')] - data[i - 1][ix('timestamp_ms')]; if (dt < 0 || dt > 300) { segs.push([data[i]]); jumps++; } else segs[segs.length - 1].push(data[i]); }
  const segInfo = segs.map(s => { const dur = (s[s.length - 1][ix('timestamp_ms')] - s[0][ix('timestamp_ms')]) / 1000; return { n: s.length, dur, fps: dur ? (s.length - 1) / dur : 0 }; });
  const main = segs.slice().sort((a, b) => b.length - a.length)[0];
  const lk = main.map(r => ang(P2(r, 'left_hip'), P2(r, 'left_knee'), P2(r, 'left_ankle'))), rk = main.map(r => ang(P2(r, 'right_hip'), P2(r, 'right_knee'), P2(r, 'right_ankle')));
  const tilt = main.map(r => { const ls = P2(r, 'left_shoulder'), rs = P2(r, 'right_shoulder'), lh = P2(r, 'left_hip'), rh = P2(r, 'right_hip'); const sm = [(ls[0] + rs[0]) / 2, (ls[1] + rs[1]) / 2], hm = [(lh[0] + rh[0]) / 2, (lh[1] + rh[1]) / 2]; return Math.atan2(sm[0] - hm[0], hm[1] - sm[1]) * 180 / Math.PI; });
  const ratio = main.map(r => { const hw = Math.hypot(P2(r, 'left_hip')[0] - P2(r, 'right_hip')[0], P2(r, 'left_hip')[1] - P2(r, 'right_hip')[1]); const sw = Math.hypot(P2(r, 'left_shoulder')[0] - P2(r, 'right_shoulder')[0], P2(r, 'left_shoulder')[1] - P2(r, 'right_shoulder')[1]); return hw ? sw / hw : NaN; }).filter(isFinite);
  const neg = data.some(r => h.some((c, i) => /_(x|y)$/.test(c) && r[i] < -50));
  const mainInfo = segInfo[segs.indexOf(main)];
  const issues = [];
  if (mainInfo.fps < 100) issues.push(`影格速度只有每秒約 ${Math.round(mainInfo.fps)} 格。前腳落地到出手大約 0.15 秒，建議用手機慢動作每秒 240 格。`);
  if (jumps) issues.push(`時間軸有 ${jumps} 次跳動（倒退或中斷超過 0.3 秒），檔案裡接了好幾段，只分析最長的一段。`);
  const kmin = Math.min(...lk.filter(isFinite), ...rk.filter(isFinite));
  if (kmin < 40) issues.push(`膝蓋角度出現 ${Math.round(kmin)}°，真人做不到，可能左右腳搞混或被遮住。`);
  if (ratio.length && Math.max(...ratio) > 3) issues.push(`肩寬是髖寬的 ${round(Math.max(...ratio))} 倍，兩個髖點疊在一起了（側面拍很常見）。`);
  if (neg) issues.push('有座標是負數（超出畫面），可能是直式影片換算有問題。');
  return { frames: data.length, segInfo, mainInfo, kmin, lkMin: Math.min(...lk.filter(isFinite)), rkMin: Math.min(...rk.filter(isFinite)), tiltMin: Math.min(...tilt), tiltMax: Math.max(...tilt), issues };
}
function showPose(text, fname) {
  const a = analyzePose(text);
  if (a.error) { $('#upOut').innerHTML = `<div class="warnbox">${ic('alert', 16)}<div>${esc(a.error)}</div></div>`; return; }
  $('#upOut').innerHTML = `<div class="card"><div class="card-h"><div class="row"><span class="num">3</span><h3>骨架檔檢查：${esc(fname)}</h3></div><button class="btn pri" id="savePose">${ic('check', 16)}存進這位學員的紀錄</button></div>
    <div class="grid4"><div class="stat"><div class="l">總影格數</div><div class="v">${a.frames}</div></div><div class="stat"><div class="l">分成幾段</div><div class="v">${a.segInfo.length}</div></div><div class="stat"><div class="l">主要片段速度</div><div class="v">${Math.round(a.mainInfo.fps)}<small>格/秒</small></div></div><div class="stat"><div class="l">主要片段長度</div><div class="v">${round(a.mainInfo.dur, 2)}<small>秒</small></div></div></div>
    <div class="dr-sec" style="margin-top:16px">參考角度（平面）</div><div class="grid3"><div class="stat"><div class="l">左膝最小角度</div><div class="v">${Math.round(a.lkMin)}°</div></div><div class="stat"><div class="l">右膝最小角度</div><div class="v">${Math.round(a.rkMin)}°</div></div><div class="stat"><div class="l">軀幹側傾範圍</div><div class="v">${Math.round(a.tiltMin)}～${Math.round(a.tiltMax)}°</div></div></div>
    <div class="dr-sec" style="margin-top:16px">資料品質</div>${a.issues.length ? a.issues.map(i => `<div class="warnbox" style="margin-bottom:8px">${ic('alert', 16)}<div>${esc(i)}</div></div>`).join('') : `<div class="note">${ic('check', 16)}<div>沒有發現明顯問題。</div></div>`}</div>`;
  $('#savePose').onclick = () => {
    S.pose.push({ id: uid(), pid: $('#poseP').value, date: $('#poseD').value, view: $('#poseV').value, file: fname, summary: `${Math.round(a.mainInfo.fps)} 格/秒、左膝最小 ${Math.round(a.lkMin)}°、右膝最小 ${Math.round(a.rkMin)}°、軀幹側傾 ${Math.round(a.tiltMin)}～${Math.round(a.tiltMax)}°${a.issues.length ? `（品質問題 ${a.issues.length} 項）` : ''}` });
    save(); toast('已存進訓練紀錄');
  };
}

// ---------- 層級比較 ----------
PAGES.compare = function () {
  const c = ui.cmp || (ui.cmp = { kind: '打擊', aT: '個人', a: ui.pid, bT: '層級', b: '高中', run: false });
  const val = (t, w, k) => {
    if (t === '層級') { const N = S.rules.norms; return k === 'batSpeed' ? N.batSpeed[w] : k === 'velo' ? N.pitchVelo[w] : null; }
    return latestValue(w, c.kind, k, 90);
  };
  const label = (t, w) => t === '層級' ? `${w}（參考值）` : (player(w)?.name || '');
  const side = (s) => `<div><div class="dr-sec" style="margin-top:0">比較對象 ${s.toUpperCase()}</div><div class="grid2"><label class="f">類型<select id="${s}T"><option ${c[s + 'T'] === '個人' ? 'selected' : ''}>個人</option><option ${c[s + 'T'] === '層級' ? 'selected' : ''}>層級</option></select></label>
    <label class="f">選擇<select id="${s}V">${c[s + 'T'] === '層級' ? LEVELS.map(l => `<option ${l === c[s] ? 'selected' : ''}>${l}</option>`).join('') : S.players.map(p => `<option value="${p.id}" ${p.id === c[s] ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label></div></div>`;
  const result = () => {
    const ms = METRICS[c.kind].map(m => { const a = val(c.aT, c.a, m.k), b = val(c.bT, c.b, m.k); return { m, a, b }; });
    return `<div class="card tight"><table class="t"><tr><th>數據項</th><th>${esc(label(c.aT, c.a))}</th><th>${esc(label(c.bT, c.b))}</th><th>差距（A − B）</th></tr>
    ${ms.map(({ m, a, b }) => { const d = a != null && b != null ? a - b : null; const better = d == null || d === 0 ? '' : (m.low ? d < 0 : d > 0) ? 'var(--good)' : 'var(--bad)'; return `<tr><td>${m.n}<span class="small muted">（${m.u}）</span></td><td><b>${a == null ? '—' : round(a, m.d ?? 1)}</b></td><td>${b == null ? '—' : round(b, m.d ?? 1)}</td><td style="color:${better};font-weight:700">${d == null ? '—' : (d > 0 ? '+' : '') + round(d, m.d ?? 1)}</td></tr>`; }).join('')}</table></div>
    <div class="small muted">學員用最近 90 天內最後一次訓練的平均。綠色代表 A 比較好、紅色代表 A 比較差。層級參考值是示範數值。</div>`;
  };
  $('#view').innerHTML = `<div style="max-width:1000px"><div class="card"><div class="row" style="margin-bottom:16px"><span class="small muted">比較項目</span><div class="seg" id="ck"><button data-v="打擊" class="${c.kind === '打擊' ? 'on' : ''}">${ic('bat', 15)}打擊</button><button data-v="投球" class="${c.kind === '投球' ? 'on' : ''}">${ic('ball', 15)}投球</button></div></div>
    <div class="grid2">${side('a')}${side('b')}</div><button class="btn pri" id="runC" style="margin-top:16px">${ic('search', 16)}比較</button></div>
    ${c.run ? result() : `<div class="card">${emptyBox('search', '選擇兩個比較對象後按「比較」', '支援學員和學員、學員和層級參考值之間比較')}</div>`}</div>`;
  $$('#ck button').forEach(b => b.onclick = () => { c.kind = b.dataset.v; PAGES.compare(); });
  ['a', 'b'].forEach(s => { $(`#${s}T`).onchange = e => { c[s + 'T'] = e.target.value; c[s] = e.target.value === '層級' ? '高中' : (S.players[0]?.id || ''); c.run = false; PAGES.compare(); }; $(`#${s}V`).onchange = e => { c[s] = e.target.value; }; });
  $('#runC').onclick = () => { c.run = true; PAGES.compare(); };
};

// ---------- AI 課表設定（規則） ----------
PAGES.rules = function () {
  const R = S.rules;
  $('#topActions').innerHTML = `<button class="btn" id="resetR">${ic('history', 16)}還原預設規則</button>`;
  const prio = (k, list) => list.map((x, i) => `<div class="si row" style="flex-wrap:nowrap;padding:7px 10px;border:1px solid var(--line);border-radius:9px;margin-bottom:6px"><span class="num" style="width:22px;height:22px;font-size:12px">${i + 1}</span><span class="grow">${esc(x)}</span><button class="btn icon sm ghost" data-pu="${k}:${i}">${ic('arrowUp', 14)}</button><button class="btn icon sm ghost" data-pd="${k}:${i}">${ic('arrowDown', 14)}</button></div>`).join('');
  const phaseTable = (k, phases, codes) => `<div style="overflow:auto"><table class="t" style="min-width:820px"><tr><th style="width:120px">時期</th><th>特訓日：一開始的順序</th><th>特訓日：之後一直循環</th><th>回家功課（循環）</th><th style="width:34%">說明</th></tr>
    ${Object.entries(phases).map(([name, ph]) => `<tr><td><b>${esc(name)}</b><br>${srcBadge(ph.source)}</td>${['seq', 'loop', 'home'].map(f => `<td><input type="text" style="width:100%" data-ph="${k}|${esc(name)}|${f}" value="${esc(ph[f] || '')}" placeholder="${f === 'seq' ? '（沒有）' : ''}"></td>`).join('')}<td class="small muted">${esc(ph.note)}</td></tr>`).join('')}</table></div>
    <div class="small muted" style="margin-top:8px">日型代碼：${codes}。用「、」分開。例如動作模式期：一開始「非打擊、機制、機制、機制」，之後「機制、棒速A」一直交替。</div>`;
  const num = (path, label, step = 1) => `<label class="f">${label}<input type="number" step="${step}" data-rn="${path}" value="${path.split('.').reduce((o, k) => o[k], R)}"></label>`;
  const chk = (path, label, src) => `<label class="row" style="gap:8px;margin-bottom:10px"><input type="checkbox" data-rb="${path}" ${path.split('.').reduce((o, k) => o[k], R) ? 'checked' : ''}> ${label} ${src ? srcBadge(src) : ''}</label>`;
  const tabs = { week: '一週的樣子', hit: '打擊規則', pitch: '投球規則', home: '回家功課', screen: '動作篩選門檻', norm: '層級參考值', backup: '資料備份' };
  if (!tabs[ui.rulesTab]) ui.rulesTab = 'week';
  const W = R.week, wdays = [0, 1, 2, 3, 4, 5, 6].map(d => W.trainDays.includes(d) ? 'train' : d === W.teamDay ? 'team' : W.homeDays.includes(d) ? 'home' : 'rest');
  let body = '';
  if (ui.rulesTab === 'week') body = `
    <div class="grid2" style="align-items:start"><div class="card"><div class="card-h"><div><h3>港湖特訓班的一週 ${srcBadge('haguh')}</h3><div class="sub">新學員預設用這個；每位學員可以在「學員管理」改成自己的時間。點一下切換：特訓 → 球隊 → 回家 → 休息</div></div></div>
      <div class="daytype" id="wD">${WD1.map((w, i) => `<button data-d="${i}" class="${wdays[i]}">${w}<small>${DT[wdays[i]]}</small></button>`).join('')}</div>
      <div class="small" style="margin-top:14px;line-height:1.8"><b>特訓日</b>：在場館、教練帶，排平台的訓練日課表（機制、棒速、品質、A日、B日、速度日）。<br><b>球隊練習</b>：週六常規練習，只在月曆上標記；投手當天算一次投擲日。<br><b>回家功課</b>：把這段時間練的模組改成在家做得到的版本，量比特訓少。<br><b>休息</b>：完全休息。</div></div>
      <div class="card"><div class="card-h"><h3>Driveline 的排課原則 ${srcBadge('driveline')}</h3></div>
        <ul class="small" style="margin:0;padding-left:18px;line-height:1.9">
          <li>一週至少一天完全休息：「休息日就是休息，不要投」。</li>
          <li>強度要高低交替：投擲週以中強度的 Hybrid B 為主，中間放恢復日，一週一次高強度（速度日）。</li>
          <li>青少年一週投擲不超過 3–4 次，避免連續兩天投擲。</li>
          <li>手臂疲勞就休一天；急性疼痛要就醫。</li>
          <li>打擊：棒速不夠的打者先練棒速；棒速夠但接觸不好，排 Bat to Ball（＝平台的品質日）。</li>
          <li>打擊季外：棒速 A／B 日交替，加上接觸、揮棒決策、實戰日；第 1 週測、第 6 週再測。</li></ul>
        <div class="small muted" style="margin-top:10px">來源：桌面「Driveline Baseball／09_訓練課表」的六週打擊課表、十六週投擲課表、青少年計畫。</div>
        <div style="margin-top:12px">${chk('restDay', '一週一定要有一天休息（沒有的話提醒）', 'driveline')}</div></div></div>`;
  if (ui.rulesTab === 'hit') body = `
    <div class="grid2" style="align-items:start"><div class="card"><div class="card-h"><h3>查核點練習順序 ${srcBadge('haguh')}</h3></div><div class="small muted" style="margin-bottom:10px">AI 挑第一個「不好」的當主要練習。預設先下肢蓄力、再發力、最後上肢（前面決定後面）。</div>${prio('h', R.hitting.priority)}</div>
      <div class="card"><div class="card-h"><h3>怎麼選時期 ${srcBadge('handout')} ${srcBadge('driveline')}</h3></div><ol class="small" style="margin:0;padding-left:18px;line-height:1.9"><li>季前 → <b>實戰期</b></li><li>有不好的查核點 → <b>動作模式期</b></li><li>揮棒速度低於層級下限（或棒速、碰撞效率兩個都低）→ <b>棒速期</b></li><li>棒速夠、碰撞效率偏低 → <b>品質期</b></li><li>都夠 → 品質期維持，或依教練目標</li></ol>
        <div class="dr-sec">其他規則</div>
        ${chk('hitting.bothDaysNote', '棒速期每週只有 1 天特訓時提醒（講義建議每週至少 2 次）', 'handout')}
        <div class="grid3">${num('hitting.inSeasonMaxDays', '賽季中每週最多幾天')}${num('hitting.stalledSessions', '棒速連續幾次沒進步就提醒')}${num('hitting.fakeSpeedSwingTime', '揮擊時間多幾秒算假棒速', 0.005)}</div></div></div>
    <div class="card"><div class="card-h"><div><h3>每個時期怎麼排</h3><div class="sub">特訓日照「一開始的順序」排，排完後照「之後一直循環」；回家功課照自己的循環。</div></div></div>${phaseTable('h', R.hitting.phases, '非打擊、非打擊複習、機制、棒速A、棒速B、品質A、品質B、實戰')}</div>`;
  if (ui.rulesTab === 'pitch') body = `
    <div class="grid2" style="align-items:start"><div class="card"><div class="card-h"><h3>查核點練習順序 ${srcBadge('haguh')}</h3></div><div class="small muted" style="margin-bottom:10px">預設從地面往上看：下肢 → 軀幹 → 手臂（C級投手課綱的章節順序）。</div>${prio('p', R.pitching.priority)}</div>
      <div class="card"><div class="card-h"><h3>投擲量和速度日 ${srcBadge('driveline')} ${srcBadge('haguh')}</h3></div>
        ${chk('pitching.noHighNextToTeam', '特訓日和球隊練習是連續兩天時，不排速度日（改 B日）', 'driveline')}
        <div class="grid2">${num('pitching.maxThrowDays', '一週最多幾天投擲（Driveline：3–4）')}${num('pitching.speedMinAge', '幾歲以上排速度日')}${num('pitching.speedExceptionAge', '身體素質好的，最小幾歲')}${num('pitching.speedFullAge', '幾歲以上用完整版速度日')}${num('pitching.speedMinGap', '兩次速度日至少隔幾天')}</div>
        <div class="small muted" style="margin-top:6px">「身體素質好」要在學員資料裡由教練勾選；沒勾的學員未滿年齡就不排速度日。</div></div></div>
    <div class="card"><div class="card-h"><div><h3>每個時期怎麼排</h3><div class="sub">A日＝高強度、B日＝中強度（就是 Driveline 的 Hybrid A／B），速度日一週一次。</div></div></div>${phaseTable('p', R.pitching.phases, '非投擲、恢復、A、B、手臂照護、速度、速度縮（縮減版）')}</div>`;
  if (ui.rulesTab === 'home') body = `<div class="card"><div class="card-h"><div><h3>回家功課的器材替代 ${srcBadge('haguh')}</h3><div class="sub">AI 排回家功課時，會拿這段時間練的模組（例如「髖內旋 非打擊複習」），去掉要用球、球棒、場館器材的動作，再把器材換成下面的東西。請教練確認安全。</div></div></div>
      <table class="t"><tr><th>場館器材</th><th>在家用什麼代替</th></tr>${HOME_SUB.map(h => `<tr><td>${esc(h.k)}</td><td>${h.sub ? esc(h.sub) : '<span class="badge warn">在家不做</span>'}</td></tr>`).join('')}</table>
      <div class="small muted" style="margin-top:10px">另外：投球、打擊動作在家都不做（Driveline：投擲要有人看、休息日不要投），打擊的回家功課最後會加一項「空揮」。產生的回家版課表會存成個人範本，可以在「個人範本」裡再改。</div></div>`;
  if (ui.rulesTab === 'screen') body = typeof screenRulesHTML === 'function' ? screenRulesHTML() : '';
  if (ui.rulesTab === 'norm') body = `<div class="card"><div class="card-h"><div><h3>層級參考值</h3><div class="sub">低於「下限」就判斷偏低。來源都寫在下面，等貝斯佩拉 A2 的回答再換。</div></div></div>
      ${[['batSpeed', '揮棒速度（mph）'], ['smash', '碰撞效率（初速 ÷ 棒速）'], ['pitchVelo', '球速（km/h）']].map(([k, n]) => `<div style="margin-bottom:20px"><b>${n}</b><div style="overflow:auto;margin-top:6px"><table class="t"><tr><th style="width:110px"></th>${LEVELS.map(l => `<th>${l}</th>`).join('')}</tr>
        <tr><td class="small">下限（可改）</td>${LEVELS.map(l => `<td><input type="number" step="any" style="width:84px" data-nm="${k}|${l}" value="${R.norms[k][l]}"></td>`).join('')}</tr>
        ${Object.values(R.normsInfo[k].ranges || {}).some(Boolean) ? `<tr><td class="small">一般範圍</td>${LEVELS.map(l => `<td class="small muted">${esc((R.normsInfo[k].ranges || {})[l] || '')}</td>`).join('')}</tr>` : ''}</table></div><div class="small muted" style="margin-top:6px">來源：${esc(R.normsInfo[k].source)}</div></div>`).join('')}</div>`;
  if (ui.rulesTab === 'backup') body = `<div class="card"><div class="card-h"><div><h3>資料備份</h3><div class="sub">所有資料只存在這台電腦的瀏覽器。換電腦或清瀏覽器之前，先匯出備份。</div></div></div>
      <div class="row"><button class="btn" id="expAll">${ic('download', 16)}匯出全部資料（JSON）</button><label class="btn">${ic('upload', 16)}匯入備份<input type="file" id="impAll" accept=".json" hidden></label><button class="btn ghost danger" id="wipe">${ic('trash', 16)}清除全部，回到示範資料</button></div></div>`;
  $('#view').innerHTML = `<div class="note" style="margin-bottom:16px">${ic('info', 16)}<div>這一頁就是「排課的規則」。AI 生成課表完全照這裡跑，所以每一張建議課表都說得出理由。標籤：${srcBadge('platform')} 平台課表結構　${srcBadge('handout')} C級打擊顧問課講義　${srcBadge('driveline')} Driveline 課表手冊　${srcBadge('haguh')} 港湖暫定（請教練確認）</div></div>
    <div class="tabs">${Object.entries(tabs).map(([k, n]) => `<button data-rt="${k}" class="${ui.rulesTab === k ? 'on' : ''}">${n}</button>`).join('')}</div>${body}`;
  $$('[data-rt]').forEach(b => b.onclick = () => { ui.rulesTab = b.dataset.rt; PAGES.rules(); });
  if (ui.rulesTab === 'screen' && typeof bindScreenRules === 'function') bindScreenRules();
  const set = (path, v) => { const ks = path.split('.'); const last = ks.pop(); ks.reduce((o, k) => o[k], R)[last] = v; save(); toast('已儲存'); };
  $$('[data-rb]').forEach(c => c.onchange = () => set(c.dataset.rb, c.checked));
  $$('[data-rn]').forEach(c => c.onchange = () => { const v = num0(c.value); if (v != null) set(c.dataset.rn, v); });
  $$('[data-nm]').forEach(c => c.onchange = () => { const [k, l] = c.dataset.nm.split('|'); const v = num0(c.value); if (v != null) { R.norms[k][l] = v; save(); toast('已儲存'); } });
  $$('[data-ph]').forEach(c => c.onchange = () => { const [k, name, f] = c.dataset.ph.split('|'); (k === 'h' ? R.hitting : R.pitching).phases[name][f] = c.value.trim(); save(); toast('已儲存'); });
  $$('#wD button').forEach(b => b.onclick = () => {
    const i = +b.dataset.d; let nx = DT_NEXT[wdays[i]];
    if (nx === 'team' && wdays.some((t, j) => j !== i && t === 'team')) nx = DT_NEXT.team; // 球隊練習只有一天，已經有了就跳過
    wdays[i] = nx;
    W.trainDays = wdays.map((t, j) => t === 'train' ? j : -1).filter(j => j >= 0); W.homeDays = wdays.map((t, j) => t === 'home' ? j : -1).filter(j => j >= 0); const tm = wdays.indexOf('team'); W.teamDay = tm >= 0 ? tm : null;
    save(); PAGES.rules();
  });
  const mv = (key, d) => { const [k, i] = key.split(':'); const list = (k === 'h' ? R.hitting : R.pitching).priority; const a = +i, b = a + d; if (b < 0 || b >= list.length) return; [list[a], list[b]] = [list[b], list[a]]; save(); PAGES.rules(); };
  $$('[data-pu]').forEach(b => b.onclick = () => mv(b.dataset.pu, -1)); $$('[data-pd]').forEach(b => b.onclick = () => mv(b.dataset.pd, 1));
  $('#resetR').onclick = () => confirmBox('把規則還原成預設值？（學員、課表、紀錄不會動）', () => { S.rules = clone(window.DEFAULT_RULES); save(); PAGES.rules(); toast('已還原'); }, '還原');
  if ($('#expAll')) {
    $('#expAll').onclick = () => downloadText(`港湖訓練平台_備份_${today()}.json`, JSON.stringify(S, null, 1), 'application/json');
    $('#impAll').onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { try { const d = JSON.parse(rd.result.replace(/^﻿/, '')); if (d.v !== 1 || !Array.isArray(d.players)) throw new Error('格式不對'); confirmBox('用備份檔取代目前全部資料？', () => { S = d; S.rules = mergeRules(S.rules); ensureBuiltins(S); save(); toast('已匯入'); PAGES.rules(); }, '取代'); } catch (er) { toast('匯入失敗：' + er.message, 'alert'); } }; rd.readAsText(f); };
    $('#wipe').onclick = () => confirmBox('清除全部資料（學員、課表、紀錄、報告、個人範本、規則），回到示範資料？', () => { S = seed(); ensureBuiltins(S); save(); toast('已重設'); PAGES.rules(); renderBell(); }, '清除');
  }
};
const num0 = v => num(v);

// ---------- 使用說明 ----------
PAGES.guide = function () {
  const step = (n, t, d, h) => `<div class="row" style="align-items:flex-start;flex-wrap:nowrap;gap:14px;padding:12px 0;border-bottom:1px solid var(--line)"><span class="num">${n}</span><div class="grow"><b>${t}</b><div class="small muted">${d}</div></div>${h ? `<a class="btn sm" href="${h}">前往 ›</a>` : ''}</div>`;
  $('#view').innerHTML = `<div style="max-width:880px"><div class="card"><div class="card-h"><h3>${ic('help', 18)}這是什麼</h3></div>
    <p style="margin:0 0 8px">港湖自己的教練後台「測試版」，照貝斯佩拉 AICoach 2.0 的教練端做：課表管理、範本、動作庫、訓練紀錄與目標、檢測報告、資料上傳、層級比較，加上「AI 生成課表」和它用的規則。</p>
    <div class="warnbox">${ic('alert', 16)}<div>資料只存在這台電腦的瀏覽器裡，沒有上線。公用範本和示範影片是從平台整理下來的，<b>只能自己測試用，正式上線前要換成港湖自己的動作和影片</b>。</div></div></div>
    <div class="card"><div class="card-h"><h3>${ic('check', 18)}建議的試用順序</h3></div>
      ${step(1, '打開示範報告', '「檢測報告」→ 示範球員A：髖內旋、後腳外扭被勾「不好」。', '#/reports')}
      ${step(2, '用報告排課', '按「用這份報告排課」，右邊會打開 AI 生成課表。學員的一週（特訓、球隊練習、回家功課）會自動帶入；按「產生建議課表」，月曆上會先用虛線顯示。回家功課會自動換成家裡做得到的版本。', '#/report/r1')}
      ${step(3, '套用到月曆', '看過理由、換掉不要的課，按「套用到課表」。')}
      ${step(4, '點日期加課表', '在「課表管理」選一位學員，點任何一天，右邊會出現範本，點一下就加入。', '#/schedule')}
      ${step(5, '一次排很多天', '按「編輯課表」：左邊點一張課表，再連續點好幾個日期；也可以用拖的。最後按「完成」。')}
      ${step(6, '改某一天的內容', '點月曆上的課表，右邊按「改這天的內容」，只改這位學員這一天。')}
      ${step(7, '改規則', '「AI 課表設定」改查核點順序或一週的排法，再重新產生課表看看結果。', '#/rules')}</div>
    <div class="card"><div class="card-h"><h3>${ic('sliders', 18)}排課規則從哪裡來</h3></div>
      <div class="small" style="line-height:1.9">${srcBadge('platform')} 9 種課表類型、每種課表的動作和組數次數強度、A／B 兩版的差別、月曆排課的方式。<br>
      ${srcBadge('handout')} 四日週期（動作模式日、棒速日、品質日、實戰日）、怎麼選時期、一次練深一個、棒速日每週 2–4 次、連續沒進步就停。<br>
      ${srcBadge('haguh')} 平台的 AI 排課是把訓練邏輯寫成文件給 AI，那份文件看不到。投球一週怎麼排、速度日的年齡門檻、層級參考值，是港湖先暫定的。</div></div></div>`;
};

// ---------- 啟動 ----------
(function init() {
  try { const t = localStorage.getItem('haguh_theme'); if (t) document.documentElement.dataset.theme = t; if (localStorage.getItem('haguh_side') === '1') $('#app').classList.add('collapsed'); } catch (e) { /* 沒有就用預設 */ }
  const isDark = () => (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  const setThemeIcon = () => { $('#themeBtn').innerHTML = ic(isDark() ? 'sun' : 'moon', 19); };
  setThemeIcon();
  $('#themeBtn').onclick = () => { const n = isDark() ? 'light' : 'dark'; document.documentElement.dataset.theme = n; try { localStorage.setItem('haguh_theme', n); } catch (er) { /* 忽略 */ } setThemeIcon(); };
  $('#collapseBtn').innerHTML = ic('chevL', 14);
  $('#collapseBtn').onclick = () => { const c = $('#app').classList.toggle('collapsed'); try { localStorage.setItem('haguh_side', c ? '1' : '0'); } catch (er) { /* 忽略 */ } };
  $('#bellBtn').onclick = e => {
    e.stopPropagation();
    if ($('.pop')) { $$('.pop').forEach(p => p.remove()); return; }
    const list = alerts(); const r = $('#bellBtn').getBoundingClientRect();
    const pop = document.createElement('div'); pop.className = 'pop'; pop.style.top = (r.bottom + 8) + 'px'; pop.style.right = (window.innerWidth - r.right) + 'px';
    pop.innerHTML = `<div style="padding:6px 10px 8px;font-weight:650">提醒</div>` + (list.length ? list.map((a, i) => `<div class="pi" data-i="${i}"><span style="color:${a.tone ? `var(--${a.tone})` : 'var(--pri-text)'}">${ic(a.i, 17)}</span><span>${esc(a.t)}</span></div>`).join('') : `<div class="small muted" style="padding:10px">沒有提醒</div>`);
    pop.onclick = ev => ev.stopPropagation();
    document.body.appendChild(pop);
    $$('.pi', pop).forEach(x => x.onclick = () => { pop.remove(); list[+x.dataset.i].go(); });
  };
  route();
})();
