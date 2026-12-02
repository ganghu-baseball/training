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
  const parseD = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const today = () => fmt(new Date());
  const monday = d => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const md = ds => { const d = parseD(ds); return `${d.getMonth() + 1}/${d.getDate()}`; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const WD = ['日', '一', '二', '三', '四', '五', '六'];
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));

  // 示範影片：課表裡存原始檔名（例如 051_等長前腳前.mp4），雲端用三碼編號存
  const libKey = v => v && /^\d{3}/.test(v) ? 'v/' + v.slice(0, 3) + '.mp4' : null;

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
      繞臂: { short: '手臂擺動', title: '手臂擺動不順', desc: '手臂往後擺的路線太長或太短，手到定位的時間不對。', why: '擺臂順，手臂才不會用拉的，也比較不會痠痛。' }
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

  window.GH = { sb, fmt, parseD, addDays, today, monday, md, esc, WD, uuid, libKey, CP, codeName, errText, toast, signedUrl, CONSENT_VERSION: '2026-12-v1' };
})();
