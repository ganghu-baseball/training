// 這個檔案不碰畫面，可以用 node 測試（製作資料/test_srs.js）。分兩部分：
// 一、間隔重複排程。規則、預設值和可填範圍比照 Anki 的 SM-2 排程（牌組選項），
//     依照 Anki 公開的說明自己重寫，沒有使用 Anki 的程式碼。
// 二、資料檢查與匯入：存檔、雲端、備份讀進來的內容先檢查再用；把貼上的文字拆成卡片。
// 卡片：s 狀態（0 新、1 學習中、2 複習、3 重新學習）、d 到期（學習中為毫秒、複習為天數）、
// i 間隔天數、e 輕鬆度、p 目前步驟、r 答題次數、l 忘記次數、x 停用（1 暫停、2 已經會了）、m 最後修改時間
(function (g) {
  const DAY = 864e5, MIN = 6e4, MINEASE = 1.3;
  // 使用者可以改的設定。steps、relearn 是文字（例如 1m 10m），其他是數字或選項
  const DEF = { steps: '1m 10m', relearn: '10m', grad: 1, easyIvl: 4, minIvl: 1, maxIvl: 36500, ease: 2.5, easyBonus: 1.3, im: 1, hard: 1.2, lapse: 0, leech: 8, leechAct: 'tag', mix: 'mix', rollover: 4, ahead: 20 };
  // 最小、最大、每格多少
  const RANGE = { grad: [1, 36500, 1], easyIvl: [1, 36500, 1], minIvl: [1, 36500, 1], maxIvl: [1, 36500, 1], ease: [1.31, 5, .01], easyBonus: [1, 5, .01], im: [.5, 2, .01], hard: [.5, 1.3, .01], lapse: [0, 1, .01], leech: [1, 9999, 1], rollover: [0, 23, 1], ahead: [0, 999, 1] };
  const PICK = { leechAct: ['tag', 'off'], mix: ['mix', 'rev', 'new'] };
  const C = {};

  // 步驟文字：用空白或逗號分開；s 秒、h 小時、d 天，其他（m 或沒寫單位）都當分鐘。回傳每一步的分鐘數
  function parseSteps(text) {
    const out = [];
    for (const tok of String(text == null ? '' : text).trim().split(/[\s,，、]+/)) {
      const m = /^(\d+(?:\.\d+)?)(.*)$/.exec(tok); if (!m) continue;
      const u = m[2].toLowerCase(), v = Math.min(+m[1] * (u === 's' ? 1 / 60 : u === 'h' ? 60 : u === 'd' ? 1440 : 1), 2 ** 31 / 60);
      if (v > 0 && out.length < 30) out.push(v);
    }
    return out;
  }
  const stepText = v => v % 1440 === 0 ? v / 1440 + 'd' : v % 60 === 0 ? v / 60 + 'h' : v % 1 === 0 ? v + 'm' : Math.max(1, Math.round(v * 60)) + 's';

  // 整理設定：看不懂或超出範圍的值改回預設或拉回範圍內
  function clean(o) {
    o = o && typeof o === 'object' ? o : {};
    const s = {};
    for (const k in DEF) {
      const v = o[k];
      if (RANGE[k]) {
        const [lo, hi, by] = RANGE[k], n = typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : DEF[k];
        s[k] = by === 1 ? Math.round(n) : Math.round(n * 100) / 100;
      } else if (PICK[k]) s[k] = PICK[k].includes(v) ? v : DEF[k];
      else s[k] = typeof v === 'string' ? parseSteps(v).map(stepText).join(' ') : DEF[k];
    }
    return s;
  }
  // 套用設定，回傳整理好的那一份
  function setup(o) { const s = clean(o); Object.assign(C, s, { stepsM: parseSteps(s.steps), relearnM: parseSteps(s.relearn) }); return s; }

  // 和 Anki 一樣，預設凌晨 4 點才換日
  function dayNo(ms) {
    const d = new Date(ms - C.rollover * 36e5);
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
  }
  // 第 day 天從什麼時候開始（毫秒）
  function dayStart(day) { const u = new Date(day * DAY); return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), C.rollover).getTime(); }
  const fresh = () => ({ s: 0, d: 0, i: 0, e: 0, p: 0, r: 0, l: 0, x: 0, m: 0 });

  // 把一段文字變成 0 到 1 之間固定的數。最後再攪拌一次，只差一個字的文字結果也會差很多
  function hash(str) {
    let h = 2166136261; for (let k = 0; k < str.length; k++) h = Math.imul(h ^ str.charCodeAt(k), 16777619);
    h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  // 讓同一天學的字不會永遠同一天到期：間隔在一個範圍內前後挪動。2.5 天以下不動
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  function bounds(v, min, max) {
    min = Math.min(Math.max(min, 1), max);
    if (v < 2.5) { const r = clamp(Math.round(v), min, max); return [r, r]; }
    const d = 1 + .15 * Math.max(0, Math.min(v, 7) - 2.5) + .1 * Math.max(0, Math.min(v, 20) - 7) + .05 * Math.max(0, v - 20);
    let lo = clamp(Math.round(v - d), min, max), hi = clamp(Math.round(v + d), min, max);
    if (lo === hi && hi > 2 && hi < max) hi = lo + 1;
    return [lo, hi];
  }
  // f 是 0 到 1 之間的固定亂數（由單字和答題次數決定），所以按鈕上寫幾天就是幾天
  const fuzzed = (v, min, f) => { const [lo, hi] = bounds(v, min, C.maxIvl); return Math.floor(lo + f * (1 + hi - lo)); };

  // 複習卡的三個間隔：每個按鈕至少比前一個多一天
  function reviewIvls(c, today, f) {
    const s = Math.max(1, c.i), late = Math.max(0, today - c.d), e = c.e || C.ease;
    const hard = fuzzed(s * C.hard * C.im, C.hard > 1 ? s + 1 : 0, f);
    const good = fuzzed((s + late / 2) * e * C.im, (C.hard > 1 ? hard : s) + 1, f);
    const easy = fuzzed((s + late) * e * C.easyBonus * C.im, good + 1, f);
    return [0, 0, hard, good, easy];
  }
  // 學習中按「困難」：第一步取前兩步的平均（只有一步時是 1.5 倍、最多多一天），之後重複目前這一步
  function hardWait(steps, p) {
    if (p > 0) return steps[p];
    const a = steps[0], v = steps.length > 1 ? (a + steps[1]) / 2 : Math.min(a * 1.5, a + 1440);
    return v > 1440 ? Math.round(v / 1440) * 1440 : Math.floor(v * 60) / 60;
  }

  // g：1 重來、2 困難、3 良好、4 簡單。回傳新的卡片；剛好到「常忘記」門檻時多一個 leech: true
  function answer(c, g, now, id, f) {
    const o = Object.assign({}, c, { r: c.r + 1, m: now }), today = dayNo(now);
    if (f == null) f = hash(id + ':' + c.r);
    const review = (ivl, e) => Object.assign(o, { s: 2, i: ivl, d: today + ivl, p: 0, e });
    // 一天以上的步驟算天數，那一天一開始就會出現
    const wait = (s, p, mins) => Object.assign(o, { s, p, d: mins >= 1440 ? dayStart(today + Math.round(mins / 1440)) : now + Math.round(mins * MIN) });
    if (c.s !== 2) {
      const re = c.s === 3, steps = re ? C.relearnM : C.stepsM, e = re ? c.e || C.ease : C.ease, kind = re ? 3 : 1;
      const done = easy => re ? Math.min(C.maxIvl, Math.max(1, c.i) + (easy ? 1 : 0)) : fuzzed(easy ? C.easyIvl : C.grad, 1, f);
      if (g === 4 || !steps.length) return review(done(g === 4), e);
      let p = c.s === 0 ? 0 : Math.min(c.p, steps.length - 1);
      if (g === 3) return ++p >= steps.length ? review(done(false), e) : wait(kind, p, steps[p]);
      if (g === 2) return wait(kind, p, hardWait(steps, p));
      return wait(kind, 0, steps[0]);
    }
    const s = Math.max(1, c.i), ease = c.e || C.ease;
    if (g === 1) {
      o.l = c.l + 1; o.e = Math.max(MINEASE, ease - .2);
      const left = fuzzed(s * C.lapse, C.minIvl, f);
      if (o.l >= C.leech && (o.l - C.leech) % Math.max(1, Math.ceil(C.leech / 2)) === 0) { o.leech = true; if (C.leechAct === 'off') o.x = 1; }
      if (!C.relearnM.length) return review(left, o.e);
      o.i = left; return wait(3, 0, C.relearnM[0]);
    }
    const ivl = reviewIvls(c, today, f)[g];
    o.e = Math.max(MINEASE, ease + (g === 2 ? -.15 : g === 4 ? .15 : 0));
    return Object.assign(o, { i: ivl, d: today + ivl });
  }

  // 按鈕上顯示的時間
  function fmt(o, now) {
    if (o.s !== 2) {
      const ms = Math.max(0, o.d - now), days = dayNo(o.d) - dayNo(now);
      if (ms < MIN) return Math.max(1, Math.round(ms / 1000)) + ' 秒';
      if (ms < 60 * MIN) return Math.round(ms / MIN) + ' 分鐘';
      return days >= 1 ? days + ' 天' : +(ms / 36e5).toFixed(1) + ' 小時';
    }
    if (o.i < 30) return o.i + ' 天';
    if (o.i < 365) return +(o.i / 30.4).toFixed(1) + ' 個月';
    return +(o.i / 365).toFixed(1) + ' 年';
  }
  const KEYS = ['s', 'd', 'i', 'e', 'p', 'r', 'l', 'x', 'm'];
  const pack = c => KEYS.map(k => k === 'e' ? Math.round(c.e * 100) / 100 : c[k]);
  const unpack = a => { const c = fresh(); KEYS.forEach((k, n) => { c[k] = +a[n] || 0; }); return c; };


  /* ---------- 資料檢查 ---------- */
  const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  const bag = () => Object.create(null);                       // 沒有內建屬性的空物件，任何字都能當名稱
  const okId = id => typeof id === 'string' && id.length > 0 && id.length <= 240 && id !== '__proto__';
  const okDay = d => /^\d{1,7}$/.test(d), okDev = d => typeof d === 'string' && /^[a-z0-9]{1,16}$/.test(d);
  // 卡片進度：九個數字，狀態和停用只能是認得的值。不合格回傳 null
  function okCard(a) {
    if (!Array.isArray(a) || !a.length || a.length > 12) return null;
    const c = KEYS.map((_, n) => a[n] == null ? 0 : a[n]);
    if (!c.every(v => fin(v, 0, 1e15)) || ![0, 1, 2, 3].includes(c[0]) || ![0, 1, 2].includes(c[7]) || c[2] > 36500 || c[3] > 10) return null;
    if (c[0] === 2 && c[1] > 1e7) return null;                  // 複習卡的到期日是天數，不會這麼大
    c[2] = Math.round(c[2]); c[4] = Math.round(c[4]);
    return c;
  }
  // 每天的紀錄：六個不小於 0 的數字
  function okLog(a) {
    if (!Array.isArray(a)) return null;
    const c = [0, 1, 2, 3, 4, 5].map(n => a[n] == null ? 0 : a[n]);
    return c.every(v => fin(v, 0, 1e15)) ? c : null;
  }
  // 自己新增或修改過的單字：欄位都是文字，太長就截掉
  const LIM = { w: 200, z: 300, p: 40, i: 120, e: 600, t: 600 };
  function okItem(v) {
    if (!v || typeof v !== 'object') return null;
    const o = {};
    for (const k in LIM) o[k] = typeof v[k] === 'string' ? v[k].slice(0, LIM[k]) : '';
    o.m = fin(v.m, 0, 1e15) ? v.m : 0;
    if (v.x) o.x = 1; else if (!o.w.trim() || !o.z.trim()) return null;
    return o;
  }

  /* ---------- 把貼上的文字拆成卡片 ---------- */
  // 去掉 Anki 匯出檔裡的 HTML、聲音標記和填空記號，只留文字
  const ENT = { nbsp: ' ', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", amp: '&' };
  const strip = s => String(s == null ? '' : s).replace(/\[sound:[^\]]*\]/g, '').replace(/\{\{c\d+::(.*?)(?:::.*?)?\}\}/g, '$1').replace(/<(?:br|\/div|\/p|\/li)\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '').replace(/&(nbsp|lt|gt|quot|#39|apos|amp);/g, (_, k) => ENT[k]).replace(/\s+/g, ' ').trim();
  // 支援用 "…" 包起來的欄位（裡面可以有分隔符號和換行，"" 代表一個引號）
  function splitRows(text, sep, quotes) {
    const rows = []; let row = [], cur = '', q = false;
    for (let k = 0; k < text.length; k++) {
      const ch = text[k];
      if (q) { if (ch === '"') { if (text[k + 1] === '"') { cur += '"'; k++; } else q = false; } else cur += ch; }
      else if (quotes && ch === '"' && !cur) q = true;
      else if (ch === sep) { row.push(cur); cur = ''; }
      else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (ch !== '\r') cur += ch;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return q && quotes ? splitRows(text, sep, false) : rows;   // 引號沒有成對，就當一般文字
  }
  const CJK = /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/, POSRE = /^(.*?)[\s(（]+((?:(?:n|v|vt|vi|adj|adv|prep|conj|pron|phr|int|det|aux|num|art)\.\/?)+)[)）]?$/i;
  // 沒有分隔符號的一行，例如「take off 起飛」「apple (n.) /ˈæp.əl/ 蘋果」：從第一個中文字切開
  function looseLine(line) {
    const at = line.search(CJK); if (at <= 0) return null;
    let w = line.slice(0, at).replace(/[\s:：=\-–—→|,，(（]+$/, '').trim(), p = '', i = '';
    const z = line.slice(at).replace(/^[\s:：=\-–—→|,，、)）]+/, '').trim();
    let m = /^(.*?)\s*[\/\[]([^\/\]]+)[\/\]]$/.exec(w); if (m && m[1]) { w = m[1].trim(); i = m[2].trim(); }
    m = POSRE.exec(w); if (m && m[1]) { w = m[1].trim(); p = m[2]; }
    return [w, z, p, i];
  }
  // 回傳 { rows: [{w,z,p,i,e,t}], bad: 看不懂的行數 }。欄位順序：英文、中文、詞性、音標、例句、例句翻譯
  function parseCards(text) {
    text = String(text == null ? '' : text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    let sep = null; const skip = new Set(), head = [];
    const lines = text.split('\n');
    while (lines.length && (lines[0].startsWith('#') || !lines[0].trim())) head.push(lines.shift());
    for (const l of head) {                                    // Anki 匯出檔開頭的說明行
      let m = /^#separator:(.+)$/i.exec(l.trim()); if (m) sep = ({ tab: '\t', comma: ',', semicolon: ';', pipe: '|', space: ' ', colon: ':' })[m[1].toLowerCase()] || m[1][0];
      m = /^#(?:notetype|deck|tags|guid) column:(\d+)$/i.exec(l.trim()); if (m) skip.add(+m[1] - 1);
    }
    const body = lines.join('\n'), live = lines.filter(l => l.trim()), share = ch => live.filter(l => l.includes(ch)).length / Math.max(1, live.length);
    // 只要有 Tab 就用 Tab 分（沒有 Tab 的那幾行另外當成「英文 中文」來讀）；不然大多數行都有逗號或分號才用它分
    if (!sep) sep = share('\t') > 0 ? '\t' : share(',') >= .8 && share('，') < .5 ? ',' : share(';') >= .8 ? ';' : null;
    const out = { rows: [], bad: 0 };
    const add = cols => {
      let [w, z, p, i, e, t] = cols.map(strip);
      if (w && z && CJK.test(w) && !CJK.test(z)) [w, z] = [z, w];      // 中文在前、英文在後的也收
      if (!w || !z) return out.bad++;
      const r = { w, z, p: p || '', i: (i || '').replace(/^[\/\[]|[\/\]]$/g, ''), e: e || '', t: t || '' };
      for (const k in LIM) r[k] = r[k].slice(0, LIM[k]);
      out.rows.push(r);
    };
    if (sep) for (const row of splitRows(body, sep, true)) {
      const cols = row.filter((_, n) => !skip.has(n));
      if (!cols.some(c => c.trim())) continue;
      if (cols.filter(c => c.trim()).length < 2) { const l = looseLine(cols.join(' ').trim()); if (l) add(l); else out.bad++; continue; }
      add(cols);
    } else for (const l of live) { const r = looseLine(l.trim()); if (r) add(r); else out.bad++; }
    return out;
  }

  setup();
  g.SRS = { C, DEF, RANGE, clean, setup, parseSteps, stepText, dayNo, dayStart, bounds, fresh, answer, fmt, pack, unpack, hash, bag, okId, okDay, okDev, okCard, okLog, okItem, LIM, strip, parseCards };
  if (typeof module !== 'undefined') module.exports = g.SRS;
})(typeof window !== 'undefined' ? window : globalThis);
