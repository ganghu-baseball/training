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
    plus: '<path d="M12 5v14M5 12h14"/>'
  };
  const ic = (k, sz) => `<svg class="i" viewBox="0 0 24 24"${sz ? ` style="width:${sz}px;height:${sz}px"` : ''}>${I[k]}</svg>`;
  const toast = G.toast;

  const LEVELS = ['U8', 'U10', 'U12', 'U15', 'U18'];
  const HANDS = ['右投右打', '右投左打', '左投左打', '左投右打', '右投兩打', '左投兩打'];
  const MAX_MB = 50;

  let USER = null, CONSENT = false, PLAYERS = [], CUR = null, TAB = 'home', WDAY = G.today();
  let D = { subs: [], reports: [], plans: [], done: new Set(), msgs: [], videos: new Set() };
  const SH = { step: 1, kind: '打擊', file: null, url: null, sent: false, busy: false };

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
    const [s, r, pl, dn, m, v] = await Promise.all([
      sb.from('pp_submissions').select('*').eq('player_id', pid).order('created_at', { ascending: false }),
      sb.from('pp_reports').select('*').eq('player_id', pid).order('created_at', { ascending: false }),
      sb.from('pp_plans').select('*').eq('player_id', pid).order('created_at'),
      sb.from('pp_done').select('day,idx').eq('player_id', pid),
      sb.from('pp_messages').select('*').eq('player_id', pid).order('created_at'),
      sb.from('pp_plan_videos').select('video').eq('player_id', pid)
    ]);
    D = { subs: s.data || [], reports: r.data || [], plans: pl.data || [], done: new Set((dn.data || []).map(x => x.day + '|' + x.idx)), msgs: m.data || [], videos: new Set((v.data || []).map(x => x.video)) };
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
    $('#tb').innerHTML = [['home', '首頁', 'home'], ['plan', '課表', 'cal'], ['shoot', '拍影片', 'cam'], ['report', '報告', 'doc'], ['chat', '問教練', 'chat']].map(([k, n, i]) =>
      `<button data-t="${k}" class="${TAB === k ? 'on' : ''}">${k === 'shoot' ? `<span class="cam">${ic('cam', 24)}</span>` : ic(i)}${n}${k === 'chat' && u ? `<span class="dot">${u}</span>` : ''}</button>`).join('');
    $$('#tb button').forEach(b => b.onclick = () => go(b.dataset.t));
    ({ home: vHome, plan: vPlan, shoot: vShoot, report: vReport, chat: vChat }[TAB] || vHome)();
  }

  /* ---------- 登入／註冊 ---------- */
  let AUTHMODE = 'in';
  function vAuth(msg) {
    $('#v').innerHTML = `<div class="hero"><div class="mk">港湖</div><h1>港湖訓練</h1><p>拍一段影片，教練幫你看哪裡可以進步，再給你在家練的課表。</p></div>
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
    ['purpose', '我同意港湖特訓班蒐集和使用球員的姓名、出生年月、投打習慣、所屬球隊，以及我上傳的訓練影片，用來分析動作、提供訓練建議和課表，並和我聯絡。'],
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
    const html = `${first ? '<div class="hero"><div class="mk">港湖</div><h1>新增球員</h1><p>填好之後就可以拍影片給教練。</p></div>' : ''}<div class="card">${playerForm()}<div class="err" id="err"></div><button class="btn or" id="save">儲存</button></div>${first ? '<button class="btn link" id="out">登出</button>' : ''}`;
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

  /* ---------- 首頁 ---------- */
  function cycleCard() {
    const s = D.subs[0];
    if (!s) return `<div class="card"><div class="dt" style="margin-bottom:6px">第一步：拍一段影片給教練</div><div class="small muted" style="margin-bottom:12px">照著步驟拍 5 下揮棒或投球，教練看完會給你一份報告和 4 週課表。</div><button class="btn or" data-go="shoot">${ic('cam')}開始拍影片</button></div>`;
    const r = D.reports.find(x => x.submission_id === s.id) || null;
    const pl = r ? (D.plans.find(x => x.report_id === r.id) || planNow()) : null;
    const st = (cls, t, sub) => `<div class="st ${cls}"><span class="c">${cls === 'ok' ? ic('check', 16) : ''}</span><div><b>${t}</b><span>${sub}</span></div></div>`;
    let wk = '';
    if (pl) { const n = Math.floor((G.parseD(G.today()) - G.parseD(pl.start)) / 864e5 / 7) + 1; wk = pl.start > G.today() ? `新課表 ${md(pl.start)}（週一）開始` : n > pl.weeks ? `${pl.weeks} 週課表練完了，可以再拍一次看看進步` : `課表第 ${Math.max(1, n)} 週／共 ${pl.weeks} 週，${md(planEnd(pl))} 練完後再拍一次`; }
    return `<div class="card"><div class="steps">
      ${st('ok', '上傳影片', `${md(s.created_at)}・${esc(s.kind)}`)}
      ${st(r ? 'ok' : 'now', r ? '教練看完了' : '教練看片中', r ? `${esc(r.coach_name)} 教練・${md(r.created_at)}` : '通常 2 天內會看完')}
      ${st(r ? 'ok' : '', '報告和課表', r ? wk : '教練看完就會出現')}
    </div>${r ? `<div class="row2" style="margin-top:14px"><button class="btn" data-go="report">${ic('doc', 19)}看報告</button><button class="btn navy" data-go="plan">${ic('cal', 19)}看課表</button></div>` : ''}</div>`;
  }
  function itemsHTML(ds, d) {
    return d.items.map((it, i) => `<div class="it ${isDone(ds, i) ? 'done' : ''}"><button class="ck ${isDone(ds, i) ? 'on' : ''}" data-ck="${ds}|${i}" aria-label="做完了">${ic('check', 18)}</button>
      <div class="b"><div class="nm">${esc(it.name)}</div><div class="ps">${esc(it.sets)} 組 × ${esc(it.reps)} 下${it.aux ? `・用 ${esc(it.aux)}` : ''}</div>${it.tip ? `<div class="tip">${esc(it.tip)}</div>` : ''}</div>
      ${it.video && G.libKey(it.video) ? `<button class="play" data-v="${esc(it.video)}" data-vt="${esc(it.name)}" aria-label="看示範">${ic('play')}</button>` : ''}</div>`).join('');
  }
  function dayCard(ds, big) {
    const d = dayOf(ds), dd = G.parseD(ds), isT = ds === G.today();
    const head = `<div class="dh"><div class="dt">${isT ? '今天' : ''}<span class="num" style="font-size:${big ? 24 : 20}px;margin-left:${isT ? 6 : 0}px">${dd.getMonth() + 1}/${dd.getDate()}</span> <span class="small muted">週${WD[dd.getDay()]}</span></div><span class="pill p-${safeType(d && d.type)}">${typeName(d && d.type)}</span></div>`;
    if (!d) return `<div class="card">${head}<div class="empty" style="padding:14px 0 6px"><b>休息日</b>休息也是訓練的一部分，好好睡覺。</div></div>`;
    if (d.type === 'team') return `<div class="card">${head}<div class="empty" style="padding:14px 0 6px"><b>球隊練習</b>跟著球隊練，今天不用另外做功課。</div></div>`;
    const r = dayRatio(ds) || 0, n = d.items.filter((_, i) => isDone(ds, i)).length;
    return `<div class="card">${head}<div style="font-weight:800;font-size:16px">${esc(d.title)}</div><div class="small muted">大約 ${mins(d)} 分鐘・${d.items.length} 個動作</div>
      <div class="prog" style="margin:10px 0 4px"><div class="bar"><i style="width:${Math.round(r * 100)}%"></i></div><span class="small" style="font-weight:800">${n}/${d.items.length}</span></div>
      ${itemsHTML(ds, d)}
      ${n < d.items.length ? `<button class="btn" data-all="${ds}" style="margin-top:10px">${ic('check', 19)}全部做完了</button>` : `<div class="empty" style="padding:12px 0 0"><b style="color:var(--green)">今天的功課做完了，很棒！</b></div>`}</div>`;
  }
  function vHome() {
    const t0 = G.parseD(G.today()), m0 = G.monday(t0), days = [...Array(7)].map((_, i) => G.addDays(m0, i));
    const mini = days.map(d => { const ds = G.fmt(d), dd = dayOf(ds), r = dayRatio(ds); const cls = !dd ? '' : dd.type === 'team' ? 'team' : r === 1 ? 'full' : r > 0 ? 'half' : 'home'; return `<div>${WD[d.getDay()]}<i class="${cls} ${ds === G.today() ? 'today' : ''}"></i></div>`; }).join('');
    const homeDays = days.filter(d => (dayOf(G.fmt(d)) || {}).type === 'home'), doneDays = homeDays.filter(d => dayRatio(G.fmt(d)) === 1).length;
    const last = D.msgs[D.msgs.length - 1], u = unread(), hasPlan = !!planFor(G.today()) || homeDays.length > 0;
    const next = !hasPlan ? D.plans.filter(x => x.start > G.today()).pop() : null;
    const nextFirst = next ? Object.keys(next.days).sort().find(ds => next.days[ds].type === 'home') : null;
    $('#v').innerHTML = `<h1>${esc(CUR.name)}，加油！</h1><p class="sub">${hasPlan ? `這週要在家練 ${homeDays.length} 天，已經完成 ${doneDays} 天` : next ? `新課表 ${md(next.start)}（週${WD[G.parseD(next.start).getDay()]}）開始，先看看要練什麼` : '先拍一段影片，教練幫你看哪裡可以進步'}</p>
      ${hasPlan ? dayCard(G.today(), true) : ''}
      ${next && nextFirst ? `<div class="card"><div class="dh"><div class="dt">第一次練習</div><span class="pill p-home">${md(nextFirst)}（${WD[G.parseD(nextFirst).getDay()]}）</span></div><div style="font-weight:800">${esc(next.days[nextFirst].title)}</div><div class="small muted" style="margin-bottom:10px">大約 ${mins(next.days[nextFirst])} 分鐘・${next.days[nextFirst].items.length} 個動作，可以先看示範影片熟悉一下</div><button class="btn navy" id="seeNext">${ic('cal', 19)}看課表</button></div>` : ''}
      ${hasPlan ? `<div class="sec">這週</div><div class="card"><div class="mini7">${mini}</div><div class="small muted" style="margin-top:10px;text-align:center">綠色是做完的天數・淺綠是球隊練習</div></div>` : ''}
      <div class="sec">進度</div>${cycleCard()}
      ${last ? `<div class="sec">教練</div><button class="card" data-go="chat" style="width:100%;text-align:left;display:flex;gap:12px;align-items:center"><span class="mk" style="background:var(--navy)">教</span><div style="flex:1;min-width:0"><b style="font-size:14px">${last.sender === 'coach' ? esc(last.sender_name || '教練') : '你'}${u ? ` <span class="pill p-home">${u} 則新訊息</span>` : ''}</b><div class="small muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(last.body)}</div></div>${ic('r', 18)}</button>` : ''}`;
    if ($('#seeNext')) $('#seeNext').onclick = () => { WDAY = nextFirst; go('plan'); };
    bindCommon();
  }

  /* ---------- 課表 ---------- */
  function vPlan() {
    if (!D.plans.length) { $('#v').innerHTML = `<h1>課表</h1><div class="card empty"><b>還沒有課表</b>拍影片給教練，教練看完會排 4 週的課表給你。<button class="btn or" data-go="shoot" style="margin-top:14px">${ic('cam')}去拍影片</button></div>`; bindCommon(); return; }
    const pl = planFor(WDAY) || planNow();
    const m0 = G.monday(G.parseD(WDAY)), days = [...Array(7)].map((_, i) => G.addDays(m0, i)), thisWk = G.fmt(G.monday(G.parseD(G.today()))) === G.fmt(m0);
    const strip = days.map(d => { const ds = G.fmt(d), dd = dayOf(ds), t = safeType(dd && dd.type), r = dayRatio(ds);
      return `<button class="d ${ds === WDAY ? 'on' : ''} ${ds === G.today() ? 'td' : ''}" data-d="${ds}"><span class="w">${WD[d.getDay()]}</span><span class="n num">${d.getDate()}</span><span class="pill p-${t}" style="padding:1px 5px;font-size:10.5px">${t === 'home' ? '練習' : t === 'team' ? '球隊' : '休息'}</span>${r === 1 ? `<span class="ok">${ic('check')}</span>` : ''}</button>`; }).join('');
    const kind = (D.reports.find(r => r.id === pl.report_id) || {}).kind || '打擊';
    $('#v').innerHTML = `<h1>課表</h1><p class="sub">${md(pl.start)}–${md(planEnd(pl))}，共 ${pl.weeks} 週・主要練「${esc(cpOf(kind, pl.focus).short)}」</p>
      <div class="wh"><button class="ar" data-w="-1" aria-label="上一週">${ic('l')}</button><div class="wt num">${days[0].getMonth() + 1}/${days[0].getDate()} – ${days[6].getMonth() + 1}/${days[6].getDate()}${thisWk ? '<small>本週</small>' : ''}</div><button class="ar" data-w="1" aria-label="下一週">${ic('r')}</button></div>
      <div class="strip">${strip}</div>${dayCard(WDAY)}${!thisWk ? `<button class="btn ghost" data-w="0">回到這週</button>` : ''}`;
    $$('[data-d]').forEach(b => b.onclick = () => { WDAY = b.dataset.d; render(); });
    $$('[data-w]').forEach(b => b.onclick = () => { const k = +b.dataset.w; WDAY = k === 0 ? G.today() : G.fmt(G.addDays(G.parseD(WDAY), 7 * k)); render(); });
    bindCommon();
  }

  /* ---------- 拍影片 ---------- */
  function phoneSVG(kind) {
    if (kind === '打擊') return `<svg viewBox="0 0 300 190" style="width:100%;display:block" role="img" aria-label="手機放在捕手後面 2 到 3 步"><rect width="300" height="190" rx="14" fill="#E3EFEB"/><path d="M150 20 L150 120" stroke="#C5DDD5" stroke-width="2" stroke-dasharray="5 5"/><circle cx="150" cy="24" r="9" fill="#fff" stroke="#4E8676" stroke-width="2"/><text x="150" y="12" font-size="11" text-anchor="middle" fill="#2F6B5C">投手方向</text><path d="M140 118 h20 v8 l-10 8 l-10 -8z" fill="#fff" stroke="#15242E" stroke-width="2"/><circle cx="122" cy="122" r="11" fill="#1B3240"/><text x="104" y="126" font-size="11" text-anchor="end" fill="#15242E">球員</text><rect x="140" y="160" width="20" height="26" rx="4" fill="#FE7F2D"/><text x="168" y="178" font-size="12" fill="#A8490A" font-weight="700">手機（捕手後面 2–3 步）</text></svg>`;
    return `<svg viewBox="0 0 300 190" style="width:100%;display:block" role="img" aria-label="手機放在側面 4 到 5 步"><rect width="300" height="190" rx="14" fill="#E3EFEB"/><ellipse cx="80" cy="95" rx="38" ry="26" fill="#D8C9A8"/><circle cx="80" cy="95" r="10" fill="#1B3240"/><path d="M118 95 L270 95" stroke="#C5DDD5" stroke-width="2" stroke-dasharray="5 5"/><text x="262" y="88" font-size="11" text-anchor="end" fill="#2F6B5C">本壘方向</text><rect x="70" y="150" width="20" height="26" rx="4" fill="#FE7F2D"/><text x="98" y="170" font-size="12" fill="#A8490A" font-weight="700">手機（側面 4–5 步，胸口那一側）</text></svg>`;
  }
  function vShoot() {
    if (SH.sent) {
      $('#v').innerHTML = `<h1>拍影片</h1><div class="card" style="text-align:center;padding:28px 16px"><div style="width:64px;height:64px;border-radius:50%;background:var(--greens);color:var(--green);display:flex;align-items:center;justify-content:center;margin:0 auto 10px">${ic('check', 34)}</div>
        <div class="dt">影片送出了！</div><div class="small muted" style="margin:6px 0 16px">教練通常 2 天內會看完，看完會在「報告」和「課表」看到結果。有問題可以先到「問教練」留言。</div><button class="btn navy" id="home">回首頁</button></div>`;
      $('#home').onclick = () => { SH.sent = false; SH.step = 1; go('home'); }; return;
    }
    const wz = `<div class="wz">${[1, 2, 3, 4].map(i => `<i class="${i <= SH.step ? 'on' : ''}"></i>`).join('')}</div>`;
    let h = '';
    if (SH.step === 1) h = `<div class="dt" style="margin-bottom:12px">1. 要拍什麼？</div><div class="choice">${[['打擊', 'bat', '拍揮棒'], ['投球', 'ball', '拍投球']].map(([k, i, s]) => `<button class="ch ${SH.kind === k ? 'on' : ''}" data-k="${k}">${ic(i)}${k}<small>${s}</small></button>`).join('')}</div><button class="btn or" id="nx" style="margin-top:18px">下一步</button>`;
    if (SH.step === 2) h = `<div class="dt" style="margin-bottom:10px">2. 手機放在哪裡</div><div class="card" style="padding:10px">${phoneSVG(SH.kind)}</div>
      <div class="card"><ul class="tips">${['手機<b>橫著拿</b>，高度大約在腰到胸口', `${SH.kind === '打擊' ? '球員全身和球棒' : '球員全身，從抬腿到投完'}都要在畫面裡`, '用腳架，或放在穩的地方；拍的時候不要移動、不要放大', '光線要夠，不要對著太陽或窗戶拍'].map(t => `<li>${ic('check')}<span>${t}</span></li>`).join('')}</ul></div>
      <div class="row2"><button class="btn" id="bk">上一步</button><button class="btn or" id="nx">下一步</button></div>`;
    if (SH.step === 3) h = `<div class="dt" style="margin-bottom:10px">3. 開始拍</div><div class="card"><ul class="tips">${['相機用一般「錄影」就好（1080p、每秒 60 格）', '穿貼身、跟背景不同顏色的衣服', `開拍後先站好 1 秒，再${SH.kind === '打擊' ? '揮棒' : '投球'}`, `${SH.kind === '打擊' ? '揮 5 下' : '投 5 球'}就好，整支影片<b>15 秒內</b>（太長會超過 50 MB 傳不上去）`].map(t => `<li>${ic('check')}<span>${t}</span></li>`).join('')}</ul></div>
      <div class="row2"><button class="btn" id="bk">上一步</button><button class="btn or" id="nx">拍好了</button></div>`;
    if (SH.step === 4) h = `<div class="dt" style="margin-bottom:10px">4. 選影片送給教練</div>
      ${SH.url ? `<video src="${SH.url}" controls playsinline></video><div class="small muted" style="margin-top:6px">${(SH.file.size / 1048576).toFixed(1)} MB</div><button class="btn ghost" id="rep" style="margin-top:8px">換一支影片</button>`
        : `<label class="drop">${ic('up')}<b>選擇影片</b><span>從相簿選剛剛拍的影片（50 MB 以內）</span><input type="file" accept="video/*" id="file" hidden></label>`}
      <label class="f" for="note">有什麼想讓教練知道的？（可以不寫）</label><textarea id="note" rows="3" maxlength="500" placeholder="例如：最近比賽常常打成滾地球"></textarea>
      <div class="small muted" style="margin:8px 2px 0">${ic('lock', 14)} 影片只有港湖的教練看得到，你隨時可以在「我的」刪除。</div>
      <div class="err" id="err"></div>
      <div class="row2" style="margin-top:10px"><button class="btn" id="bk">上一步</button><button class="btn or" id="send" ${SH.file && !SH.busy ? '' : 'disabled'}>送給教練</button></div>`;
    $('#v').innerHTML = `<h1>拍影片</h1><p class="sub">照著做，大約 5 分鐘就能拍好</p>${wz}${h}`;
    $$('[data-k]').forEach(b => b.onclick = () => { SH.kind = b.dataset.k; render(); });
    if ($('#nx')) $('#nx').onclick = () => { SH.step++; render(); window.scrollTo(0, 0); };
    if ($('#bk')) $('#bk').onclick = () => { SH.step--; render(); window.scrollTo(0, 0); };
    if ($('#file')) $('#file').onchange = e => {
      const f = e.target.files[0]; if (!f) return;
      if (f.size > MAX_MB * 1048576) { toast(`這支影片 ${(f.size / 1048576).toFixed(0)} MB，超過 50 MB。請在相簿按「編輯」剪到 15 秒內再選一次。`); e.target.value = ''; return; }
      SH.file = f; SH.url = URL.createObjectURL(f); render();
    };
    if ($('#rep')) $('#rep').onclick = () => { SH.file = null; SH.url = null; render(); };
    if ($('#send')) $('#send').onclick = async () => {
      const b = $('#send'); b.disabled = true; b.innerHTML = '<span class="spin"></span>上傳中…'; SH.busy = true;
      const note = $('#note').value.trim().slice(0, 500);
      try {
        const ext = /quicktime|mov/i.test(SH.file.type || SH.file.name) ? 'mov' : (/webm/.test(SH.file.type) ? 'webm' : 'mp4');
        const ctype = SH.file.type || (ext === 'mov' ? 'video/quicktime' : 'video/mp4');
        const path = `${USER.id}/${CUR.id}/${G.uuid()}.${ext}`;
        const up = await sb.storage.from('pp-uploads').upload(path, SH.file, { contentType: ctype, upsert: false });
        if (up.error) throw up.error;
        const { error } = await sb.from('pp_submissions').insert({ player_id: CUR.id, kind: SH.kind, note, video_path: path });
        if (error) { await sb.storage.from('pp-uploads').remove([path]); throw error; }
        SH.sent = true; SH.file = null; SH.url = null; SH.busy = false; await loadPlayer(); render(); window.scrollTo(0, 0);
      } catch (er) { SH.busy = false; $('#err').textContent = G.errText(er); b.disabled = false; b.textContent = '送給教練'; }
    };
    bindCommon();
  }

  /* ---------- 報告 ---------- */
  async function reportHTML(r) {
    const f = cpOf(r.kind, r.focus), frame = r.frame_path ? await G.signedUrl('pp-frames', r.frame_path) : null;
    return `<div class="card"><div class="rh"><div class="big num">${md(r.created_at)}<small>報告</small></div><div><b style="font-size:17px">${esc(r.kind)}動作報告</b><div class="small muted">${esc(r.coach_name)} 教練看過</div></div></div>
      ${frame ? `<img class="frame" src="${esc(frame)}" alt="教練擷取的影片畫面">` : ''}</div>
      <div class="focus">${ic('cal', 28)}<div><small>接下來 4 週主要練</small><b>${esc(f.short)}</b></div></div>
      <div class="sec">這次看到的重點</div><div class="card" style="padding-top:4px">${(r.problems || []).map((k, i) => { const t = cpOf(r.kind, k);
        return `<div class="pb" style="${i === 0 ? 'border-top:0' : ''}"><span class="k num">${i + 1}</span><div><b>${esc(t.title)}</b><p>${esc(t.desc)}</p>${t.why ? `<div class="why">為什麼重要：${esc(t.why)}</div>` : ''}</div></div>`; }).join('')}</div>
      ${r.note ? `<div class="sec">教練的話</div><div class="quote">${esc(r.note).replace(/\n/g, '<br>')}<div class="by">— ${esc(r.coach_name)} 教練</div></div>` : ''}
      <button class="btn navy" data-go="plan" style="margin-top:16px">${ic('cal', 19)}看 4 週課表</button>`;
  }
  async function vReport() {
    const waiting = D.subs.filter(s => s.status !== 'done'), cur = D.reports[0];
    $('#v').innerHTML = `<h1>報告</h1><p class="sub">教練看完影片寫給你的，白話說明哪裡可以進步</p>
      ${waiting.map(s => `<div class="card" style="display:flex;gap:12px;align-items:center"><span class="pill p-home">看片中</span><div style="flex:1"><b>${md(s.created_at)} 上傳的${esc(s.kind)}影片</b><div class="small muted">教練通常 2 天內會看完</div></div>${s.video_path ? `<button class="play" data-m="${esc(s.video_path)}" aria-label="看我的影片">${ic('play')}</button>` : ''}</div>`).join('')}
      <div id="rep">${cur ? '<div class="loading">載入中…</div>' : (waiting.length ? '' : `<div class="card empty"><b>還沒有報告</b>先拍一段影片給教練。<button class="btn or" data-go="shoot" style="margin-top:14px">${ic('cam')}去拍影片</button></div>`)}</div>
      ${D.reports.length > 1 ? `<div class="sec">以前的報告</div><div class="card" style="padding-top:4px">${D.reports.slice(1).map(r => `<button class="hist" data-r="${r.id}"><span class="pill p-navy">${md(r.created_at)}</span><span style="flex:1;font-weight:700">${esc(r.kind)}・${esc(cpOf(r.kind, r.focus).short)}</span>${ic('r', 18)}</button>`).join('')}</div>` : ''}`;
    if (cur) { $('#rep').innerHTML = await reportHTML(cur); }
    $$('[data-r]').forEach(b => b.onclick = async () => { const r = reportById(b.dataset.r); sheet(`${md(r.created_at)} 的報告`, await reportHTML(r)); });
    bindCommon();
  }

  /* ---------- 問教練 ---------- */
  async function vChat() {
    const ids = D.msgs.filter(m => m.sender === 'coach' && !m.read_parent).map(m => m.id);
    if (ids.length) { await sb.from('pp_messages').update({ read_parent: true }).in('id', ids); D.msgs.forEach(m => { if (ids.includes(m.id)) m.read_parent = true; }); const d = $('#tb [data-t=chat] .dot'); if (d) d.remove(); }
    const tm = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    $('#v').innerHTML = `<h1>問教練</h1><p class="sub">動作不會做、課表要調整，都可以直接問</p>
      <div class="chat">${D.msgs.length ? D.msgs.map(m => `<div class="bb ${m.sender}">${esc(m.body)}<div class="m">${m.sender === 'coach' ? esc(m.sender_name || '教練') + '・' : ''}${tm(m.created_at)}</div></div>`).join('') : '<div class="empty"><b>還沒有訊息</b>有問題就問，教練會在這裡回覆。</div>'}</div>
      <div class="say"><div class="qk">${['這個動作不太會做', '這週有比賽，可以照練嗎？', '家裡沒有這個器材', '練完會痠，正常嗎？'].map(q => `<button data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
      <div class="r"><input type="text" id="msg" maxlength="1000" placeholder="輸入訊息…" enterkeyhint="send" aria-label="訊息"><button class="send" id="send" aria-label="送出">${ic('send')}</button></div></div>`;
    const send = async () => {
      const v = $('#msg').value.trim(); if (!v) return;
      $('#send').disabled = true;
      const { error } = await sb.from('pp_messages').insert({ player_id: CUR.id, sender: 'parent', sender_name: '', body: v.slice(0, 1000) });
      $('#send').disabled = false;
      if (error) { toast(G.errText(error)); return; }
      await loadPlayer(); render(); window.scrollTo(0, document.body.scrollHeight);
    };
    $('#send').onclick = send; $('#msg').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) send(); };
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
      <label class="f">方案（正式版才收費，價格還沒定）</label>
      <div class="plan"><span class="pr">價格待定</span><b>單次分析</b><div class="small muted">一次影片分析＋白話報告＋4 週在家課表</div></div>
      <div class="plan" style="border-color:var(--or)"><span class="pr">價格待定</span><b>每月訂閱</b><div class="small muted">每月重拍一次、看進步，課表跟著調整；可以隨時問教練</div></div>
      <div class="test">試用期間不收費，也不會扣款。</div>
      <label class="f">隱私</label><div class="card small">${ic('lock', 16)} 影片和報告只有港湖的教練和你看得到。刪除後教練那邊也看不到。
        <button class="btn" id="delV" style="margin-top:12px;color:var(--red)">刪除 ${esc(CUR.name)} 上傳的所有影片</button>
        <button class="btn link" id="pv">看同意書和隱私說明</button></div>
      <button class="btn ghost" id="out">登出</button>`);
    bindPlayerForm();
    $$('[data-p]').forEach(b => b.onclick = async () => { CUR = PLAYERS.find(p => p.id === b.dataset.p); localStorage.setItem('ghp_cur', CUR.id); closeSheet(); await loadPlayer(); go('home'); });
    $('#save').onclick = async () => { const d = readPlayerForm(); if (!d.name) { $('#err').textContent = '請填球員名字'; return; } const { data, error } = await sb.from('pp_players').update(d).eq('id', CUR.id).select().single(); if (error) { $('#err').textContent = G.errText(error); return; } Object.assign(CUR, data); toast('已儲存'); closeSheet(); render(); };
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
  function closeSheet() { $('#sh').classList.remove('on'); $$('#shp video').forEach(v => v.pause()); }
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
    root.querySelectorAll('[data-v]').forEach(b => b.onclick = async () => {
      const u = await G.signedUrl('pp-lib', G.libKey(b.dataset.v));
      sheet(b.dataset.vt, u ? `<video src="${esc(u)}" controls autoplay playsinline></video>` : '<div class="empty"><b>影片暫時打不開</b>請稍後再試，或在「問教練」跟教練說。</div>');
    });
    root.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => {
      const u = await G.signedUrl('pp-uploads', b.dataset.m);
      sheet('你上傳的影片', u ? `<video src="${esc(u)}" controls autoplay playsinline></video>` : '<div class="empty"><b>影片已經刪除</b></div>');
    });
  }
  $('#whoBtn').onclick = vMe;
  document.addEventListener('visibilitychange', async () => { if (document.visibilityState === 'visible' && USER && CUR) { await loadPlayer(); render(); } });

  /* ---------- 啟動 ---------- */
  sb.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') vNewPassword(); });
  (async () => {
    try { await loadAll(); } catch (e) { /* 沒登入 */ }
    if (/type=recovery/.test(location.hash) || location.hash === '#reset') { if (USER) return vNewPassword(); }
    render();
  })();
})();
