/* 港湖自主訓練：家長入口（點孩子的名字）和每個人的課表。
   內容加密放在 d/，鑰匙在網址 # 後面；打勾只存在這支手機裡，不會傳到任何地方 */
(() => {
'use strict';
const $ = (id) => document.getElementById(id), app = $('app');
const h = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; for (const k of kids.flat(3)) if (k !== null && k !== undefined && k !== false && k !== '') e.append(k); return e; };
const btn = (cls, on, ...kids) => { const b = h('button', cls, ...kids); b.type = 'button'; b.addEventListener('click', on); return b; };
const IC = { play: 'M7 4.5v15l13-7.5z', pause: 'M7 5v14M17 5v14', ok: 'M4.5 12.5l5 5 10-11', re: 'M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5', x: 'M6 6l12 12M18 6L6 18', l: 'M15 5l-7 7 7 7', r: 'M9 5l7 7-7 7', home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', cal: 'M5 6h14v14H5zM5 10h14M9 3.5V7M15 3.5V7', run: 'M14 4.6a1.7 1.7 0 1 0 0 .1M6 20l4-5 1-4 4-2 2 4 3 1M11 11l4 4v5M8 9l3-2 3 1', who: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c1-3.6 4-5.5 7.5-5.5s6.5 1.9 7.5 5.5', lock: 'M6.5 11h11v9h-11zM8.5 11V8a3.5 3.5 0 0 1 7 0v3' };
const ic = (n, cls = 'i') => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', IC[n]); s.append(p); return s; };
const WD = '日一二三四五六', pad = (n) => String(n).padStart(2, '0'), iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, D = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const add = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); }, md = (s) => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`, wd = (s) => WD[D(s).getDay()], monday = (s) => add(s, -((D(s).getDay() + 6) % 7));
const q = new URLSearchParams(location.search), valid = (t) => /^[\w-]{20,44}$/.test(t || '');
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } } };
const known = () => { try { return JSON.parse(ls.get('my:known') || '{}') || {}; } catch { return {}; } };
let HOME = null, P = null, S = null, B = [], KEY = '', TODAY = '', TAB = 'today', sel = '', blk = 0, cat = 0, START = '', INTRO = '';

/* ── 打勾（只存在這支手機） ── */
const save = () => { if (!ls.set(KEY, JSON.stringify(S))) toast('這支手機沒有開放儲存，打勾不會留著'); };
const dayS = (d) => (S.done[d] ??= {}), future = (d) => d > TODAY;
const isDone = (d, it) => !!S.day[d] || (it.id === 'G' ? (dayS(d).G === undefined ? !!S.test[d] : !!dayS(d).G) : !!dayS(d)[it.id]);
function mark(d, it, on) { if (S.day[d]) { delete S.day[d]; for (const x of items(d)) dayS(d)[x.id] = 1; } dayS(d)[it.id] = on ? 1 : 0; save(); }
function markDay(d, on) { if (on) { S.day[d] = 1; for (const x of items(d)) dayS(d)[x.id] = 1; } else { delete S.day[d]; S.done[d] = {}; if (S.test[d]) S.done[d].G = 0; } save(); }
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2400); }

/* ── 一天要做哪些 ── */
const band = () => S.opt.band !== false, toss = (d) => S.opt['t' + d] !== false;
function items(d) {
  const x = P.days[d]; if (!x || x.k === 'R' || x.k === 'L') return [];
  if (x.it) return (P.intro && d === INTRO ? [...P.intro, ...x.it] : x.it).map(([id, sets, reps, unit = '下', side = '', word = '組', note = '', txt = '']) => ({ id, sets, reps, unit, side, word, note, txt }));
  const m = +d.slice(5, 7), M = P.menu[m], less = x.light ? 1 : 0, out = [];
  const put = (id, sets, reps, unit = '下', side = '', word = '組', note = '') => { if (!out.some((o) => o.id === id)) out.push({ id, sets: Math.max(1, sets - less), reps, unit, side, word, note }); };
  put('h1', 2, 8); put('h2', 2, 8);
  if (x.n === '輕鬆動一動') return out;
  if (x.n === '認識動作') { put('h3', 2, 8); return out; }
  const TS = ['h8', 'h9', 'h10'], list = (L) => { let swap = false; for (const [id, a, b] of L) { if (TS.includes(id) && !toss(d)) { swap = true; continue; } if (id === 'G') out.push({ id, sets: 1, reps: 20, unit: '球', side: '', word: '組' }); else put(id, a, b, id[0] === 'o' ? '球' : '下', '', id === 'oF' ? '輪' : '組'); } if (swap) { put('h3', 2, 8); put('h4', 2, 6); } };
  const pow = (g) => { for (const p of P.power[g]) { const r = /^(每.)? ?(\d+) 組 × (\d+) (.)$/.exec(p.d[m - 1]); put(p.ids.length > 1 && !band() ? p.ids[1] : p.ids[0], +r[2], +r[3], r[4], r[1] || '', '組', p.n?.[m - 1] || ''); } };
  if (x.k === 'W') list(M.home);
  else if (x.n === '力量 A') pow('A');
  else if (x.n === '力量 B') { pow('B'); list(M.fri); }
  else if (x.k === 'O') { if (toss(d)) list(M.out); else { put('T', 3, 8, '球'); } }
  return out;
}
const dose = (it) => it.txt || (it.id === 'G' ? '20 球，數一數碰到幾球' : `${it.side}${it.side ? ' ' : ''}${it.sets} ${it.word} × ${it.reps} ${it.unit}${it.note ? `（${it.note}）` : ''}`);
const MIN = { '力量 A': '30～35 分鐘', '力量 B': '35～40 分鐘', '在家揮棒': '20 分鐘', '外面打球': '40 分鐘' }, dayTitle = (d) => { const x = P.days[d]; return x.n === '力量 B' ? '力量 B＋襪子球' : x.n; };
const usesBand = (d) => { const x = P.days[d]; return !x.it && x.k === 'S'; }, usesToss = (d) => { const x = P.days[d]; if (x.it) return false; if (x.k === 'O') return true; const m = P.menu[+d.slice(5, 7)]; return x.n === '力量 B' || (x.n === '在家揮棒' && m.home.some(([i]) => /h(8|9|10)$/.test(i))); };
const prog = (d) => { const L = items(d); return { n: L.length, k: L.filter((i) => isDone(d, i)).length }; }, full = (d) => { const p = prog(d); return p.n > 0 && p.k === p.n; };
const M = (id) => P.moves[id], tagOf = (id) => M(id).tag || '技術', TG = { 技術: 't', 肌力: 's', 看影片: 'w' }, tag = (id) => h('i', 'tg ' + (TG[tagOf(id)] || 't'), tagOf(id));
const blockOf = (d) => Math.max(0, B.findIndex((b) => d >= b.from && d <= b.to));

/* ── 影片 ── */
let vid = null;
function player(id, o = {}) {
  stop(); const v = document.createElement('video'); v.src = `v/${M(id).f || id}.mp4?v=${P.ver}`; v.poster = `v/${id}.jpg?v=${P.ver}`; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); v.preload = 'auto'; vid = v;
  const big = btn('big', () => go()), box = h('div', 'vd', v, big), sl = h('input'); sl.type = 'range'; sl.min = 0; sl.max = 1000; sl.value = 0; sl.setAttribute('aria-label', '影片進度');
  const slow = btn('', () => { const on = v.playbackRate === 1; v.playbackRate = on ? 0.5 : 1; v.muted = on; slow.setAttribute('aria-pressed', on); }, '慢動作'); slow.setAttribute('aria-pressed', 'false');
  const pp = btn('', () => go(), ic('play')); pp.setAttribute('aria-label', '播放或暫停');
  const show = () => { const end = v.ended; big.hidden = !v.paused && !end; big.className = 'big' + (end ? ' re' : ''); big.replaceChildren(ic(end ? 're' : 'play')); big.setAttribute('aria-label', end ? '再看一次' : '播放'); pp.replaceChildren(ic(v.paused ? 'play' : 'pause')); };
  const go = () => { if (v.paused || v.ended) { const p = v.play(); if (p) p.catch(show); } else v.pause(); };
  v.addEventListener('click', go); for (const e of ['play', 'pause', 'ended']) v.addEventListener(e, show); let drag = false;
  v.addEventListener('timeupdate', () => { if (!drag && v.duration) sl.value = v.currentTime / v.duration * 1000; }); sl.addEventListener('input', () => { drag = true; if (v.duration) v.currentTime = sl.value / 1000 * v.duration; }); sl.addEventListener('change', () => { drag = false; });
  v.addEventListener('error', () => { if (vid === v) { box.replaceChildren(h('p', 'load', '影片暫時打不開，請檢查網路後再試一次。')); box.firstChild.style.color = '#fff'; } }); show();
  const bar = h('div', 'vc', pp, sl, slow); if (o.auto) go(); return { box, bar };
}
function stop() { if (vid) { vid.pause(); vid.removeAttribute('src'); vid.load(); vid = null; } }

/* ── 動作說明 ── */
const thumb = (id) => { const i = h('img'); i.src = `v/s/${id}.jpg?v=${P.ver}`; i.alt = ''; i.loading = 'lazy'; i.decoding = 'async'; i.onerror = () => { i.onerror = null; setTimeout(() => { i.src += '&r=1'; }, 1200); }; return i; };
function info(id) {
  const m = M(id), out = [h('p', 'how', m.how)];
  if (m.look) out.push(h('div', 'look', h('b', '', '看這裡'), m.look)); if (m.easy) out.push(h('div', 'look ez', h('b', '', '做不到的時候'), m.easy)); if (m.hard) out.push(h('div', 'look ez', h('b', '', '太輕鬆的時候'), m.hard)); if (m.use) out.push(h('div', 'look us', h('b', '', '跟打球的關係'), m.use)); return out;
}
let back = null;
function openSheet(title, ...body) {
  const e = $('sheet'), x = btn('', closeSheet, ic('x')); x.setAttribute('aria-label', '關閉'); back = document.activeElement;
  e.replaceChildren(h('div', 'bx', h('div', 'tp', h('h2', '', title), x), ...body)); e.hidden = false; document.body.classList.add('lock'); x.focus({ preventScroll: true });
}
function closeSheet() { stop(); $('sheet').hidden = true; $('sheet').replaceChildren(); document.body.classList.remove('lock'); back?.focus?.({ preventScroll: true }); }
function openMove(id) {
  const m = M(id), when = m.when ? h('p', 'sub', ...m.when.split('\n').map((x) => h('span', 'ln', x))) : null, p = player(id, { auto: true });
  openSheet(`${m.no}　${m.t}`, h('div', 'vd0', p.box, p.bar), h('div', 'in', m.cue ? h('div', 'cu2', m.cue) : null, ...info(id), when)); if (when) when.style.marginTop = '12px';
}
function openDay(d) { openSheet(`${md(d)}（${wd(d)}）`, h('div', 'in', dayCard(d, true))); }
const moveBtn = (id, sub) => btn('mv mvb', () => openMove(id), h('span', 'th', thumb(id), ic('play')), h('span', 'tx', h('b', '', h('em', '', M(id).no), M(id).t), h('span', '', sub)), ic('r'));

/* ── 今天 ── */
const check = () => h('span', 'dn', ic('ok'));
const redraw = (d, inSheet) => { if (inSheet) { $('sheet').querySelector('.in').replaceChildren(dayCard(d, true)); } draw(); };
function moveRow(d, it, inSheet) {
  const id = it.id, m = M(id), done = isDone(d, it), pic = m.video ? h('span', 'th', thumb(id), ic('play')) : h('span', 'nx', m.no);
  const main = btn('mvb', () => start(d, id), pic, h('span', 'tx', h('b', '', h('em', '', m.no), m.t), h('span', '', tag(id), dose(it)))); main.setAttribute('aria-label', `${m.no} ${m.t}，${dose(it)}，看影片`);
  const ck = btn('ckb', () => { mark(d, it, !done); redraw(d, inSheet); }, h('span', 'ck' + (done ? ' on' : ''), ic('ok'))); ck.setAttribute('aria-pressed', done); ck.setAttribute('aria-label', `${m.t}，${done ? '已經打勾，點一下取消' : '做完點這裡打勾'}`); if (future(d)) ck.disabled = true;
  return h('div', 'mv', main, ck);
}
function choice(label0, a, b, on, set) { const x = btn('', () => { set(true); }, a), y = btn('', () => { set(false); }, b); x.setAttribute('aria-pressed', on); y.setAttribute('aria-pressed', !on); return [h('p', 'opl', label0), h('div', 'opt', x, y)]; }
function dayCard(d, inSheet) {
  const x = P.days[d], c = h('section', 'card'), L = items(d);
  if (!x) { c.append(h('h1', '', '這一天沒有排練習'), h('p', 'sub', `課表是 ${md(P.from)} 到 ${md(P.to)}。`)); return c; }
  if (x.k === 'L') { c.append(h('div', 'row', h('h1', '', '上課'), h('span', 'pill L', x.s)), h('p', 'how', '晚上 7 點上課，當天不用再另外練。')); return c; }
  if (x.k === 'R') { c.append(h('div', 'row', h('h1', '', x.n), h('span', 'pill', '不用練'))); let n = add(d, 1), g = 0; while (P.days[n] && P.days[n].k === 'R' && g++ < 14) n = add(n, 1); if (P.days[n]) c.append(h('p', 'how', `下一次是 ${md(n)}（${wd(n)}）${P.days[n].k === 'L' ? '上課' : dayTitle(n)}。`)); return c; }
  const p = prog(d), done = full(d), cnt = {}; for (const it of L) cnt[tagOf(it.id)] = (cnt[tagOf(it.id)] || 0) + 1;
  c.append(h('div', 'row', h('h1', '', dayTitle(d)), x.light ? h('span', 'pill li', '少一組') : h('span', 'pill ' + x.k, x.min || MIN[x.n] || '10 分鐘')));
  c.append(h('div', 'tags', Object.entries(cnt).map(([t, n]) => h('span', 'tg ' + (TG[t] || 't'), `${t} ${n} 個`))));
  if (x.n === '認識動作') c.append(h('p', 'sub', '第一天先把這三個動作看懂、做熟。')); if (x.light) c.append(h('p', 'sub', '這週比較輕鬆，每個動作少做一組。')); if (x.s && /第一次/.test(x.s)) c.append(h('p', 'sub', '今天是第一次 20 球測驗，之後都跟這一次比。'));
  c.append(h('div', 'bar', (() => { const i = h('i'); i.style.width = (p.n ? p.k / p.n * 100 : 0) + '%'; return i; })()));
  if (P.tip?.[x.k]) c.append(h('div', 'note', h('b', '', P.tip[x.k][0]), P.tip[x.k][1]));
  if (!x.it) {
    if (x.k === 'S') c.append(h('div', 'note', h('b', '', '先暖身'), P.warm));
    if (x.k === 'O') c.append(h('div', 'note', h('b', '', toss(d) ? '拋球的人先看' : '自己練的時候'), ...(toss(d) ? P.safe.split('\n').map((x) => h('div', '', x)) : ['用打擊座，或自己輕輕拋起來打。旁邊不要站人。'])));
    if (x.n === '在家揮棒') c.append(h('p', 'sub', '在客廳用捲起來的報紙當球棒，旁邊不要站人。'));
    if (usesBand(d)) c.append(...choice('有彈力帶嗎', '有彈力帶', '沒有', band(), (v) => { S.opt.band = v; save(); redraw(d, inSheet); }));
    if (usesToss(d)) c.append(...choice('今天有人可以幫忙拋球嗎', '有人拋', '沒有人', toss(d), (v) => { S.opt['t' + d] = v; save(); redraw(d, inSheet); }));
  }
  c.append(h('div', 'mvs', L.map((it) => moveRow(d, it, inSheet))));
  const next = L.find((i) => !isDone(d, i)), go = btn('btn or', () => start(d, (next || L[0]).id), ic('play'), done ? '再看一次影片' : p.k === 0 ? '跟著影片練' : `接著練（做完 ${p.k}／${p.n}）`); go.querySelector('svg').style.fill = 'currentColor';
  if (future(d)) c.append(go, h('p', 'sub ctr', '這一天還沒到，可以先看影片。'));
  else if (done) c.append(h('div', 'did', check(), h('b', '', d === TODAY ? '今天做完了' : '這一天做完了'), btn('', () => { markDay(d, false); redraw(d, inSheet); }, '取消')), go);
  else c.append(go, btn('btn ok', () => { markDay(d, true); redraw(d, inSheet); toast('打勾了，辛苦了'); }, ic('ok'), d === TODAY ? '今天有做' : '這一天有做'), h('p', 'sub ctr', '照著做完，按「有做」就好，不用傳給教練。'));
  return c;
}
const cueOf = (d) => P.cue ? [P.cue, P.cueNote] : B.length && B[0].cueNote ? [B[blockOf(d)].goal, B[blockOf(d)].cueNote] : null;
function today() {
  const out = [], inPlan = !!P.days[sel], cu = cueOf(sel || TODAY);
  if (cu) out.push(h('section', 'card cue', h('small', '', P.cueTop || ''), h('b', '', cu[0]), h('p', '', cu[1])));
  if (TODAY < P.from && !inPlan) {
    out.push(h('section', 'card', h('h1', '', `課表從 ${+P.from.slice(5, 7)} 月 ${+P.from.slice(8)} 日開始`), h('p', 'how', '這幾天可以先看影片，把每次都要做的動作看懂。'), h('div', 'mvs', (P.pre || []).map((id) => moveBtn(id, M(id).cue || M(id).tag))), btn('btn', () => { TAB = 'plan'; blk = 0; draw(true); }, ic('cal'), '看課表')));
  } else if (TODAY > P.to && !inPlan) {
    const c = h('section', 'card', h('h1', '', `這份課表到 ${md(P.to)} 結束`), h('p', 'how', P.end || '影片都還在，隨時可以回來看。'));
    if (P.seq) { let sure = false; const b = btn('btn', () => { if (!sure) { sure = true; b.textContent = '再按一次，從第 1 週重新開始'; return; } begin(monday(TODAY)); prep(); sel = P.days[TODAY] ? TODAY : ''; blk = 0; draw(true); }, '再做一輪'); b.style.marginTop = '12px'; c.append(b); }
    out.push(c);
  } else {
    const mo = monday(sel), w = h('div', 'wk'), nm = { L: '上課', W: '在家', S: '力量', O: '外面', R: '休息' };
    for (let i = 0; i < 7; i++) { const d = add(mo, i), x = P.days[d], b = btn(d === sel ? 'on' : x ? '' : 'off', () => { if (x) { sel = d; draw(true); } }, wd(d), h('b', '', String(+d.slice(8))), x && full(d) ? check() : h('i', '', x ? x.sh || nm[x.k] : '')); b.setAttribute('aria-label', `${md(d)} 星期${wd(d)} ${x ? dayTitle(d) : ''}${x && full(d) ? '，做完了' : ''}`); if (!x) b.disabled = true; w.append(b); }
    const x = P.days[sel]; out.push(w, h('p', 'sec', `${sel === TODAY ? '今天　' : ''}${md(sel)}（星期${wd(sel)}）${x.wk ? `　第 ${x.wk} 週` : ''}`), dayCard(sel));
    if (sel !== TODAY && P.days[TODAY]) out.push(btn('btn txt', () => { sel = TODAY; draw(true); }, '回到今天'));
    out.push(h('div', 'note red', h('b', '', '會痛就停下來'), '手肘、肩膀、腰、髖或膝蓋會痛，今天就先不要練，跟教練說。'));
  }
  return out;
}

/* ── 課表 ── */
function hb(cls, d, v, max) { const i = h('i'); i.style.width = v / max * 100 + '%'; return h('div', 'hb' + cls, h('span', '', md(d)), h('span', 'g', i), h('b', '', `${v}／${max}`)); }
function plan() {
  const b = B[blk], out = [h('div', 'seg', B.map((x, i) => { const e = btn('', () => { blk = i; draw(); }, x.name); e.setAttribute('aria-pressed', i === blk); return e; }))];
  const c = h('div', 'cal'); for (const x of '一二三四五六日') c.append(h('div', 'h', x)); const off = (D(b.from).getDay() + 6) % 7; for (let i = 0; i < off; i++) c.append(h('div', 'x'));
  const sh = { '力量 A': '力量A', '力量 B': '力量B', '在家揮棒': '在家', '外面打球': '外面', '過年休息': '過年', '認識動作': '在家', '輕鬆動一動': '輕鬆' }, days = [];
  for (let d = b.from; d <= b.to; d = add(d, 1)) { const x = P.days[d]; if (!x) continue; days.push(d); const e = btn(x.k + (d === TODAY ? ' now' : ''), () => openDay(d), h('b', '', String(+d.slice(8))), x.sh || sh[x.n] || (x.k === 'L' ? '上課' : '休息'), full(d) ? check() : null); e.setAttribute('aria-label', `${md(d)} 星期${wd(d)} ${dayTitle(d)}${full(d) ? '，做完了' : ''}`); c.append(e); }
  out.push(h('section', 'card', h('div', 'row', h('h1', '', b.goal), h('span', 'pill ok', b.pill || b.name)), h('p', 'how', `${P.seq ? '這四週' : '月底'}希望做到：${b.target}。`)), h('section', 'card', c, h('p', 'sub', `${md(b.from)} 到 ${md(b.to)}。點日期可以看當天要做什麼。`)));
  c.nextSibling.style.marginTop = '10px';
  const L = days.filter((d) => items(d).length), k = L.filter(full).length, bi = h('i'); bi.style.width = (L.length ? k / L.length * 100 : 0) + '%';
  out.push(h('section', 'card', h('div', 'row', h('h2', '', '有做的天數'), h('b', 'num', `${k}／${L.length} 天`)), h('div', 'bar', bi), h('p', 'sub', '打勾只記在這支手機裡，換手機要重新勾。'))); out.at(-1).querySelector('.bar').style.margin = '10px 0 8px';
  if (P.power) {
    const lg = ['A', 'B'].flatMap((g) => { const Lg = P.power[g].filter((p) => p.leg); return Lg.length ? [h('p', 'opl', g === 'A' ? '週一　力量 A' : '週五　力量 B'), h('div', 'mvs', Lg.map((p) => { const n = p.n?.[b.mon - 1]; return moveBtn(p.ids[0], p.d[b.mon - 1] + (n ? `（${n}）` : '')); }))] : []; });
    if (lg.length) { lg[0].style.marginTop = '0'; out.push(h('p', 'sec', `下半身肌力　${b.name}`), h('section', 'card', lg, h('p', 'sub', '跟力量日其他動作同一天做。兩組都做得滿、動作沒有跑掉，再換成下個月的做法。'))); }
  }
  const T = Object.keys(S.test).sort(); if (T.length) out.push(h('p', 'sec', '20 球測驗'), h('section', 'card', h('p', 'opl', '20 球碰到幾球'), ...T.map((d) => hb('', d, S.test[d].hit, 20)), h('p', 'opl', '前 10 球，口袋有轉幾球'), ...T.map((d) => hb(' p', d, S.test[d].pk, 10)))), out.at(-1).firstChild.style.marginTop = '0';
  const t = h('table', 'tb2'); for (const [a, n, m, e] of P.week) t.append(h('tr', '', h('td', '', a), h('td', '', h('b', '', n), m ? `　${m}` : '', e ? h('div', 'sub', e) : ''))); out.push(h('p', 'sec', '一個星期怎麼安排'), h('section', 'card', t));
  out.push(h('p', 'sec', '為什麼這樣排'), h('section', 'card', h('ul', 'u', P.why.map(([a, x]) => h('li', '', h('b', '', a), '　' + x)))), h('p', 'sec', '要記得的事'), h('section', 'card', h('ul', 'u', P.notes.map((x) => h('li', '', x))))); return out;
}

/* ── 動作 ── */
function moves() {
  const C = P.cats, [, sub, ids] = C[cat], out = [h('div', 'seg', C.map(([n], i) => { const b = btn('', () => { cat = i; draw(); }, n); b.setAttribute('aria-pressed', i === cat); return b; })), h('p', 'sub', sub)]; out[1].style.margin = '0 2px 12px';
  out.push(h('div', 'gd', ids.map((id) => btn('', () => openMove(id), h('div', 'im', thumb(id), ic('play')), h('div', 'tx', h('em', '', M(id).no), M(id).t))))); return out;
}

/* ── 跟著練習 ── */
let tick = 0, ac = null;
const beep = (f, d = 0.16) => { try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume?.(); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.25, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + d); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + d); } catch { /* 沒有聲音也沒關係 */ } };
function start(d, id) { const L = items(d); if (!$('sheet').hidden) closeSheet(); document.body.classList.add('lock'); $('run').hidden = false; step(d, Math.max(0, L.findIndex((i) => i.id === id)), true); }
function quit() { clearInterval(tick); stop(); $('run').hidden = true; $('run').replaceChildren(); document.body.classList.remove('lock'); draw(); }
function head(L, d, i) { const x = btn('', quit, ic('x')); x.setAttribute('aria-label', '離開練習'); return h('div', 'tp', x, h('div', 'sg', L.map((it, j) => h('i', j === i ? 'c' : isDone(d, it) ? 'd' : ''))), h('span', '', i < L.length ? `${i + 1}／${L.length}` : '')); }
function picker(name, sub, val, max, on) { const g = h('div', 'nb'), paint = () => { for (const b of g.children) b.setAttribute('aria-pressed', val !== null && +b.textContent === val); }; for (let n = 0; n <= max; n++) g.append(btn('', () => { val = n; paint(); on(n); }, String(n))); paint(); return h('div', 'q', h('p', '', name), h('small', '', sub), g); }
function step(d, i, auto) {
  clearInterval(tick); const L = items(d), e = $('run'); if (i >= L.length) return finish(d);
  const it = L[i], m = M(it.id), last = i === L.length - 1, pv = future(d), body = h('div', 'bd'), inn = h('div', 'in'), prev = btn('btn pv', () => step(d, i - 1, true), ic('l'), '上一個'); if (i === 0) prev.disabled = prev.hidden = true; const test = { hit: null, pk: null, ...(S.test[d] || {}) };
  const next = btn('btn or', () => { if (!pv) { if (it.id === 'G' && test.hit !== null && test.pk !== null) S.test[d] = test; mark(d, it, true); } step(d, i + 1, true); }, pv ? (last ? '看完了' : '下一個') : last ? '全部做完了' : '做完了，下一個');
  inn.append(h('h2', '', h('em', '', m.no), m.t), h('p', 'dose', tag(it.id), dose(it)));
  if (it.id === 'G') inn.append(h('p', 'how', m.how), h('div', 'look', h('b', '', '看這裡'), m.look), h('div', 'ts', picker('20 球碰到幾球', '擦到也算碰到', test.hit, 20, (v) => { test.hit = v; }), picker('前 10 球，口袋有轉幾球', '請拋球的人幫忙看', test.pk, 10, (v) => { test.pk = v; })), h('p', 'sub', '想記下來就點兩個數字，之後可以在「課表」看到變化。不記也可以。')), inn.querySelector('.ts').style.marginTop = '14px';
  else {
    if (m.cue) inn.append(h('div', 'cu2', m.cue));
    if (it.unit === '秒') { const n = h('b', '', String(it.reps)), b = btn('btn navy', () => { clearInterval(tick); let left = it.reps; n.textContent = left; beep(660); const t0 = Date.now(); b.textContent = '重新算'; tick = setInterval(() => { const r = Math.max(0, it.reps - Math.floor((Date.now() - t0) / 1000)); if (r !== left) { left = r; n.textContent = r; if (r > 0 && r <= 3) beep(660, 0.1); if (r === 0) { beep(990, 0.5); clearInterval(tick); b.textContent = '再算一次'; } } }, 120); }, `開始算 ${it.reps} 秒`); inn.append(h('div', 'tm', n, b)); }
    inn.append(...info(it.id)); if (it.id === 'T') inn.append(btn('btn', () => openMove('oC'), ic('play'), '看外角怎麼打')); if (/^h(4|5|6|7)$/.test(it.id)) inn.append(h('p', 'sub', '旁邊不要站人。'));
  }
  if (m.video) { const p = player(it.id, { auto }); body.append(h('div', 'vw', p.box), p.bar); } else stop();
  body.append(inn); e.replaceChildren(head(L, d, i), body, h('div', 'ft', prev, next)); body.scrollTop = 0;
}
function finish(d) {
  stop(); const L = items(d), p = prog(d), all = p.k === p.n, pv = future(d), e = $('run'); if (all && !pv) { S.day[d] = 1; save(); }
  const k = h('div', 'bd', h('div', 'fin', h('div', 'ic', ic('ok')), h('h1', '', pv ? '影片看完了' : all ? (d === TODAY ? '今天練完了' : '這一天練完了') : '先到這裡'), h('p', 'how', pv ? '到了那一天再回來照著做。' : all ? `${p.n} 個動作都做完了，已經幫你打勾。` : `做完 ${p.k} 個，還有 ${p.n - p.k} 個沒做：${L.filter((i) => !isDone(d, i)).map((i) => M(i.id).t).join('、')}。`), h('div', '', btn('btn or', quit, '回到課表'))));
  k.querySelector('.btn').parentNode.style.marginTop = '24px'; e.replaceChildren(head(L, d, L.length), k);
}

/* ── 畫面 ── */
const TABS = [['today', '今天', 'home', today], ['plan', '課表', 'cal', plan], ['moves', '動作', 'run', moves]];
function draw(top) { if (!P) return; const t = TABS.find((x) => x[0] === TAB); app.replaceChildren(...t[3]()); $('tb').replaceChildren(...TABS.map(([k, n, i]) => { const b = btn('', () => { TAB = k; if (k === 'today') sel = P.days[TODAY] ? TODAY : sel; draw(true); }, ic(i), n); if (k === TAB) b.setAttribute('aria-current', 'page'); return b; })); if (top) scrollTo(0, 0); }
function gate(t, s) {
  P = null; $('tb').hidden = true; $('who').textContent = ''; $('hdr').replaceChildren();
  const i = h('input', 'pst'); i.type = 'text'; i.placeholder = '把教練傳的連結貼在這裡'; i.setAttribute('aria-label', '課表連結'); i.autocapitalize = 'off'; i.autocomplete = 'off'; i.spellcheck = false;
  const go = btn('btn or', () => { const m = /#([\w-]{20,44})/.exec(i.value) || /^\s*([\w-]{20,44})\s*$/.exec(i.value); if (!m) return toast('找不到課表代碼，請把整段連結複製再貼一次'); location.hash = m[1]; location.reload(); }, '打開課表'); go.style.marginTop = '10px';
  app.replaceChildren(h('section', 'card', h('h1', '', t), h('p', 'how', s), i, go));
}

/* ── 讀課表 ── */
const te = new TextEncoder(), sha = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(s)));
async function load(token) {
  const id = [...await sha('id|' + token)].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join(''), r = await fetch(`d/${id}.bin`, { cache: 'no-cache' }); if (!r.ok) return null;
  const buf = new Uint8Array(await r.arrayBuffer()), key = await crypto.subtle.importKey('raw', await sha('key|' + token), 'AES-GCM', false, ['decrypt']);
  return { id, data: JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.subarray(0, 12) }, key, buf.subarray(12)))) };
}
// 自己開始的課表（基礎課表）：從這支手機第一次打開的那一週星期一算第 1 天，週末才打開就從下週一開始。
// 「先看懂」的影片（P.intro）排在第一次打開之後的第一個練習日。網址帶 ?d= 是測試用，不把開始日存起來
function begin(st) { START = st; INTRO = P.seq.map((x, i) => (x.it ? add(st, i) : '')).find((d) => d >= TODAY) || ''; if (!q.get('d')) { S.start = START; S.intro = INTRO; save(); } }
function prep() {
  if (P.seq) { if (!START) { if (S.start) { START = S.start; INTRO = S.intro || ''; } else begin(D(TODAY).getDay() % 6 ? monday(TODAY) : add(monday(TODAY), 7)); } P.days = {}; P.seq.forEach((x, i) => { P.days[add(START, i)] = x; }); }
  const ds = Object.keys(P.days).sort(); P.from = ds[0]; P.to = ds.at(-1);
  if (P.blocks) B = P.blocks.map((b, i) => ({ ...b, from: add(P.from, i * 28), to: add(P.from, i * 28 + 27) }));
  else B = [...new Set(ds.map((d) => d.slice(0, 7)))].map((ym) => { const L = ds.filter((d) => d.startsWith(ym)), n = +ym.slice(5), g = P.goals[n - 1] || []; return { name: P.menu[n].name, goal: P.menu[n].goal, pill: g[0], target: g[3], from: L[0], to: L.at(-1), mon: n }; });
}
const canSwitch = () => !!HOME || valid(ls.get('my:home')) || Object.keys(known()).length > 1;
async function openPlan(token, doc) {
  try { doc ??= await load(token); } catch { doc = null; }
  if (!doc || doc.data.kind === 'home') return false;
  P = doc.data; KEY = 'my:' + doc.id; ls.set('my:last', token); let s = null; try { s = JSON.parse(ls.get(KEY) || 'null'); } catch { /* 沒有儲存空間 */ }
  S = { done: {}, test: {}, opt: {}, day: {}, ...(s || {}) }; const K = known(); K[doc.id] = { t: token, n: P.who, s: P.label || '', ...(P.base ? { base: 1 } : {}) }; ls.set('my:known', JSON.stringify(K));
  START = INTRO = ''; prep(); sel = P.days[TODAY] ? TODAY : ''; blk = P.days[TODAY] ? blockOf(TODAY) : 0; TAB = 'today'; cat = 0;
  $('who').textContent = `${P.who}　${P.coach}`; document.title = '自主訓練課表'; $('tb').hidden = false;
  if (canSwitch()) { const b = btn('sw', goHome, ic('who'), '換人'); b.setAttribute('aria-label', '換另一位球員'); $('hdr').replaceChildren(b); } else $('hdr').replaceChildren(`${md(TODAY)}（${wd(TODAY)}）`);
  draw(true); return true;
}
async function goHome() { if (!HOME && valid(ls.get('my:home'))) { try { const d = await load(ls.get('my:home')); if (d && d.data.kind === 'home') HOME = d.data; } catch { /* 沒有網路時只列這支手機開過的 */ } } home(); }
// 個人課表：名單上只放用四位數鎖住的鑰匙，輸入對了才打得開；同一支手機開過一次就記得
const b64 = (x) => Uint8Array.from(atob(x.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function unlock(lock, pin) {
  try {
    const base = await crypto.subtle.importKey('raw', te.encode(pin), 'PBKDF2', false, ['deriveKey']), key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(lock.s), iterations: lock.n, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']), buf = b64(lock.c);
    const t = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.subarray(0, 12) }, key, buf.subarray(12))); return valid(t) ? t : null;
  } catch { return null; }
}
function askPin(k) {
  const i = h('input', 'pst pin'); i.type = 'text'; i.inputMode = 'numeric'; i.pattern = '[0-9]*'; i.maxLength = 4; i.autocomplete = 'off'; i.setAttribute('aria-label', '四位數號碼'); let busy = false;
  const go = btn('btn or', async () => { if (busy) return; const v = i.value.trim(); if (!/^\d{4}$/.test(v)) return toast('請輸入四位數'); busy = true; go.textContent = '打開中'; const t = await unlock(k.lock, v); if (t && await openPlan(t)) { closeSheet(); return; } busy = false; go.textContent = '打開課表'; i.value = ''; i.focus(); toast('號碼不對，請再試一次'); }, '打開課表'); go.style.marginTop = '10px';
  i.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); });
  openSheet(`${k.n}的課表`, h('div', 'in', h('p', 'how', '這是個人課表，請輸入教練給的四位數號碼。同一支手機只要輸入一次。'), i, go)); i.focus();
}
function home() {
  stop(); P = null; $('tb').hidden = true; $('who').textContent = '家長入口'; $('hdr').replaceChildren(`${md(TODAY)}（${wd(TODAY)}）`); document.title = '港湖自主訓練';
  const K = known(), list = [], seen = new Set(); for (const k of HOME?.kids || []) { list.push({ ...k, t: k.t || K[k.id]?.t }); seen.add(k.id); } for (const [id, k] of Object.entries(K)) if (!seen.has(id)) list.push({ ...k, id, mine: 1 });
  if (!list.length) return gate('請用教練給的連結打開', '這一頁要從教練傳的連結或 QR Code 進來。');
  const row = (k) => btn('kid', async () => { if (!k.t) return k.lock ? askPin(k) : toast('這份課表打不開，請跟教練說'); if (await openPlan(k.t)) return; if (k.mine) { const K2 = known(); delete K2[k.id]; ls.set('my:known', JSON.stringify(K2)); home(); } toast('這份課表打不開，請跟教練說'); }, h('span', 'av' + (k.base ? ' b' : ''), k.base ? ic('run') : [...k.n][0]), h('span', 'tx', h('b', '', k.n), h('span', '', k.s)), k.t ? ic('r') : ic('lock'));
  const kids = list.filter((k) => !k.base), base = list.filter((k) => k.base);
  app.replaceChildren(h('h1', 'hm', kids.length ? '請點孩子的名字' : '自主訓練課表'), h('p', 'sub hm2', kids.length ? '點進去就是孩子的課表，照著影片做就好。' : '點進去照著影片做就好。'), kids.length ? h('div', 'kids', kids.map(row)) : null, base.length && kids.length ? h('p', 'sec', '名單上沒有名字的球員') : null, base.length ? h('div', 'kids', base.map(row)) : null, h('p', 'sub hm3', '找不到名字，或是想要個人課表，請跟教練說。'));
  scrollTo(0, 0);
}

(async () => {
  try {
    TODAY = /^\d{4}-\d\d-\d\d$/.test(q.get('d') || '') ? q.get('d') : iso(new Date());
    $('sheet').addEventListener('click', (e) => { if (e.target === $('sheet')) closeSheet(); }); addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!$('sheet').hidden) closeSheet(); else if (!$('run').hidden) quit(); } });
    addEventListener('hashchange', () => location.reload()); document.addEventListener('visibilitychange', () => { if (!document.hidden && !q.get('d') && iso(new Date()) !== TODAY) location.reload(); });
    const hash = location.hash.slice(1), last = ls.get('my:last'), token = valid(hash) ? hash : valid(last) ? last : ls.get('my:home');
    if (!valid(token)) return gate('請用教練給的連結打開', '這一頁要從教練傳的連結或 QR Code 進來。');
    const doc = await load(token); if (!doc) return gate('找不到這份課表', '連結可能沒有複製完整，請再點一次教練傳的連結。');
    if (doc.data.kind === 'home') {   // 入口：這支手機選過孩子就直接進去，右上角可以換人
      HOME = doc.data; ls.set('my:home', token); const mine = valid(last) && !q.has('pick') && (HOME.kids.some((k) => k.t === last) || Object.values(known()).some((k) => k.t === last));   // 選過孩子就直接進去
      if (!(mine && await openPlan(last))) home();
    } else await openPlan(token, doc);
    const q0 = q.get('m'); if (P && P.moves[q0]?.video) openMove(q0);
  } catch (e) { console.error(e); gate('課表打不開', '請把這一頁關掉，再點一次教練傳的連結。如果還是一樣，請告訴教練。'); }
})();
})();
