// 港湖訓練（家長平台）共用：連線設定、白話說明、小工具
// 連線用的是「公開金鑰」，本來就設計成放在網頁裡；資料能不能讀寫，完全由資料庫權限（RLS）決定。
(function () {
  const SB_URL = 'https://ebnueeiilfvdjnmawvoj.supabase.co';
  const SB_KEY = 'sb_publishable__VZo1a8_tImpacFvkH4oqQ_6cpdPBZY';
  const sb = window.supabase.createClient(SB_URL, SB_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'gh_parent_auth' }
  });

  const pad = n => String(n).padStart(2, '0');
  const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  // 有時間的（created_at）先換成當地日期，不然早上 8 點前會變成前一天
  const parseD = s => { if (/T/.test(String(s))) { const d = new Date(s); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); } const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const today = () => fmt(new Date());
  const monday = d => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const md = ds => { const d = parseD(ds); return `${d.getMonth() + 1}/${d.getDate()}`; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const WD = ['日', '一', '二', '三', '四', '五', '六'];
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));

  // 動作動畫：課表裡存三碼編號；文字說明在 engine/moves.js，動畫在 motion/
  const mid = v => v && /^\d{3}/.test(v) ? String(v).slice(0, 3) : null;
  const MOVES = {}; (window.GH_MOVES || []).forEach(m => { MOVES[m.id] = m; });
  const poster = v => `motion/poster/${mid(v)}.jpg`;
  const sideOf = (m, hand) => (m.main === '打擊' ? /左打/.test(hand || '') : /^左/.test(hand || '')) ? 'L' : 'R';
  // 動畫＋步驟說明
  function moveHTML(id, hand) {
    const m = MOVES[mid(id)]; if (!m) return '<div class="empty"><b>這個動作還沒有動畫</b></div>';
    return `<gh-move move="${m.id}" side="${sideOf(m, hand)}" autoplay style="--maxh:54vh"></gh-move>
      <div class="card mv"><ol>${m.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
        <div class="mvw"><b>為什麼要練</b>${esc(m.why)}</div><div class="mvw no"><b>常見錯誤</b>${esc(m.avoid)}</div></div>`;
  }
  const strip = ids => `<div class="recs">${ids.filter(i => MOVES[mid(i)]).map(i => `<button class="rec" data-v="${mid(i)}"><img loading="lazy" alt="" src="${poster(i)}"><span>${esc(MOVES[mid(i)].name)}</span></button>`).join('')}</div>`;

  // 前後測：在家量得到的數字。只跟自己比，沒有標準分數
  const T0 = [
    { k: 'jump', n: '立定跳遠', u: '公分', min: 30, max: 350, how: '站在線後面往前跳，跳 3 次，記最遠那次。從線量到最靠近的腳跟。' },
    { k: 'balL', n: '左腳站（閉眼睛）', u: '秒', min: 0, max: 60, how: '手插腰、閉眼睛，右腳離地。腳碰地或張開眼睛就停，最多 60 秒。旁邊要有大人。' },
    { k: 'balR', n: '右腳站（閉眼睛）', u: '秒', min: 0, max: 60, how: '換右腳站，方法一樣。' },
    { k: 'plank', n: '棒式', u: '秒', min: 0, max: 120, how: '手肘撐地，頭到腳一直線。屁股掉下去就停，最多 120 秒。' }
  ];
  const TESTS = {
    打擊: T0.concat([
      { k: 'hit10', n: '打擊座 10 球打紮實幾球', u: '球', min: 0, max: 10, opt: 1, how: '有打擊座和擋網才做。打到球中間、聲音扎實的才算。' },
      { k: 'bat', n: '揮棒速度', u: 'km/h', min: 20, max: 160, opt: 1, how: '有測速器才填，揮 5 下記最快的。' }]),
    投球: T0.concat([
      { k: 'acc10', n: '丟 10 球中目標幾球', u: '球', min: 0, max: 10, opt: 1, how: '有安全的場地才做。前後測的距離和目標要一樣。' },
      { k: 'velo', n: '球速', u: 'km/h', min: 20, max: 170, opt: 1, how: '有測速槍才填，記最快的一球。' }]),
    捕手: T0.concat([
      { k: 'block', n: '20 秒擋球起落幾次', u: '次', min: 0, max: 40, how: '地上鋪軟墊，不用球。蹲好、跪下擋、再蹲回來算 1 次。' },
      { k: 'pop', n: '二壘傳球時間', u: '秒', min: 1.5, max: 6, step: 0.01, low: 1, opt: 1, how: '有人幫忙計時才填。從球進手套算到二壘手接到。' }])
  };
  // 前測、後測並排。回傳 [{n,u,a,b,d,good}]
  function compare(kind, a, b) {
    return (TESTS[kind] || []).map(t => {
      const x = a && a[t.k], y = b && b[t.k]; if (x == null && y == null) return null;
      const d = x != null && y != null ? Math.round((y - x) * 100) / 100 : null;
      return { n: t.n, u: t.u, a: x, b: y, d, good: d == null || d === 0 ? 0 : (t.low ? d < 0 : d > 0) ? 1 : -1 };
    }).filter(Boolean);
  }
  const compareTable = rows => `<table class="cmp"><tr><th></th><th>前測</th><th>後測</th><th>差多少</th></tr>${rows.map(r => `<tr><td>${esc(r.n)}<small>${esc(r.u)}</small></td><td class="num">${r.a == null ? '–' : esc(r.a)}</td><td class="num">${r.b == null ? '–' : esc(r.b)}</td><td class="num ${r.good === 1 ? 'up' : ''}">${r.d == null ? '–' : (r.d > 0 ? '+' : '') + r.d}</td></tr>`).join('')}</table>`;

  // 給家長看的白話說明（不放專業術語、不放數字）
  const CP = {
    打擊: {
      髖內旋: { short: '後腳蓄力', title: '後腳蓄力不夠', desc: '準備揮棒時，後腳沒有往內轉把力量存起來，揮棒的力量大多只靠手。', why: '後腳蓄好力，揮棒才有速度，打出去的球也比較強。' },
      髖屈: { short: '身體角度', title: '身體角度沒有對準來球', desc: '前腳踩下去時，上半身沒有微微往前傾；不管球高還是低，都用同一個角度揮。', why: '身體角度對準來球，比較容易打到球的正中間。' },
      後腳外扭: { short: '後腳出力', title: '跨步時後腳沒有出力', desc: '跨步的時候，後腳掌沒有抓住地面往外扭，力量從後腳漏掉。', why: '前腳還沒踩地之前，後腳是唯一能推地出力的地方。' },
      前腳回拉: { short: '前腳站穩', title: '前腳沒有站穩', desc: '前腳踩下去之後撐不住，身體往上竄，或是前腳太早轉開。', why: '前腳要像煞車一樣撐住，力量才會傳到球棒，也比較打得準。' },
      手臂拖延: { short: '手臂路徑', title: '手臂繞太大圈', desc: '開始轉身時，手和球棒太早離開身體，繞一大圈才出來。', why: '繞大圈會讓揮棒時間變長，比較來不及看清楚球。' },
      '翻&延伸': { short: '揮棒軌跡', title: '揮棒軌跡太橫', desc: '擊球前後，球棒沒有順著來球的方向往前送，比較像橫掃。', why: '球棒順著來球走得越久，越容易打到球。' }
    },
    投球: {
      髖絞鍊: { short: '後腳坐下', title: '後腳沒有坐下去蓄力', desc: '抬腿到跨步時只彎膝蓋，沒有像坐椅子一樣往後坐，身體太早往前衝。', why: '下半身的力量從這裡開始，坐得穩才投得有力。' },
      膝外翻: { short: '後膝穩定', title: '後膝往內倒', desc: '跨步的時候，後腳膝蓋往內塌，力量往旁邊漏掉。', why: '後腳要穩穩把身體往本壘方向推。' },
      髖鎖定: { short: '髖不要太早開', title: '身體太早打開', desc: '跨步途中骨盆就先轉開了，後腳也提早翻起來。', why: '晚一點打開，力量才留得到出手的那一刻。' },
      前腳閉合: { short: '前腳踩地', title: '前腳踩地時身體已經打開', desc: '前腳踩到地的時候，骨盆已經完全轉向本壘。', why: '踩地時還保持側身，手臂才有時間加速。' },
      軀幹: { short: '上半身', title: '上半身太早往前衝', desc: '前腳踩地後，上半身太快往前倒，手臂跟不上。', why: '上半身晚一點出來，手臂才不會用拉的，也比較保護手臂。' },
      近端減速: { short: '投完收得住', title: '投完收不住', desc: '球出手之後，整個人往前倒、停不下來。', why: '收得住代表身體會煞車，煞車能力越好，手臂越能加速，也越不容易受傷。' },
      繞臂: { short: '手臂擺動', title: '手臂擺動不順', desc: '手臂往後擺的路線太長或太短，手到定位的時間不對。', why: '擺臂順，手臂才不會用拉的，也比較不會痠痛。' },
      揮臂: { short: '手臂出力', title: '手臂自己硬推', desc: '快出手時，手臂用力往前推，沒有等身體把力量傳過來。', why: '手臂是最後一段，前面的力量傳得好，手臂就不用那麼用力。' },
      手套手: { short: '手套手', title: '手套手往外甩', desc: '投球的時候，戴手套的手往旁邊飛出去，身體跟著歪掉。', why: '手套手穩住，身體轉得快，球也比較好控制。' }
    },
    捕手: {
      接球: { short: '接得穩', title: '手套接球不夠穩', desc: '手套從上面往下蓋，或是接到球以後被球帶走。', why: '接得穩，後面要傳球也會比較快。' },
      換手傳球: { short: '換手和腳步', title: '換手太慢', desc: '手伸出去拿球，或是站太高才傳，時間都花在路上。', why: '換手和腳步省下來的時間，比手臂多用力更有用。' },
      擋球: { short: '擋球', title: '擋球時手套和膝蓋太慢', desc: '球彈進來時用手去撈，膝蓋和手套沒有一起先到地上。', why: '擋在身體前面，跑者就不敢隨便跑。' },
      手臂保養: { short: '手臂保養', title: '手臂需要多休息和保養', desc: '傳球量大，手臂容易累。', why: '捕手每一球都要回傳，保養是每週都要做的事。' }
    }
  };
  const codeName = c => /機制/.test(c) ? '動作練習' : /棒速|速度/.test(c) ? '速度練習' : /品質/.test(c) ? '準度練習' : /非打擊|非投/.test(c) ? '基礎練習' : /實戰/.test(c) ? '實戰練習' : /恢復|手臂照護/.test(c) ? '恢復保養' : '練習';

  // 錯誤訊息翻成白話
  function errText(e) {
    const m = String((e && (e.message || e.error_description || e.error)) || e || '');
    if (/Invalid login credentials/i.test(m)) return 'Email 或密碼不對';
    if (/Email not confirmed/i.test(m)) return '還沒到信箱按確認連結，按完再登入';
    if (/User already registered/i.test(m)) return '這個 Email 已經註冊過了，請直接登入';
    if (/Password should be at least/i.test(m)) return '密碼至少要 8 個字';
    if (/rate limit|too many/i.test(m)) return '操作太頻繁，請等一下再試';
    if (/row-level security|permission denied|not allowed|Unauthorized/i.test(m)) return '沒有權限做這件事';
    if (/exceeded the maximum allowed size|Payload too large|413/i.test(m)) return '檔案太大（上限 50 MB），請剪短再傳';
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return '網路不穩，請再試一次';
    return m || '發生錯誤，請再試一次';
  }

  function toast(m) {
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = m; t.style.display = 'block'; clearTimeout(t._t); t._t = setTimeout(() => { t.style.display = 'none'; }, 2600);
  }

  // 私人檔案用有期限的連結（1 小時）
  const urlCache = {};
  async function signedUrl(bucket, path, sec) {
    if (!path) return null;
    const k = bucket + '|' + path, c = urlCache[k];
    if (c && c.exp > Date.now()) return c.url;
    const { data, error } = await sb.storage.from(bucket).createSignedUrl(path, sec || 3600);
    if (error) return null;
    urlCache[k] = { url: data.signedUrl, exp: Date.now() + ((sec || 3600) - 120) * 1000 };
    return data.signedUrl;
  }

  window.GH = { sb, fmt, parseD, addDays, today, monday, md, esc, WD, uuid, mid, MOVES, poster, sideOf, moveHTML, strip, TESTS, compare, compareTable, CP, codeName, errText, toast, signedUrl, CONSENT_VERSION: '2026-12-v2' };
})();
