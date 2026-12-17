// 港湖自己的課程組合：動作庫 → 場館課表、在家課表（教練排課系統和家長平台共用）
// 只用港湖自己的 250 支動畫動作（moves.json）。組合、順序、組數是港湖排的。
(function (root) {
  // ---------- 每個查核點用哪些動作：body=身體動作（由慢到快）、ball=接回揮棒或投球、pow=爆發 ----------
  const H = {
    髖內旋: { body: ['073', '072', '152', '020'], pow: ['070', '071'], ball: ['069', '036', '037', '038'] },
    髖屈: { body: ['016', '020', '017', '018', '019', '015'], pow: [], ball: ['013', '012', '011', '014'] },
    後腳外扭: { body: ['009', '010', '008'], pow: ['007'], ball: ['006', '038', '041'] },
    前腳回拉: { body: ['051', '049', '053', '054', '056', '057', '055', '050', '052'], pow: ['046', '048'], ball: ['004', '047', '042'] },
    手臂拖延: { body: ['066', '064', '065', '068', '067', '063'], pow: [], ball: ['034', '033'] },
    '翻&延伸': { body: ['032', '045', '044', '030', '031', '029'], pow: [], ball: ['043', '022'] }
  };
  const PT = {
    髖絞鍊: { body: ['020', '016', '018', '019', '017'], ball: ['194', '195', '196', '003'] },
    膝外翻: { body: ['164', '162', '163', '161', '160', '158', '165'], ball: ['159', '157', '167'] },
    髖鎖定: { body: ['146', '155', '150', '154', '156', '145', '153', '152', '148', '142', '151', '149'], pow: ['147'], ball: ['144', '143', '168'] },
    前腳閉合: { body: ['085', '092', '090', '096', '088', '089', '095', '093', '094', '081', '084', '086', '083'], pow: ['082', '091'], ball: ['079', '078', '080', '077', '087'] },
    軀幹: { body: ['176', '185', '181', '179', '184', '178', '177', '186', '180'], pow: ['175', '190', '183', '182'], ball: ['187', '189', '188', '174'] },
    近端減速: { body: ['062', '098', '100', '101', '097', '099', '102'], ball: ['076', '172', '189'] },
    繞臂: { body: ['116', '123', '115', '112', '114', '109', '113', '110', '111'], ball: ['107', '106', '108', '075', '076', '171', '170'] },
    揮臂: { body: ['126', '125', '123', '124', '122'], ball: ['121', '119', '120', '118', '117'] },
    手套手: { body: ['141', '140', '124', '146', '185'], ball: ['133', '134', '137', '135', '136', '138', '139'] }
  };
  const CT = {
    接球: { body: ['217', '225', '226', '227', '228'], ball: ['218', '223', '219', '220', '251', '233', '231', '248', '232', '247', '245', '246', '254', '214', '239'] },
    換手傳球: { body: ['240', '252'], ball: ['241', '221', '222', '242', '253', '243'], thr: ['207', '208', '210', '213', '212', '209', '211'] },
    擋球: { body: ['234', '235', '237'], ball: ['236', '229', '238', '249', '250', '230', '244'] },
    手臂保養: { body: ['201', '202', '203', '204', '205', '206', '215', '216'], ball: [] }
  };
  const SETS = { 打擊: H, 投球: PT, 捕手: CT };
  const PRI = { 打擊: Object.keys(H), 投球: Object.keys(PT), 捕手: Object.keys(CT) };
  const CARE = ['132', '131', '130', '074', '000', '192'];
  const TRUNK = ['059', '061', '060'];

  // 手上有球棒、要丟球、要接球的動作
  const BAT = '004 006 011 012 013 014 021 022 023 024 025 026 027 028 029 030 031 033 034 035 036 037 038 039 040 041 042 043 047 058 069'.split(' ');
  const THROW = '003 005 075 076 077 078 079 080 087 103 104 105 106 107 108 117 118 119 120 121 127 128 129 133 134 135 136 137 138 139 143 144 157 159 166 167 168 169 170 171 172 173 187 188 189 193 194 195 196 207 208 209 210 211 212 213'.split(' ');
  const CATCH = '214 217 218 219 220 221 222 223 225 226 227 228 229 230 231 232 233 236 237 238 239 240 241 242 243 244 245 246 247 248 249 250 251 252 253 254'.split(' ');
  const mainOf = id => BAT.includes(id) ? '打擊' : THROW.includes(id) ? '投球' : CATCH.includes(id) ? '捕手' : '非投打';

  let M = {};
  const setMoves = list => { M = {}; list.forEach(m => { M[m.id] = m; }); };
  const at = (a, i) => a[((i % a.length) + a.length) % a.length];
  const take = (a, from, n) => { const o = []; for (let i = 0; i < Math.min(n, a.length); i++) o.push(at(a, from + i)); return o; };

  // 一個動作變成課表裡的一列
  function row(id, o) {
    o = o || {}; const m = M[id]; if (!m) throw new Error('沒有這個動作：' + id);
    const k = mainOf(id);
    return { actionId: 'g' + id, name: o.name || m.name, main: o.main || k, sub: m.sub, sets: String(o.sets || m.sets), reps: String(o.reps || m.reps),
      intensity: o.int || (k === '非投打' ? '70%' : '80%'), aux: o.aux != null ? o.aux : (m.eq === '徒手' ? '' : m.eq), extra: o.extra || '', video: id };
  }

  // ---------- 場館課表 ----------
  function buildCourses() {
    const out = []; let n = 0;
    const add = (name, tag, desc, items) => {
      const seen = new Set(), list = items.filter(i => { if (['035', '005'].includes(i.video)) return true; if (seen.has(i.video)) return false; seen.add(i.video); return true; });
      out.push({ id: 'gc' + String(++n).padStart(3, '0'), name, tag, desc, items: list, source: 'platform' });
    };
    const two = (name, tag, desc, fn) => { add(name, tag, desc, fn(0)); add(name + ' 第2套', tag, desc, fn(1)); };

    PRI.打擊.forEach(cp => {
      const p = H[cp], warm = v => row(at(TRUNK, v), { sets: 2, int: '60%' });
      two(`${cp} 非打擊`, '打_非打擊日', '今天不打球，先讓身體做得出這個動作。每個動作看完動畫、慢慢做對再加快。', v => [warm(v),
        ...take(p.body, v * 2, 3).map(i => row(i, { int: '70%' })), ...(p.pow.length ? [row(at(p.pow, v), { int: '80%' })] : [row(at(p.body, v * 2 + 3), { int: '80%' })]),
        row('035', { name: '空揮（把剛剛的感覺放進去）', sets: 2, reps: 6, int: '70%', aux: '球棒', extra: '不打球，揮完停 2 秒' })]);
      add(`${cp} 非打擊複習`, '打_非打擊日', '量少、強度低，維持動作。', [warm(2), ...take(p.body, 0, 4).map(i => row(i, { sets: 2, int: '60%' }))]);
      two(`${cp} 機制日`, '打_機制日', '先用身體動作找感覺，再用有限制的打擊把動作接回來，最後正常打。', v => [
        ...take(p.body, v * 2, 2).map(i => row(i, { sets: 2 })), ...(p.pow.length ? [row(at(p.pow, v), { sets: 2, int: '80%' })] : []),
        ...take(p.ball, v, 2).map((i, k) => row(i, { sets: 2, int: k ? '80%' : '70%', extra: k ? '拋打' : '先打 T 座' })),
        row('035', { name: '正常揮棒（拋打）', sets: 2, reps: 8, int: '85%', extra: '只想一個重點，其他先不管' }), row(at(TRUNK, v + 1), { sets: 1, int: '60%' })]);
      two(`${cp} 棒速A日`, '打_棒速日', '今天看揮棒速度。每一下都全力，組間休息 1 到 2 分鐘。', v => [row(at(p.body, v), { sets: 2 }), row(v ? '046' : '048', { sets: 2, int: '90%', extra: '爆發、拋得遠' }),
        row(at(p.ball, v), { sets: 2, int: '85%' }), row('035', { name: '正常揮棒 85%', sets: 1, reps: 6, int: '85%' }), row(v ? '042' : '041', { sets: 2, reps: 5, int: '100%' }),
        row('035', { name: '正常揮棒 全力', sets: 3, reps: 5, int: '100%', extra: '有感測器就記錄每一下；速度掉下來就停' })]);
      two(`${cp} 棒速B日`, '打_棒速日', '重棒、輕棒、平常的棒輪流。重棒練力量，輕棒練快。', v => [row(at(p.body, v + 1), { sets: 2 }), row(v ? '048' : '046', { sets: 2, int: '90%' }),
        row('035', { name: '重棒揮棒', sets: 2, reps: 5, int: '90%', aux: '比平常重 10–20% 的棒' }), row('035', { name: '輕棒揮棒', sets: 2, reps: 5, int: '100%', aux: '比平常輕 10–20% 的棒' }),
        row('035', { name: '平常的棒 全力', sets: 2, reps: 5, int: '100%' }), row(v ? '041' : '042', { sets: 2, reps: 5, int: '100%' })]);
      two(`${cp} 品質A日`, '打_品質日', '練內外角都打得到。10 球打好 4 到 6 球的難度最剛好，太簡單就加難度。', v => [row(at(p.body, v), { sets: 2 }), row(at(p.ball, v), { sets: 2, int: '80%' }),
        ...(v ? ['040', '039', '058'] : ['039', '040', '027']).map(i => row(i, { int: '85%' })), row('021', { sets: 2, int: '90%' }), row('035', { name: '混合進壘點打擊', sets: 2, reps: 8, int: '90%', extra: '內外角不先說' })]);
      two(`${cp} 品質B日`, '打_品質日', '練擊球點和打擊角度。', v => [row(at(p.body, v + 1), { sets: 2 }), row(at(p.ball, v + 1), { sets: 2, int: '80%' }),
        ...(v ? ['026', '023', '028'] : ['024', '026', '025']).map(i => row(i, { sets: 2, int: '85%' })), row('035', { name: '指定方向打擊', sets: 2, reps: 8, int: '90%', extra: '教練喊左、中、右' })]);
    });
    add('實戰日', '打_實戰日', '像比賽一樣打。好球、壞球都有，有球數、有狀況。', [row('059', { sets: 1, int: '60%' }), row('046', { sets: 2, int: '80%' }), row('035', { name: '拋打熱身', sets: 1, reps: 8, int: '80%' }),
      row('035', { name: '發球機直球', sets: 2, reps: 8, int: '90%' }), row('035', { name: '直球變化球混合（壞球不揮）', sets: 3, reps: 8, int: '100%' }), row('035', { name: '球數狀況打擊（兩好球、二壘有人）', sets: 3, reps: 6, int: '100%' })]);

    const warmP = v => v ? [row('132', { sets: 1, int: '50%' }), row('130', { sets: 1, int: '50%' }), row('114', { sets: 1, int: '50%' })] : [row('131', { sets: 1, int: '50%' }), row('132', { sets: 1, int: '50%' }), row('116', { sets: 1, int: '50%' })];
    const coolP = v => [row(v ? '000' : '192', { sets: 2, int: '50%', extra: '慢慢做，手臂有感覺就好' })];
    const loosen = v => row(at(['193', '129', '128', '127'], v), { sets: 1, int: '60%' });
    PRI.投球.forEach(cp => {
      const p = PT[cp], body = (v, k) => take(p.body, v * 2, k);
      two(`${cp} 非投擲`, '投_非投擲日', '今天不投球，把身體動作學會。', v => [...warmP(v), ...body(v, 4).map(i => row(i, { int: '70%' })), ...(p.pow ? [row(at(p.pow, v), { sets: 2, int: '80%' })] : []), ...coolP(v)]);
      add(`${cp} 恢復日`, '投_恢復日', '投完隔天用。量少，讓手臂恢復。', [...warmP(0), ...body(0, 2).map(i => row(i, { sets: 2, int: '55%' })), row('074', { int: '50%' }), ...coolP(0)]);
      two(`${cp} B日`, '投_B日', '中等強度，量比較多。把動作接回投球。', v => [...warmP(v), ...body(v, 2).map(i => row(i, { sets: 2 })), loosen(v),
        ...take(p.ball, v, 3).map(i => row(i, { sets: 2, int: '70%' })), row('005', { name: '正常投球 70%', sets: 2, reps: 6, int: '70%' }), ...coolP(v)]);
      two(`${cp} A日`, '投_A日', '強度高、球數少。每一球都要有品質，動作跑掉就停。', v => [...warmP(v), row(at(p.body, v), { sets: 2 }), loosen(v + 2),
        ...take(p.ball, v, 2).map(i => row(i, { sets: 2, reps: 6, int: '85%' })), row('005', { name: '正常投球 90%', sets: 3, reps: 5, int: '90%' }), ...coolP(v)]);
    });
    add('速度日 縮減版', '投_速度日', '一週最多一次，前後一天不安排高強度投球。任何地方痛就停。', [...warmP(0), loosen(0), loosen(1), row('075', { sets: 1, int: '80%' }), row('005', { name: '正常投球 85%', sets: 1, reps: 5, int: '85%' }),
      row('105', { sets: 2, reps: 4, int: '95%' }), row('005', { name: '正常投球 全力', sets: 2, reps: 5, int: '100%', extra: '組間休息 2 分鐘，測每一球的球速' }), ...coolP(0)]);
    add('速度日', '投_速度日', '17 歲以上才用。一週最多一次。任何地方痛就停。', [...warmP(1), loosen(0), loosen(2), row('075', { sets: 1, int: '80%' }), row('005', { name: '正常投球 90%', sets: 1, reps: 5, int: '90%' }),
      row('105', { sets: 2, reps: 5, int: '100%' }), row('005', { name: '稍重的球 全力', sets: 2, reps: 4, int: '100%', aux: '6 盎司球' }), row('005', { name: '稍輕的球 全力', sets: 2, reps: 4, int: '100%', aux: '4 盎司球' }),
      row('005', { name: '正常投球 全力', sets: 2, reps: 5, int: '100%', extra: '組間休息 2 分鐘，測每一球的球速' }), ...coolP(1)]);
    add('手臂照護', '投_恢復日', '手臂痠、比賽隔天用。不投球。', [row('132', { int: '50%' }), row('130', { int: '50%' }), row('116', { sets: 2, int: '50%' }), row('114', { sets: 2, int: '50%' }), row('074', { int: '50%' }), row('000', { sets: 2, int: '50%' }), row('192', { int: '50%' }), row('001', { sets: 2, int: '50%' })]);

    const warmC = v => [row(v ? '215' : '201', { sets: 1, int: '50%' }), row('202', { sets: 1, int: '50%' })];
    PRI.捕手.filter(c => c !== '手臂保養').forEach(cp => {
      const p = CT[cp];
      two(`${cp} 基礎日`, '捕_基礎日', '先求穩，速度不急。', v => [...warmC(v), ...take(p.body, v, 2).map(i => row(i, { int: '60%' })), ...take(p.ball, v * 2, 3).map(i => row(i, { int: '70%' })), ...(p.thr ? [row(at(p.thr, v), { int: '70%' })] : []), row('216', { sets: 1, int: '50%' })]);
      two(`${cp} 進階日`, '捕_進階日', '加上速度和不知道會來哪裡的球。', v => [...warmC(v), row(at(p.body, v), { sets: 1, int: '70%' }), ...take(p.ball, 3 + v * 3, 4).map(i => row(i, { int: '85%' })), ...(p.thr ? take(p.thr, 2 + v * 2, 2).map(i => row(i, { int: '85%' })) : []), row('205', { sets: 1, int: '50%' })]);
    });
    add('捕手綜合日', '捕_綜合日', '接、擋、傳混在一起，像比賽。', [...warmC(0), row('218', { sets: 1 }), row('234', { sets: 2 }), row('230', { int: '90%' }), row('244', { int: '90%' }), row('221', { int: '90%' }), row('243', { int: '90%' }), row('216', { sets: 1, int: '50%' })]);
    add('捕手手臂保養', '捕_基礎日', '傳球多的隔天用。', [row('201'), row('202'), row('203'), row('204'), row('205'), row('206'), row('215'), row('216')].map(x => ({ ...x, intensity: '50%' })));
    return out;
  }
  const actions = () => Object.keys(M).sort().map(id => { const r = row(id); const m = M[id]; return { id: 'g' + id, name: m.name, main: r.main, sub: m.sub, sets: r.sets, reps: r.reps, intensity: r.intensity, aux: r.aux, notes: ['常見錯誤：' + m.avoid], why: m.why, steps: m.steps, video: id, updated: '' }; });

  // ---------- 在家課表 ----------
  // 家裡有什麼（家長自己勾）；沒勾的用替代品或換別的動作
  const GEAR = [
    { k: 'band', n: '彈力繩', d: '一條長的就好' }, { k: 'bat', n: '球棒', d: '空揮用' }, { k: 'tee', n: '打擊座和擋網', d: '可以在家打球' },
    { k: 'step', n: '樓梯或矮階', d: '要很穩，不會滑' }, { k: 'med', n: '藥球', d: '1–2 公斤，有空地可以丟' }, { k: 'ball', n: '網球或軟球', d: '接球用' }, { k: 'roller', n: '滾筒', d: '沒有可以捲浴巾' }
  ];
  const BOTTLE = '2 公升寶特瓶裝半瓶水';
  // 回傳 null＝在家不能做；否則回傳要準備的東西
  function homeAux(id, g) {
    const m = M[id], has = k => g.includes(k);
    if ('001 002 012 029 030 031 033 067 068 086 101 115 122 149 158 160 161 162 165 174 177 180 182 183 190 191 214 223 245 246 254 180 232 247 063'.split(' ').includes(id)) return null;
    if (BAT.includes(id)) {
      if (/本壘板|繩子|重棒|長棒/.test(m.eq) || ['021', '022', '023', '024', '025', '026', '027', '028', '039', '040', '043'].includes(id)) return null;
      if (/矮箱/.test(m.eq) && !has('step')) return null;
      return (has('tee') ? '球棒、打擊座、擋網' : has('bat') ? '球棒（空揮，不打球）' : '捲起來的毛巾（空揮）') + (/矮箱/.test(m.eq) ? '、樓梯第一階' : '');
    }
    if (THROW.includes(id)) return /矮箱|水球|籃球/.test(m.eq) || ['211', '193', '103', '104', '105'].includes(id) ? null : '毛巾（抓著甩，不丟球）';
    if (CATCH.includes(id)) return /護具|發球機|彈網/.test(m.eq) || ['221', '222', '229', '241', '242', '243', '253'].includes(id) ? null : has('ball') ? '網球或軟球（家長在 3 公尺外輕輕拋）' : '捲起來的襪子（家長輕輕拋）';
    if (/護具/.test(m.eq)) return '瑜珈墊或軟墊';
    if (/藥球/.test(m.eq)) return has('med') && !/矮箱/.test(m.eq) ? '藥球（前面要有空地）' : null;
    if (m.eq === '徒手') return '';
    const o = [];
    for (const t of m.eq.split('、')) {
      if (/彈力|滑輪/.test(t)) { if (!has('band')) return null; o.push('彈力繩'); }
      else if (/水袋|水球|砲筒/.test(t)) o.push(BOTTLE);
      else if (/矮箱|跳箱/.test(t)) { if (!has('step')) return null; o.push('樓梯第一階'); }
      else if (/小欄架/.test(t)) o.push('地上貼一條膠帶');
      else if (/滾筒/.test(t)) o.push(has('roller') ? '滾筒' : '捲起來的浴巾');
      else if (/箱子$|固定物/.test(t)) { if (id === '032') o.push('桌子'); else o.push('牆角或很穩的門框'); }
      else if (/短棒/.test(t)) o.push(has('bat') ? '球棒（握短一點）' : '捲起來的雜誌');
      else if (/滑盤|旋轉盤/.test(t)) { if (id === '052') return null; o.push('乾抹布（光滑地板）'); }
      else if (/沙球|啞鈴|槓片/.test(t)) o.push('小瓶裝水的寶特瓶');
      else if (/壺鈴/.test(t)) o.push('裝水的寶特瓶');
      else if (/毛巾|牆壁|椅子|軟墊/.test(t)) o.push(t);
      else return null;
    }
    return [...new Set(o)].join('、');
  }
  const STAGE = ['學動作', '做穩', '加快', '接回比賽動作'];
  // kind, 查核點, 第幾週(0起), 這週第幾天(0起), 選項{age,gear}
  function homeDay(kind, cp, week, dayNo, opt) {
    opt = opt || {}; const age = +opt.age || 12, g = opt.gear && opt.gear.length ? opt.gear : ['bat', 'ball'];
    const p = (SETS[kind] || {})[cp]; if (!p) return null;
    const st = week % 4, ok = a => (a || []).filter(i => homeAux(i, g) != null);
    const cap = n => age <= 12 ? Math.min(2, +n) : +n;
    const r = (id, o) => { o = o || {}; const b = row(id, o); return { id, name: b.name, sets: String(cap(b.sets)), reps: b.reps, aux: o.aux != null ? o.aux : homeAux(id, g), tip: o.tip || '', video: id }; };
    const used = new Set(), out = [];
    const put = (id, o) => { if (id && !used.has(id)) { used.add(id); out.push(r(id, o)); } };
    let body = ok(p.body); const ball = ok(p.ball).concat(ok(p.thr)), pow = ok(p.pow);
    const off = st >= 2 ? Math.max(0, body.length - 4) : 0, seg = body.slice(off);
    const nBody = st === 3 ? 2 : 3;
    const pace = st === 0 ? '慢慢做，先求對' : st === 1 ? '最後一下停 2 秒' : st === 2 ? '做得對再加快' : '';
    if (kind === '打擊') {
      const tr = ok(TRUNK); if (tr.length) put(at(tr, dayNo), { sets: 1 });
      take(seg, dayNo, nBody).forEach(i => put(i, { tip: pace }));
      if (st >= 2 && pow.length) put(at(pow, dayNo));
      if (st >= 1) take(ball, dayNo, st === 3 ? 2 : 1).forEach(i => put(i, { tip: g.includes('tee') ? '' : '不打球，看著前面一個點揮' }));
      const full = g.includes('tee') ? '球棒、打擊座、擋網' : g.includes('bat') ? '球棒（空揮）' : '捲起來的毛巾（空揮）';
      put('035', { name: g.includes('tee') ? '打擊座打擊' : '空揮', sets: st < 2 ? 2 : 3, reps: 8, aux: full, tip: ['先慢，揮完停 2 秒', '七分力，動作不要跑掉', '八分力，聽揮棒的聲音', '當作在比賽，先想好要打哪裡的球'][st] });
    } else if (kind === '投球') {
      put(at(['132', '116', '114'].filter(i => homeAux(i, g) != null), dayNo), { sets: 1 });
      take(seg, dayNo, nBody).forEach(i => put(i, { tip: pace }));
      if (st >= 1) take(ball, dayNo, st === 3 ? 2 : 1).forEach(i => put(i, { name: M[i].name.replace(/投擲|再投$|傳$/, s => s === '再投' ? '再投' : s) + '（毛巾版）', tip: '抓著毛巾甩，不丟球' }));
      else put('097', {});
      put(at(['000', '074', '192'].filter(i => homeAux(i, g) != null), dayNo), { sets: 1, tip: '收操，慢慢做' });
    } else {
      put(at(['202', '201', '203', '215'].filter(i => homeAux(i, g) != null), dayNo), { sets: 1 });
      take(body, dayNo, nBody).forEach(i => put(i, { tip: pace }));
      if (cp !== '接球') put(at(ok(CT.接球.body), dayNo), { sets: 1 });
      if (cp !== '擋球') put(at(['234', '235'], dayNo), { sets: 1, tip: '墊子要鋪好' }); 
      if (st >= 1) take(ball, dayNo, st === 3 ? 2 : 1).forEach(i => put(i, THROW.includes(i) ? { name: M[i].name + '（毛巾版）', tip: '抓著毛巾甩，不丟球' } : {}));
      put(at(['216', '206', '204'].filter(i => homeAux(i, g) != null), dayNo), { sets: 1, tip: '收操，慢慢做' });
    }
    if (out.length < 5) ball.concat(kind === '打擊' ? ok(TRUNK) : kind === '投球' ? ok(['062', '098', '146']) : []).forEach(i => { if (out.length < 5) { const last = out.pop(); put(i, { sets: 1, tip: THROW.includes(i) ? '抓著毛巾甩，不丟球' : pace }); out.push(last); } });
    const items = out.slice(0, 7);
    return { stage: STAGE[st], items, min: Math.max(12, Math.min(30, Math.round(items.reduce((a, x) => a + (+x.sets) * 1.3, 0) + 3))) };
  }
  // 查核點不好時，推薦的動作（給教練和家長看）
  const recommend = (kind, cp, n) => { const p = (SETS[kind] || {})[cp]; if (!p) return []; const a = p.body.slice(0, 2).concat((p.pow || []).slice(0, 1), p.ball.slice(0, 2), p.body.slice(2)); return [...new Set(a)].slice(0, n || 4); };

  root.GHCourses = { setMoves, buildCourses, actions, homeDay, homeAux, recommend, GEAR, STAGE, PRI, SETS, mainOf, get moves() { return M; } };
  if (typeof module !== 'undefined') module.exports = root.GHCourses;
})(typeof window !== 'undefined' ? window : globalThis);
