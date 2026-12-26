/* 小教室：打擊動畫課，一集不到 2 分鐘，家長跟孩子一起看
   一幕 = { m 動作代號, seg [從第幾個重點, 到第幾個重點], at 停在第幾個重點, hi 亮哪些關節, az 角度 [起, 迄], sp 速度, t 字幕 }
   或     { g 圖卡, t 字幕 }
   教練錄好旁白以後，把檔案放在 audio/ep1/1.m4a、2.m4a…（一幕一個），再把集數加進 REC，就會播教練的聲音 */
(function () {
  'use strict';
  const REC = [];
  const FREE = 2;
  const EPS = [
    {
      no: 1, title: '揮棒沒有標準答案', cover: '035', mins: 2,
      lead: '孩子的動作跟別人不一樣，要不要改',
      sc: [
        { m: '035', sp: .6, t: '同一支球隊，每個孩子揮棒看起來都不太一樣。哪一個才標準？' },
        { m: '027', sp: .7, t: '前腳站開一點、站平、站關一點，都有人打得很好。' },
        { m: '024', sp: .6, t: '因為每一顆球都不一樣。球在前面、球在後面，身體轉的角度本來就不同。' },
        { g: { k: 'cards', on: -1, a: [['裝力量', '力量先存進身體'], ['傳出去', '從腳一路傳到球棒'], ['煞得住', '揮完站得穩']] }, t: '所以我看揮棒，先看這三件事有沒有做到。' },
        { m: '035', seg: [0, 1], sp: .5, az: [60, 25], hi: ['shinR', 'root'], t: '第一件，把力量裝進身體。抬前腳的時候，重心要留在後腳。' },
        { m: '035', seg: [1, 2], sp: .3, az: [20, 50], hi: ['root', 'chest'], t: '第二件，把力量傳出去。腳先動，再來是骨盆、胸口，最後才是手跟球棒。' },
        { m: '053', sp: .6, t: '第三件，揮完要煞得住。煞不住的時候，身體會自己把速度降下來。' },
        { m: '035', sp: .35, az: [90, 90], t: '很會打的人，每一次揮棒也會有一點不同。前腳踩得早，就晚一點揮；踩得晚，就揮快一點。' },
        { m: '026', sp: .6, t: '孩子的動作跟職業球員不一樣，先不用急著改。多看幾顆球，再決定要不要調。' },
      ],
      quiz: { q: '孩子揮棒跟電視上的球員不一樣，先做什麼？', a: ['馬上改成一樣的', '多看幾顆球，看結果好不好', '每天多揮 100 下'], ok: 1, why: '一顆球看不出來。多看幾顆，打得穩、打得強，就先不用動它。' },
      say: ['剛剛那一球，你自己覺得打得怎麼樣？', '這三球裡面，哪一球最舒服？'],
      mv: ['035', '027', '053'], ref: ['Katsumata（2007）打擊的時間調整', 'Newell（1986）影響動作的三種條件'],
    },
    {
      no: 2, title: '力量從地板來', cover: '046', mins: 2,
      lead: '想打得遠，先別只練手臂',
      sc: [
        { m: '035', seg: [2, 2], sp: .5, hi: ['handL', 'handR'], t: '想把球打遠，很多人第一個想到的是手臂。' },
        { m: '046', sp: .7, t: '你們可以試一次。坐在椅子上丟球，再站起來丟，比比看哪一次遠。' },
        { m: '046', seg: [1, 3], sp: .4, az: [20, 60], hi: ['footL', 'footR'], t: '站著會比較遠，因為腳可以推地板。你推地板，地板就用一樣大的力量推回來。' },
        { g: { k: 'chain', a: ['腳', '骨盆', '胸口', '手', '球棒'] }, t: '力量從腳開始，經過骨盆跟胸口，最後才到手和球棒。' },
        { m: '035', seg: [1, 2], sp: .25, az: [40, 10], hi: ['root', 'chest', 'handR'], t: '放慢看，骨盆先轉，胸口跟著轉，手最後才出去。' },
        { g: { k: 'cards', on: 0, a: [['身體夠不夠力', '跑、跳、蹲、丟'], ['有沒有用力揮', '真的想把球打遠'], ['動作順不順', '力量有沒有漏掉']] }, t: '打不遠的時候，從上面往下看。先看身體夠不夠力，動作放最後。' },
        { m: '007', sp: .7, t: '車子跑不快，會先看引擎。對國小的孩子來說，跑、跳、蹲、丟藥球，就是在練引擎。' },
        { m: '051', sp: .6, hi: ['footL', 'shinL'], t: '前腳也要有力氣。踩下去撐得住，身體才轉得快。' },
      ],
      quiz: { q: '孩子打不遠，最先看哪一件事？', a: ['手的動作', '身體夠不夠力', '換一支貴的球棒'], ok: 1, why: '身體有力氣，後面的動作才有東西可以傳。' },
      say: ['用腳把地板推開看看。', '這一下，把球丟到牆壁後面去。'],
      mv: ['046', '007', '051'], ref: ['Welch 等（1995）打擊的力學分析', 'Fortenbaugh（2011）打者腳底的力量'],
    },
    {
      no: 3, title: '後腳怎麼裝力量', cover: '036', mins: 2,
      lead: '投手還沒丟球，這件事就能先準備好',
      sc: [
        { m: '036', sp: .6, t: '拉弓要先往後拉，箭才射得出去。揮棒也一樣，先往後裝力量。' },
        { m: '036', at: 1, az: [60, 10], hi: ['thighR'], t: '力量裝在後腳的髖，就是大腿跟骨盆接在一起的地方。' },
        { m: '072', seg: [0, 2], sp: .6, hi: ['thighR', 'shinR'], t: '後腳踩著地，大腿往內轉，那裡會覺得緊緊的。緊緊的，就是裝進去了。' },
        { m: '036', seg: [0, 1], sp: .4, az: [-60, -30], t: '可以跟孩子說：把前面那邊屁股的口袋，轉給投手看。' },
        { g: { k: 'list', a: [['一直往下蹲', '重心只有上下動，沒有轉進去'], ['只有前腳在轉', '後腳沒有裝到力量'], ['手先往後拉', '順序跑掉了']] }, t: '這三種看起來很像在裝力量，其實沒有裝到。' },
        { m: '036', seg: [0, 1], sp: .35, az: [150, 120], hi: ['footR', 'thighR'], t: '看影片的時候看後腳。後腳掌踩穩，大腿往內轉，這樣就對了。' },
        { m: '035', sp: 1, az: [90, 90], t: '轉多一點不一定比較好。球很快的時候，轉太多會來不及轉回來。' },
        { m: '073', sp: .7, t: '在家坐著就能練。膝蓋夾一條捲起來的浴巾，夾緊，兩隻腳往外推，撐三秒。' },
      ],
      quiz: { q: '看孩子有沒有裝到力量，要看哪裡？', a: ['後腳和後面的大腿', '前腳抬多高', '手舉多高'], ok: 0, why: '前腳抬很高，後腳也可能沒有裝到。看後腳最準。' },
      say: ['把前面的口袋轉給投手看。', '把膝蓋中間的球夾緊。'],
      mv: ['073', '072', '036'], ref: ['Bosch（2015）協調與肌力訓練'],
    },
    {
      no: 4, title: '前腳要像柱子', cover: '051', mins: 2,
      lead: '踩穩了，身體才轉得快',
      sc: [
        { m: '035', seg: [1, 2], sp: .4, az: [60, 80], hi: ['footL', 'shinL'], t: '跑步要停下來，會先有一隻腳踩住。揮棒的時候，負責踩住的是前腳。' },
        { m: '046', seg: [2, 3], sp: .35, hi: ['shinL', 'thighL'], t: '前腳踩穩，往前衝的力量就會變成轉動。' },
        { m: '050', sp: .6, t: '拿繩子綁一顆球甩圈圈，手要拉住，球才甩得出去。前腳就是那隻手。' },
        { m: '035', seg: [2, 2], sp: .3, az: [90, 60], hi: ['head'], t: '前腳踩下去，身體卻往上跳起來，代表前腳沒有撐住。很多好打者打到球以前，頭反而會低一點點。' },
        { m: '051', sp: .6, az: [40, 90], hi: ['footL', 'shinL'], t: '練的時候，前腳頂住牆角，往前往下用力推，膝蓋慢慢撐直。' },
        { m: '053', sp: .6, t: '站得穩以後，把後腳放到矮椅子上轉。一次轉到底，一次轉一半就停住。旁邊要有大人。' },
        { g: { k: 'num', n: '30–45', u: '度', s: '前腳可以先打開一點站' }, t: '轉不過去的孩子，前腳先打開 30 到 45 度站，會比較好轉。' },
        { m: '035', sp: .5, az: [20, 20], t: '打到球以前，前腳要穩。打完以後腳掌翻過去，沒有關係。' },
      ],
      quiz: { q: '前腳什麼時候最需要穩？', a: ['打到球以前', '揮完之後', '抬腳的時候'], ok: 0, why: '前腳要先撐住，力量才傳得到球棒。揮完以後翻掉沒關係。' },
      say: ['前腳踩住，像一根柱子。', '揮完停兩秒，看誰站得比較穩。'],
      mv: ['051', '053', '050'], ref: ['Orishimo 等（2024）前腳推地的力量跟棒速', 'Inkster 等（2011）不同程度打者的揮棒'],
    },
    {
      no: 5, title: '高球和低球', cover: '023', mins: 2,
      lead: '不用喊蹲低，身體自己會下去',
      sc: [
        { m: '023', sp: .6, t: '低的球，身體要怎麼過去？很多孩子會直接把手伸下去。' },
        { m: '023', at: 1, az: [90, 60], hi: ['root', 'shinR'], t: '先讓屁股往後坐，上半身往前趴，球棒自然就下去了。' },
        { m: '022', sp: .6, t: '高的球就趴少一點，胸口挺起來，球棒走平。' },
        { g: { k: 'lean' }, t: '球越低，趴得越多；球越高，趴得越少。每一球都趴一樣多，才需要注意。' },
        { m: '028', sp: .6, t: '所以我不太喊再蹲低一點。把目標放低，孩子的身體會自己去找。' },
        { m: '021', sp: .6, t: '左邊右邊也一樣。靠近身體的球早一點打，離身體遠的球，等它進來一點再打。' },
        { g: { k: 'list', a: [['背彎成一個圓', '屁股沒有往後坐'], ['膝蓋一直往前跑', '重量都壓在膝蓋上']] }, t: '看到這兩種，先把球棒放下，練屁股往後坐就好。' },
        { m: '018', sp: .6, hi: ['root', 'thighR'], t: '這個動作就是在練坐進屁股。落地以後停住，頭到屁股一直線。' },
      ],
      quiz: { q: '想讓孩子練打低球，哪一種比較好？', a: ['一直喊再蹲低一點', '把目標放低，讓他去打', '叫他手伸長一點'], ok: 1, why: '目標放低，身體會自己找方法。孩子也不用一邊打一邊想要蹲幾度。' },
      say: ['我比一個高度，你往那裡揮。', '屁股去碰後面的牆。'],
      mv: ['023', '022', '018'], ref: ['Wulf 的外部注意力研究', 'Newell（1986）影響動作的三種條件'],
    },
    {
      no: 6, title: '手跟著身體走', cover: '033', mins: 2,
      lead: '手太早打開，看球的時間就變少',
      sc: [
        { m: '035', seg: [1, 2], sp: .3, az: [0, 40], t: '溜冰選手轉圈的時候，手收起來轉得快，手打開就變慢。揮棒也一樣。' },
        { m: '033', sp: .5, hi: ['handL', 'handR'], t: '剛開始轉的時候，手貼著身體一起走。過了身體中間，再把棒頭放出去。' },
        { g: { k: 'list', a: [['球棒走的路變長', '揮到球要比較久'], ['要提早決定', '看球的時間就變少'], ['比較難打準', '球一變化就跟不上']] }, t: '手太早打開，後面會一個接一個出問題。' },
        { m: '021', sp: .6, t: '只要看剛開始轉的那一下。離身體遠的球，後面手本來就要伸出去。' },
        { m: '034', sp: .5, t: '只用前手握棒，身體轉多少，手才跟多少。這樣會感覺到是身體在帶球棒。' },
        { m: '043', sp: .5, t: '打到球以後，兩隻手往投手的方向伸出去。時間差一點點，還是打得到。' },
        { m: '031', sp: .6, t: '跪著練可以先不管腳，專心感覺後手的手肘怎麼靠近身體。' },
        { m: '024', sp: .6, t: '一兩球手打開，不用改。每一球都這樣，連靠近身體的球也這樣，再來找我調。' },
      ],
      quiz: { q: '哪一種情況需要調整？', a: ['打外角球的時候手伸出去', '十球裡面有一球手打開', '每一球手都先打開'], ok: 2, why: '外角球手本來就要伸出去。每一球都先打開，才需要處理。' },
      say: ['身體轉，手先不要急。', '把球棒甩給投手看。'],
      mv: ['033', '034', '031'], ref: ['Gray（2021）邊看邊調整的揮棒'],
    },
    {
      no: 7, title: '打擊有一半是選球', cover: '022', mins: 2,
      lead: '打不好，有時候是那一球不該打',
      sc: [
        { m: '022', sp: .6, t: '打不好的時候，有時候動作沒有問題，是那一球本來就不好打。' },
        { m: '035', sp: .5, az: [60, 60], t: '去追一顆很遠的球，身體只好伸出去，看起來就很像動作錯了。' },
        { g: { k: 'zone', on: 2 }, t: '還沒兩好球的時候，先打中間這一塊，自己打得好的球。' },
        { g: { k: 'zone', on: 3 }, t: '兩好球以後，整個好球帶都要顧，碰得到就碰。' },
        { m: '035', seg: [0, 1], sp: .5, az: [20, 40], t: '打者差不多每一球都會開始動。厲害的地方，是發現不好打的時候停得下來。' },
        { g: { k: 'bars', a: [['很早就煞車', 95], ['很晚才煞車', 41]], s: '煞得住的比例（%）' }, t: '研究發現，球出手 0.2 秒內就煞車，一百次有 95 次停得住。晚一點才煞，只剩四成左右。' },
        { m: '022', sp: .7, t: '在家可以玩煞車。爸爸媽媽拋兩種顏色的紙球，只打其中一種，另一種要停住。' },
        { m: '027', sp: .7, t: '每個孩子好打的球不一樣。問他一句，剛剛那一球是你想打的嗎，比教他姿勢還有用。' },
      ],
      quiz: { q: '孩子追了一顆壞球，可以怎麼問？', a: ['你怎麼又亂揮？', '剛剛那一球，是你想打的嗎？', '手肘有沒有抬高？'], ok: 1, why: '讓孩子自己想那一球好不好打，下一次才會早一點停住。' },
      say: ['剛剛那一球，是你想打的嗎？', '停得很好，那一球真的不好打。'],
      mv: ['022', '023', '024'], ref: ['Gray（2009）打者煞車的研究', 'Gray 與 Sullivan（2022）判斷與執行'],
    },
    {
      no: 8, title: '在家怎麼練才有用', cover: '026', mins: 2,
      lead: '每天 15 分鐘，比一次揮 500 下好',
      sc: [
        { m: '035', sp: 1, t: '回家再揮 500 下，聽起來很認真。如果每一下都一樣，又沒有球，學到的很有限。' },
        { g: { k: 'num', n: '7', u: '成', s: '10 次做對 7 次左右，學得最多' }, t: '練習太簡單，學不到新的；太難，也不知道怎麼改。十次做對七次左右，剛剛好。' },
        { m: '021', sp: .7, t: '太難，就拋慢一點、目標放大一點。太簡單，就加一個變化。' },
        { m: '026', sp: .6, t: '每一球給他一點不一樣。高一點、低一點，往左邊、往右邊。' },
        { g: { k: 'vs', l: '少說', r: '可以說', a: [['手肘抬高', '打到那棵樹那邊'], ['後腳要轉', '口袋轉給投手看'], ['再蹲低一點', '打這個高度']] }, t: '跟孩子說要把球打到哪裡，動作會比較順。一直提醒手肘跟膝蓋，反而容易卡住。' },
        { g: { k: 'num', n: '3–6', u: '週', s: '一個新動作大約要練這麼久' }, t: '一個新動作大約要練三到六週。中間成績看起來沒有進步，很常見。' },
        { m: '035', sp: .6, az: [25, 60], t: '會痛就停，先休息，再跟我說。不要忍著把課表做完。' },
        { m: '024', sp: .6, t: '不確定做得對不對，就拍一段影片傳給我。我看完會告訴你們下一步練什麼。' },
      ],
      quiz: { q: '孩子連續 10 次都做對，接下來呢？', a: ['再做 100 次一樣的', '加一個小變化', '直接換更重的球棒'], ok: 1, why: '全部都對，代表太簡單了。換高度、換方向，讓他再找一次方法。' },
      say: ['這次換你出題，你想打哪裡？', '剛剛那一球怎麼做到的？'],
      mv: ['026', '025', '021'], ref: ['Guadagnoli 與 Lee（2004）練習難度', 'Wulf 的外部注意力研究', 'Schöllhorn（1999）有變化的練習'],
    },
  ];

  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const key = uid => 'ghep_' + uid;
  const prog = uid => { try { return JSON.parse(localStorage.getItem(key(uid))) || {}; } catch (e) { return {}; } };
  const mark = (uid, no) => { const p = prog(uid); p[no] = 1; try { localStorage.setItem(key(uid), JSON.stringify(p)); } catch (e) { /* 私密瀏覽 */ } };
  const svg = (d, s) => `<svg width="${s || 22}" height="${s || 22}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const I = {
    play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>', pause: '<path d="M8 5v14M16 5v14"/>', prev: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>',
    on: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>', off: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>', lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', back: '<path d="M15 5l-7 7 7 7"/>',
  };

  /* ---------- 圖卡 ---------- */
  function card(g) {
    if (g.k === 'cards') return `<div class="lg">${g.a.map((x, i) => `<div class="lgc${g.on === i ? ' on' : ''}" style="animation-delay:${i * .35}s"><i>${i + 1}</i><span><b>${esc(x[0])}</b>${esc(x[1])}</span></div>`).join('')}</div>`;
    if (g.k === 'list') return `<div class="lg">${g.a.map((x, i) => `<div class="lgc no" style="animation-delay:${i * .45}s"><i>!</i><span><b>${esc(x[0])}</b>${esc(x[1])}</span></div>`).join('')}</div>`;
    if (g.k === 'chain') return `<div class="lg lch">${g.a.slice().reverse().map((x, i, l) => `<div style="animation-delay:${(l.length - 1 - i) * .5}s;width:${46 + i * 12}%">${esc(x)}</div>`).join('')}</div>`;
    if (g.k === 'num') return `<div class="lg lnum"><b>${esc(g.n)}<small>${esc(g.u)}</small></b><span>${esc(g.s)}</span></div>`;
    if (g.k === 'bars') return `<div class="lg lbar">${g.a.map((x, i) => `<div><span>${esc(x[0])}</span><p><i style="--w:${x[1]}%;animation-delay:${i * .6}s" class="${i ? 'b' : ''}"></i><b>${x[1]}</b></p></div>`).join('')}<small>${esc(g.s)}</small></div>`;
    if (g.k === 'vs') return `<div class="lg lvs"><div class="h"><span>${esc(g.l)}</span><span>${esc(g.r)}</span></div>${g.a.map((x, i) => `<div style="animation-delay:${i * .5}s"><span>${esc(x[0])}</span><b>${esc(x[1])}</b></div>`).join('')}</div>`;
    if (g.k === 'zone') { // 好球帶：由內往外
      const on = g.on, f = i => (i < on ? (i === 0 ? '#FE7F2D' : '#FFB37F') : '#E7EBEE');
      return `<div class="lg lz"><svg viewBox="0 0 300 330" role="img" aria-label="好球帶分區"><rect x="10" y="10" width="280" height="290" rx="10" fill="#F6F7F8" stroke="#D5DAE0" stroke-dasharray="6 6"/><rect x="50" y="45" width="200" height="220" rx="6" fill="${f(2)}"/><rect x="78" y="76" width="144" height="158" rx="6" fill="${f(1)}"/><rect x="108" y="110" width="84" height="90" rx="6" fill="${f(0)}"/><rect x="50" y="45" width="200" height="220" rx="6" fill="none" stroke="#1B3240" stroke-width="3"/><text x="150" y="162" text-anchor="middle" font-size="20" font-weight="800" fill="#fff">最好打</text><text x="150" y="290" text-anchor="middle" font-size="15" font-weight="700" fill="#6E8794">外面是壞球，不用打</text><path d="M110 306h80l-10 10-30 10-30-10z" fill="#1B3240"/></svg></div>`;
    }
    if (g.k === 'lean') { // 球的高低跟身體前趴
      // 側面看：腳踝→膝→髖→肩→手，低球時屁股往後、上半身往前
      const man = (x, k, h, sh, by, lab) => { const a = [0, 250], hd = [sh[0] + (sh[0] - h[0]) * .42, sh[1] + (sh[1] - h[1]) * .42]; const L = q => q.map(v => v.join(' ')).join('L'); return `<g transform="translate(${x} 0)"><path d="M${L([[20, 252], a, k, h])}" class="s"/><path d="M${L([h, sh])}" class="s o"/><path d="M${L([sh, [sh[0] + 34, sh[1] + 34]])}" class="s" style="stroke-width:9"/><circle cx="${hd[0]}" cy="${hd[1]}" r="16" fill="#1B3240"/><circle cx="98" cy="${by}" r="10" fill="#fff" stroke="#C0392B" stroke-width="3"/><text x="30" y="287" text-anchor="middle" font-size="17" font-weight="800" fill="#15242E">${lab}</text></g>`; };
      return `<div class="lg lz"><svg viewBox="0 0 330 300" role="img" aria-label="低球趴得多，高球趴得少"><style>.s{fill:none;stroke:#1B3240;stroke-width:13;stroke-linecap:round;stroke-linejoin:round}.o{stroke:#FE7F2D;stroke-width:17}</style><path d="M10 260H320" stroke="#D5DAE0" stroke-width="3"/>${man(45, [12, 208], [-6, 166], [8, 100], 118, '高球')}${man(205, [20, 212], [-22, 180], [24, 130], 205, '低球')}</svg></div>`;
    }
    return '';
  }

  /* ---------- 播放器 ---------- */
  let P = null; // 同時只會有一個
  function stopAll() { if (P) { P.dead = true; cancelAnimationFrame(P.raf); clearTimeout(P.tm); hush(); if (P.vd) { try { P.vd.pause(); P.vd.removeAttribute('src'); P.vd.load(); } catch (e) { /* 已經關掉 */ } } P = null; } }
  function hush() { try { speechSynthesis.cancel(); } catch (e) { /* 沒有語音 */ } if (P && P.au) { P.au.pause(); P.au = null; } }
  function voice() { try { const v = speechSynthesis.getVoices().filter(x => /zh[-_]TW/i.test(x.lang)); return v.find(x => /mei.?jia|美佳|Google|HsiaoChen|曉臻/i.test(x.name)) || v[0] || null; } catch (e) { return null; } }
  const spoken = t => t.replace(/髖/g, '寬').replace(/[「」]/g, '');
  const wait = t => Math.max(4200, t.replace(/[，。；？]/g, '').length * 235 + 1200);
  function ready(cb, n) { if (window.GHMove) return cb(); if ((n || 0) > 100) return cb(new Error('動畫載入失敗')); setTimeout(() => ready(cb, (n || 0) + 1), 100); }

  function mount(box, ep, o) {
    stopAll();
    const p = P = { ep, i: 0, play: true, snd: localStorage.getItem('ghep_snd') !== '0', t: 0, el: 0, last: 0, raf: 0 };
    box.innerHTML = `<div class="lp"><div class="lst"><video playsinline webkit-playsinline muted preload="auto" aria-label="動作示範影片"></video><div class="lgw" hidden></div><div class="lseg">${ep.sc.map(() => '<i><u></u></i>').join('')}</div><div class="lld">影片載入中</div></div>
      <p class="lcp" aria-live="polite"></p>
      <div class="lct"><button data-a="prev" aria-label="上一段">${svg(I.prev)}</button><button data-a="play" class="m" aria-label="暫停或播放"></button><button data-a="next" aria-label="下一段">${svg(I.next)}</button><button data-a="snd" class="sn"></button></div></div>`;
    const vd = p.vd = $('video', box), gw = $('.lgw', box), cp = $('.lcp', box), ld = $('.lld', box), segs = [...box.querySelectorAll('.lseg u')];
    vd.muted = true; vd.addEventListener('loadeddata', () => { ld.hidden = true; }); vd.addEventListener('error', () => { if (!p.dead && vd.getAttribute('src')) { ld.hidden = false; ld.textContent = '影片載入失敗，請確認網路後重新整理'; } });
    const ui = () => { const b = $('[data-a=play]', box), s = $('[data-a=snd]', box); b.innerHTML = svg(p.play ? I.pause : I.play, 26); s.innerHTML = svg(p.snd ? I.on : I.off, 20) + (p.snd ? '有聲音' : '沒聲音'); };
    const seek = t => { p.want = t; try { vd.currentTime = t; } catch (e) { /* 還沒載好，載好再跳 */ } };
    vd.addEventListener('loadedmetadata', () => { if (p.want != null) { try { vd.currentTime = p.want; } catch (e) { /* 不能跳就從頭 */ } } });
    // 每一段只播這個動作的其中一小段（a 到 b），用慢速重複播；a 等於 b 的時候停在那一格
    const load = s => {
      const c = GHMove.clips[s.m]; if (!c) return;
      p.mir = o.side(s.m) === 'L'; p.clip = c; vd.classList.toggle('flip', p.mir);
      const S = c.steps; p.a = 0; p.b = c.dur; p.rest = .7; if (s.seg) { p.a = s.seg[0] ? S[s.seg[0] - 0].t - .25 : 0; p.b = s.seg[1] >= S.length - 1 ? c.dur : S[s.seg[1]].t + .15; p.a = Math.max(0, Math.min(p.a, p.b - .5)); } if (s.at != null) { p.a = p.b = S[s.at].t; }
      const u = GHMove.src(s.m); if (p.src !== u) { p.src = u; ld.hidden = false; ld.textContent = '影片載入中'; vd.src = u; }
      p.hold = 0; vd.playbackRate = s.sp || .6; seek(p.a); if (p.play && p.b > p.a) vd.play().catch(() => { /* 等使用者按播放 */ }); else vd.pause();
    };
    const speak = s => {
      hush(); p.done = !p.snd; if (!p.snd) return;
      if (REC.includes(ep.no)) { const a = p.au = new Audio(`audio/ep${ep.no}/${p.i + 1}.m4a`); a.onended = () => { p.done = true; }; a.onerror = () => { p.done = true; }; a.play().catch(() => { p.done = true; }); return; }
      const v = voice(); if (!('speechSynthesis' in window) || !v) { p.done = true; return; }
      const u = new SpeechSynthesisUtterance(spoken(s.t)); u.lang = 'zh-TW'; u.voice = v; u.rate = .95; const n = p.i; const end = () => { if (P === p && p.i === n) p.done = true; }; u.onend = end; u.onerror = end; p.ut = u; speechSynthesis.speak(u);
    };
    const show = i => {
      p.i = i; p.el = 0; const s = ep.sc[i]; cp.textContent = s.t; cp.classList.remove('in'); void cp.offsetWidth; cp.classList.add('in'); segs.forEach((u, k) => { u.style.width = k < i ? '100%' : '0%'; });
      p.len = wait(s.t); if (s.g) { gw.innerHTML = card(s.g); gw.hidden = false; ld.hidden = true; vd.pause(); } else { gw.hidden = true; gw.innerHTML = ''; load(s); } if (p.play) speak(s); ui();
    };
    const end = () => { stopAll(); mark(o.uid, ep.no); o.onEnd(); };
    const step = d => { const n = p.i + d; if (n < 0) return show(0); if (n >= ep.sc.length) return end(); show(n); };
    const loop = n => {
      if (p.dead) return; if (!vd.isConnected) return stopAll(); p.raf = requestAnimationFrame(loop); const dt = Math.min((n - p.last) / 1000, .1); p.last = n; const s = ep.sc[p.i];
      if (p.play) { p.el += dt * 1000; const r = Math.min(1, p.el / p.len); segs[p.i].style.width = (p.done ? r : Math.min(r, .97)) * 100 + '%'; if ((p.el >= p.len && p.done) || p.el > p.len * 2.2) return step(1); }
      if (s.g || !p.clip || !(p.b > p.a)) return;
      // 播到這一段的結尾就停 0.7 秒，再從這一段的開頭重播
      if (p.hold) { if (p.play && n - p.hold > p.rest * 1000) { p.hold = 0; seek(p.a); vd.play().catch(() => { /* 等使用者按播放 */ }); } }
      else if (vd.currentTime >= p.b - .01 || vd.ended) { vd.pause(); p.hold = n; }
      else if (p.play && vd.paused && vd.readyState >= 2) vd.play().catch(() => { /* 等使用者按播放 */ });
    };
    p.pause = v => { p.play = !v; if (v) { hush(); vd.pause(); } else { p.last = performance.now(); speak(ep.sc[p.i]); } ui(); };
    box.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { const a = b.dataset.a; if (a === 'prev') step(-1); if (a === 'next') step(1); if (a === 'play') p.pause(p.play); if (a === 'snd') { p.snd = !p.snd; localStorage.setItem('ghep_snd', p.snd ? '1' : '0'); if (p.snd && p.play) speak(ep.sc[p.i]); else { hush(); p.done = true; } ui(); } });
    vd.onclick = () => p.pause(p.play); ui();
    ready(err => {
      if (err || p.dead) { ld.textContent = '影片載入失敗，請重新整理'; return; }
      p.last = performance.now(); show(0); p.raf = requestAnimationFrame(loop);
    });
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && P && P.play && P.pause) P.pause(true); });

  /* ---------- 畫面 ---------- */
  function render(el, o) {
    stopAll();
    const G = window.GH, pr = prog(o.uid), can = n => o.open || n <= FREE, side = id => { const m = G.MOVES[id]; return m ? G.sideOf(m, o.hand) : 'R'; };
    const ep = EPS.find(e => e.no === o.no);
    if (!ep || !can(ep.no)) {
      o.onNo(null); const n = EPS.filter(e => pr[e.no]).length;
      el.innerHTML = `<h1>小教室</h1><p class="sub">打擊動畫課，一集不到 2 分鐘，跟孩子一起看</p>
        <div class="pbar" style="margin-bottom:6px"><i style="width:${n / EPS.length * 100}%"></i></div><p class="small muted" style="margin:0 0 14px">看完 ${n} 集，共 ${EPS.length} 集</p>
        ${EPS.map(e => `<button class="card epn" data-ep="${e.no}"><img alt="" loading="lazy" src="${G.poster(e.cover)}"${can(e.no) ? '' : ' style="filter:grayscale(1);opacity:.55"'}><span><small>第 ${e.no} 集${can(e.no) ? '' : '，開通後可以看'}</small><b>${esc(e.title)}</b><em>${esc(e.lead)}</em></span>${pr[e.no] ? `<span class="epok">${svg(I.ok, 18)}</span>` : can(e.no) ? svg(I.next, 18) : svg(I.lock, 18)}</button>`).join('')}
        ${o.open ? '' : '<button class="btn" id="ljoin">跟教練報名</button>'}`;
      el.querySelectorAll('[data-ep]').forEach(b => b.onclick = () => { const k = +b.dataset.ep; if (!can(k)) { G.toast('報名開通以後就可以看'); return; } try { speechSynthesis.getVoices(); } catch (e) { /* 沒有語音 */ } o.onNo(k); render(el, Object.assign({}, o, { no: k })); scrollTo(0, 0); });
      if ($('#ljoin', el)) $('#ljoin', el).onclick = o.join; return;
    }
    const nx = EPS.find(e => e.no === ep.no + 1);
    el.innerHTML = `<button class="lback">${svg(I.back, 18)}全部集數</button><h1>${esc(ep.title)}</h1><p class="sub">第 ${ep.no} 集，${esc(ep.lead)}</p><div id="lbox"></div><div id="laf"></div>`;
    $('.lback', el).onclick = () => { o.onNo(null); render(el, Object.assign({}, o, { no: null })); };
    const box = $('#lbox', el), af = $('#laf', el);
    const after = () => {
      af.innerHTML = `<div class="sec">考考你</div><div class="card lq"><b>${esc(ep.quiz.q)}</b>${ep.quiz.a.map((a, i) => `<button data-q="${i}">${esc(a)}</button>`).join('')}<p hidden></p></div>
        <div class="sec">可以這樣跟孩子說</div><div class="card lsay">${ep.say.map(s => `<p>「${esc(s)}」</p>`).join('')}</div>
        <div class="sec">一起做做看</div>${G.strip(ep.mv)}
        <p class="small muted" style="margin:4px 2px 14px">會痛就停。揮棒的時候，旁邊兩支球棒的距離內不要站人。</p>
        ${nx ? (can(nx.no) ? `<button class="btn" id="lnx">看第 ${nx.no} 集：${esc(nx.title)}</button>` : '<button class="btn" id="ljoin">報名開通，繼續看後面 6 集</button>') : ''}
        <details class="lref"><summary>這一集參考的研究</summary><ul>${ep.ref.map(r => `<li>${esc(r)}</li>`).join('')}</ul></details>`;
      af.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { const i = +b.dataset.q, ok = i === ep.quiz.ok; af.querySelectorAll('[data-q]').forEach(x => { x.className = +x.dataset.q === ep.quiz.ok && ok ? 'ok' : x === b ? 'no' : ''; }); const t = $('.lq p', af); t.hidden = false; t.textContent = ok ? '答對了。' + ep.quiz.why : '再想一下，看看別的答案。'; });
      af.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { if (P && P.pause && P.play) P.pause(true); o.sheetMove(b.dataset.v); });
      if ($('#lnx', af)) $('#lnx', af).onclick = () => { o.onNo(nx.no); render(el, Object.assign({}, o, { no: nx.no })); scrollTo(0, 0); }; if ($('#ljoin', af)) $('#ljoin', af).onclick = o.join;
    };
    const go = () => mount(box, ep, { uid: o.uid, side, onEnd: () => { box.innerHTML = `<button class="lre"><img alt="" src="${G.poster(ep.cover)}"><span>${svg(I.play, 22)}再看一次</span></button>`; $('.lre', box).onclick = go; after(); $('#laf .sec', el).scrollIntoView({ behavior: 'smooth', block: 'center' }); } });
    if (pr[ep.no]) after(); go();
  }
  window.GHLessons = { render, stop: stopAll, EPS, next: uid => { const p = prog(uid); const e = EPS.find(x => !p[x.no]); return e ? { no: e.no, title: e.title, cover: e.cover } : null; } };
})();
