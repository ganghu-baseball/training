/* 港湖自主訓練：個人課表。內容加密放在 d/，鑰匙在網址 # 後面；打勾和測驗紀錄只存在這支手機裡 */
(() => {
'use strict';
const $ = (id) => document.getElementById(id), app = $('app');
const h = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) e.append(k); return e; };
const btn = (cls, on, ...kids) => { const b = h('button', cls, ...kids); b.type = 'button'; b.addEventListener('click', on); return b; };
const IC = { play: 'M7 4.5v15l13-7.5z', pause: 'M7 5v14M17 5v14', ok: 'M4.5 12.5l5 5 10-11', re: 'M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5', x: 'M6 6l12 12M18 6L6 18', l: 'M15 5l-7 7 7 7', r: 'M9 5l7 7-7 7', home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', cal: 'M5 6h14v14H5zM5 10h14M9 3.5V7M15 3.5V7', run: 'M14 4.6a1.7 1.7 0 1 0 0 .1M6 20l4-5 1-4 4-2 2 4 3 1M11 11l4 4v5M8 9l3-2 3 1', rec: 'M5 20V10M12 20V4M19 20v-7', send: 'M21 3L10 14M21 3l-7 18-4-7-7-4z' };
const ic = (n, cls = 'i') => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', IC[n]); s.append(p); return s; };
const WD = '日一二三四五六', pad = (n) => String(n).padStart(2, '0'), iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, D = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const add = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); }, md = (s) => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`, wd = (s) => WD[D(s).getDay()];
let P = null, S = null, KEY = '', TODAY = '', TAB = 'today', sel = '', mon = 1, cat = '在家';

/* ── 紀錄 ── */
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast('這支手機沒有開放儲存，紀錄不會留著'); } };
const dayS = (d) => (S.done[d] ??= {});
const setsOf = (d, it) => Math.min(it.sets, dayS(d)[it.id] || 0), isDone = (d, it) => it.id === 'G' ? !!S.test[d] : setsOf(d, it) >= it.sets;
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2400); }

/* ── 一天要做哪些 ── */
const band = () => S.opt.band !== false, toss = (d) => S.opt['t' + d] !== false;
function items(d) {
  const x = P.days[d]; if (!x || x.k === 'R' || x.k === 'L') return [];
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
const dose = (it) => it.id === 'G' ? '20 球，記下碰到幾球' : `${it.side}${it.side ? ' ' : ''}${it.sets} ${it.word} × ${it.reps} ${it.unit}${it.note ? `（${it.note}）` : ''}`;
const MIN = { '力量 A': '30～35 分鐘', '力量 B': '35～40 分鐘', '在家揮棒': '20 分鐘', '外面打球': '40 分鐘' }, dayTitle = (d) => { const x = P.days[d]; return x.n === '力量 B' ? '力量 B＋襪子球' : x.n; };
const usesBand = (d) => { const x = P.days[d]; return x && x.k === 'S'; }, usesToss = (d) => { const x = P.days[d]; if (!x) return false; if (x.k === 'O') return true; const m = P.menu[+d.slice(5, 7)]; return x.n === '力量 B' || (x.n === '在家揮棒' && m.home.some(([i]) => /h(8|9|10)$/.test(i))); };
const prog = (d) => { const L = items(d); return { n: L.length, k: L.filter((i) => isDone(d, i)).length }; }, full = (d) => { const p = prog(d); return p.n > 0 && p.k === p.n; };

/* ── 影片 ── */
let vid = null;
function player(id, o = {}) {
  stop(); const v = document.createElement('video'); v.src = `v/${id}.mp4?v=${P.ver}`; v.poster = `v/${id}.jpg?v=${P.ver}`; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); v.preload = 'auto'; vid = v;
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
const M = (id) => P.moves[id], thumb = (id) => { const i = h('img'); i.src = `v/s/${id}.jpg?v=${P.ver}`; i.alt = ''; i.loading = 'lazy'; i.decoding = 'async'; i.onerror = () => { i.onerror = null; setTimeout(() => { i.src += '&r=1'; }, 1200); }; return i; };
function info(id) {
  const m = M(id), out = [h('p', 'how', m.how)];
  if (m.look) out.push(h('div', 'look', h('b', '', '看這裡'), m.look)); if (m.easy) out.push(h('div', 'look ez', h('b', '', '做不到的時候'), m.easy)); if (m.use) out.push(h('div', 'look us', h('b', '', '跟打球的關係'), m.use)); return out;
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

/* ── 今天 ── */
const check = () => h('span', 'dn', ic('ok'));
function moveRow(d, it) {
  const id = it.id, m = M(id), done = isDone(d, it), ck = h('span', 'ck' + (done ? ' on' : ''), ic('ok'));
  const pic = m.video ? h('span', 'th', thumb(id), ic('play')) : h('span', 'nx', m.no);
  const b = btn('mv', () => start(d, id), pic, h('span', 'tx', h('b', '', h('em', '', m.no), m.t), h('span', '', dose(it))), ck); b.setAttribute('aria-label', `${m.no} ${m.t}，${dose(it)}${done ? '，做完了' : ''}`); return b;
}
function choice(label0, a, b, on, set) { const x = btn('', () => { set(true); }, a), y = btn('', () => { set(false); }, b); x.setAttribute('aria-pressed', on); y.setAttribute('aria-pressed', !on); return [h('p', 'opl', label0), h('div', 'opt', x, y)]; }
const redraw = (d, inSheet) => { save(); if (inSheet) { $('sheet').querySelector('.in').replaceChildren(dayCard(d, true)); } draw(); };
function dayCard(d, inSheet) {
  const x = P.days[d], c = h('section', 'card'), L = items(d);
  if (!x) { c.append(h('h1', '', '這一天沒有排練習'), h('p', 'sub', '課表是 2027 年 1 月 1 日到 3 月 31 日。')); return c; }
  if (x.k === 'L') { c.append(h('div', 'row', h('h1', '', '上課'), h('span', 'pill L', x.s)), h('p', 'how', '晚上 7 點上課，當天不用再另外練。')); return c; }
  if (x.k === 'R') { c.append(h('div', 'row', h('h1', '', x.n), h('span', 'pill', '不用練'))); let n = add(d, 1), g = 0; while (P.days[n] && P.days[n].k === 'R' && g++ < 14) n = add(n, 1); if (P.days[n]) c.append(h('p', 'how', `下一次是 ${md(n)}（${wd(n)}）${P.days[n].k === 'L' ? '上課' : dayTitle(n)}。`)); return c; }
  const p = prog(d);
  c.append(h('div', 'row', h('h1', '', dayTitle(d)), x.light ? h('span', 'pill li', '少一組') : h('span', 'pill ' + x.k, MIN[x.n] || '10 分鐘')));
  if (x.n === '認識動作') c.append(h('p', 'sub', '第一天先把這三個動作看懂、做熟。')); if (x.light) c.append(h('p', 'sub', '這週比較輕鬆，每個動作少做一組。')); if (x.s && /第一次/.test(x.s)) c.append(h('p', 'sub', '今天是第一次 20 球測驗，之後都跟這一次比。'));
  c.append(h('div', 'bar', (() => { const i = h('i'); i.style.width = (p.n ? p.k / p.n * 100 : 0) + '%'; return i; })()));
  if (x.k === 'S') c.append(h('div', 'note', h('b', '', '先暖身'), P.warm));
  if (x.k === 'O') c.append(h('div', 'note', h('b', '', toss(d) ? '拋球的人先看' : '自己練的時候'), ...(toss(d) ? P.safe.split('\n').map((x) => h('div', '', x)) : ['用打擊座，或自己輕輕拋起來打。旁邊不要站人。'])));
  if (x.n === '在家揮棒') c.append(h('p', 'sub', '在客廳用捲起來的報紙當球棒，旁邊不要站人。'));
  if (usesBand(d)) c.append(...choice('有彈力帶嗎', '有彈力帶', '沒有', band(), (v) => { S.opt.band = v; redraw(d, inSheet); }));
  if (usesToss(d)) c.append(...choice('今天有人可以幫忙拋球嗎', '有人拋', '沒有人', toss(d), (v) => { S.opt['t' + d] = v; redraw(d, inSheet); }));
  c.append(h('div', '', L.map((it) => moveRow(d, it))));
  const next = L.find((i) => !isDone(d, i)), go = btn('btn or', () => start(d, (next || L[0]).id), ic('play'), p.k === 0 ? '開始練習' : p.k < p.n ? `繼續（做完 ${p.k}／${p.n}）` : '再看一次'); go.style.marginTop = '12px'; go.querySelector('svg').style.fill = 'currentColor';
  c.append(go); if (p.k > 0) c.append(btn('btn', () => share(dayText(d)), ic('send'), '傳給教練')); return c;
}
function today() {
  const out = [], inPlan = !!P.days[sel];
  out.push(h('section', 'card cue', h('small', '', '在家、在外面都只提醒這一句'), h('b', '', P.cue), h('p', '', P.cueNote)));
  if (TODAY < P.from && !inPlan) {
    out.push(h('section', 'card', h('h1', '', '課表從 1 月 1 日開始'), h('p', 'how', '這幾天可以先看影片，把每次都要做的兩個動作看懂。'), h('div', '', ['h1', 'h2', 'h3'].map((id) => { const b = btn('mv', () => openMove(id), h('span', 'th', thumb(id), ic('play')), h('span', 'tx', h('b', '', h('em', '', M(id).no), M(id).t), h('span', '', M(id).cue)), ic('r')); return b; })), btn('btn', () => { TAB = 'plan'; mon = 1; draw(true); }, ic('cal'), '看一月的課表')));
  } else if (TODAY > P.to && !inPlan) out.push(h('section', 'card', h('h1', '', '這份課表到 3 月 31 日結束'), h('p', 'how', '影片和紀錄都還在，隨時可以回來看。')));
  else {
    const mo = add(sel, -((D(sel).getDay() + 6) % 7)), w = h('div', 'wk'); const nm = { L: '上課', W: '在家', S: '力量', O: '外面', R: '休息' };
    for (let i = 0; i < 7; i++) { const d = add(mo, i), x = P.days[d], b = btn(d === sel ? 'on' : x ? '' : 'off', () => { if (x) { sel = d; draw(true); } }, wd(d), h('b', '', String(+d.slice(8))), x && full(d) ? check() : h('i', '', x ? nm[x.k] : '')); b.setAttribute('aria-label', `${md(d)} 星期${wd(d)} ${x ? dayTitle(d) : ''}`); if (!x) b.disabled = true; w.append(b); }
    out.push(w, h('p', 'sec', `${sel === TODAY ? '今天　' : ''}${md(sel)}（星期${wd(sel)}）`), dayCard(sel));
    if (sel !== TODAY && P.days[TODAY]) out.push(btn('btn txt', () => { sel = TODAY; draw(true); }, '回到今天'));
    out.push(h('div', 'note red', h('b', '', '會痛就停下來'), '手肘、肩膀、腰或髖會痛，今天就先不要練，跟教練說。'));
  }
  return out;
}

/* ── 課表 ── */
function plan() {
  const M1 = P.menu[mon], out = [h('div', 'seg', [1, 2, 3].map((m) => { const b = btn('', () => { mon = m; draw(); }, P.menu[m].name); b.setAttribute('aria-pressed', m === mon); return b; }))];
  const c = h('div', 'cal'); for (const x of '一二三四五六日') c.append(h('div', 'h', x)); const f = `2027-${pad(mon)}-01`, off = (D(f).getDay() + 6) % 7; for (let i = 0; i < off; i++) c.append(h('div', 'x'));
  const sh = { '力量 A': '力量A', '力量 B': '力量B', '在家揮棒': '在家', '外面打球': '外面', '過年休息': '過年', '認識動作': '在家', '輕鬆動一動': '輕鬆' };
  for (let d = f; +d.slice(5, 7) === mon; d = add(d, 1)) { const x = P.days[d], b = btn(x.k + (d === TODAY ? ' now' : ''), () => openDay(d), h('b', '', String(+d.slice(8))), sh[x.n] || (x.k === 'L' ? '上課' : '休息'), full(d) ? check() : null); b.setAttribute('aria-label', `${md(d)} 星期${wd(d)} ${dayTitle(d)}`); c.append(b); }
  const g = P.goals[mon - 1]; out.push(h('section', 'card', h('div', 'row', h('h1', '', M1.goal), h('span', 'pill ok', g[0])), h('p', 'how', `月底希望做到：${g[3]}。`)), h('section', 'card', c, h('p', 'sub', '點日期可以看當天要做什麼。')));
  c.nextSibling.style.marginTop = '10px';
  const lg = ['A', 'B'].flatMap((g) => { const L = P.power[g].filter((p) => p.leg); return L.length ? [h('p', 'opl', g === 'A' ? '週一　力量 A' : '週五　力量 B'), h('div', '', L.map((p) => { const id = p.ids[0], n = p.n?.[mon - 1]; return btn('mv', () => openMove(id), h('span', 'th', thumb(id), ic('play')), h('span', 'tx', h('b', '', h('em', '', M(id).no), M(id).t), h('span', '', p.d[mon - 1] + (n ? `（${n}）` : ''))), ic('r')); }))] : []; });
  if (lg.length) { lg[0].style.marginTop = '0'; out.push(h('p', 'sec', `下半身肌力　${M1.name}`), h('section', 'card', lg, h('p', 'sub', '跟力量日其他動作同一天做。兩組都做得滿、動作沒有跑掉，再換成下個月的做法。'))); }
  const t = h('table', 'tb2'); for (const [a, b, m, e] of P.week) t.append(h('tr', '', h('td', '', a), h('td', '', h('b', '', b), m ? `　${m}` : '', e ? h('div', 'sub', e) : ''))); out.push(h('p', 'sec', '一個星期怎麼安排'), h('section', 'card', t));
  out.push(h('p', 'sec', '為什麼這樣排'), h('section', 'card', h('ul', 'u', P.why.map(([a, b]) => h('li', '', h('b', '', a), '　' + b)))), h('p', 'sec', '要記得的事'), h('section', 'card', h('ul', 'u', P.notes.map((x) => h('li', '', x))))); return out;
}

/* ── 動作 ── */
function moves() {
  const out = [h('div', 'seg', ['在家', '外面', '力量'].map((c) => { const b = btn('', () => { cat = c; draw(); }, c); b.setAttribute('aria-pressed', c === cat); return b; }))], pre = { 在家: 'h', 外面: 'o', 力量: 's' }[cat];
  const sub = { 在家: '空手、襪子球、捲起來的報紙就能做。', 外面: '有人拋球的時候練。有擋網才用真的棒球。', 力量: '週一做 A，週五做 B。腿1 排在週一，腿2、腿3 排在週五。同一個動作有彈力帶和徒手兩種，挑一種做就好。' }[cat]; out.push(h('p', 'sub', sub)); out[1].style.margin = '0 2px 12px';
  out.push(h('div', 'gd', Object.keys(P.moves).filter((id) => id[0] === pre && M(id).video).map((id) => btn('', () => openMove(id), h('div', 'im', thumb(id), ic('play')), h('div', 'tx', h('em', '', M(id).no), M(id).t))))); return out;
}

/* ── 紀錄 ── */
function hb(cls, d, v, max) { const i = h('i'); i.style.width = v / max * 100 + '%'; return h('div', 'hb' + cls, h('span', '', md(d)), h('span', 'g', i), h('b', '', `${v}／${max}`)); }
function record() {
  const T = Object.keys(S.test).sort(), out = [h('h1', '', '練習紀錄'), h('p', 'sub', '紀錄只存在這支手機裡，換手機就看不到，要給教練看請按下面的按鈕。')]; out[1].style.marginBottom = '14px';
  const c = h('section', 'card', h('h2', '', '20 球測驗')); if (!T.length) c.append(h('p', 'how', '還沒有紀錄。每週六練習最後做一次，做完把數字填進去，這裡就會出現。'));
  else { c.append(h('p', 'opl', '20 球碰到幾球'), ...T.map((d) => hb('', d, S.test[d].hit, 20)), h('p', 'opl', '前 10 球，口袋有轉幾球'), ...T.map((d) => hb(' p', d, S.test[d].pk, 10))); } out.push(c);
  const a = h('section', 'card', h('h2', '', '做完的天數')), all = Object.keys(P.days); for (const m of [1, 2, 3]) { const L = all.filter((d) => +d.slice(5, 7) === m && items(d).length), k = L.filter(full).length, i = h('i'); i.style.width = k / L.length * 100 + '%'; const r = h('div', 'hb', h('span', '', P.menu[m].name), h('span', 'g', i), h('b', '', `${k}／${L.length}`)); a.append(r); } out.push(a);
  out.push(btn('btn navy', () => share(allText()), ic('send'), '把紀錄傳給教練'), h('p', 'sec', '拍影片給教練看'), h('section', 'card', h('p', 'how', P.film))); return out;
}
function dayText(d) { const L = items(d), p = prog(d), t = S.test[d]; return `${md(d)}（${wd(d)}）${dayTitle(d)}：${p.k === p.n ? `${p.n} 個動作都做完了` : `做了 ${p.k}／${p.n} 個動作`}${t ? `\n20 球測驗碰到 ${t.hit} 球，前 10 球口袋有轉 ${t.pk} 球` : ''}${p.k < p.n && p.k ? `\n做完的：${L.filter((i) => isDone(d, i)).map((i) => M(i.id).t).join('、')}` : ''}`; }
function allText() { const L = Object.keys(P.days).filter((d) => prog(d).k > 0), T = Object.keys(S.test).sort(); return `自主訓練紀錄\n${L.length ? L.slice(-14).map((d) => { const p = prog(d); return `${md(d)}（${wd(d)}）${dayTitle(d)} ${p.k}／${p.n}`; }).join('\n') : '還沒有做完的項目'}${T.length ? '\n20 球測驗：' + T.map((d) => `${md(d)} 碰到 ${S.test[d].hit}、口袋 ${S.test[d].pk}／10`).join('；') : ''}`; }
async function share(text) { if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e && e.name === 'AbortError') return; } } try { await navigator.clipboard.writeText(text); toast('文字已經複製，貼到 LINE 給教練就好'); } catch { openSheet('傳給教練', h('div', 'in', h('p', 'sub', '長按下面的文字複製，貼到 LINE 給教練。'), h('div', 'note', ...text.split('\n').map((x) => h('div', '', x))))); } }

/* ── 跟著練習 ── */
let tick = 0, ac = null;
const beep = (f, d = 0.16) => { try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); ac.resume?.(); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.25, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + d); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + d); } catch { /* 沒有聲音也沒關係 */ } };
function start(d, id) { const L = items(d); if (!$('sheet').hidden) closeSheet(); document.body.classList.add('lock'); $('run').hidden = false; step(d, Math.max(0, L.findIndex((i) => i.id === id)), true); }
function quit() { clearInterval(tick); stop(); $('run').hidden = true; $('run').replaceChildren(); document.body.classList.remove('lock'); draw(); }
function head(L, d, i) { const x = btn('', quit, ic('x')); x.setAttribute('aria-label', '離開練習'); return h('div', 'tp', x, h('div', 'sg', L.map((it, j) => h('i', j === i ? 'c' : isDone(d, it) ? 'd' : ''))), h('span', '', i < L.length ? `${i + 1}／${L.length}` : '')); }
function picker(name, sub, val, max, on) { const g = h('div', 'nb'), paint = () => { for (const b of g.children) b.setAttribute('aria-pressed', val !== null && +b.textContent === val); }; for (let n = 0; n <= max; n++) g.append(btn('', () => { val = n; paint(); on(n); }, String(n))); paint(); return h('div', 'q', h('p', '', name), h('small', '', sub), g); }
function step(d, i, auto) {
  clearInterval(tick); const L = items(d), e = $('run'); if (i >= L.length) return finish(d);
  const it = L[i], m = M(it.id), last = i === L.length - 1, body = h('div', 'bd'), inn = h('div', 'in'), prev = btn('btn pv', () => step(d, i - 1, true), ic('l'), '上一個'); if (i === 0) prev.disabled = prev.hidden = true; const test = { hit: null, pk: null, ...(S.test[d] || {}) };
  const next = btn('btn or', () => { if (it.id === 'G') { S.test[d] = test; dayS(d).G = 1; } else dayS(d)[it.id] = it.sets; save(); step(d, i + 1, true); }, last ? '全部做完了' : '做完了，下一個');
  inn.append(h('h2', '', h('em', '', m.no), m.t), h('p', 'dose', dose(it)));
  if (it.id === 'G') { const ok = () => { next.disabled = test.hit === null || test.pk === null; next.textContent = next.disabled ? '先點兩個數字' : last ? '存起來' : '存起來，下一個'; }; inn.append(h('p', 'how', m.how), h('div', 'look', h('b', '', '看這裡'), m.look), h('div', 'ts', picker('20 球碰到幾球', '擦到也算碰到', test.hit, 20, (v) => { test.hit = v; ok(); }), picker('前 10 球，口袋有轉幾球', '請拋球的人幫忙看', test.pk, 10, (v) => { test.pk = v; ok(); }))); inn.querySelector('.ts').style.marginTop = '14px'; ok(); }
  else {
    if (m.cue) inn.append(h('div', 'cu2', m.cue)); const st = h('div', 'sets'); const paint = () => st.replaceChildren(...Array.from({ length: it.sets }, (_, k) => { const on = setsOf(d, it) > k, b = btn('', () => { dayS(d)[it.id] = on && setsOf(d, it) === k + 1 ? k : k + 1; save(); paint(); }, on ? '✓ ' : '', `第 ${k + 1} ${it.word}`); b.setAttribute('aria-pressed', on); return b; })); paint();
    if (it.unit === '秒') { const n = h('b', '', String(it.reps)), b = btn('btn navy', () => { clearInterval(tick); let left = it.reps; n.textContent = left; beep(660); const t0 = Date.now(); b.textContent = '重新算'; tick = setInterval(() => { const r = Math.max(0, it.reps - Math.floor((Date.now() - t0) / 1000)); if (r !== left) { left = r; n.textContent = r; if (r > 0 && r <= 3) beep(660, 0.1); if (r === 0) { beep(990, 0.5); clearInterval(tick); b.textContent = '換邊再來一次'; } } }, 120); }, `開始算 ${it.reps} 秒`); inn.append(h('div', 'tm', n, b)); }
    inn.append(st, ...info(it.id)); if (it.id === 'T') inn.append(btn('btn', () => openMove('oC'), ic('play'), '看外角怎麼打')); if (/h(4|5|6|7)$/.test(it.id)) inn.append(h('p', 'sub', '旁邊不要站人。'));
  }
  if (m.video) { const p = player(it.id, { auto }); body.append(h('div', 'vw', p.box), p.bar); } else stop();
  body.append(inn); e.replaceChildren(head(L, d, i), body, h('div', 'ft', prev, next)); body.scrollTop = 0;
}
function finish(d) { stop(); const L = items(d), p = prog(d), all = p.k === p.n, e = $('run'), k = h('div', 'bd', h('div', 'fin', h('div', 'ic', ic('ok')), h('h1', '', all ? '今天練完了' : '先到這裡'), h('p', 'how', all ? `${p.n} 個動作都做完了。` : `做完 ${p.k} 個，還有 ${p.n - p.k} 個沒做：${L.filter((i) => !isDone(d, i)).map((i) => M(i.id).t).join('、')}。`), h('div', '', btn('btn or', () => share(dayText(d)), ic('send'), '傳給教練'), btn('btn', quit, '回到課表')))); k.querySelector('.btn').parentNode.style.marginTop = '24px'; e.replaceChildren(head(L, d, L.length), k); }

/* ── 畫面 ── */
const TABS = [['today', '今天', 'home', today], ['plan', '課表', 'cal', plan], ['moves', '動作', 'run', moves], ['rec', '紀錄', 'rec', record]];
function draw(top) { const t = TABS.find((x) => x[0] === TAB); app.replaceChildren(...t[3]()); $('tb').replaceChildren(...TABS.map(([k, n, i]) => { const b = btn('', () => { TAB = k; if (k === 'today') sel = P.days[TODAY] ? TODAY : sel; draw(true); }, ic(i), n); if (k === TAB) b.setAttribute('aria-current', 'page'); return b; })); if (top) scrollTo(0, 0); }
function gate(t, s) {
  const i = h('input', 'pst'); i.type = 'text'; i.placeholder = '把教練傳的連結貼在這裡'; i.setAttribute('aria-label', '課表連結'); i.autocapitalize = 'off'; i.autocomplete = 'off'; i.spellcheck = false;
  const go = btn('btn or', () => { const m = /#([\w-]{20,44})/.exec(i.value) || /^\s*([\w-]{20,44})\s*$/.exec(i.value); if (!m) return toast('找不到課表代碼，請把整段連結複製再貼一次'); location.hash = m[1]; location.reload(); }, '打開課表'); go.style.marginTop = '10px';
  app.replaceChildren(h('section', 'card', h('h1', '', t), h('p', 'how', s), i, go));
}

(async () => {
  try {
    const q = new URLSearchParams(location.search), last = (() => { try { return localStorage.getItem('my:last'); } catch { return ''; } })(), token = location.hash.slice(1) || last || '';
    if (!/^[\w-]{20,44}$/.test(token)) return gate('請用教練給的連結打開', '這一頁是個人課表，要從教練傳給你的連結或課表 PDF 上的 QR Code 進來。');
    const enc = new TextEncoder(), sha = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s))), id = [...await sha('id|' + token)].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join('');
    const r = await fetch(`d/${id}.bin`, { cache: 'no-cache' }); if (!r.ok) return gate('找不到這份課表', '連結可能沒有複製完整，請再點一次教練傳的連結。');
    const buf = new Uint8Array(await r.arrayBuffer()), key = await crypto.subtle.importKey('raw', await sha('key|' + token), 'AES-GCM', false, ['decrypt']);
    P = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.subarray(0, 12) }, key, buf.subarray(12))));
    KEY = 'my:' + id; try { localStorage.setItem('my:last', token); S = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* 沒有儲存空間 */ } S = { done: {}, test: {}, opt: {}, ...(S || {}) };
    TODAY = /^\d{4}-\d\d-\d\d$/.test(q.get('d') || '') ? q.get('d') : iso(new Date()); sel = P.days[TODAY] ? TODAY : ''; mon = P.days[TODAY] ? +TODAY.slice(5, 7) : 1; $('who').textContent = `${P.who}　${P.coach}`; $('hdr').textContent = `${md(TODAY)}（${wd(TODAY)}）`; document.title = '自主訓練課表';
    $('tb').hidden = false; draw(true); const q0 = q.get('m'); if (P.moves[q0]?.video) openMove(q0); $('sheet').addEventListener('click', (e) => { if (e.target === $('sheet')) closeSheet(); }); addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!$('sheet').hidden) closeSheet(); else if (!$('run').hidden) quit(); } });
    addEventListener('hashchange', () => location.reload()); document.addEventListener('visibilitychange', () => { if (!document.hidden && !q.get('d') && iso(new Date()) !== TODAY) location.reload(); });
  } catch (e) { console.error(e); gate('課表打不開', '請把這一頁關掉，再點一次教練傳的連結。如果還是一樣，請告訴教練。'); }
})();
})();
