// 港湖訓練・教練後台：開通學員 → 看前測、標問題 → 系統建議動作和課表 → 發給家長；逐動作回饋；後測比較；訊息
(function () {
  const G = window.GH, C = window.GHCourses, sb = G.sb, esc = G.esc, md = G.md, WD = G.WD;
  C.setMoves(window.GH_MOVES);
  const q = s => document.querySelector(s), qa = s => Array.from(document.querySelectorAll(s));
  const I = {
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', l: '<path d="m15 5-7 7 7 7"/>', r: '<path d="m9 5 7 7-7 7"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    cam: '<rect x="2" y="5" width="14" height="14" rx="2"/><path d="m16 10 6-3v10l-6-3"/>', spark: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/>',
    circle: '<circle cx="12" cy="12" r="7.5"/>', arrow: '<path d="M5 19 19 5M10 5h9v9"/>', line: '<path d="M5 19 19 5"/>', undo: '<path d="M8 5 4 9l4 4"/><path d="M4 9h10a5 5 0 0 1 0 10h-3"/>', warn: '<path d="M12 4 3 20h18z"/><path d="M12 10v4M12 17v.5"/>'
  };
  const ic = (k, sz) => `<svg class="i" viewBox="0 0 24 24"${sz ? ` style="width:${sz}px;height:${sz}px"` : ''}>${I[k]}</svg>`;
  const toast = G.toast;
  const LV_AGE = { U8: 8, U10: 10, U12: 12, U15: 14, U18: 17 };
  const PN = { pre: '前測', post: '後測', check: '動作' };

  let USER = null, ME = null, TAB = 'wait', VIEW = null, FORM = null;
  let DATA = { players: [], subs: [], reports: [], msgs: [], enroll: [], tests: [], plans: [] };

  /* ---------- 登入與身分 ---------- */
  async function boot() {
    const { data: { user } } = await sb.auth.getUser(); USER = user;
    q('#hdBtn').hidden = !USER; q('#hdBtn').onclick = async () => { await sb.auth.signOut(); location.reload(); };
    if (!USER) return vLogin();
    const { data } = await sb.from('pp_staff').select('name').eq('user_id', USER.id).maybeSingle();
    ME = data ? data.name : null;
    if (!ME) return vClaim();
    q('#hdSub').textContent = ME + ' 教練';
    await loadData(); render();
  }
  function vLogin(msg) {
    q('#v').innerHTML = `<h1>教練登入</h1><p class="sub">和家長版用同一種帳號；第一次用要先在家長版註冊。</p><div class="card">
      <label class="f" for="em">Email</label><input type="email" id="em" autocomplete="email"><label class="f" for="pw">密碼</label><input type="password" id="pw" autocomplete="current-password">
      <div class="err" id="err">${esc(msg || '')}</div><button class="btn or" id="go">登入</button></div><a class="btn ghost" href="./" style="text-decoration:none">到家長版註冊</a>`;
    q('#go').onclick = async () => { const { error } = await sb.auth.signInWithPassword({ email: q('#em').value.trim(), password: q('#pw').value }); if (error) { q('#err').textContent = G.errText(error); return; } boot(); };
  }
  function vClaim() {
    q('#v').innerHTML = `<h1>開通教練身分</h1><p class="sub">輸入行政給你的「教練認領碼」（只能用一次）。</p><div class="card">
      <label class="f" for="cd">教練認領碼</label><input type="text" id="cd" autocomplete="off" autocapitalize="characters" placeholder="GH-XXXX-XXXX">
      <label class="f" for="nm">你的名字（家長會看到）</label><input type="text" id="nm" maxlength="40" placeholder="例如：陳建廷">
      <div class="err" id="err"></div><button class="btn or" id="go">開通</button></div>`;
    q('#go').onclick = async () => {
      const { data, error } = await sb.rpc('pp_claim_staff', { code: q('#cd').value.trim().toUpperCase(), display_name: q('#nm').value.trim() });
      if (error || !data) { q('#err').textContent = error ? G.errText(error) : '認領碼不對，或已經用過了'; return; }
      toast('已開通教練身分'); boot();
    };
  }

  /* ---------- 資料 ---------- */
  async function loadData() {
    const [p, s, r, m, e, t, pl] = await Promise.all([
      sb.from('pp_players').select('*').order('created_at'),
      sb.from('pp_submissions').select('*').order('created_at'),
      sb.from('pp_reports').select('*').order('created_at', { ascending: false }),
      sb.from('pp_messages').select('*').order('created_at'),
      sb.from('pp_enroll').select('*').order('created_at'),
      sb.from('pp_tests').select('*').order('created_at'),
      sb.from('pp_plans').select('id,player_id,report_id,start,weeks,focus,created_at').order('created_at')
    ]);
    const bad = [p, s, r, m, e, t, pl].find(x => x.error); if (bad) toast('資料讀取失敗：' + G.errText(bad.error));
    DATA = { players: p.data || [], subs: s.data || [], reports: r.data || [], msgs: m.data || [], enroll: e.data || [], tests: t.data || [], plans: pl.data || [] };
  }
  const pOf = id => DATA.players.find(x => x.id === id) || {};
  const age = p => { if (!p.birth) return LV_AGE[p.level] || 12; const [y, m] = p.birth.split('-').map(Number), n = new Date(); let a = n.getFullYear() - y; if (n.getMonth() + 1 < m) a--; return a > 4 && a < 40 ? a : (LV_AGE[p.level] || 12); };
  const enrOf = pid => { const t = G.today(); return DATA.enroll.filter(e => e.player_id === pid && e.active && e.until >= t).pop() || null; };
  const planEnd = pl => G.fmt(G.addDays(G.parseD(pl.start), pl.weeks * 7 - 1));
  // 這位學員現在走到哪：[排序, 說明, 顏色]
  function where(p) {
    const e = enrOf(p.id), subs = DATA.subs.filter(s => s.player_id === p.id), ts = DATA.tests.filter(t => t.player_id === p.id), pl = DATA.plans.filter(x => x.player_id === p.id).pop(), td = G.today();
    if (subs.some(s => s.status !== 'done')) return [0, '有影片要看', 'hot'];
    if (!e) return [pl || ts.length ? 6 : 1, pl || ts.length ? '課程已結束' : '還沒開通', pl || ts.length ? '' : 'hot'];
    if (pl) {
      const post = ts.filter(t => t.phase === 'post' && t.created_at > pl.created_at).pop();
      if (post) return [4, '後測完成，可以排下一期', 'ok'];
      if (td > planEnd(pl)) return [2, '課表練完了，等後測', 'hot'];
      const w = Math.floor((G.parseD(td) - G.parseD(pl.start)) / 864e5 / 7) + 1; return [5, w < 1 ? `課表 ${md(pl.start)} 開始` : `第 ${w} 週，共 ${pl.weeks} 週`, 'ok'];
    }
    return ts.length ? [3, '有前測，還沒排課表', 'hot'] : [3, '等家長做前測', ''];
  }

  /* ---------- 列表 ---------- */
  function render() {
    if (VIEW && VIEW.t === 'sub') { const s = DATA.subs.find(x => x.id === VIEW.id); return s ? (s.purpose === 'check' ? vCheck(s) : detail(s)) : back(); }
    if (VIEW && VIEW.t === 'player') return vPlayer(VIEW.id);
    if (VIEW && VIEW.t === 'chat') return chat(VIEW.id);
    const wait = DATA.subs.filter(s => s.status !== 'done'), done = DATA.subs.filter(s => s.status === 'done').reverse();
    const threads = DATA.players.map(p => { const ms = DATA.msgs.filter(m => m.player_id === p.id); return { p, ms, un: ms.filter(m => m.sender === 'parent' && !m.read_coach).length, last: ms[ms.length - 1] }; }).filter(t => t.ms.length).sort((a, b) => (b.last.created_at > a.last.created_at ? 1 : -1));
    const nU = threads.reduce((a, t) => a + t.un, 0);
    const row = s => { const p = pOf(s.player_id), mv = s.purpose === 'check' ? (G.MOVES[s.move_id] || {}).name : s.kind; return `<button class="row" data-sub="${s.id}"><span class="av">${esc((p.name || '?').slice(0, 1))}</span><span class="b"><b>${esc(p.name || '')}</b><span class="m">${age(p)} 歲，${md(s.created_at)} 上傳</span>${s.note ? `<span class="n">「${esc(s.note)}」</span>` : ''}</span><span class="k ${s.purpose === 'post' ? 'p' : s.purpose === 'check' ? 'c' : ''}">${PN[s.purpose] || '前測'}<small>${esc(mv)}</small></span></button>`; };
    const ps = DATA.players.map(p => ({ p, w: where(p) })).sort((a, b) => a.w[0] - b.w[0]);
    q('#v').innerHTML = `<div class="seg3 four">${[['wait', `待看 ${wait.length}`], ['pl', '學員'], ['done', '已回覆'], ['chat', `訊息${nU ? `<i>${nU}</i>` : ''}`]].map(([k, n]) => `<button data-tab="${k}" class="${TAB === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      ${TAB === 'wait' ? (wait.length ? wait.map(row).join('') : '<div class="empty"><b>目前沒有待看的影片</b>家長送出前測、後測，或拍動作回來問，都會出現在這裡。</div>') : ''}
      ${TAB === 'pl' ? (ps.length ? ps.map(({ p, w }) => `<button class="row" data-pl="${p.id}"><span class="av">${esc(p.name.slice(0, 1))}</span><span class="b"><b>${esc(p.name)}</b><span class="m">${age(p)} 歲${p.level ? '，' + esc(p.level) : ''}${p.hand ? '，' + esc(p.hand) : ''}</span></span><span class="st ${w[2]}">${esc(w[1])}</span></button>`).join('') : '<div class="empty"><b>還沒有學員</b>家長註冊並新增球員以後，會出現在這裡等你開通。</div>') : ''}
      ${TAB === 'done' ? (done.length ? done.map(row).join('') : '<div class="empty"><b>還沒有回覆過</b></div>') : ''}
      ${TAB === 'chat' ? (threads.length ? threads.map(t => `<button class="row" data-chat="${t.p.id}"><span class="av">${esc(t.p.name.slice(0, 1))}</span><span class="b"><b>${esc(t.p.name)}${t.un ? ` <span class="k" style="background:var(--red);color:#fff">${t.un}</span>` : ''}</b><span class="n">${t.last.sender === 'coach' ? '你：' : ''}${esc(t.last.body)}</span></span></button>`).join('') : '<div class="empty"><b>還沒有訊息</b></div>') : ''}
      <button class="btn ghost" id="rf" style="margin-top:10px">重新整理</button>`;
    qa('[data-tab]').forEach(b => b.onclick = () => { TAB = b.dataset.tab; render(); });
    qa('[data-sub]').forEach(b => b.onclick = () => open({ t: 'sub', id: b.dataset.sub }));
    qa('[data-pl]').forEach(b => b.onclick = () => open({ t: 'player', id: b.dataset.pl }));
    qa('[data-chat]').forEach(b => b.onclick = () => open({ t: 'chat', id: b.dataset.chat }));
    q('#rf').onclick = async () => { await loadData(); render(); toast('已更新'); };
  }
  function open(v) { FORM = null; VIEW = v; render(); window.scrollTo(0, 0); }
  function back() { open(null); }
  const bk = () => `<button class="btn ghost" id="bk" style="margin-bottom:12px">${ic('l', 18)}回列表</button>`;
  const head = (p, tag) => `<div class="card who"><span class="av">${esc((p.name || '?').slice(0, 1))}</span><div style="flex:1"><b style="font-size:17px">${esc(p.name)}</b><div class="mut">${age(p)} 歲${p.level ? '，' + esc(p.level) : ''}${p.hand ? '，' + esc(p.hand) : ''}${p.team ? '，' + esc(p.team) : ''}</div></div>${tag || ''}</div>`;

  /* ---------- 底部視窗 ---------- */
  function sheet(title, body) { q('#shp').innerHTML = `<div class="x"><b>${esc(title)}</b><button id="shx" aria-label="關閉">${ic('x')}</button></div>${body}`; q('#sh').classList.add('on'); q('#shx').onclick = closeSheet; }
  function closeSheet() { q('#sh').classList.remove('on'); q('#shp').innerHTML = ''; }
  q('#sh').onclick = e => { if (e.target.id === 'sh') closeSheet(); };
  const showMove = (id, p) => sheet((G.MOVES[id] || {}).name || '動作', G.moveHTML(id, p && p.hand));
  function bindMoves(p) { qa('#v [data-v]').forEach(b => b.onclick = () => showMove(b.dataset.v, p)); }

  /* ---------- 學員 ---------- */
  async function vPlayer(pid) {
    const p = pOf(pid), e = enrOf(pid), pl = DATA.plans.filter(x => x.player_id === pid).pop(), ts = DATA.tests.filter(t => t.player_id === pid), subs = DATA.subs.filter(s => s.player_id === pid).slice().reverse(), w = where(p);
    if (!FORM || FORM.pid !== pid) FORM = { pid, weeks: 4, start: G.today() };
    const F = FORM, until = G.fmt(G.addDays(G.parseD(F.start), F.weeks * 7 + 13));
    const kinds = [...new Set(ts.map(t => t.kind))];
    q('#v').innerHTML = `${bk()}${head(p, `<span class="st ${w[2]}">${esc(w[1])}</span>`)}
      <div class="sec">線上課程</div><div class="card">${e ? `<b>${esc(e.plan)}</b><div class="mut">${md(e.start)} 到 ${md(e.until)} 可以送影片</div><div class="g2" style="margin-top:10px"><button class="btn" id="ext">延長 2 週</button><button class="btn ghost" id="stop">停止課程</button></div>`
        : `<div class="mut" style="margin-bottom:8px">收到報名後再開通。開通後家長就能做前測、送影片。</div><div class="chips">${[4, 8, 12].map(n => `<button data-wk="${n}" class="${F.weeks === n ? 'on' : ''}">${n} 週</button>`).join('')}</div>
          <label class="f" for="es">從哪天開始</label><input type="date" id="es" value="${F.start}"><div class="mut" style="margin-top:8px">可以用到 ${md(until)}，多留兩週做前測和後測。</div><button class="btn or" id="opn" style="margin-top:10px">${ic('check', 18)}開通 ${F.weeks} 週線上課</button>`}</div>
      <div class="sec">現在的課表</div><div class="card" id="plbox">${pl ? `<b>${esc((G.CP[(DATA.reports.find(r => r.id === pl.report_id) || {}).kind] || {})[pl.focus] ? pl.focus : pl.focus || '課表')}</b><div class="mut">${md(pl.start)} 到 ${md(planEnd(pl))}，共 ${pl.weeks} 週</div><div id="rate" class="mut">完成率計算中…</div>` : '<div class="mut">還沒有課表。看完前測影片就可以排。</div>'}</div>
      ${kinds.map(k => { const a = ts.filter(t => t.kind === k), l = a[a.length - 1], f = a.length > 1 ? a[a.length - 2] : null; return `<div class="sec">${k}的數字</div><div class="card">${f ? G.compareTable(G.compare(k, f.data, l.data)) : numList(k, l)}${l.data.pain ? `<div class="alert">${ic('warn', 18)}<div>家長說會痛：${esc(l.data.pain)}</div></div>` : ''}<div class="mut" style="margin-top:8px">${f ? `${md(f.created_at)} 和 ${md(l.created_at)}` : md(l.created_at)} 在家自己量的</div></div>`; }).join('')}
      <div class="sec">家裡的器材</div><div class="card mut">${(p.gear || []).length ? p.gear.map(k => (C.GEAR.find(g => g.k === k) || { n: k }).n).join('、') : '還沒填，課表會只用徒手、毛巾和寶特瓶'}</div>
      ${subs.length ? `<div class="sec">送過的影片</div>${subs.slice(0, 12).map(s => `<button class="row" data-sub="${s.id}"><span class="b"><b>${PN[s.purpose] || '前測'}，${esc(s.purpose === 'check' ? (G.MOVES[s.move_id] || {}).name : s.kind)}</b><span class="m">${md(s.created_at)}${s.status === 'done' ? '，已回覆' : '，還沒看'}</span></span>${ic('r', 18)}</button>`).join('')}` : ''}
      <button class="btn navy" id="ch" style="margin-top:12px">傳訊息給家長</button>`;
    q('#bk').onclick = back; q('#ch').onclick = () => open({ t: 'chat', id: pid });
    qa('[data-sub]').forEach(b => b.onclick = () => open({ t: 'sub', id: b.dataset.sub }));
    qa('[data-wk]').forEach(b => b.onclick = () => { F.weeks = +b.dataset.wk; render(); });
    if (q('#es')) q('#es').onchange = x => { F.start = x.target.value || F.start; render(); };
    const run = async (btn, fn, ok) => { btn.disabled = true; const { error } = await fn(); if (error) { toast(G.errText(error)); btn.disabled = false; return false; } await loadData(); toast(ok); return true; };
    if (q('#opn')) q('#opn').onclick = async x => {
      if (await run(x.currentTarget, () => sb.from('pp_enroll').insert({ player_id: pid, plan: `${F.weeks} 週線上課`, weeks: F.weeks, start: F.start, until }), '已開通')) {
        await sb.from('pp_messages').insert({ player_id: pid, sender: 'coach', sender_name: ME, body: `${p.name}的線上課程開通了，${md(F.start)} 到 ${md(until)}。先到首頁做「前測」，我看完影片就會排課表。` }); FORM = null; await loadData(); render();
      }
    };
    if (q('#ext')) q('#ext').onclick = async x => { if (await run(x.currentTarget, () => sb.from('pp_enroll').update({ until: G.fmt(G.addDays(G.parseD(e.until), 14)) }).eq('id', e.id), '已延長 2 週')) render(); };
    if (q('#stop')) q('#stop').onclick = async x => { const b = x.currentTarget; if (!confirm(`停止 ${p.name} 的線上課程？家長還是看得到以前的報告和課表，但不能再送影片。`)) return; if (await run(b, () => sb.from('pp_enroll').update({ active: false }).eq('id', e.id), '已停止')) render(); };
    if (pl) {
      const [a, b] = await Promise.all([sb.from('pp_plans').select('days').eq('id', pl.id).maybeSingle(), sb.from('pp_done').select('day,idx').eq('player_id', pid).gte('day', pl.start)]);
      const days = (a.data && a.data.days) || {}, td = G.today(); let all = 0, ok = 0; const set = new Set((b.data || []).map(x => x.day + '|' + x.idx));
      Object.keys(days).forEach(d => { if (d <= td && days[d].type === 'home') days[d].items.forEach((_, i) => { all++; if (set.has(d + '|' + i)) ok++; }); });
      if (q('#rate')) q('#rate').innerHTML = all ? `到今天為止做了 ${ok} 個動作，應該要做 ${all} 個<div class="bar"><i style="width:${Math.round(ok / all * 100)}%"></i></div>` : '還沒開始';
    }
  }
  const numList = (k, t) => `<div class="nums">${G.TESTS[k].filter(x => t.data[x.k] != null).map(x => `<div><b class="num">${esc(t.data[x.k])}</b><span>${x.u}</span><small>${esc(x.n)}</small></div>`).join('') || '<span class="mut">沒有填數字</span>'}</div>`;

  /* ---------- 影片＋擷取畫面＋畫重點（前後測和動作回饋共用） ---------- */
  async function videoBox(s, F) {
    const frameUrl = F.frame || (F.framePath ? await G.signedUrl('pp-frames', F.framePath) : null);
    return `<div class="card">${s.video_path ? `<video id="vd" controls playsinline muted></video><div class="ctl"><button data-sp="0.25">0.25×</button><button data-sp="0.5">0.5×</button><button data-sp="1" class="on">1×</button><button data-st="-1" aria-label="上一格">${ic('l', 16)}</button><button data-st="1" aria-label="下一格">${ic('r', 16)}</button></div>
      <button class="btn" id="cap">${ic('cam', 18)}擷取這一格，畫重點</button>` : '<div class="empty">家長已經刪除這支影片。</div>'}
      ${frameUrl ? `<div class="frame"><img src="${esc(frameUrl)}" alt="擷取的畫面"><button id="nof">不用這張</button></div>` : ''}</div>`;
  }
  function bindVideo(s, F, again) {
    const v = q('#vd');
    if (v) { v.crossOrigin = 'anonymous'; G.signedUrl('pp-uploads', s.video_path).then(u => { if (u) v.src = u; else v.outerHTML = '<div class="empty">影片打不開（可能已被家長刪除）</div>'; }); }
    qa('[data-sp]').forEach(b => b.onclick = () => { if (!v) return; v.playbackRate = +b.dataset.sp; qa('[data-sp]').forEach(x => x.classList.toggle('on', x === b)); });
    qa('[data-st]').forEach(b => b.onclick = () => { if (!v) return; v.pause(); v.currentTime = Math.max(0, v.currentTime + (+b.dataset.st) / 30); });
    if (q('#cap')) q('#cap').onclick = () => {
      if (!v || !v.videoWidth) { toast('影片還沒載入好'); return; }
      v.pause();
      const w = Math.min(960, v.videoWidth), h = Math.round(v.videoHeight * w / v.videoWidth), c = document.createElement('canvas');
      c.width = w; c.height = h;
      try { c.getContext('2d').drawImage(v, 0, 0, w, h); c.getContext('2d').getImageData(0, 0, 1, 1); } catch (e) { toast('這支影片不能擷取畫面'); return; }
      F.vt = v.currentTime; drawSheet(c, bl => { F.frameBlob = bl; F.frame = URL.createObjectURL(bl); again(); toast('家長會看到這張圖'); });
    };
    if (q('#nof')) q('#nof').onclick = () => { F.frame = null; F.frameBlob = null; F.framePath = null; again(); };
    if (v && F.vt) v.addEventListener('loadedmetadata', () => { v.currentTime = F.vt; }, { once: true });
  }
  function drawSheet(base, done) {
    let tool = 'circle', shapes = [], cur = null;
    sheet('畫重點', `<canvas id="dw" width="${base.width}" height="${base.height}"></canvas><div class="ctl">${[['circle', '圈'], ['arrow', '箭頭'], ['line', '直線']].map(([k, n]) => `<button data-tl="${k}" class="${k === tool ? 'on' : ''}">${ic(k, 18)}${n}</button>`).join('')}<button id="un">${ic('undo', 18)}復原</button></div><p class="mut" style="text-align:center;margin:8px 0">用手指在圖上拉一下</p><button class="btn or" id="dn">${ic('check', 18)}用這張</button>`);
    const cv = q('#dw'), g = cv.getContext('2d'), lw = Math.max(4, base.width / 130);
    const one = (s, w, c) => {
      g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath();
      if (s.k === 'circle') g.ellipse((s.x + s.X) / 2, (s.y + s.Y) / 2, Math.abs(s.X - s.x) / 2, Math.abs(s.Y - s.y) / 2, 0, 0, 7);
      else { g.moveTo(s.x, s.y); g.lineTo(s.X, s.Y); if (s.k === 'arrow') { const a = Math.atan2(s.Y - s.y, s.X - s.x), L = lw * 5; [2.6, -2.6].forEach(d => { g.moveTo(s.X, s.Y); g.lineTo(s.X + Math.cos(a + d) * L, s.Y + Math.sin(a + d) * L); }); } }
      g.stroke();
    };
    const paint = () => { g.drawImage(base, 0, 0); shapes.concat(cur || []).forEach(s => { one(s, lw * 1.9, 'rgba(255,255,255,.9)'); one(s, lw, '#FE7F2D'); }); };
    const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
    cv.onpointerdown = e => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* 忽略 */ } const [x, y] = at(e); cur = { k: tool, x, y, X: x, Y: y }; };
    cv.onpointermove = e => { if (!cur) return; [cur.X, cur.Y] = at(e); paint(); };
    cv.onpointerup = cv.onpointercancel = () => { if (cur && Math.hypot(cur.X - cur.x, cur.Y - cur.y) > 12) shapes.push(cur); cur = null; paint(); };
    qa('[data-tl]').forEach(b => b.onclick = () => { tool = b.dataset.tl; qa('[data-tl]').forEach(x => x.classList.toggle('on', x === b)); });
    q('#un').onclick = () => { shapes.pop(); paint(); };
    q('#dn').onclick = () => cv.toBlob(bl => { if (!bl) { toast('存不起來，請再試一次'); return; } closeSheet(); done(bl); }, 'image/jpeg', 0.78);
    paint();
  }
  async function uploadFrame(F, pid, rid) {
    if (!F.frameBlob) return F.framePath || null;
    const path = `${pid}/${rid}.jpg`, up = await sb.storage.from('pp-frames').upload(path, F.frameBlob, { contentType: 'image/jpeg', upsert: true });
    if (up.error) throw up.error; return path;
  }
  // 推薦動作：系統先選好，教練可以點掉或加
  function pickStrip(ids, sel) { return `<div class="recs">${ids.map(i => `<div class="rec ${sel.includes(i) ? 'on' : ''}"><button data-v="${i}" aria-label="看動畫"><img loading="lazy" alt="" src="${G.poster(i)}"></button><button data-sel="${i}"><span class="ck">${ic('check', 13)}</span>${esc(G.MOVES[i].name)}</button></div>`).join('')}</div>`; }

  /* ---------- 前測、後測：看片、標問題、系統建議、排課 ---------- */
  async function detail(s) {
    const p = pOf(s.player_id), CPK = G.CP[s.kind] || {}, prio = C.PRI[s.kind].filter(k => CPK[k]), LOOK = {}; ((window.CHECKPOINTS || {})[s.kind] || []).forEach(c => { LOOK[c.key] = c; });
    const t = DATA.tests.find(x => x.id === s.test_id) || null, post = s.purpose === 'post';
    const pre = post && t ? DATA.tests.filter(x => x.player_id === p.id && x.kind === t.kind && x.created_at < t.created_at).pop() : null, preSub = pre && DATA.subs.find(x => x.test_id === pre.id), preRep = pre && DATA.reports.find(r => r.test_id === pre.id);
    const rep = DATA.reports.find(r => r.submission_id === s.id) || null, pain = t && t.data.pain;
    if (!FORM || FORM.id !== s.id) {
      const d = G.parseD(G.today());
      FORM = { id: s.id, problems: rep ? rep.problems.slice() : [], focus: rep ? rep.focus : '', note: rep ? rep.note : '', frame: null, framePath: rep ? rep.frame_path : null, moves: rep ? (rep.moves || []).slice() : null,
        start: G.fmt(G.addDays(d, (8 - d.getDay()) % 7 || 7)), weeks: 4, days: (p.practice_days || [1, 3, 5]).slice(), withPlan: !post && !pain, plan: null, swap: {} };
    }
    const F = FORM;
    if (F.problems.length && !F.problems.includes(F.focus)) F.focus = prio.find(k => F.problems.includes(k)) || F.problems[0];
    if (!F.problems.length) F.focus = '';
    const recs = [...new Set(F.problems.flatMap((k, i) => C.recommend(s.kind, k, k === F.focus ? 5 : 3)))];
    if (F.moves === null && recs.length) F.moves = C.recommend(s.kind, F.focus, 3);
    const sel = F.moves || [];
    if (F.withPlan && F.focus && F.days.length) F.plan = buildPlan(p, s.kind, F); else F.plan = null;
    const prev = F.plan ? (() => {
      const ds = Object.keys(F.plan).sort(), wk = {}; ds.forEach(d => { const w = Math.floor((G.parseD(d) - G.parseD(F.start)) / 864e5 / 7) + 1; (wk[w] = wk[w] || []).push(d); });
      return `<div class="prev"><div class="h">共 ${ds.filter(d => F.plan[d].type === 'home').length} 天在家練。動作可以點開看，也可以換掉</div>
        ${Object.keys(wk).map(w => `<div class="wk">第 ${w} 週：${C.STAGE[(w - 1) % 4]}</div>${wk[w].map(d => { const x = F.plan[d]; return `<details class="day"><summary><span class="dd">${md(d)}（${WD[G.parseD(d).getDay()]}）</span><span class="t">${esc(x.title)}</span><span class="c">${x.items.length ? `${x.items.length} 個，${x.min} 分` : ''}</span></summary>${x.items.map(it => `<div class="it2"><button data-v="${it.video}" aria-label="看動畫"><img loading="lazy" alt="" src="${G.poster(it.video)}"></button><div><b>${esc(it.name)}</b><span>${esc(it.sets)} 組，每組 ${esc(it.reps)} 下${it.aux ? '，用' + esc(it.aux) : ''}</span></div><button class="sw" data-sw="${it.orig}">換掉</button></div>`).join('') || '<div class="it"><span>跟著球隊練</span></div>'}</details>`; }).join('')}`).join('')}</div>`;
    })() : '';
    const vb = await videoBox(s, F); if (FORM !== F) return; let n = 1;
    q('#v').innerHTML = `${bk()}${head(p, `<span class="k ${post ? 'p' : ''}">${PN[s.purpose] || '前測'}<small>${esc(s.kind)}</small></span>`)}
      ${pain ? `<div class="alert">${ic('warn', 20)}<div><b>家長說會痛：${esc(pain)}</b><br>先不要排課表，請家長確認狀況，痛超過一天先看醫生。</div></div>` : ''}
      ${s.note ? `<div class="quote">家長：「${esc(s.note)}」</div>` : ''}
      ${rep ? `<div class="ok">${ic('check', 16)}已經在 ${md(rep.created_at)} 發給家長了。改了再發會新增一份。</div>` : ''}
      ${t ? `<div class="sec"><span>${n++}</span>${post && pre ? '前測和後測的數字' : '在家量的數字'}</div><div class="card">${post && pre ? G.compareTable(G.compare(s.kind, pre.data, t.data)) : numList(s.kind, t)}</div>` : ''}
      <div class="sec"><span>${n++}</span>看影片</div>${preSub && preSub.video_path ? `<button class="btn" id="cmp" style="margin-bottom:8px">跟 ${md(preSub.created_at)} 的前測放在一起看</button>` : ''}${vb}
      <div class="sec"><span>${n++}</span>看到的問題（可以選好幾個）</div>${preRep ? `<div class="mut" style="margin:-2px 2px 8px">前測的問題：${preRep.problems.map(esc).join('、') || '沒有'}。這次沒勾的，家長會看到「改善了」。</div>` : ''}<div class="card">${prio.map(k => `<button class="cp ${F.problems.includes(k) ? 'on' : ''}" data-cp="${esc(k)}"><span class="ck">${ic('check', 15)}</span><span class="b"><b>${esc(k)}</b><span>${esc((LOOK[k] || {}).look || CPK[k].title)}</span></span></button>`).join('')}</div>
      ${F.focus ? `<div class="sec"><span>${n++}</span>系統建議</div><div class="card"><div class="fo"><small>先練這個</small><b>${esc(F.focus)}</b><span>${esc(CPK[F.focus].why || '')}</span></div>
        ${F.problems.length > 1 ? `<label class="f" for="fc">想換成別的</label><select id="fc">${F.problems.map(k => `<option ${k === F.focus ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>` : ''}
        <div class="f2">推薦給家長看的動作（打勾的會出現在報告）</div>${pickStrip(recs, sel)}</div>` : ''}
      <div class="sec"><span>${n++}</span>給家長的話</div><div class="card"><textarea id="nt" rows="5" maxlength="2000" placeholder="用白話寫">${esc(F.note)}</textarea><button class="btn ghost" id="draft" style="margin-top:8px">${ic('spark', 16)}幫我寫一段草稿</button></div>
      <div class="sec"><span>${n++}</span>${post ? '下一期課表' : '在家課表'}</div><div class="card"><label class="tg"><input type="checkbox" id="wp" ${F.withPlan ? 'checked' : ''}>${post ? '這次一起排下一期' : '這次一起排課表'}</label>
        ${F.withPlan ? `<div class="f2">家長說每週可以練（點一下調整）</div><div class="days">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button data-dw="${d}" class="${F.days.includes(d) ? 'on' : ''}">${WD[d]}${p.team_day === d ? '<small>球隊</small>' : ''}</button>`).join('')}</div>
        <div class="g2" style="margin-top:6px"><div><label class="f" for="st">開始日期</label><input type="date" id="st" value="${F.start}"></div><div><label class="f" for="wk">排幾週</label><select id="wk">${[2, 4, 6, 8].map(w => `<option value="${w}" ${w === F.weeks ? 'selected' : ''}>${w} 週</option>`).join('')}</select></div></div>
        ${F.focus ? (F.days.length ? prev : '<div class="mut" style="margin-top:8px">至少選一天。</div>') : '<div class="mut" style="margin-top:10px">先勾看到的問題，課表會自動排出來。</div>'}` : ''}</div>
      <div class="dock"><button class="btn or" id="send">${ic('check', 18)}發給家長</button></div>`;
    const keep = () => { const ta = q('#nt'); if (ta) F.note = ta.value; const v = q('#vd'); if (v && v.currentTime) F.vt = v.currentTime; };
    const again = () => { keep(); const y = window.scrollY, op = qa('.day').map(d => d.open); detail(s).then(() => { qa('.day').forEach((d, i) => { if (op[i]) d.open = true; }); window.scrollTo(0, y); }); };
    q('#bk').onclick = back; bindVideo(s, F, again); bindMoves(p);
    if (q('#cmp')) q('#cmp').onclick = async () => { const [a, b] = await Promise.all([G.signedUrl('pp-uploads', preSub.video_path), G.signedUrl('pp-uploads', s.video_path)]); sheet('前測和後測', a && b ? `<div class="two"><div><b>前測</b><video src="${esc(a)}" playsinline muted loop controls></video></div><div><b>後測</b><video src="${esc(b)}" playsinline muted loop controls></video></div></div><button class="btn navy" id="pb">一起慢慢播放</button>` : '<div class="empty">影片已經刪除</div>'); if (q('#pb')) q('#pb').onclick = () => qa('#shp video').forEach(v => { v.currentTime = 0; v.playbackRate = 0.5; v.play(); }); };
    qa('[data-cp]').forEach(b => b.onclick = () => { const k = b.dataset.cp, i = F.problems.indexOf(k); if (i >= 0) F.problems.splice(i, 1); else F.problems.push(k); F.problems.sort((a, c) => prio.indexOf(a) - prio.indexOf(c)); F.focus = prio.find(x => F.problems.includes(x)) || ''; F.moves = null; F.swap = {}; again(); });
    if (q('#fc')) q('#fc').onchange = e => { F.focus = e.target.value; F.moves = null; F.swap = {}; again(); };
    qa('[data-sel]').forEach(b => b.onclick = () => { const k = b.dataset.sel, m = F.moves || (F.moves = []), i = m.indexOf(k); if (i >= 0) m.splice(i, 1); else if (m.length < 12) m.push(k); const x = window.scrollY, L = b.closest('.recs').scrollLeft; b.closest('.rec').classList.toggle('on', m.includes(k)); window.scrollTo(0, x); b.closest('.recs').scrollLeft = L; });
    q('#nt').oninput = e => { F.note = e.target.value; };
    q('#draft').onclick = () => { F.note = draft(p, s, F, CPK, post, pre, t, preRep); q('#nt').value = F.note; };
    q('#wp').onchange = e => { F.withPlan = e.target.checked; again(); };
    qa('[data-dw]').forEach(b => b.onclick = () => { const d = +b.dataset.dw, i = F.days.indexOf(d); if (i >= 0) F.days.splice(i, 1); else F.days.push(d); again(); });
    if (q('#st')) q('#st').onchange = e => { F.start = e.target.value || F.start; again(); };
    if (q('#wk')) q('#wk').onchange = e => { F.weeks = +e.target.value; again(); };
    qa('[data-sw]').forEach(b => b.onclick = () => {
      const from = b.dataset.sw, used = new Set(Object.values(F.plan).flatMap(d => d.items.map(i => i.video))), g = p.gear || [], main = G.MOVES[F.swap[from] || from].main;
      const cand = [...new Set(F.problems.flatMap(k => C.recommend(s.kind, k, 30)).concat(prio.flatMap(k => C.recommend(s.kind, k, 8))))].filter(i => !used.has(i) && C.homeAux(i, g.length ? g : ['bat', 'ball']) != null).slice(0, 14);
      sheet('換掉這個動作', `<p class="mut">整份課表裡的「${esc(G.MOVES[F.swap[from] || from].name)}」都會一起換。</p><div class="pick">${cand.map(i => `<button data-to="${i}"><img loading="lazy" alt="" src="${G.poster(i)}"><span>${esc(G.MOVES[i].name)}<small>${esc(G.MOVES[i].why)}</small></span></button>`).join('')}</div><button class="btn ghost" data-to="-">不要這個動作</button>${F.swap[from] ? '<button class="btn ghost" data-to="" style="margin-top:8px">換回原本的</button>' : ''}`);
      qa('[data-to]').forEach(x => x.onclick = () => { if (x.dataset.to) F.swap[from] = x.dataset.to; else delete F.swap[from]; closeSheet(); again(); });
    });
    q('#send').onclick = () => publish(s, p);
  }
  function draft(p, s, F, CPK, post, pre, t, preRep) {
    const f = CPK[F.focus] || {}, dd = F.days.slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(d => WD[d]).join('、'), L = [];
    if (post && pre) {
      const up = G.compare(s.kind, pre.data, t.data).filter(r => r.good === 1).map(r => `${r.n}從 ${r.a} 變成 ${r.b} ${r.u}`), fixed = ((preRep || {}).problems || []).filter(k => !F.problems.includes(k) && CPK[k]).map(k => CPK[k].short);
      L.push(`${p.name}這段時間辛苦了。`); if (up.length) L.push(`${up.join('，')}。`); if (fixed.length) L.push(`動作上，「${fixed.join('、')}」比前測穩很多。`);
      if (F.focus) L.push(`接下來可以練「${f.short}」，${f.why}`);
    } else if (F.problems.length) {
      L.push(`${p.name}的影片我看完了。`, `這次看到「${F.problems.map(k => CPK[k].title).join('」、「')}」，先從「${f.short}」開始練。${f.why}`);
    } else L.push(`${p.name}的影片我看完了，動作很穩。`);
    if (F.withPlan && F.focus) L.push(`接下來 ${F.weeks} 週，每週${dd}在家練，一次大約 15 分鐘。每個動作都有動畫，可以放慢看。`, '不確定做得對不對，就按「拍給教練看」傳給我。');
    return L.join('\n');
  }
  // 在家課表：依查核點、第幾週、家裡的器材、年齡
  function buildPlan(p, kind, F) {
    const out = {}, opt = { age: age(p), gear: p.gear || [] }, f = (G.CP[kind][F.focus] || {}).short || F.focus, g = opt.gear.length ? opt.gear : ['bat', 'ball'];
    for (let w = 0; w < F.weeks; w++) {
      let n = 0;
      for (let i = 0; i < 7; i++) {
        const d = G.addDays(G.parseD(F.start), w * 7 + i), ds = G.fmt(d), wd = d.getDay();
        if (p.team_day === wd && !F.days.includes(wd)) { out[ds] = { type: 'team', title: '球隊練習', items: [] }; continue; }
        if (!F.days.includes(wd)) continue;
        const r = C.homeDay(kind, F.focus, w, n++, opt); if (!r) continue;
        const items = r.items.map(it => { const to = F.swap[it.id]; if (to === '-') return null; const m = to ? G.MOVES[to] : null; return { orig: it.id, video: to || it.id, name: m ? m.name : it.name, sets: to ? String(opt.age <= 12 ? Math.min(2, m.sets) : m.sets) : it.sets, reps: String(m ? m.reps : it.reps), aux: to ? C.homeAux(to, g) || '' : it.aux || '', tip: to ? '' : it.tip || '' }; }).filter(Boolean);
        out[ds] = { type: 'home', title: `${f}（${r.stage}）`, min: r.min, items };
      }
    }
    return out;
  }
  async function publish(s, p) {
    const F = FORM, b = q('#send'); if (!F) return; F.note = (q('#nt').value || '').trim();
    const post = s.purpose === 'post';
    if (!F.problems.length && !F.note) { toast('勾看到的問題，或寫幾句話給家長'); return; }
    if (F.withPlan && !F.plan) { toast('課表還沒排出來：先勾看到的問題，並選哪幾天練'); return; }
    if (F.plan && !enrOf(p.id)) { toast('這位學員還沒開通線上課程'); return; }
    b.disabled = true; b.innerHTML = '<span class="spin"></span>發送中…';
    try {
      const rid = G.uuid(), framePath = await uploadFrame(F, p.id, rid);
      const ins = async (tb, row) => { const { error } = await sb.from(tb).insert(row); if (error) throw error; };
      await ins('pp_reports', { id: rid, player_id: p.id, submission_id: s.id, test_id: s.test_id || null, purpose: post ? 'post' : 'pre', kind: s.kind, coach_name: ME, problems: F.problems, focus: F.focus, note: F.note.slice(0, 2000), frame_path: framePath, moves: (F.moves || []).slice(0, 12) });
      if (F.plan) {
        const days = {}; Object.keys(F.plan).forEach(d => { days[d] = { ...F.plan[d], items: F.plan[d].items.map(({ orig, ...x }) => x) }; });
        try { await ins('pp_plans', { player_id: p.id, report_id: rid, start: F.start, weeks: F.weeks, focus: F.focus, days }); } catch (e) { await sb.from('pp_reports').delete().eq('id', rid); throw e; }
      }
      const u = await sb.from('pp_submissions').update({ status: 'done' }).eq('id', s.id); if (u.error) throw u.error;
      await ins('pp_messages', { player_id: p.id, sender: 'coach', sender_name: ME, body: post ? `${p.name}的後測看完了，前後比較在「報告」。${F.plan ? `下一期 ${F.weeks} 週的課表也排好了。` : ''}` : `${p.name}的報告${F.plan ? `和 ${F.weeks} 週課表` : ''}好了，在「報告」${F.plan ? '和「課表」' : ''}可以看到。有問題隨時問我。` });
      toast('已經發給家長'); await loadData(); TAB = 'wait'; back();
    } catch (er) { toast('發送失敗：' + G.errText(er)); b.disabled = false; b.innerHTML = ic('check', 18) + '發給家長'; }
  }

  /* ---------- 動作回饋：家長照動畫拍回來的影片 ---------- */
  async function vCheck(s) {
    const p = pOf(s.player_id), m = G.MOVES[s.move_id] || { name: '動作', steps: [], avoid: '' }, rep = DATA.reports.find(r => r.submission_id === s.id) || null;
    if (!FORM || FORM.id !== s.id) FORM = { id: s.id, note: rep ? rep.note : '', frame: null, framePath: rep ? rep.frame_path : null, moves: rep ? (rep.moves || []).slice() : [], q: '' };
    const F = FORM, near = Object.values(G.MOVES).filter(x => x.id !== m.id && (F.q ? (x.name + x.why).includes(F.q) : x.sub === m.sub)).slice(0, 14).map(x => x.id), ids = [...new Set(F.moves.concat(near))];
    const vb = await videoBox(s, F); if (FORM !== F) return;
    q('#v').innerHTML = `${bk()}${head(p, `<span class="k c">動作</span>`)}${s.note ? `<div class="quote">家長：「${esc(s.note)}」</div>` : ''}${rep ? `<div class="ok">${ic('check', 16)}已經在 ${md(rep.created_at)} 回覆了</div>` : ''}
      <div class="sec"><span>1</span>${esc(m.name)}</div><div class="card ref"><button data-v="${esc(s.move_id)}"><img alt="" src="${G.poster(s.move_id)}"></button><div><ol>${m.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol><span class="mut">常見錯誤：${esc(m.avoid)}</span></div></div>
      <div class="sec"><span>2</span>看影片</div>${vb}
      <div class="sec"><span>3</span>給家長的話</div><div class="card"><div class="chips" style="margin-bottom:8px">${['做得很好，照這樣練', '再慢一點', '幅度大一點', '身體不要晃'].concat(m.avoid ? [`注意不要${m.avoid.split(/[，、]/)[0]}`] : []).map(x => `<button data-qk="${esc(x)}">${esc(x)}</button>`).join('')}</div><textarea id="nt" rows="4" maxlength="2000" placeholder="哪裡做得好、要改哪裡">${esc(F.note)}</textarea></div>
      <div class="sec"><span>4</span>推薦別的動作（可以不選）</div><div class="card"><input type="text" id="sq" placeholder="找動作，例如：髖、彈力繩" value="${esc(F.q)}">${pickStrip(ids, F.moves)}</div>
      <div class="dock"><button class="btn or" id="send">${ic('check', 18)}回覆家長</button></div>`;
    const again = () => { F.note = q('#nt').value; const v = q('#vd'); if (v && v.currentTime) F.vt = v.currentTime; const y = window.scrollY; vCheck(s).then(() => window.scrollTo(0, y)); };
    q('#bk').onclick = back; bindVideo(s, F, again); bindMoves(p);
    q('#nt').oninput = e => { F.note = e.target.value; };
    qa('[data-qk]').forEach(b => b.onclick = () => { const ta = q('#nt'); ta.value = F.note = (ta.value.trim() ? ta.value.trim() + '\n' : '') + b.dataset.qk + '。'; });
    q('#sq').onchange = e => { F.q = e.target.value.trim(); again(); };
    qa('[data-sel]').forEach(b => b.onclick = () => { const k = b.dataset.sel, i = F.moves.indexOf(k); if (i >= 0) F.moves.splice(i, 1); else if (F.moves.length < 12) F.moves.push(k); b.closest('.rec').classList.toggle('on', F.moves.includes(k)); });
    q('#send').onclick = async () => {
      F.note = q('#nt').value.trim(); if (!F.note && !F.frameBlob) { toast('寫幾句話，或畫一張圖'); return; }
      const b = q('#send'); b.disabled = true; b.innerHTML = '<span class="spin"></span>發送中…';
      try {
        const rid = G.uuid(), framePath = await uploadFrame(F, p.id, rid);
        let e = (await sb.from('pp_reports').insert({ id: rid, player_id: p.id, submission_id: s.id, purpose: 'check', kind: s.kind, coach_name: ME, problems: [], focus: '', note: F.note.slice(0, 2000), frame_path: framePath, moves: F.moves })).error; if (e) throw e;
        e = (await sb.from('pp_submissions').update({ status: 'done' }).eq('id', s.id)).error; if (e) throw e;
        e = (await sb.from('pp_messages').insert({ player_id: p.id, sender: 'coach', sender_name: ME, body: `「${m.name}」的影片我看完了，回饋在「報告」。` })).error; if (e) throw e;
        toast('已經回覆家長'); await loadData(); back();
      } catch (er) { toast('發送失敗：' + G.errText(er)); b.disabled = false; b.innerHTML = ic('check', 18) + '回覆家長'; }
    };
  }

  /* ---------- 訊息 ---------- */
  async function chat(pid) {
    const p = pOf(pid), ms = DATA.msgs.filter(m => m.player_id === pid);
    const ids = ms.filter(m => m.sender === 'parent' && !m.read_coach).map(m => m.id);
    if (ids.length) { await sb.from('pp_messages').update({ read_coach: true }).in('id', ids); ms.forEach(m => { if (ids.includes(m.id)) m.read_coach = true; }); }
    const tm = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    q('#v').innerHTML = `${bk()}<h1>${esc(p.name)} 的家長</h1>${enrOf(pid) ? '' : `<button class="btn" id="toP" style="margin:8px 0">還沒開通線上課程，去開通</button>`}
      <div class="chat">${ms.map(m => `<div class="bb ${m.sender === 'coach' ? 'coach' : 'parent'}">${esc(m.body)}<div class="m">${m.sender === 'coach' ? esc(m.sender_name || '教練') : '家長'}，${tm(m.created_at)}</div></div>`).join('')}</div>
      <div class="say"><textarea id="msg" rows="2" maxlength="1000" placeholder="回覆家長…"></textarea><button class="btn navy" id="say" style="width:auto;padding:0 18px">送出</button></div>`;
    q('#bk').onclick = back; if (q('#toP')) q('#toP').onclick = () => open({ t: 'player', id: pid });
    q('#say').onclick = async () => { const t = q('#msg').value.trim(); if (!t) return; const { error } = await sb.from('pp_messages').insert({ player_id: pid, sender: 'coach', sender_name: ME, body: t }); if (error) { toast(G.errText(error)); return; } await loadData(); chat(pid); };
    window.scrollTo(0, document.body.scrollHeight);
  }

  boot();
})();
