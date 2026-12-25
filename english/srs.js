// 間隔重複排程，規則比照 Anki 預設的 SM-2 排程。
// 卡片：s 狀態（0 新、1 學習中、2 複習、3 重新學習）、d 到期（學習中為毫秒、複習為天數）、
// i 間隔天數、e 難易係數、p 目前步驟、r 答題次數、l 忘記次數、x 停用（1 暫停、2 已經會了）、m 最後修改時間
(function (g) {
  const DAY = 864e5, MIN = 6e4;
  const C = { steps: [1, 10], relearn: [10], grad: 1, easyIvl: 4, ease: 2.5, minEase: 1.3, easyBonus: 1.3, hard: 1.2, maxIvl: 36500, leech: 8, rollover: 4, ahead: 20 };

  // 和 Anki 一樣，凌晨 4 點才換日
  function dayNo(ms) {
    const d = new Date(ms - C.rollover * 36e5);
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
  }
  const fresh = () => ({ s: 0, d: 0, i: 0, e: 0, p: 0, r: 0, l: 0, x: 0, m: 0 });

  function hash(str) { let h = 2166136261; for (let k = 0; k < str.length; k++) h = Math.imul(h ^ str.charCodeAt(k), 16777619); return (h >>> 0) / 4294967296; }

  // 讓同一天學的字不會永遠同一天到期；用固定亂數，按鈕上寫幾天就是幾天
  function fuzz(ivl, seed) {
    if (ivl < 2) return ivl;
    if (ivl === 2) return 2 + Math.round(hash(seed));
    const f = ivl < 7 ? Math.max(1, Math.floor(ivl * .25)) : ivl < 30 ? Math.max(2, Math.floor(ivl * .15)) : Math.max(4, Math.floor(ivl * .05));
    return Math.round(ivl - f + hash(seed) * 2 * f);
  }
  const clampIvl = (v, prev, seed) => Math.min(C.maxIvl, Math.max(fuzz(Math.floor(v), seed), prev + 1, 1));

  function reviewIvls(c, today, seed) {
    const late = Math.max(0, today - c.d);
    const hard = clampIvl(c.i * C.hard, c.i, seed + 'h');
    const good = clampIvl((c.i + Math.floor(late / 2)) * c.e, hard, seed + 'g');
    const easy = clampIvl((c.i + late) * c.e * C.easyBonus, good, seed + 'e');
    return [0, 0, hard, good, easy];
  }

  // g：1 重來、2 困難、3 良好、4 簡單
  function answer(c, g, now, id) {
    const o = Object.assign({}, c, { r: c.r + 1, m: now }), today = dayNo(now), seed = id + ':' + c.r;
    const toReview = ivl => Object.assign(o, { s: 2, i: ivl, d: today + ivl, p: 0, e: o.e || C.ease });
    if (c.s !== 2) {
      const re = c.s === 3, steps = re ? C.relearn : C.steps;
      let p = c.s === 0 ? 0 : Math.min(c.p, steps.length - 1), wait;
      if (g === 4) return toReview(re ? Math.max(1, c.i) + 1 : C.easyIvl);
      if (g === 3) { p++; if (p >= steps.length) return toReview(re ? Math.max(1, c.i) : C.grad); wait = steps[p]; }
      else if (g === 2) wait = p === 0 ? (steps.length > 1 ? (steps[0] + steps[1]) / 2 : steps[0] * 1.5) : steps[p];
      else { p = 0; wait = steps[0]; }
      return Object.assign(o, { s: re ? 3 : 1, p, d: now + wait * MIN });
    }
    if (g === 1) {
      o.l++; o.e = Math.max(C.minEase, c.e - .2);
      Object.assign(o, { s: 3, i: 1, p: 0, d: now + C.relearn[0] * MIN });
      if (o.l >= C.leech && (o.l - C.leech) % 4 === 0) o.x = 1;
      return o;
    }
    const ivl = reviewIvls(c, today, seed)[g];
    o.e = Math.max(C.minEase, c.e + (g === 2 ? -.15 : g === 4 ? .15 : 0));
    return Object.assign(o, { i: ivl, d: today + ivl });
  }

  function fmt(o, now) {
    if (o.s !== 2) return Math.max(1, Math.round((o.d - now) / MIN)) + ' 分鐘';
    if (o.i < 30) return o.i + ' 天';
    if (o.i < 365) return +(o.i / 30.4).toFixed(1) + ' 個月';
    return +(o.i / 365).toFixed(1) + ' 年';
  }
  const KEYS = ['s', 'd', 'i', 'e', 'p', 'r', 'l', 'x', 'm'];
  const pack = c => KEYS.map(k => k === 'e' ? Math.round(c.e * 100) / 100 : c[k]);
  const unpack = a => { const c = fresh(); KEYS.forEach((k, n) => { c[k] = +a[n] || 0; }); return c; };

  g.SRS = { C, dayNo, fresh, answer, fmt, pack, unpack, hash };
  if (typeof module !== 'undefined') module.exports = g.SRS;
})(typeof window !== 'undefined' ? window : globalThis);
