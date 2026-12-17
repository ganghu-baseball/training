// 港湖訓練・家長版
(function () {
  const G = window.GH, sb = G.sb, esc = G.esc, WD = G.WD, md = G.md;
  const $ = s => document.querySelector(s), $$ = s => Array.from(document.querySelectorAll(s));
  const I = {
    home: '<path d="M4 20V10.5L12 4l8 6.5V20"/><path d="M9.5 20v-6h5v6"/>',
    cal: '<rect x="3.5" y="5.5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3.5v4M16 3.5v4"/>',
    cam: '<path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h1.8l1.4-2h6.6l1.4 2h1.8A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><circle cx="12" cy="13" r="3.6"/>',
    doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>',
    l: '<path d="m15 5-7 7 7 7"/>', r: '<path d="m9 5 7 7-7 7"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    up: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
    send: '<path d="M4 12 20 4l-6 16-3-7z"/>',
    bat: '<path d="m4 20 3-3"/><path d="M6.5 17.5 17 7a2.5 2.5 0 0 1 3.5 3.5L10 21"/><circle cx="18" cy="17" r="2"/>',
    ball: '<circle cx="12" cy="12" r="8.5"/><path d="M7 5.5c2 2.5 2 10.5 0 13M17 5.5c-2 2.5-2 10.5 0 13"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    mitt: '<path d="M6.5 13.5V6a1.6 1.6 0 0 1 3.200 0v4V4.600a1.6 1.6 0 0 1 3.200 0V10V6a1.6 1.6 0 0 1 3.200 0v7c1-1.8 3.600-1.200 3.200.8-.6 3.700-2.300 6.200-5 6.200h-3.500C7 20 4.500 17 3.700 13.200c-.4-2 2-2.500 2.800-.5z"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v18H6.5A2.5 2.5 0 0 1 4 18.5z"/><path d="M4 18.5A2.500 2.500 0 0 1 6.500 16H20"/>',
    plus: '<path d="M12 5v14M5 12h14"/>'
  };
  const ic = (k, sz) => `<svg class="i" viewBox="0 0 24 24"${sz ? ` style="width:${sz}px;height:${sz}px"` : ''}>${I[k]}</svg>`;
  const toast = G.toast;

  const LEVELS = ['U8', 'U10', 'U12', 'U15', 'U18'];
  const HANDS = ['右投右打', '右投左打', '左投左打', '左投右打', '右投兩打', '左投兩打'];
  const MAX_MB = 50;

  let USER = null, CONSENT = false, PLAYERS = [], CUR = null, TAB = 'home', WDAY = G.today();
  let D = { subs: [], reports: [], plans: [], done: new Set(), msgs: [], enroll: [], tests: [] };

  /* ---------- 資料 ---------- */
  async function loadAll() {
    const { data: { user } } = await sb.auth.getUser();
    USER = user;
    if (!USER) return;
    const [c, p] = await Promise.all([
      sb.from('pp_consents').select('id').eq('parent_id', USER.id).limit(1),
      sb.from('pp_players').select('*').eq('parent_id', USER.id).order('created_at')
    ]);
    CONSENT = !!(c.data && c.data.length);
    PLAYERS = p.data || [];
    const saved = localStorage.getItem('ghp_cur');
    CUR = PLAYERS.find(x => x.id === saved) || PLAYERS[0] || null;
    if (CUR) await loadPlayer();
  }
  async function loadPlayer() {
    const pid = CUR.id;
    const [s, r, pl, dn, m, en, ts] = await Promise.all([
      sb.from('pp_submissions').select('*').eq('player_id', pid).order('created_at', { ascending: false }),
      sb.from('pp_reports').select('*').eq('player_id', pid).order('created_at', { ascending: false }),
      sb.from('pp_plans').select('*').eq('player_id', pid).order('created_at'),
      sb.from('pp_done').select('day,idx').eq('player_id', pid),
      sb.from('pp_messages').select('*').eq('player_id', pid).order('created_at'),
      sb.from('pp_enroll').select('*').eq('player_id', pid).order('created_at'),
      sb.from('pp_tests').select('*').eq('player_id', pid).order('created_at')
    ]);
    D = { subs: s.data || [], reports: r.data || [], plans: pl.data || [], done: new Set((dn.data || []).map(x => x.day + '|' + x.idx)), msgs: m.data || [], enroll: en.data || [], tests: ts.data || [] };
  }

  const planEnd = pl => G.fmt(G.addDays(G.parseD(pl.start), pl.weeks * 7 - 1));
  const planFor = ds => D.plans.filter(x => x.start <= ds && ds <= planEnd(x)).pop() || null;
  const planNow = () => { const t = G.today(); return planFor(t) || D.plans.filter(x => x.start > t).pop() || D.plans[D.plans.length - 1] || null; };
  const dayOf = ds => { const pl = planFor(ds); return pl ? pl.days[ds] : null; };
  const isDone = (ds, i) => D.done.has(ds + '|' + i);
  const dayRatio = ds => { const d = dayOf(ds); if (!d || d.type !== 'home' || !d.items.length) return null; return d.items.filter((_, i) => isDone(ds, i)).length / d.items.length; };
  const unread = () => D.msgs.filter(m => m.sender === 'coach' && !m.read_parent).length;
  const typeName = t => ({ home: '在家練', team: '球隊練習', train: '到場特訓' }[t] || '休息');
  const safeType = t => ['home', 'team', 'train'].includes(t) ? t : 'rest';   // 放進 class 前先限制成固定的幾種
  const mins = d => Math.max(5, Math.min(90, parseInt(d && d.min, 10) || 20));
  const reportById = id => D.reports.find(r => r.id === id);
  const cpOf = (kind, k) => (G.CP[kind] || {})[k] || { short: k, title: k, desc: '', why: '' };

  /* ---------- 畫面骨架 ---------- */
  function shell(on) { $('#hd').hidden = !on; $('#tb').hidden = !on; }
  function go(t) { TAB = t; render(); window.scrollTo(0, 0); }
  function render() {
    if (!USER) { shell(false); return vAuth(); }
    if (!CONSENT) { shell(false); return vConsent(); }
    if (!CUR) { shell(false); return vAddPlayer(true); }
    shell(true);
    $('#whoAv').textContent = CUR.name.slice(0, 1);
    $('#whoNm').textContent = CUR.name;
    const u = unread();
    const on = TAB === 'test' ? 'home' : TAB;
    $('#tb').innerHTML = [['home', '首頁', 'home'], ['plan', '課表', 'cal'], ['lesson', '小教室', 'book'], ['report', '報告', 'doc'], ['chat', '問教練', 'chat']].map(([k, n, i]) =>
      `<button data-t="${k}" class="${on === k ? 'on' : ''}">${ic(i)}${n}${k === 'chat' && u ? `<span class="dot">${u}</span>` : ''}</button>`).join('');
    $$('#tb button').forEach(b => b.onclick = () => { if (b.dataset.t === 'lesson') LESSON = 0; go(b.dataset.t); });
    ({ home: vHome, plan: vPlan, test: vTest, lesson: vLesson, report: vReport, chat: vChat }[TAB] || vHome)();
  }

  /* ---------- 登入／註冊 ---------- */
  let AUTHMODE = 'in';
  function vAuth(msg) {
    $('#v').innerHTML = `<div class="hero"><div class="mk">港湖</div><h1>港湖訓練</h1><p>先測一次，教練看影片找出該練什麼，再排在家練的課表給你。</p></div>
      <div class="card"><div class="seg"><button data-m="in" class="${AUTHMODE === 'in' ? 'on' : ''}">登入</button><button data-m="up" class="${AUTHMODE === 'up' ? 'on' : ''}">第一次使用</button></div>
      <label class="f" for="em">Email</label><input type="email" id="em" autocomplete="email" inputmode="email" placeholder="you@example.com">
      <label class="f" for="pw">密碼${AUTHMODE === 'up' ? '（至少 8 個字）' : ''}</label><input type="password" id="pw" autocomplete="${AUTHMODE === 'up' ? 'new-password' : 'current-password'}">
      <div class="err" id="err">${esc(msg || '')}</div>
      <button class="btn or" id="go" style="margin-top:6px">${AUTHMODE === 'up' ? '建立帳號' : '登入'}</button>
      ${AUTHMODE === 'in' ? '<button class="btn link" id="forgot">忘記密碼</button>' : '<div class="small muted" style="margin-top:10px">建立帳號後，系統會寄一封確認信，按信裡的連結就完成了。</div>'}</div>
      <div class="small muted" style="text-align:center">${ic('lock', 14)} 影片和資料只有你和港湖的教練看得到</div>`;
    $$('[data-m]').forEach(b => b.onclick = () => { AUTHMODE = b.dataset.m; vAuth(); });
    $('#go').onclick = async () => {
      const em = $('#em').value.trim(), pw = $('#pw').value, er = $('#err'), b = $('#go');
      if (!/^\S+@\S+\.\S+$/.test(em)) { er.textContent = '請輸入正確的 Email'; return; }
      if (pw.length < 8) { er.textContent = '密碼至少要 8 個字'; return; }
      b.disabled = true; b.innerHTML = '<span class="spin"></span>';
      try {
        if (AUTHMODE === 'up') {
          const { data, error } = await sb.auth.signUp({ email: em, password: pw, options: { emailRedirectTo: location.origin + location.pathname } });
          if (error) throw error;
          if (!data.session) { $('#v').innerHTML = `<div class="hero"><div class="mk">港湖</div><h1>請到信箱收確認信</h1><p>我們寄了一封信到<br><b>${esc(em)}</b><br>按信裡的連結，就會回到這裡登入。</p></div><button class="btn" id="back">回登入畫面</button><div class="small muted" style="text-align:center;margin-top:10px">沒收到的話看看垃圾信件匣。</div>`; $('#back').onclick = () => { AUTHMODE = 'in'; vAuth(); }; return; }
        } else {
          const { error } = await sb.auth.signInWithPassword({ email: em, password: pw });
          if (error) throw error;
        }
        await loadAll(); render();
      } catch (e) { er.textContent = G.errText(e); b.disabled = false; b.textContent = AUTHMODE === 'up' ? '建立帳號' : '登入'; }
    };
    const f = $('#forgot');
    if (f) f.onclick = async () => {
      const em = $('#em').value.trim(); if (!/^\S+@\S+\.\S+$/.test(em)) { $('#err').textContent = '先在上面填 Email'; return; }
      const { error } = await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + location.pathname + '#reset' });
      $('#err').textContent = error ? G.errText(error) : '如果這個 Email 有註冊，會收到重設密碼的信。';
    };
  }
  function vNewPassword() {
    shell(false);
    $('#v').innerHTML = `<div class="hero"><div class="mk">港湖</div><h1>設定新密碼</h1></div><div class="card"><label class="f" for="np">新密碼（至少 8 個字）</label><input type="password" id="np" autocomplete="new-password"><div class="err" id="err"></div><button class="btn or" id="go">儲存新密碼</button></div>`;
    $('#go').onclick = async () => { const pw = $('#np').value; if (pw.length < 8) { $('#err').textContent = '密碼至少要 8 個字'; return; } const { error } = await sb.auth.updateUser({ password: pw }); if (error) { $('#err').textContent = G.errText(error); return; } history.replaceState(null, '', location.pathname); toast('新密碼已儲存'); await loadAll(); render(); };
  }

  /* ---------- 家長同意書 ---------- */
  const CONSENT_ITEMS = [
    ['guardian', '我是球員的父母或監護人（法定代理人）。'],
    ['purpose', '我同意港湖特訓班蒐集和使用球員的姓名、出生年月、投打習慣、所屬球隊，前後測的成績、家裡的訓練器材，以及我上傳的訓練影片，用來分析動作、提供訓練建議和課表，並和我聯絡。'],
    ['private', '我知道影片和報告只有港湖特訓班的教練看得到，不會公開、不會給其他人、也不會拿去做廣告。'],
    ['storage', '我知道資料存在雲端服務（Supabase，日本東京機房），保存到停止使用後 1 年；我隨時可以要求查詢、更正或刪除。'],
    ['safety', '我知道課表是訓練建議；練習時會注意安全、量力而為，身體不舒服會停下來並就醫。']
  ];
  function vConsent() {
    $('#v').innerHTML = `<div class="hero"><div class="mk">港湖</div><h1>開始前，請先看過同意書</h1><p>一次就好，之後不用再填。</p></div>
      <div class="card"><b style="font-size:16px">家長同意書</b><div class="small muted" style="margin-bottom:6px">版本 ${G.CONSENT_VERSION}</div>
      ${CONSENT_ITEMS.map(([k, t]) => `<label class="ckrow"><input type="checkbox" data-c="${k}"><span>${esc(t)}</span></label>`).join('')}
      <label class="f" for="sn">家長姓名（等於簽名）</label><input type="text" id="sn" maxlength="40" autocomplete="name">
      <div class="err" id="err"></div><button class="btn or" id="go" disabled>同意並繼續</button></div>
      <div class="small muted">個人資料保護：依個人資料保護法，你可以隨時要求查詢、閱覽、更正、停止使用或刪除資料，請在「問教練」留言或聯絡港湖特訓班。</div>
      <button class="btn link" id="out">登出</button>`;
    const chk = () => { $('#go').disabled = !($$('[data-c]').every(c => c.checked) && $('#sn').value.trim()); };
    $$('[data-c]').forEach(c => c.onchange = chk); $('#sn').oninput = chk;
    $('#go').onclick = async () => {
      const b = $('#go'); b.disabled = true;
      const items = {}; CONSENT_ITEMS.forEach(([k]) => items[k] = true); items.at = new Date().toISOString();
      const { error } = await sb.from('pp_consents').insert({ version: G.CONSENT_VERSION, signed_name: $('#sn').value.trim(), items });
      if (error) { $('#err').textContent = G.errText(error); b.disabled = false; return; }
      CONSENT = true; render();
    };
    $('#out').onclick = logout;
  }

  /* ---------- 球員資料 ---------- */
  function playerForm(p) {
    p = p || { practice_days: [1, 3, 5] };
    return `<label class="f" for="pn">球員名字</label><input type="text" id="pn" maxlength="20" value="${esc(p.name || '')}" placeholder="例如：小安">
      <div class="row2"><div><label class="f" for="pb">出生年月</label><input type="month" id="pb" value="${esc(p.birth || '')}"></div>
      <div><label class="f" for="ph">投打</label><select id="ph"><option value="">請選擇</option>${HANDS.map(h => `<option ${p.hand === h ? 'selected' : ''}>${h}</option>`).join('')}</select></div></div>
      <label class="f">層級</label><div class="chips" id="pl">${LEVELS.map(l => `<button type="button" data-v="${l}" class="${p.level === l ? 'on' : ''}">${l}</button>`).join('')}</div>
      <label class="f" for="pt">所屬球隊（可以不填）</label><input type="text" id="pt" maxlength="40" value="${esc(p.team || '')}">
      <label class="f">每週可以在家練哪幾天？（教練排課會照這個）</label><div class="days7" id="pd">${[1, 2, 3, 4, 5, 6, 0].map(i => `<button type="button" data-d="${i}" class="${(p.practice_days || []).includes(i) ? 'on' : ''}">${WD[i]}</button>`).join('')}</div>
      <label class="f">球隊練習日（沒有就不用選）</label><div class="days7" id="ptd">${[1, 2, 3, 4, 5, 6, 0].map(i => `<button type="button" data-d="${i}" class="${p.team_day === i ? 'on' : ''}">${WD[i]}</button>`).join('')}</div>`;
  }
  function bindPlayerForm() {
    $$('#pl button').forEach(b => b.onclick = () => { $$('#pl button').forEach(x => x.classList.toggle('on', x === b && !x.classList.contains('on'))); });
    $$('#pd button').forEach(b => b.onclick = () => b.classList.toggle('on'));
    $$('#ptd button').forEach(b => b.onclick = () => { const was = b.classList.contains('on'); $$('#ptd button').forEach(x => x.classList.remove('on')); if (!was) b.classList.add('on'); });
  }
  function readPlayerForm() {
    const lv = $('#pl button.on'), td = $('#ptd button.on');
    return { name: $('#pn').value.trim(), birth: $('#pb').value || null, hand: $('#ph').value || null, level: lv ? lv.dataset.v : null, team: $('#pt').value.trim() || null,
      practice_days: $$('#pd button.on').map(b => +b.dataset.d), team_day: td ? +td.dataset.d : null };
  }
  function vAddPlayer(first) {
    const box = first ? '#v' : '#shp';
    const html = `${first ? '<div class="hero"><div class="mk">港湖</div><h1>新增球員</h1><p>填好以後，教練排課會照這些資料。</p></div>' : ''}<div class="card">${playerForm()}<div class="err" id="err"></div><button class="btn or" id="save">儲存</button></div>${first ? '<button class="btn link" id="out">登出</button>' : ''}`;
    if (first) $('#v').innerHTML = html; else sheet('新增球員', html);
    bindPlayerForm();
    $('#save').onclick = async () => {
      const d = readPlayerForm(); if (!d.name) { $('#err').textContent = '請填球員名字'; return; }
      $('#save').disabled = true;
      const { data, error } = await sb.from('pp_players').insert(d).select().single();
      if (error) { $('#err').textContent = G.errText(error); $('#save').disabled = false; return; }
      PLAYERS.push(data); CUR = data; localStorage.setItem('ghp_cur', data.id); closeSheet(); await loadPlayer(); TAB = 'home'; render();
    };
    if ($('#out')) $('#out').onclick = logout;
  }

  /* ---------- 走到哪一步：開通 → 前測 → 練習 → 後測 → 比一比 ---------- */
  const enr = () => { const t = G.today(); return D.enroll.filter(e => e.active && e.start <= t && t <= e.until).pop() || null; };
  const repOfTest = t => D.reports.find(r => r.test_id === t.id) || null;
  const realTests = () => D.tests.filter(t => repOfTest(t) || D.subs.some(s => s.test_id === t.id));
  const preOf = post => realTests().filter(t => t.kind === post.kind && t.created_at < post.created_at).pop() || null;
  function stage() {
    const ts = realTests(), t = ts[ts.length - 1] || null, pl = D.plans[D.plans.length - 1] || null, e = enr();
    if (t && !repOfTest(t)) return { s: t.phase === 'post' ? 'postwait' : 'wait', t, pl, e };
    if (pl) {
      const post = ts.filter(x => x.phase === 'post' && x.created_at > pl.created_at).pop();
      if (post) return { s: 'done', t: post, pl, e };
      const end = planEnd(pl), wk = Math.floor((G.parseD(G.today()) - G.parseD(pl.start)) / 864e5 / 7) + 1;
      return { s: G.today() >= end ? 'post' : 'train', pl, wk, t, e };
    }
    return { s: t ? 'noplan' : e ? 'pre' : 'join', t, e };
  }
  const kindOfPlan = pl => (reportById(pl.report_id) || {}).kind || '打擊';
  function pathHTML(st) {
    const at = { join: 0, pre: 1, wait: 1, noplan: 2, train: 2, post: 3, postwait: 3, done: 5 }[st.s];
    const wk = st.s === 'train' && st.wk >= 1 ? `第 ${st.wk} 週` : '練習';
    return `<div class="path">${['開通', '前測', wk, '後測', '比一比'].map((n, i) => `<div class="${i < at ? 'ok' : i === at ? 'now' : ''}"><i>${i < at ? ic('check', 14) : i + 1}</i><span>${n}</span></div>`).join('')}</div>`;
  }
  const TRY = ['073', '035', '234'];
  function stageCard(st) {
    const big = (t, d, btn) => `<div class="card">${pathHTML(st)}<div class="dt" style="margin:14px 0 4px">${t}</div><div class="small muted">${d}</div>${btn || ''}</div>`;
    if (st.s === 'join') return big('線上課程還沒開通', D.enroll.length ? '上一期已經結束，以前的報告和課表還是看得到。想繼續的話跟教練說一聲。' : '跟教練報名以後，教練會幫你開通，就可以開始做前測。',
      `<button class="btn or" id="join" style="margin-top:12px">${ic('chat')}跟教練報名</button>`) + `<div class="sec">先試看 3 個動作</div>${G.strip(TRY)}
      <div class="sec">課程怎麼進行</div><div class="card"><ol class="how"><li><b>前測</b>在家量幾個數字，拍一段影片傳給教練。</li><li><b>課表</b>教練看完影片，挑出最該先練的一件事，排 4 週在家練的課表。每個動作都有動畫。</li><li><b>回傳</b>不確定做得對不對，就拍給教練看，教練會畫出要改的地方。</li><li><b>後測</b>4 週後再測一次，跟前測放在一起比。</li></ol></div>`;
    if (st.s === 'pre') return big('先做前測', '大約 15 分鐘。準備捲尺、手機和一塊空地，衣服穿合身一點。', `<button class="btn or" id="doPre" style="margin-top:12px">${ic('cam')}開始前測</button>`);
    if (st.s === 'wait' || st.s === 'postwait') return big(st.s === 'wait' ? '前測送出了，教練看片中' : '後測送出了，教練看片中', `${md(st.t.created_at)} 送出的${esc(st.t.kind)}影片，通常 2 天內會看完。看完會在「問教練」通知你。`);
    if (st.s === 'noplan') return big('報告好了', '課表還在排，排好會出現在「課表」。', `<button class="btn" data-go="report" style="margin-top:12px">${ic('doc', 19)}看報告</button>`);
    if (st.s === 'train') return big(st.wk < 1 ? `課表 ${md(st.pl.start)} 開始` : `課表第 ${st.wk} 週，共 ${st.pl.weeks} 週`, `${md(planEnd(st.pl))} 練完以後做後測，看看有沒有進步。`, `<div class="row2" style="margin-top:12px"><button class="btn" data-go="report">${ic('doc', 19)}看報告</button><button class="btn navy" data-go="plan">${ic('cal', 19)}看課表</button></div>`);
    if (st.s === 'post') return big(`${st.pl.weeks} 週練完了，來做後測`, st.e ? '跟前測做一樣的項目，拍一樣的角度，這樣才比得出來。' : '這一期的時間到了。想做後測，請跟教練說一聲。', st.e ? `<button class="btn or" id="doPost" style="margin-top:12px">${ic('cam')}開始後測</button>` : `<button class="btn or" id="join" style="margin-top:12px">${ic('chat')}跟教練說</button>`);
    return big('這一期完成了', '前測和後測放在一起看，問題改善了哪些、接下來要練什麼，都在報告裡。', `<button class="btn or" data-go="report" style="margin-top:12px">${ic('doc', 19)}看前後比較</button>`);
  }
  function bindStage(st) {
    if ($('#doPre')) $('#doPre').onclick = () => startTest('pre');
    if ($('#doPost')) $('#doPost').onclick = () => startTest('post', kindOfPlan(st.pl));
    if ($('#join')) $('#join').onclick = () => { PREFILL = `你好，我想幫${CUR.name}報名線上課程。`; go('chat'); };
  }

  /* ---------- 首頁 ---------- */
  const subsOf = id => D.subs.filter(s => s.purpose === 'check' && s.move_id === id);
  const fbOf = id => D.reports.filter(r => r.purpose === 'check' && subsOf(id).some(s => s.id === r.submission_id));
  function itemsHTML(ds, d) {
    return d.items.map((it, i) => {
      const id = G.mid(it.video), has = id && G.MOVES[id], fb = has ? fbOf(id).length : 0, wt = has && subsOf(id).some(s => s.status !== 'done');
      return `<div class="it ${isDone(ds, i) ? 'done' : ''}"><button class="ck ${isDone(ds, i) ? 'on' : ''}" data-ck="${ds}|${i}" aria-label="做完了">${ic('check', 18)}</button>
      <div class="b"><div class="nm">${esc(it.name)}</div><div class="ps">${esc(it.sets)} 組，每組 ${esc(it.reps)} 下${it.aux ? `<br>用：${esc(it.aux)}` : ''}</div>${it.tip ? `<div class="tip">${esc(it.tip)}</div>` : ''}${fb ? '<span class="pill p-team">教練有回饋</span>' : wt ? '<span class="pill p-home">教練看片中</span>' : ''}</div>
      ${has ? `<button class="th" data-v="${id}" data-it="${ds}|${i}" aria-label="看 ${esc(it.name)} 的動畫"><img loading="lazy" alt="" src="${G.poster(id)}"><i>${ic('play', 14)}</i></button>` : ''}</div>`;
    }).join('');
  }
  function dayCard(ds, big) {
    const d = dayOf(ds), dd = G.parseD(ds), isT = ds === G.today();
    const head = `<div class="dh"><div class="dt">${isT ? '今天' : ''}<span class="num" style="font-size:${big ? 24 : 20}px;margin-left:${isT ? 6 : 0}px">${dd.getMonth() + 1}/${dd.getDate()}</span> <span class="small muted">週${WD[dd.getDay()]}</span></div><span class="pill p-${safeType(d && d.type)}">${typeName(d && d.type)}</span></div>`;
    if (!d) return `<div class="card">${head}<div class="empty" style="padding:14px 0 6px"><b>休息日</b>今天不用練，好好睡覺。</div></div>`;
    if (d.type === 'team') return `<div class="card">${head}<div class="empty" style="padding:14px 0 6px"><b>球隊練習</b>跟著球隊練，今天不用另外做功課。</div></div>`;
    const r = dayRatio(ds) || 0, n = d.items.filter((_, i) => isDone(ds, i)).length;
    return `<div class="card">${head}<div style="font-weight:800;font-size:16px">${esc(d.title)}</div><div class="small muted">大約 ${mins(d)} 分鐘，${d.items.length} 個動作。點圖片看動畫</div>
      <div class="prog" style="margin:10px 0 4px"><div class="bar"><i style="width:${Math.round(r * 100)}%"></i></div><span class="small" style="font-weight:800">${n}/${d.items.length}</span></div>
      ${itemsHTML(ds, d)}
      ${n < d.items.length ? `<button class="btn" data-all="${ds}" style="margin-top:10px">${ic('check', 19)}全部做完了</button>` : `<div class="empty" style="padding:12px 0 0"><b style="color:var(--green)">今天的功課做完了</b></div>`}</div>`;
  }
  function vHome() {
    const st = stage(), t0 = G.parseD(G.today()), m0 = G.monday(t0), days = [...Array(7)].map((_, i) => G.addDays(m0, i));
    const mini = days.map(d => { const ds = G.fmt(d), dd = dayOf(ds), r = dayRatio(ds); const cls = !dd ? '' : dd.type === 'team' ? 'team' : r === 1 ? 'full' : r > 0 ? 'half' : 'home'; return `<div>${WD[d.getDay()]}<i class="${cls} ${ds === G.today() ? 'today' : ''}"></i></div>`; }).join('');
    const homeDays = days.filter(d => (dayOf(G.fmt(d)) || {}).type === 'home'), doneDays = homeDays.filter(d => dayRatio(G.fmt(d)) === 1).length;
    const last = D.msgs[D.msgs.length - 1], u = unread(), on = !!planFor(G.today());
    const pl = st.pl, nextFirst = pl && pl.start > G.today() ? Object.keys(pl.days).sort().find(ds => pl.days[ds].type === 'home') : null;
    const ep = window.GHLessons && GHLessons.next ? GHLessons.next(USER.id) : null;
    $('#v').innerHTML = `<h1>${esc(CUR.name)}，加油！</h1><p class="sub">${on ? `這週要在家練 ${homeDays.length} 天，已經完成 ${doneDays} 天` : '先測、再練、再測一次，看看自己進步多少'}</p>
      ${on && st.s === 'train' ? dayCard(G.today(), true) : ''}
      ${stageCard(st)}
      ${nextFirst ? `<div class="card"><div class="dh"><div class="dt">第一次練習</div><span class="pill p-home">${md(nextFirst)}（${WD[G.parseD(nextFirst).getDay()]}）</span></div><div style="font-weight:800">${esc(pl.days[nextFirst].title)}</div><div class="small muted" style="margin-bottom:10px">大約 ${mins(pl.days[nextFirst])} 分鐘，${pl.days[nextFirst].items.length} 個動作，可以先看動畫熟悉一下</div><button class="btn navy" id="seeNext">${ic('cal', 19)}看課表</button></div>` : ''}
      ${on ? `<div class="sec">這週</div><div class="card"><div class="mini7">${mini}</div><div class="small muted" style="margin-top:10px;text-align:center">綠色是做完的天數，淺綠是球隊練習</div></div>` : ''}
      ${ep ? `<div class="sec">小教室</div><button class="card epn" data-ep="${ep.no}"><img alt="" src="${G.poster(ep.cover)}"><span><small>第 ${ep.no} 集</small><b>${esc(ep.title)}</b></span>${ic('r', 18)}</button>` : ''}
      ${last ? `<div class="sec">教練</div><button class="card" data-go="chat" style="width:100%;text-align:left;display:flex;gap:12px;align-items:center"><span class="mk" style="background:var(--navy)">教</span><div style="flex:1;min-width:0"><b style="font-size:14px">${last.sender === 'coach' ? esc(last.sender_name || '教練') : '你'}${u ? ` <span class="pill p-home">${u} 則新訊息</span>` : ''}</b><div class="small muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(last.body)}</div></div>${ic('r', 18)}</button>` : ''}`;
    if ($('#seeNext')) $('#seeNext').onclick = () => { WDAY = nextFirst; go('plan'); };
    $$('[data-ep]').forEach(b => b.onclick = () => { LESSON = +b.dataset.ep; go('lesson'); });
    bindStage(st); bindCommon();
  }

  /* ---------- 課表 ---------- */
  function vPlan() {
    if (!D.plans.length) { const st = stage(); $('#v').innerHTML = `<h1>課表</h1><p class="sub">做完前測，教練看過影片才會排課表</p>${stageCard(st)}`; bindStage(st); bindCommon(); return; }
    const pl = planFor(WDAY) || planNow();
    const m0 = G.monday(G.parseD(WDAY)), days = [...Array(7)].map((_, i) => G.addDays(m0, i)), thisWk = G.fmt(G.monday(G.parseD(G.today()))) === G.fmt(m0);
    const strip = days.map(d => { const ds = G.fmt(d), dd = dayOf(ds), t = safeType(dd && dd.type), r = dayRatio(ds);
      return `<button class="d ${ds === WDAY ? 'on' : ''} ${ds === G.today() ? 'td' : ''}" data-d="${ds}"><span class="w">${WD[d.getDay()]}</span><span class="n num">${d.getDate()}</span><span class="pill p-${t}" style="padding:1px 5px;font-size:10.5px">${t === 'home' ? '練習' : t === 'team' ? '球隊' : '休息'}</span>${r === 1 ? `<span class="ok">${ic('check')}</span>` : ''}</button>`; }).join('');
    const kind = kindOfPlan(pl);
    $('#v').innerHTML = `<h1>課表</h1><p class="sub">${md(pl.start)}–${md(planEnd(pl))}，共 ${pl.weeks} 週，主要練「${esc(cpOf(kind, pl.focus).short)}」</p>
      <div class="wh"><button class="ar" data-w="-1" aria-label="上一週">${ic('l')}</button><div class="wt num">${days[0].getMonth() + 1}/${days[0].getDate()} – ${days[6].getMonth() + 1}/${days[6].getDate()}${thisWk ? '<small>本週</small>' : ''}</div><button class="ar" data-w="1" aria-label="下一週">${ic('r')}</button></div>
      <div class="strip">${strip}</div>${dayCard(WDAY)}${!thisWk ? `<button class="btn ghost" data-w="0">回到這週</button>` : ''}
      <div class="small muted" style="margin-top:12px">身體痛就停下來，跟教練說。痛超過一天要去看醫生。</div>`;
    $$('[data-d]').forEach(b => b.onclick = () => { WDAY = b.dataset.d; render(); });
    $$('[data-w]').forEach(b => b.onclick = () => { const k = +b.dataset.w; WDAY = k === 0 ? G.today() : G.fmt(G.addDays(G.parseD(WDAY), 7 * k)); render(); });
    bindCommon();
  }

  /* ---------- 看動畫、拍給教練看 ---------- */
  function moveSheet(id, ref) {
    const m = G.MOVES[id]; if (!m) { toast('這個動作還沒有動畫'); return; }
    let it = null, ds = null; if (ref) { const [a, i] = ref.split('|'); ds = a; it = (dayOf(a) || { items: [] }).items[+i]; }
    const inPlan = D.plans.some(p => Object.values(p.days).some(d => d.items.some(x => G.mid(x.video) === id))) || D.reports.some(r => (r.moves || []).includes(id));
    const wt = subsOf(id).filter(s => s.status !== 'done');
    sheet(m.name, `${it ? `<div class="doit"><b>${esc(it.sets)} 組，每組 ${esc(it.reps)} 下</b>${it.aux ? `<span>用：${esc(it.aux)}</span>` : ''}${it.tip ? `<span>${esc(it.tip)}</span>` : ''}</div>` : ''}${G.moveHTML(id, CUR.hand)}
      ${fbOf(id).length ? `<div class="sec">教練的回饋</div><div id="fbs"><div class="loading" style="padding:16px">載入中…</div></div>` : ''}
      ${wt.length ? `<div class="test">${md(wt[0].created_at)} 傳的影片，教練還在看。</div>` : ''}
      ${inPlan && enr() ? `<button class="btn or" id="sendMove">${ic('cam')}拍給教練看</button><div class="small muted" style="text-align:center;margin-top:8px">不確定做得對不對，拍 5 下傳給教練</div>` : ''}`);
    if ($('#sendMove')) $('#sendMove').onclick = () => checkSheet(id, ds);
    if ($('#fbs')) Promise.all(fbOf(id).map(fbHTML)).then(h => { if ($('#fbs')) { $('#fbs').innerHTML = h.join(''); bindCommon($('#fbs')); } });
  }
  function filePicker(onPick) {
    return f => {
      if (!f) return false;
      if (f.size > MAX_MB * 1048576) { toast(`這支影片 ${(f.size / 1048576).toFixed(0)} MB，超過 50 MB。請在相簿按「編輯」剪到 15 秒內再選一次。`); return false; }
      onPick(f); return true;
    };
  }
  async function upload(file) {
    const ext = /quicktime|mov/i.test(file.type || file.name) ? 'mov' : (/webm/.test(file.type) ? 'webm' : 'mp4');
    const path = `${USER.id}/${CUR.id}/${G.uuid()}.${ext}`;
    const up = await sb.storage.from('pp-uploads').upload(path, file, { contentType: file.type || (ext === 'mov' ? 'video/quicktime' : 'video/mp4'), upsert: false });
    if (up.error) throw up.error;
    return path;
  }
  function checkSheet(id, ds) {
    const m = G.MOVES[id]; let file = null;
    const draw = () => {
      sheet('拍給教練看', `<div class="card" style="display:flex;gap:12px;align-items:center"><img alt="" src="${G.poster(id)}" style="width:64px;height:80px;object-fit:cover;border-radius:10px"><div><b>${esc(m.name)}</b><div class="small muted">做 5 下，15 秒內。全身都要拍到，手機放穩不要動。</div></div></div>
        ${file ? `<video src="${URL.createObjectURL(file)}" controls playsinline></video><button class="btn ghost" id="rep" style="margin-top:8px">換一支影片</button>` : `<label class="drop">${ic('up')}<b>選擇影片</b><span>從相簿選，50 MB 以內</span><input type="file" accept="video/*" id="file" hidden></label>`}
        <label class="f" for="cn">想問教練什麼？（可以不寫）</label><textarea id="cn" rows="2" maxlength="500" placeholder="例如：這樣膝蓋會不會太彎">${esc(CHKNOTE)}</textarea>
        <div class="err" id="err"></div><button class="btn or" id="send" ${file ? '' : 'disabled'}>送給教練</button>`);
      $('#cn').oninput = e => { CHKNOTE = e.target.value; };
      if ($('#file')) $('#file').onchange = e => { if (!filePicker(f => { file = f; draw(); })(e.target.files[0])) e.target.value = ''; };
      if ($('#rep')) $('#rep').onclick = () => { file = null; draw(); };
      $('#send').onclick = async () => {
        const b = $('#send'); b.disabled = true; b.innerHTML = '<span class="spin"></span>上傳中…';
        try {
          const path = await upload(file);
          const { error } = await sb.from('pp_submissions').insert({ player_id: CUR.id, kind: m.main === '非投打' || !['打擊', '投球', '捕手'].includes(m.main) ? '打擊' : m.main, note: CHKNOTE.trim().slice(0, 500), video_path: path, purpose: 'check', move_id: id, day: ds || null });
          if (error) { await sb.storage.from('pp-uploads').remove([path]); throw error; }
          CHKNOTE = ''; await loadPlayer(); closeSheet(); render(); toast('傳出去了，教練看完會回覆你');
        } catch (er) { if ($('#err')) $('#err').textContent = G.errText(er); b.disabled = false; b.textContent = '送給教練'; }
      };
    };
    draw();
  }

  /* ---------- 前測、後測 ---------- */
  function phoneSVG(kind) {
    if (kind === '打擊') return `<svg viewBox="0 0 300 190" style="width:100%;display:block" role="img" aria-label="手機放在捕手後面 2 到 3 步"><rect width="300" height="190" rx="14" fill="#E3EFEB"/><path d="M150 20 L150 120" stroke="#C5DDD5" stroke-width="2" stroke-dasharray="5 5"/><circle cx="150" cy="24" r="9" fill="#fff" stroke="#4E8676" stroke-width="2"/><text x="150" y="12" font-size="11" text-anchor="middle" fill="#2F6B5C">投手方向</text><path d="M140 118 h20 v8 l-10 8 l-10 -8z" fill="#fff" stroke="#15242E" stroke-width="2"/><circle cx="122" cy="122" r="11" fill="#1B3240"/><text x="104" y="126" font-size="11" text-anchor="end" fill="#15242E">球員</text><rect x="140" y="160" width="20" height="26" rx="4" fill="#FE7F2D"/><text x="168" y="178" font-size="12" fill="#A8490A" font-weight="700">手機（捕手後面 2–3 步）</text></svg>`;
    if (kind === '捕手') return `<svg viewBox="0 0 300 190" style="width:100%;display:block" role="img" aria-label="手機放在捕手斜前方 4 步"><rect width="300" height="190" rx="14" fill="#E3EFEB"/><path d="M150 20 L150 130" stroke="#C5DDD5" stroke-width="2" stroke-dasharray="5 5"/><text x="150" y="14" font-size="11" text-anchor="middle" fill="#2F6B5C">投手方向</text><path d="M140 128 h20 v8 l-10 8 l-10 -8z" fill="#fff" stroke="#15242E" stroke-width="2"/><circle cx="150" cy="162" r="11" fill="#1B3240"/><text x="170" y="167" font-size="11" fill="#15242E">捕手</text><rect x="214" y="52" width="20" height="26" rx="4" fill="#FE7F2D"/><path d="M216 80 L160 152" stroke="#FE7F2D" stroke-width="2" stroke-dasharray="4 4"/><text x="224" y="44" font-size="12" text-anchor="middle" fill="#A8490A" font-weight="700">手機（斜前方 4 步）</text></svg>`;
    return `<svg viewBox="0 0 300 190" style="width:100%;display:block" role="img" aria-label="手機放在側面 4 到 5 步"><rect width="300" height="190" rx="14" fill="#E3EFEB"/><ellipse cx="80" cy="95" rx="38" ry="26" fill="#D8C9A8"/><circle cx="80" cy="95" r="10" fill="#1B3240"/><path d="M118 95 L270 95" stroke="#C5DDD5" stroke-width="2" stroke-dasharray="5 5"/><text x="262" y="88" font-size="11" text-anchor="end" fill="#2F6B5C">本壘方向</text><rect x="70" y="150" width="20" height="26" rx="4" fill="#FE7F2D"/><text x="98" y="170" font-size="12" fill="#A8490A" font-weight="700">手機（側面 4–5 步，胸口那一側）</text></svg>`;
  }
  const GEAR = [['band', '彈力繩'], ['bat', '球棒'], ['tee', '打擊座和擋網'], ['ball', '網球或軟球'], ['roller', '滾筒'], ['step', '穩的樓梯或矮階'], ['med', '藥球（1–2 公斤）']];
  let SH = null, CHKNOTE = '', PREFILL = '', LESSON = 0;
  function startTest(phase, kind) {
    SH = { phase, kind: kind || (D.tests.length ? D.tests[D.tests.length - 1].kind : '打擊'), steps: phase === 'pre' ? ['kind', 'gear', 'num', 'how', 'send'] : ['num', 'how', 'send'], i: 0, data: {}, pain: '', gear: (CUR.gear || []).slice(), note: '', file: null, url: null, sent: false, busy: false, testId: null };
    go('test');
  }
  function vTest() {
    if (!SH) return go('home');
    const nm = SH.phase === 'pre' ? '前測' : '後測';
    if (SH.sent) {
      $('#v').innerHTML = `<h1>${nm}</h1><div class="card" style="text-align:center;padding:28px 16px"><div style="width:64px;height:64px;border-radius:50%;background:var(--greens);color:var(--green);display:flex;align-items:center;justify-content:center;margin:0 auto 10px">${ic('check', 34)}</div>
        <div class="dt">${nm}送出了</div><div class="small muted" style="margin:6px 0 16px">教練通常 2 天內會看完，看完會${SH.phase === 'pre' ? '給你報告和課表' : '把前測和後測放在一起比給你看'}。</div><button class="btn navy" id="home">回首頁</button></div>`;
      $('#home').onclick = () => { SH = null; go('home'); }; return;
    }
    const cur = SH.steps[SH.i], T = G.TESTS[SH.kind], foot = (l, ok) => `<div class="row2" style="margin-top:14px"><button class="btn" id="bk">${SH.i ? '上一步' : '先不要'}</button><button class="btn or" id="nx" ${ok === false ? 'disabled' : ''}>${l || '下一步'}</button></div>`;
    const no = SH.i + 1;
    let h = '';
    if (cur === 'kind') h = `<div class="dt" style="margin-bottom:12px">${no}. 這次要練什麼？</div><div class="choice three">${[['打擊', 'bat'], ['投球', 'ball'], ['捕手', 'mitt']].map(([k, i]) => `<button class="ch ${SH.kind === k ? 'on' : ''}" data-k="${k}">${ic(i)}${k}</button>`).join('')}</div><div class="small muted" style="margin-top:10px">一次先專心練一項。</div>${foot()}`;
    if (cur === 'gear') h = `<div class="dt" style="margin-bottom:4px">${no}. 家裡有什麼？</div><p class="sub">有的點一下，沒有就不用選。教練會照家裡有的東西排課表</p><div class="chips big">${GEAR.map(([k, n]) => `<button data-g="${k}" class="${SH.gear.includes(k) ? 'on' : ''}">${n}</button>`).join('')}</div>${foot()}`;
    if (cur === 'num') h = `<div class="dt" style="margin-bottom:4px">${no}. 量幾個數字</div><p class="sub">只跟自己比，不跟別人比。先熱身 5 分鐘再測</p>
      ${T.map(t => `<div class="card tn"><div><b>${t.n}</b>${t.opt ? '<span class="pill p-rest">可以不填</span>' : ''}<p>${t.how}</p></div><label><input type="number" inputmode="decimal" data-n="${t.k}" min="${t.min}" max="${t.max}" step="${t.step || 1}" value="${SH.data[t.k] == null ? '' : SH.data[t.k]}" aria-label="${t.n}"><span>${t.u}</span></label></div>`).join('')}
      <div class="card"><b>現在身體有沒有哪裡痛？</b><div class="chips" style="margin:8px 0"><button data-pn="0" class="${SH.hurt === false ? 'on' : ''}">沒有</button><button data-pn="1" class="${SH.hurt ? 'on' : ''}">有</button></div>${SH.hurt ? `<input type="text" id="pain" maxlength="60" placeholder="哪裡痛、痛多久了" value="${esc(SH.pain)}"><div class="small" style="color:var(--red);margin-top:8px">會痛就先不要測。填好給教練知道，痛超過一天要先去看醫生。</div>` : ''}</div>
      <div class="err" id="err"></div>${foot()}`;
    if (cur === 'how') h = `<div class="dt" style="margin-bottom:10px">${no}. 手機放好，開始拍</div><div class="card" style="padding:10px">${phoneSVG(SH.kind)}</div>
      <div class="card"><ul class="tips">${['手機<b>橫著拿</b>，高度在腰到胸口，放穩不要移動', `${{ 打擊: '球員全身和球棒', 投球: '球員全身，從抬腿到投完', 捕手: '球員全身和手套' }[SH.kind]}都要在畫面裡`, `先站好 1 秒再開始，${{ 打擊: '揮 5 下', 投球: '投 5 球', 捕手: '接 3 球、擋 3 球' }[SH.kind]}`, '整支影片<b>15 秒內</b>，太長會傳不上去', SH.phase === 'post' ? '<b>角度和距離要跟前測一樣</b>' : '記得手機放哪裡，4 週後要拍一樣的角度'].concat(SH.kind === '打擊' ? [] : ['手機不要放在球會飛過去的地方']).map(t => `<li>${ic('check')}<span>${t}</span></li>`).join('')}</ul></div>${foot('拍好了')}`;
    if (cur === 'send') h = `<div class="dt" style="margin-bottom:10px">${no}. 選影片送給教練</div>
      ${SH.url ? `<video src="${SH.url}" controls playsinline></video><div class="small muted" style="margin-top:6px">${(SH.file.size / 1048576).toFixed(1)} MB</div><button class="btn ghost" id="rep" style="margin-top:8px">換一支影片</button>` : `<label class="drop">${ic('up')}<b>選擇影片</b><span>從相簿選剛剛拍的影片，50 MB 以內</span><input type="file" accept="video/*" id="file" hidden></label>`}
      <label class="f" for="note">有什麼想讓教練知道的？（可以不寫）</label><textarea id="note" rows="3" maxlength="500" placeholder="例如：最近比賽常常打成滾地球">${esc(SH.note)}</textarea>
      <div class="small muted" style="margin:8px 2px 0">${ic('lock', 14)} 影片只有港湖的教練看得到，你隨時可以在「我的」刪除。</div>
      <div class="err" id="err"></div>${foot('送給教練', !!SH.file && !SH.busy)}`;
    $('#v').innerHTML = `<h1>${nm}</h1><div class="wz">${SH.steps.map((_, i) => `<i class="${i <= SH.i ? 'on' : ''}"></i>`).join('')}</div>${h}`;
    const re = () => { const y = window.scrollY; vTest(); window.scrollTo(0, y); };
    $$('[data-k]').forEach(b => b.onclick = () => { SH.kind = b.dataset.k; re(); });
    $$('[data-g]').forEach(b => b.onclick = () => { const k = b.dataset.g, i = SH.gear.indexOf(k); if (i >= 0) SH.gear.splice(i, 1); else SH.gear.push(k); re(); });
    $$('[data-n]').forEach(x => x.oninput = () => { SH.data[x.dataset.n] = x.value === '' ? null : +x.value; });
    $$('[data-pn]').forEach(b => b.onclick = () => { SH.hurt = b.dataset.pn === '1'; re(); });
    if ($('#pain')) $('#pain').oninput = e => { SH.pain = e.target.value; };
    if ($('#note')) $('#note').oninput = e => { SH.note = e.target.value; };
    $('#bk').onclick = () => { if (!SH.i) { SH = null; return go('home'); } SH.i--; vTest(); window.scrollTo(0, 0); };
    if ($('#file')) $('#file').onchange = e => { if (!filePicker(f => { SH.file = f; SH.url = URL.createObjectURL(f); re(); })(e.target.files[0])) e.target.value = ''; };
    if ($('#rep')) $('#rep').onclick = () => { SH.file = null; SH.url = null; re(); };
    $('#nx').onclick = async () => {
      if (cur === 'num') {
        const er = $('#err');
        for (const t of T) { const v = SH.data[t.k]; if (v == null) { if (!t.opt && !SH.hurt) { er.textContent = `還沒填「${t.n}」`; return; } continue; } if (!(v >= t.min && v <= t.max)) { er.textContent = `「${t.n}」要在 ${t.min} 到 ${t.max} 之間，再看一次有沒有打錯`; return; } }
        if (SH.hurt === undefined) { er.textContent = '請回答身體有沒有哪裡痛'; return; }
        if (SH.hurt && !SH.pain.trim()) { er.textContent = '請寫一下哪裡痛'; return; }
      }
      if (cur === 'send') return sendTest();
      SH.i++; vTest(); window.scrollTo(0, 0);
    };
  }
  async function sendTest() {
    const b = $('#nx'); b.disabled = true; b.innerHTML = '<span class="spin"></span>上傳中…'; SH.busy = true;
    try {
      if (SH.phase === 'pre' && JSON.stringify(SH.gear) !== JSON.stringify(CUR.gear || [])) { const { error } = await sb.from('pp_players').update({ gear: SH.gear }).eq('id', CUR.id); if (error) throw error; CUR.gear = SH.gear.slice(); }
      const path = await upload(SH.file);
      const fail = async e => { await sb.storage.from('pp-uploads').remove([path]); throw e; };
      if (!SH.testId) {
        const data = {}; G.TESTS[SH.kind].forEach(t => { if (SH.data[t.k] != null) data[t.k] = SH.data[t.k]; }); if (SH.hurt) data.pain = SH.pain.trim();
        const id = G.uuid(), { error } = await sb.from('pp_tests').insert({ id, player_id: CUR.id, phase: SH.phase, kind: SH.kind, data }); if (error) await fail(error); SH.testId = id;
      }
      const { error } = await sb.from('pp_submissions').insert({ player_id: CUR.id, kind: SH.kind, note: SH.note.trim().slice(0, 500), video_path: path, purpose: SH.phase, test_id: SH.testId }); if (error) await fail(error);
      SH.sent = true; SH.file = null; await loadPlayer(); vTest(); window.scrollTo(0, 0);
    } catch (er) { SH.busy = false; if ($('#err')) $('#err').textContent = G.errText(er); b.disabled = false; b.textContent = '送給教練'; }
  }

  /* ---------- 報告 ---------- */
  async function fbHTML(r) {
    const s = D.subs.find(x => x.id === r.submission_id), m = s && G.MOVES[s.move_id], img = r.frame_path ? await G.signedUrl('pp-frames', r.frame_path) : null;
    return `<div class="card"><div class="dh"><b>${esc(m ? m.name : '動作回饋')}</b><span class="pill p-navy">${md(r.created_at)}</span></div>${img ? `<img class="frame" src="${esc(img)}" alt="教練在你的影片上畫的重點">` : ''}
      ${r.note ? `<div class="quote">${esc(r.note).replace(/\n/g, '<br>')}<div class="by">${esc(r.coach_name)} 教練</div></div>` : ''}
      ${(r.moves || []).length ? `<div class="small muted" style="margin-top:12px;font-weight:800">教練推薦你練這些</div>${G.strip(r.moves)}` : ''}
      ${s && s.video_path ? `<button class="btn link" data-m="${esc(s.video_path)}">看我拍的影片</button>` : ''}</div>`;
  }
  function beforeAfter(r) {
    const post = D.tests.find(t => t.id === r.test_id), pre = post && preOf(post); if (!post || !pre) return '';
    const r0 = repOfTest(pre), old = r0 ? r0.problems || [] : [], now = r.problems || [], fixed = old.filter(k => !now.includes(k)), rows = G.compare(post.kind, pre.data, post.data);
    const v = t => (D.subs.find(s => s.test_id === t.id) || {}).video_path, a = v(pre), b = v(post);
    return `<div class="sec">前測和後測</div><div class="card">${rows.length ? G.compareTable(rows) : ''}
      ${fixed.length ? `<div class="fx ok">${ic('check', 18)}<div><b>改善了</b>${fixed.map(k => esc(cpOf(r.kind, k).short)).join('、')}</div></div>` : ''}
      ${now.length ? `<div class="fx">${ic('r', 18)}<div><b>接下來繼續練</b>${now.map(k => esc(cpOf(r.kind, k).short)).join('、')}</div></div>` : ''}
      ${a && b ? `<button class="btn" data-cmp="${esc(a)}|${esc(b)}" style="margin-top:12px">${ic('play', 16)}兩支影片放在一起看</button>` : ''}</div>`;
  }
  async function reportHTML(r) {
    const f = cpOf(r.kind, r.focus), frame = r.frame_path ? await G.signedUrl('pp-frames', r.frame_path) : null, pl = D.plans.find(p => p.report_id === r.id), P = r.problems || [];
    return `<div class="card"><div class="rh"><div class="big num">${md(r.created_at)}<small>${r.purpose === 'post' ? '後測' : '前測'}</small></div><div><b style="font-size:17px">${esc(r.kind)}動作報告</b><div class="small muted">${esc(r.coach_name)} 教練看過</div></div></div>
      ${frame ? `<img class="frame" src="${esc(frame)}" alt="教練擷取的影片畫面">` : ''}</div>
      ${r.purpose === 'post' ? beforeAfter(r) : ''}
      ${r.focus ? `<div class="focus">${ic('cal', 28)}<div><small>${pl ? `接下來 ${pl.weeks} 週主要練` : '最需要練的'}</small><b>${esc(f.short)}</b></div></div>` : ''}
      ${P.length ? `<div class="sec">這次看到的重點</div><div class="card" style="padding-top:4px">${P.map((k, i) => { const t = cpOf(r.kind, k);
        return `<div class="pb" style="${i === 0 ? 'border-top:0' : ''}"><span class="k num">${i + 1}</span><div style="min-width:0"><b>${esc(t.title)}</b><p>${esc(t.desc)}</p>${t.why ? `<div class="why">為什麼重要：${esc(t.why)}</div>` : ''}</div></div>`; }).join('')}</div>` : ''}
      ${(r.moves || []).length ? `<div class="sec">推薦你練的動作</div>${G.strip(r.moves)}` : ''}
      ${r.note ? `<div class="sec">教練的話</div><div class="quote">${esc(r.note).replace(/\n/g, '<br>')}<div class="by">${esc(r.coach_name)} 教練</div></div>` : ''}
      ${pl ? `<button class="btn navy" data-go="plan" style="margin-top:16px">${ic('cal', 19)}看 ${pl.weeks} 週課表</button>` : ''}`;
  }
  async function vReport() {
    const st = stage(), waiting = D.subs.filter(s => s.status !== 'done'), full = D.reports.filter(r => r.purpose !== 'check'), fb = D.reports.filter(r => r.purpose === 'check'), cur = full[0];
    const wn = s => s.purpose === 'check' ? `${(G.MOVES[s.move_id] || {}).name || '動作'}` : `${esc(s.kind)}${s.purpose === 'post' ? '後測' : '前測'}`;
    $('#v').innerHTML = `<h1>報告</h1><p class="sub">教練看完影片寫給你的</p>
      ${waiting.map(s => `<div class="card" style="display:flex;gap:12px;align-items:center"><span class="pill p-home">看片中</span><div style="flex:1"><b>${esc(wn(s))}</b><div class="small muted">${md(s.created_at)} 傳的，通常 2 天內會看完</div></div>${s.video_path ? `<button class="play" data-m="${esc(s.video_path)}" aria-label="看我的影片">${ic('play')}</button>` : ''}</div>`).join('')}
      <div id="rep">${cur ? '<div class="loading">載入中…</div>' : (waiting.length ? '' : stageCard(st))}</div>
      <div id="fbl"></div>
      ${full.length > 1 ? `<div class="sec">以前的報告</div><div class="card" style="padding-top:4px">${full.slice(1).map(r => `<button class="hist" data-r="${r.id}"><span class="pill p-navy">${md(r.created_at)}</span><span style="flex:1;font-weight:700">${esc(r.kind)}${r.purpose === 'post' ? '後測' : '前測'}${r.focus ? '，' + esc(cpOf(r.kind, r.focus).short) : ''}</span>${ic('r', 18)}</button>`).join('')}</div>` : ''}
      ${cur && enr() && !waiting.some(s => s.purpose !== 'check') && st.s !== 'post' ? '<button class="btn ghost" id="more" style="margin-top:16px">再測另一項（打擊、投球、捕手）</button>' : ''}`;
    if (cur) { const h = await reportHTML(cur); if ($('#rep')) $('#rep').innerHTML = h; }
    if (fb.length) { const h = (await Promise.all(fb.slice(0, 6).map(fbHTML))).join(''); if ($('#fbl')) $('#fbl').innerHTML = `<div class="sec">動作回饋</div>${h}`; }
    $$('[data-r]').forEach(b => b.onclick = async () => { const r = reportById(b.dataset.r); sheet(`${md(r.created_at)} 的報告`, await reportHTML(r)); });
    if ($('#more')) $('#more').onclick = () => startTest('pre');
    bindStage(st); bindCommon();
  }

  /* ---------- 小教室 ---------- */
  function vLesson() {
    if (!window.GHLessons) { $('#v').innerHTML = '<h1>小教室</h1><div class="card empty"><b>準備中</b></div>'; return; }
    GHLessons.render($('#v'), { uid: USER.id, open: !!enr() || D.plans.length > 0, hand: CUR.hand, no: LESSON, onNo: n => { LESSON = n; }, join: () => { PREFILL = `你好，我想幫${CUR.name}報名線上課程。`; go('chat'); }, sheetMove: id => moveSheet(id) });
  }

  /* ---------- 問教練 ---------- */
  async function vChat() {
    const ids = D.msgs.filter(m => m.sender === 'coach' && !m.read_parent).map(m => m.id);
    if (ids.length) { await sb.from('pp_messages').update({ read_parent: true }).in('id', ids); D.msgs.forEach(m => { if (ids.includes(m.id)) m.read_parent = true; }); const d = $('#tb [data-t=chat] .dot'); if (d) d.remove(); }
    const tm = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    $('#v').innerHTML = `<h1>問教練</h1><p class="sub">動作不會做、課表要調整，都可以直接問</p>
      <div class="chat">${D.msgs.length ? D.msgs.map(m => `<div class="bb ${m.sender}">${esc(m.body)}<div class="m">${m.sender === 'coach' ? esc(m.sender_name || '教練') + '・' : ''}${tm(m.created_at)}</div></div>`).join('') : '<div class="empty"><b>還沒有訊息</b>有問題就問，教練會在這裡回覆。</div>'}</div>
      <div class="say"><div class="qk">${['這個動作不太會做', '這週有比賽，可以照練嗎？', '家裡沒有這個器材', '練完會痠，正常嗎？'].map(q => `<button data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
      <div class="r"><input type="text" id="msg" maxlength="1000" value="${esc(PREFILL)}" placeholder="輸入訊息…" enterkeyhint="send" aria-label="訊息"><button class="send" id="send" aria-label="送出">${ic('send')}</button></div></div>`;
    const send = async () => {
      const v = $('#msg').value.trim(); if (!v) return;
      $('#send').disabled = true;
      const { error } = await sb.from('pp_messages').insert({ player_id: CUR.id, sender: 'parent', sender_name: '', body: v.slice(0, 1000) });
      $('#send').disabled = false;
      if (error) { toast(G.errText(error)); return; }
      await loadPlayer(); render(); window.scrollTo(0, document.body.scrollHeight);
    };
    PREFILL = ''; $('#send').onclick = send; $('#msg').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) send(); };
    $$('[data-q]').forEach(b => b.onclick = () => { $('#msg').value = b.dataset.q; $('#msg').focus(); });
    window.scrollTo(0, document.body.scrollHeight);
    bindCommon();
  }

  /* ---------- 我的 ---------- */
  function vMe() {
    sheet('我的', `<div class="card"><div class="kv"><span>帳號</span><span style="overflow:hidden;text-overflow:ellipsis">${esc(USER.email)}</span></div></div>
      ${PLAYERS.length > 1 ? `<label class="f">切換球員</label><div class="chips">${PLAYERS.map(p => `<button data-p="${p.id}" class="${p.id === CUR.id ? 'on' : ''}">${esc(p.name)}</button>`).join('')}</div>` : ''}
      <label class="f">${esc(CUR.name)} 的資料</label><div class="card">${playerForm(CUR)}<div class="err" id="err"></div><button class="btn navy" id="save">儲存</button></div>
      <button class="btn" id="add" style="margin-bottom:10px">${ic('plus', 18)}新增另一位球員</button>
      <label class="f">線上課程</label><div class="card">${enr() ? `<b>${esc(enr().plan || '線上課程')}</b><div class="small muted">${md(enr().start)} 到 ${md(enr().until)} 可以送影片給教練看</div>` : '<b>還沒開通</b><div class="small muted">跟教練報名以後，教練會幫你開通。以前的報告和課表一直都看得到。</div>'}</div>
      <label class="f">家裡有的器材（教練排課會照這個）</label><div class="chips" id="gr">${GEAR.map(([k, n]) => `<button type="button" data-gr="${k}" class="${(CUR.gear || []).includes(k) ? 'on' : ''}">${n}</button>`).join('')}</div>
      <label class="f">隱私</label><div class="card small">${ic('lock', 16)} 影片和報告只有港湖的教練和你看得到。刪除後教練那邊也看不到。
        <button class="btn" id="delV" style="margin-top:12px;color:var(--red)">刪除 ${esc(CUR.name)} 上傳的所有影片</button>
        <button class="btn link" id="pv">看同意書和隱私說明</button></div>
      <button class="btn ghost" id="out">登出</button>`);
    bindPlayerForm();
    $$('[data-p]').forEach(b => b.onclick = async () => { CUR = PLAYERS.find(p => p.id === b.dataset.p); localStorage.setItem('ghp_cur', CUR.id); closeSheet(); await loadPlayer(); go('home'); });
    $('#save').onclick = async () => { const d = readPlayerForm(); if (!d.name) { $('#err').textContent = '請填球員名字'; return; } const { data, error } = await sb.from('pp_players').update(d).eq('id', CUR.id).select().single(); if (error) { $('#err').textContent = G.errText(error); return; } Object.assign(CUR, data); toast('已儲存'); closeSheet(); render(); };
    $$('[data-gr]').forEach(b => b.onclick = async () => {
      const g = (CUR.gear || []).slice(), k = b.dataset.gr, i = g.indexOf(k); if (i >= 0) g.splice(i, 1); else g.push(k);
      const { error } = await sb.from('pp_players').update({ gear: g }).eq('id', CUR.id); if (error) { toast(G.errText(error)); return; }
      CUR.gear = g; b.classList.toggle('on', g.includes(k));
    });
    $('#add').onclick = () => vAddPlayer(false);
    $('#delV').onclick = async () => {
      if (!confirm(`確定要刪除 ${CUR.name} 上傳的所有影片嗎？刪除後沒辦法復原，教練也看不到了。`)) return;
      const paths = D.subs.map(s => s.video_path).filter(Boolean);
      if (paths.length) { const { error } = await sb.storage.from('pp-uploads').remove(paths); if (error) { toast(G.errText(error)); return; } }
      toast('影片都刪除了'); closeSheet();
    };
    $('#pv').onclick = () => sheet('同意書和隱私說明', `<div class="card"><b>家長同意書（${G.CONSENT_VERSION}）</b><ol class="consent" style="margin-top:10px">${CONSENT_ITEMS.map(([, t]) => `<li>${esc(t)}</li>`).join('')}</ol></div>
      <div class="card small"><b>你的權利</b><br>依個人資料保護法，你可以要求查詢、閱覽、複製、更正、停止使用或刪除資料。請在「問教練」留言或聯絡港湖特訓班，我們會盡快處理。<br><br><b>誰看得到</b><br>只有你和港湖特訓班的教練。資料傳輸全程加密，存放在 Supabase（日本東京機房）。</div>`);
    $('#out').onclick = logout;
  }
  async function logout() { await sb.auth.signOut(); USER = null; CONSENT = false; PLAYERS = []; CUR = null; closeSheet(); render(); }

  /* ---------- 共用 ---------- */
  function sheet(title, body) { $('#shp').innerHTML = `<div class="grip"></div><div class="x"><b>${esc(title)}</b><button id="shx" aria-label="關閉">${ic('x')}</button></div>${body}`; $('#sh').classList.add('on'); $('#shx').onclick = closeSheet; bindCommon($('#shp')); }
  function closeSheet() { $('#sh').classList.remove('on'); $('#shp').innerHTML = ''; }
  $('#sh').onclick = e => { if (e.target.id === 'sh') closeSheet(); };
  function bindCommon(root) {
    root = root || document;
    root.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { closeSheet(); go(b.dataset.go); });
    root.querySelectorAll('[data-ck]').forEach(b => b.onclick = async () => {
      const [ds, i] = b.dataset.ck.split('|'), k = ds + '|' + i, on = D.done.has(k);
      if (on) D.done.delete(k); else D.done.add(k); render();
      const r = on ? await sb.from('pp_done').delete().match({ player_id: CUR.id, day: ds, idx: +i }) : await sb.from('pp_done').insert({ player_id: CUR.id, day: ds, idx: +i });
      if (r.error && !/duplicate/i.test(r.error.message)) { toast(G.errText(r.error)); await loadPlayer(); render(); }
    });
    root.querySelectorAll('[data-all]').forEach(b => b.onclick = async () => {
      const ds = b.dataset.all, d = dayOf(ds), rows = d.items.map((_, i) => ({ player_id: CUR.id, day: ds, idx: i })).filter(x => !D.done.has(ds + '|' + x.idx));
      rows.forEach(x => D.done.add(ds + '|' + x.idx)); toast('今天的功課做完了，很棒！'); render();
      if (rows.length) { const { error } = await sb.from('pp_done').insert(rows); if (error) { toast(G.errText(error)); await loadPlayer(); render(); } }
    });
    root.querySelectorAll('[data-v]').forEach(b => b.onclick = () => moveSheet(b.dataset.v, b.dataset.it));
    root.querySelectorAll('[data-cmp]').forEach(b => b.onclick = async () => {
      const [x, y] = await Promise.all(b.dataset.cmp.split('|').map(p => G.signedUrl('pp-uploads', p)));
      sheet('前測和後測', x && y ? `<div class="two"><div><b>前測</b><video src="${esc(x)}" playsinline muted loop></video></div><div><b>後測</b><video src="${esc(y)}" playsinline muted loop></video></div></div><button class="btn navy" id="pb">${ic('play', 16)}一起慢慢播放</button>` : '<div class="empty"><b>影片已經刪除</b></div>');
      if ($('#pb')) $('#pb').onclick = () => $$('#shp video').forEach(v => { v.currentTime = 0; v.playbackRate = 0.5; v.play(); });
    });
    root.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => {
      const u = await G.signedUrl('pp-uploads', b.dataset.m);
      sheet('你上傳的影片', u ? `<video src="${esc(u)}" controls autoplay playsinline></video>` : '<div class="empty"><b>影片已經刪除</b></div>');
    });
  }
  $('#whoBtn').onclick = vMe;
  document.addEventListener('visibilitychange', async () => { if (document.visibilityState === 'visible' && USER && CUR && TAB !== 'test' && TAB !== 'lesson' && !$('#sh').classList.contains('on')) { await loadPlayer(); render(); } });

  /* ---------- 啟動 ---------- */
  sb.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') vNewPassword(); });
  (async () => {
    try { await loadAll(); } catch (e) { /* 沒登入 */ }
    if (/type=recovery/.test(location.hash) || location.hash === '#reset') { if (USER) return vNewPassword(); }
    render();
  })();
})();
