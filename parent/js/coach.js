// 港湖訓練・教練後台：家長送來的影片 → 看片、標問題 → 排在家課表 → 發給家長；回覆家長訊息
(function () {
  const G = window.GH, sb = G.sb, esc = G.esc, md = G.md, WD = G.WD;
  const q = s => document.querySelector(s), qa = s => Array.from(document.querySelectorAll(s));
  const I = { check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', l: '<path d="m15 5-7 7 7 7"/>', r: '<path d="m9 5 7 7-7 7"/>', cam: '<rect x="2" y="5" width="14" height="14" rx="2"/><path d="m16 10 6-3v10l-6-3"/>', spark: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>' };
  const ic = (k, sz) => `<svg class="i" viewBox="0 0 24 24"${sz ? ` style="width:${sz}px;height:${sz}px"` : ''}>${I[k]}</svg>`;
  const toast = G.toast;
  const LV = { U8: '國小', U10: '國小', U12: '國小', U15: '國中', U18: '高中' }, LV_AGE = { U8: 8, U10: 10, U12: 12, U15: 14, U18: 17 };

  let USER = null, ME = null, TAB = 'wait', VIEW = null, ENGINE = false;
  let DATA = { players: [], subs: [], reports: [], msgs: [] };
  let FORM = null;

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
    loadEngine().catch(e => toast('排課引擎載入失敗：' + G.errText(e)));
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

  /* ---------- 排課引擎（動作資料只有教練讀得到） ---------- */
  async function loadEngine() {
    if (ENGINE) return;
    const { data, error } = await sb.storage.from('pp-lib').download('data/platform_data.json');
    if (error) throw error;
    window.PLATFORM_DATA = JSON.parse(await data.text());
    for (const src of ['engine/rules.js?v=1', 'engine/app.js?v=1']) {
      await new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('讀不到 ' + src)); document.body.appendChild(s); });
    }
    ENGINE = true;
  }

  /* ---------- 資料 ---------- */
  async function loadData() {
    const [p, s, r, m] = await Promise.all([
      sb.from('pp_players').select('*'),
      sb.from('pp_submissions').select('*').order('created_at'),
      sb.from('pp_reports').select('*').order('created_at', { ascending: false }),
      sb.from('pp_messages').select('*').order('created_at')
    ]);
    DATA = { players: p.data || [], subs: s.data || [], reports: r.data || [], msgs: m.data || [] };
  }
  const pOf = id => DATA.players.find(x => x.id === id) || {};
  const age = p => { if (!p.birth) return LV_AGE[p.level] || 12; const [y, m] = p.birth.split('-').map(Number), n = new Date(); let a = n.getFullYear() - y; if (n.getMonth() + 1 < m) a--; return a > 4 && a < 40 ? a : (LV_AGE[p.level] || 12); };

  /* ---------- 列表 ---------- */
  function render() {
    if (VIEW && VIEW.t === 'sub') return detail(VIEW.id);
    if (VIEW && VIEW.t === 'chat') return chat(VIEW.id);
    const wait = DATA.subs.filter(s => s.status !== 'done'), done = DATA.subs.filter(s => s.status === 'done').reverse();
    const threads = DATA.players.map(p => { const ms = DATA.msgs.filter(m => m.player_id === p.id); return { p, ms, un: ms.filter(m => m.sender === 'parent' && !m.read_coach).length, last: ms[ms.length - 1] }; }).filter(t => t.ms.length).sort((a, b) => (b.last.created_at > a.last.created_at ? 1 : -1));
    const nU = threads.reduce((a, t) => a + t.un, 0);
    const row = s => { const p = pOf(s.player_id); return `<button class="row" data-sub="${s.id}"><span class="av">${esc((p.name || '?').slice(0, 1))}</span><span class="b"><b>${esc(p.name || '')}</b><span class="m">${age(p)} 歲・${esc(p.level || '')}・${md(s.created_at)} 上傳</span>${s.note ? `<span class="n">「${esc(s.note)}」</span>` : ''}</span><span class="k ${s.kind === '投球' ? 'p' : ''}">${esc(s.kind)}</span></button>`; };
    q('#v').innerHTML = `<div class="seg3">${[['wait', `待看 ${wait.length}`], ['done', '已回覆'], ['chat', `訊息${nU ? `<i>${nU}</i>` : ''}`]].map(([k, n]) => `<button data-tab="${k}" class="${TAB === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      ${TAB === 'wait' ? (wait.length ? wait.map(row).join('') : '<div class="empty"><b>目前沒有待看的影片</b>家長在家長版按「拍影片」送出後，會出現在這裡。</div>') : ''}
      ${TAB === 'done' ? (done.length ? done.map(row).join('') : '<div class="empty"><b>還沒有回覆過</b></div>') : ''}
      ${TAB === 'chat' ? (threads.length ? threads.map(t => `<button class="row" data-chat="${t.p.id}"><span class="av">${esc(t.p.name.slice(0, 1))}</span><span class="b"><b>${esc(t.p.name)}${t.un ? ` <span class="k" style="background:var(--red);color:#fff">${t.un}</span>` : ''}</b><span class="n">${t.last.sender === 'coach' ? '你：' : ''}${esc(t.last.body)}</span></span></button>`).join('') : '<div class="empty"><b>還沒有訊息</b></div>') : ''}
      <button class="btn ghost" id="rf" style="margin-top:10px">重新整理</button>`;
    qa('[data-tab]').forEach(b => b.onclick = () => { TAB = b.dataset.tab; render(); });
    qa('[data-sub]').forEach(b => b.onclick = () => { FORM = null; VIEW = { t: 'sub', id: b.dataset.sub }; render(); window.scrollTo(0, 0); });
    qa('[data-chat]').forEach(b => b.onclick = () => { VIEW = { t: 'chat', id: b.dataset.chat }; render(); });
    q('#rf').onclick = async () => { await loadData(); render(); toast('已更新'); };
  }
  function back() { VIEW = null; FORM = null; render(); window.scrollTo(0, 0); }

  /* ---------- 看片、標問題、排課 ---------- */
  async function detail(id) {
    const s = DATA.subs.find(x => x.id === id); if (!s) return back();
    const p = pOf(s.player_id), CPK = G.CP[s.kind] || {};
    const prioSrc = ENGINE ? (s.kind === '打擊' ? S.rules.hitting : S.rules.pitching).priority : Object.keys(CPK);
    const prio = prioSrc.filter(k => CPK[k]).concat(Object.keys(CPK).filter(k => !prioSrc.includes(k)));
    const rep = DATA.reports.find(r => r.submission_id === s.id) || null;
    if (!FORM || FORM.id !== id) {
      const t = G.parseD(G.today()), nextMon = G.fmt(G.addDays(t, (8 - t.getDay()) % 7 || 7));
      FORM = { id, problems: rep ? rep.problems.slice() : [], focus: rep ? rep.focus : '', note: rep ? rep.note : '', frame: null, framePath: rep ? rep.frame_path : null,
        start: nextMon, weeks: 4, season: '休賽季', days: (p.practice_days || [1, 3, 5]).slice(), plan: null };
    }
    const F = FORM;
    if (F.problems.length && !F.problems.includes(F.focus)) F.focus = prio.find(k => F.problems.includes(k)) || F.problems[0];
    const frameUrl = F.frame || (F.framePath ? await G.signedUrl('pp-frames', F.framePath) : null);
    const prev = F.plan ? (() => {
      const ds = Object.keys(F.plan.days).sort(), wk = {};
      ds.forEach(d => { const w = Math.floor((G.parseD(d) - G.parseD(F.start)) / 864e5 / 7) + 1; (wk[w] = wk[w] || []).push(d); });
      return `<div class="prev"><div class="h">共 ${ds.filter(d => F.plan.days[d].type === 'home').length} 天在家練${F.plan.warn.length ? `<div class="w">${F.plan.warn.map(esc).join('<br>')}</div>` : ''}</div>
        ${Object.keys(wk).map(w => `<div class="wk">第 ${w} 週</div>${wk[w].map(d => { const x = F.plan.days[d]; return `<details class="day"><summary><span class="dd">${md(d)}（${WD[G.parseD(d).getDay()]}）</span><span class="t">${esc(x.title)}</span><span class="c">${x.items.length ? x.items.length + ' 個' : ''}</span></summary>${x.items.map((it, i) => `<div class="it"><b>${i + 1}. ${esc(it.name)}</b><span>${esc(it.sets)} 組 × ${esc(it.reps)} 下${it.aux ? '・' + esc(it.aux) : ''}</span></div>`).join('') || '<div class="it"><span>跟著球隊練</span></div>'}</details>`; }).join('')}`).join('')}</div>`;
    })() : '';
    q('#v').innerHTML = `<button class="btn ghost" id="bk" style="margin-bottom:12px">${ic('l', 18)}回列表</button>
      <div class="card" style="display:flex;gap:12px;align-items:center"><span class="av">${esc((p.name || '?').slice(0, 1))}</span><div style="flex:1"><b style="font-size:17px">${esc(p.name)}</b><div class="small" style="color:var(--muted);font-size:12.5px">${age(p)} 歲・${esc(p.level || '')}・${esc(p.hand || '')}${p.team ? '・' + esc(p.team) : ''}</div></div><span class="k ${s.kind === '投球' ? 'p' : ''}">${esc(s.kind)}</span></div>
      ${s.note ? `<div class="quote">家長：「${esc(s.note)}」</div>` : ''}
      ${rep ? `<div class="ok">${ic('check', 16)}已經在 ${md(rep.created_at)} 發給家長了。可以改內容再發一次（會新增一份）。</div>` : ''}
      <div class="sec"><span>1</span>看影片</div><div class="card">
        ${s.video_path ? `<video id="vd" controls playsinline muted></video><div class="ctl"><button data-sp="0.25">0.25×</button><button data-sp="0.5">0.5×</button><button data-sp="1" class="on">1×</button><button data-st="-1" aria-label="上一格">${ic('l', 16)}</button><button data-st="1" aria-label="下一格">${ic('r', 16)}</button></div>
          <button class="btn" id="cap">${ic('cam', 18)}擷取這一格給家長看</button>` : '<div class="empty">家長已經刪除這支影片。</div>'}
        ${frameUrl ? `<div class="frame"><img src="${esc(frameUrl)}" alt="擷取的畫面"><button id="nof">不用這張</button></div>` : ''}</div>
      <div class="sec"><span>2</span>看到的問題（可以選好幾個）</div><div class="card">${prio.map(k => `<button class="cp ${F.problems.includes(k) ? 'on' : ''}" data-cp="${esc(k)}"><span class="ck">${ic('check', 15)}</span><span class="b"><b>${esc(k)}</b><span>家長會看到：${esc(CPK[k].title)}</span></span></button>`).join('')}
        ${F.problems.length > 1 ? `<label class="f" for="fc">接下來 4 週主要練</label><select id="fc">${F.problems.map(k => `<option ${k === F.focus ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>` : ''}</div>
      <div class="sec"><span>3</span>給家長的話</div><div class="card"><textarea id="nt" rows="5" maxlength="2000" placeholder="用白話寫，例如：揮棒很積極！這次看到前腳踩下去撐不太住……">${esc(F.note)}</textarea><button class="btn ghost" id="draft" style="margin-top:8px">${ic('spark', 16)}幫我寫一段草稿</button></div>
      <div class="sec"><span>4</span>排在家課表</div><div class="card">
        <div style="font-size:13px;font-weight:800;color:var(--muted);margin-bottom:6px">家長說每週可以練（點一下調整）</div>
        <div class="days">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button data-dw="${d}" class="${F.days.includes(d) ? 'on' : ''}">${WD[d]}${p.team_day === d ? '<small>球隊</small>' : ''}</button>`).join('')}</div>
        <div class="grid3" style="margin-top:6px"><div><label class="f" for="st">開始日期</label><input type="date" id="st" value="${F.start}"></div>
          <div><label class="f" for="wk">排幾週</label><select id="wk">${[2, 4, 6].map(w => `<option value="${w}" ${w === F.weeks ? 'selected' : ''}>${w} 週</option>`).join('')}</select></div>
          <div><label class="f" for="se">時期</label><select id="se">${['休賽季', '季前', '賽季中'].map(x => `<option ${x === F.season ? 'selected' : ''}>${x}</option>`).join('')}</select></div></div>
        <button class="btn" id="gen" style="margin-top:12px" ${F.problems.length ? '' : 'disabled'}>${ic('spark', 17)}${F.plan ? '重新產生' : '產生課表預覽'}</button>
        ${F.problems.length ? '' : '<div style="font-size:12.5px;color:var(--muted);text-align:center;margin-top:6px">先在第 2 步選至少一個問題。</div>'}${prev}</div>
      <div class="dock"><button class="btn or" id="send" ${F.plan && F.problems.length ? '' : 'disabled'}>${ic('check', 18)}發給家長</button></div>`;
    q('#bk').onclick = back;
    const v = q('#vd');
    if (v) { v.crossOrigin = 'anonymous'; G.signedUrl('pp-uploads', s.video_path).then(u => { if (u) v.src = u; else v.outerHTML = '<div class="empty">影片打不開（可能已被家長刪除）</div>'; }); }
    qa('[data-sp]').forEach(b => b.onclick = () => { if (!v) return; v.playbackRate = +b.dataset.sp; qa('[data-sp]').forEach(x => x.classList.toggle('on', x === b)); });
    qa('[data-st]').forEach(b => b.onclick = () => { if (!v) return; v.pause(); v.currentTime = Math.max(0, v.currentTime + (+b.dataset.st) / 30); });
    if (q('#cap')) q('#cap').onclick = () => {
      if (!v || !v.videoWidth) { toast('影片還沒載入好'); return; }
      try {
        const w = Math.min(720, v.videoWidth), h = Math.round(v.videoHeight * w / v.videoWidth), c = document.createElement('canvas');
        c.width = w; c.height = h; c.getContext('2d').drawImage(v, 0, 0, w, h);
        c.toBlob(bl => { if (!bl) { toast('這支影片不能擷取畫面'); return; } F.frameBlob = bl; F.frame = URL.createObjectURL(bl); keep(); render(); toast('已擷取，家長的報告會看到這張'); }, 'image/jpeg', 0.72);
      } catch (e) { toast('這支影片不能擷取畫面'); }
    };
    if (q('#nof')) q('#nof').onclick = () => { F.frame = null; F.frameBlob = null; F.framePath = null; keep(); render(); };
    qa('[data-cp]').forEach(b => b.onclick = () => { const k = b.dataset.cp, i = F.problems.indexOf(k); if (i >= 0) F.problems.splice(i, 1); else F.problems.push(k); F.problems.sort((a, c) => prio.indexOf(a) - prio.indexOf(c)); F.plan = null; keep(); render(); });
    if (q('#fc')) q('#fc').onchange = e => { F.focus = e.target.value; F.plan = null; keep(); render(); };
    q('#nt').oninput = e => { F.note = e.target.value; };
    q('#draft').onclick = () => {
      if (!F.problems.length) { toast('先在第 2 步選問題'); return; }
      const t = F.problems.map(k => `「${CPK[k].title}」`).join('、'), f = CPK[F.focus] || {};
      const dd = F.days.slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(d => WD[d]).join('、');
      F.note = `${p.name}的${s.kind === '打擊' ? '揮棒' : '投球'}有很多不錯的地方！這次影片看到${t}。\n接下來 ${F.weeks} 週先專心練「${f.short || F.focus}」，每週${dd}在家練大約 20 分鐘就好，一次只練一個重點，比較容易練起來。\n有不會做的動作，直接在「問教練」問我。`;
      render();
    };
    qa('[data-dw]').forEach(b => b.onclick = () => { const d = +b.dataset.dw, i = F.days.indexOf(d); if (i >= 0) F.days.splice(i, 1); else F.days.push(d); F.plan = null; keep(); render(); });
    const readSet = () => { F.start = q('#st').value || F.start; F.weeks = +q('#wk').value; F.season = q('#se').value; };
    ['#st', '#wk', '#se'].forEach(x => q(x).onchange = () => { readSet(); F.plan = null; keep(); render(); });
    q('#gen').onclick = async () => {
      readSet(); if (!F.days.length) { toast('至少要選一天在家練'); return; }
      q('#gen').disabled = true; q('#gen').innerHTML = '<span class="spin" style="border-color:rgba(0,0,0,.15);border-top-color:#1B3240"></span>排課中…';
      try { await loadEngine(); F.plan = buildPlan(p, s.kind, F); } catch (e) { console.error(e); toast('排課失敗：' + G.errText(e)); }
      keep(); render(); setTimeout(() => { const el = q('.prev'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
    };
    q('#send').onclick = () => publish(s, p);
    function keep() { const ta = q('#nt'); if (ta) F.note = ta.value; }
  }

  // 用排課引擎排，再換成家長在家做得到的版本（最多 5 個動作＋空揮）
  function buildPlan(p, kind, F) {
    const tmpId = 'gp_' + p.id;
    const tmp = { id: tmpId, name: p.name, age: age(p), level: LV[p.level] || '國小', role: kind === '投球' ? '投球' : '打擊', bats: /左打/.test(p.hand || '') ? '左' : '右', throws: /^左/.test(p.hand || '') ? '左' : '右', pain: false, trainDays: F.days.slice(), teamDay: p.team_day, homeDays: [] };
    S.players.push(tmp);
    try {
      const days = [0, 1, 2, 3, 4, 5, 6].map(d => F.days.includes(d) ? 'train' : d === p.team_day ? 'team' : 'rest');
      const phase = kind === '打擊' && S.rules.hitting.phases['動作模式期'] && F.season !== '賽季中' ? '動作模式期' : '';
      const res = generatePlan({ pid: tmpId, kind, start: F.start, weeks: F.weeks, season: F.season, days, focus: F.focus, phase, reportId: '', goal: '' });
      const out = {}, CPK = G.CP[kind] || {};
      res.sessions.forEach(s => {
        if (s.type === 'team') { out[s.date] = { type: 'team', title: '球隊練習', items: [] }; return; }
        const hc = homeCourse(s.courseName);
        const cp = (s.courseName || '').split(/\s/)[0], short = (CPK[cp] || CPK[F.focus] || { short: F.focus }).short;
        const items = (hc ? hc.items : []).map(it => {
          const a = it.actionId ? actionById(it.actionId) : null;
          if (/^空揮/.test(it.name)) return { name: '空揮', sets: it.sets, reps: it.reps, aux: '球棒或捲起來的毛巾', tip: `先慢後快，揮完停 2 秒，想著這次練的「${(CPK[F.focus] || { short: F.focus }).short}」；周圍要有足夠空間`, video: null };
          return { name: it.name, sets: it.sets, reps: it.reps, aux: it.aux || '', tip: it.extra && !/^場館原本用|^在家：不用器材/.test(it.extra) ? it.extra : '', video: it.video || (a && a.video) || null };
        });
        const last = items[items.length - 1], swing = last && last.name === '空揮' ? items.pop() : null;
        const keep = items.slice(0, 5).concat(swing ? [swing] : []);
        out[s.date] = { type: 'home', title: `${short}・${G.codeName(s.code || '')}`, min: Math.max(10, Math.min(25, keep.length * 3 + 2)), items: keep };
      });
      return { days: out, warn: res.warn.filter(w => !/檢測報告/.test(w)) };
    } finally { S.players = S.players.filter(x => x.id !== tmpId); }
  }

  async function publish(s, p) {
    const F = FORM, b = q('#send'); if (!F || !F.plan) return;
    F.note = (q('#nt').value || '').trim();
    b.disabled = true; b.innerHTML = '<span class="spin"></span>發送中…';
    try {
      const rid = G.uuid();
      let framePath = F.framePath || null;
      if (F.frameBlob) {
        framePath = `${p.id}/${rid}.jpg`;
        const up = await sb.storage.from('pp-frames').upload(framePath, F.frameBlob, { contentType: 'image/jpeg', upsert: true });
        if (up.error) throw up.error;
      }
      let e = (await sb.from('pp_reports').insert({ id: rid, player_id: p.id, submission_id: s.id, kind: s.kind, coach_name: ME, problems: F.problems, focus: F.focus, note: F.note.slice(0, 2000), frame_path: framePath })).error; if (e) throw e;
      e = (await sb.from('pp_plans').insert({ player_id: p.id, report_id: rid, start: F.start, weeks: F.weeks, focus: F.focus, days: F.plan.days })).error; if (e) throw e;
      const vids = [...new Set(Object.values(F.plan.days).flatMap(d => d.items.map(it => G.libKey(it.video))).filter(Boolean).map(k => k.slice(2, 5)))];
      if (vids.length) { e = (await sb.from('pp_plan_videos').upsert(vids.map(v => ({ player_id: p.id, video: v })), { onConflict: 'player_id,video', ignoreDuplicates: true })).error; if (e) throw e; }
      e = (await sb.from('pp_submissions').update({ status: 'done' }).eq('id', s.id)).error; if (e) throw e;
      e = (await sb.from('pp_messages').insert({ player_id: p.id, sender: 'coach', sender_name: ME, body: `${p.name}的報告和 ${F.weeks} 週課表好了，在「報告」和「課表」可以看到。有問題隨時問我！` })).error; if (e) throw e;
      toast('已經發給家長'); await loadData(); TAB = 'done'; back();
    } catch (er) { toast('發送失敗：' + G.errText(er)); b.disabled = false; b.innerHTML = ic('check', 18) + '發給家長'; }
  }

  /* ---------- 訊息 ---------- */
  async function chat(pid) {
    const p = pOf(pid), ms = DATA.msgs.filter(m => m.player_id === pid);
    const ids = ms.filter(m => m.sender === 'parent' && !m.read_coach).map(m => m.id);
    if (ids.length) { await sb.from('pp_messages').update({ read_coach: true }).in('id', ids); ms.forEach(m => { if (ids.includes(m.id)) m.read_coach = true; }); }
    const tm = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    q('#v').innerHTML = `<button class="btn ghost" id="bk" style="margin-bottom:12px">${ic('l', 18)}回列表</button><h1>${esc(p.name)} 的家長</h1>
      <div class="chat">${ms.map(m => `<div class="bb ${m.sender}">${esc(m.body)}<div class="m">${m.sender === 'coach' ? esc(m.sender_name || '教練') + '・' : '家長・'}${tm(m.created_at)}</div></div>`).join('')}</div>
      <div class="say"><textarea id="msg" rows="2" maxlength="1000" placeholder="回覆家長…"></textarea><button class="btn navy" id="say" style="width:auto;padding:0 18px">送出</button></div>`;
    q('#bk').onclick = back;
    q('#say').onclick = async () => { const t = q('#msg').value.trim(); if (!t) return; const { error } = await sb.from('pp_messages').insert({ player_id: pid, sender: 'coach', sender_name: ME, body: t }); if (error) { toast(G.errText(error)); return; } await loadData(); chat(pid); };
    window.scrollTo(0, document.body.scrollHeight);
  }

  boot();
})();
