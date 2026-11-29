/* 港湖動作分析：影片逐幀共用工具（pose.html、tools/mocap.html 都用）
   mp4Info       讀 MP4／MOV 的表：每一幀的時間、是不是慢動作、編碼、直拍方向、每一幀在檔案裡的位置
   wcSupport     這個瀏覽器能不能用 WebCodecs 解這支影片
   decodeFrames  WebCodecs 從檔案依序解碼（比一幀一幀跳轉快很多）
   drawRotated   解出來的一幀照影片顯示方向畫到畫布
   pickEncoder／mp4Encoder  一幀一幀編成 MP4（匯出骨架影片不必即時播放錄影）
   saveBlob      iPhone 用分享選單（可以存到相簿），其他裝置下載 */
/* 直接讀影片檔（MP4／MOV）裡的表：
   每一幀的時間（iPhone 慢動作匯出的影片，正常速度和慢放的段落幀距不一樣，照表才跳得準）、
   拍攝時每秒幾幀（Android 慢動作寫在 com.android.capture.fps）、編碼、直拍的旋轉方向、
   每一幀在檔案裡的位置（給 WebCodecs 逐幀解碼）。讀不懂就回傳 null，改用舊方法 */
export async function mp4Info(file) {
  const rd = async (o, n) => new DataView(await file.slice(o, o + n).arrayBuffer());
  const s4 = (dv, o) => String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
  let off = 0, M = null, moovEnd = 0;
  for (let guard = 0; off + 8 <= file.size && guard < 500; guard++) {
    const h = await rd(off, 16); if (h.byteLength < 8) break;
    let size = h.getUint32(0); const type = s4(h, 4);
    if (size === 1) size = Number(h.getBigUint64(8)); else if (size === 0) size = file.size - off;
    if (size < 8) break;
    if (type === 'moov') { M = await rd(off, Math.min(size, 64e6)); moovEnd = off + size; break; }
    off += size;
  }
  if (!M || M.byteLength < 16) return null;
  const L = M.byteLength, u8 = o => M.getUint8(o), u16 = o => M.getUint16(o), u32 = o => M.getUint32(o), i32 = o => M.getInt32(o);
  const u64 = o => Number(M.getBigUint64(o)), i64 = o => Number(M.getBigInt64(o));
  const kidsOf = (dv, s, e) => {
    const out = []; let o = s; e = Math.min(e, dv.byteLength);
    while (o + 8 <= e) {
      let size = dv.getUint32(o), hd = 8; const t = s4(dv, o + 4);
      if (size === 1) { if (o + 16 > e) break; size = Number(dv.getBigUint64(o + 8)); hd = 16; } else if (size === 0) size = e - o;
      if (size < hd || o + size > e) break;
      out.push({t, s: o + hd, e: o + size}); o += size;
    }
    return out;
  };
  const kids = (s, e) => kidsOf(M, s, e);
  /* 分段式 MP4（手機、電腦瀏覽器錄影存出來的）：moov 裡沒有表，每一段 moof 裡各記一小段 */
  const fragSamples = async (tid, trex) => {
    const dts = [], cto = [], size = [], offs = [], sync = []; let o = moovEnd, t = 0, lastD = 0;
    for (let guard = 0; o + 8 <= file.size && guard < 200000; guard++) {
      const h = await rd(o, 16); if (h.byteLength < 8) break;
      let sz = h.getUint32(0); const type = s4(h, 4);
      if (sz === 1) sz = Number(h.getBigUint64(8)); else if (sz === 0) sz = file.size - o;
      if (sz < 8) break;
      if (type === 'moof' && sz < 8e6) {
        const F = await rd(o, sz);
        for (const traf of kidsOf(F, 8, sz).filter(b => b.t === 'traf')) {
          const tk = kidsOf(F, traf.s, traf.e), tfhd = tk.find(b => b.t === 'tfhd');
          if (!tfhd || F.getUint32(tfhd.s + 4) !== tid) continue;
          const fl = F.getUint32(tfhd.s) & 0xffffff; let p = tfhd.s + 8, base = o;
          if (fl & 1) { base = Number(F.getBigUint64(p)); p += 8; }
          if (fl & 2) p += 4;
          let dD = trex.dur, dS = trex.size, dF = trex.flags;
          if (fl & 8) { dD = F.getUint32(p); p += 4; } if (fl & 0x10) { dS = F.getUint32(p); p += 4; } if (fl & 0x20) { dF = F.getUint32(p); p += 4; }
          const tfdt = tk.find(b => b.t === 'tfdt'); if (tfdt) t = F.getUint8(tfdt.s) === 1 ? Number(F.getBigUint64(tfdt.s + 4)) : F.getUint32(tfdt.s + 4);
          let cur = base;
          for (const tr of tk.filter(b => b.t === 'trun')) {
            const tf = F.getUint32(tr.s) & 0xffffff, cnt = F.getUint32(tr.s + 4); let q = tr.s + 8;
            if (tf & 1) { cur = base + F.getInt32(q); q += 4; }
            let first = null; if (tf & 4) { first = F.getUint32(q); q += 4; }
            for (let k = 0; k < cnt; k++) {
              const need = ((tf >> 8) & 1) + ((tf >> 9) & 1) + ((tf >> 10) & 1) + ((tf >> 11) & 1); if (q + need * 4 > tr.e) break;
              const d = tf & 0x100 ? F.getUint32(q) : dD; if (tf & 0x100) q += 4;
              const s = tf & 0x200 ? F.getUint32(q) : dS; if (tf & 0x200) q += 4;
              let f = dF; if (tf & 0x400) { f = F.getUint32(q); q += 4; } if (k === 0 && first != null) f = first;
              const c = tf & 0x800 ? F.getInt32(q) : 0; if (tf & 0x800) q += 4;
              dts.push(t); cto.push(c); size.push(s); offs.push(cur); sync.push((f >> 16) & 1 ? 0 : 1);
              t += d; cur += s; lastD = d;
            }
          }
        }
      }
      o += sz;
    }
    return {dts, cto, size: Uint32Array.from(size), offs: Float64Array.from(offs), sync: Uint8Array.from(sync), lastD};
  };
  const get = (list, t) => list.find(b => b.t === t) || null;
  const path = (b, ...ts) => { for (const t of ts) { if (!b) return null; b = get(kids(b.s, b.e), t); } return b; };
  const root = {s: u32(0) === 1 ? 16 : 8, e: L}, top = kids(root.s, root.e);
  const mvhd = get(top, 'mvhd'), mvts = mvhd ? (u8(mvhd.s) === 1 ? u32(mvhd.s + 20) : u32(mvhd.s + 12)) : 0;

  // QuickTime／ISO 的 meta：keys 存名字，ilst 存值（Android 把拍攝幀數寫在這裡）
  const meta = {};
  const readMeta = mb => {
    if (!mb) return;
    let s = mb.s; if (s4(M, s + 4) !== 'hdlr' && s + 12 <= mb.e && s4(M, s + 8) === 'hdlr') s += 4;
    const ks = kids(s, mb.e), keys = get(ks, 'keys'), ilst = get(ks, 'ilst');
    if (!keys || !ilst) return;
    const names = []; let o = keys.s + 8;
    for (let k = 0, c = u32(keys.s + 4); k < c && o + 8 <= keys.e; k++) { const z = u32(o); if (z < 8 || o + z > keys.e) break; let nm = ''; for (let j = o + 8; j < o + z; j++) nm += String.fromCharCode(u8(j)); names.push(nm); o += z; }
    for (const it of kids(ilst.s, ilst.e)) {
      const nm = names[u32(it.s - 4) - 1], d = get(kids(it.s, it.e), 'data'); if (!nm || !d || d.e - d.s < 8) continue;
      const ty = u32(d.s) & 0xffffff, vo = d.s + 8, vl = d.e - vo;
      let v = null;
      if (ty === 23 && vl === 4) v = M.getFloat32(vo); else if (ty === 24 && vl === 8) v = M.getFloat64(vo);
      else if ((ty === 21 || ty === 22) && vl === 4) v = ty === 21 ? i32(vo) : u32(vo);
      else if (ty === 1) { let s = ''; for (let j = vo; j < d.e; j++) s += String.fromCharCode(u8(j)); v = s; }
      if (v != null) meta[nm] = v;
    }
  };
  readMeta(get(top, 'meta')); { const ud = get(top, 'udta'); if (ud) readMeta(path(ud, 'meta')); }

  for (const tk of top.filter(b => b.t === 'trak')) {
    const hd = path(tk, 'mdia', 'hdlr'); if (!hd || s4(M, hd.s + 8) !== 'vide') continue;
    const md = path(tk, 'mdia', 'mdhd'), stbl = path(tk, 'mdia', 'minf', 'stbl'); if (!md || !stbl) continue;
    const ts = u8(md.s) === 1 ? u32(md.s + 20) : u32(md.s + 12); if (!ts) continue;
    const sk = kids(stbl.s, stbl.e), box = t => get(sk, t);
    const stts = box('stts'); if (!stts) continue;
    const ne = u32(stts.s + 4); if (stts.s + 8 + ne * 8 > stts.e) continue;
    let n = 0; for (let k = 0; k < ne; k++) n += u32(stts.s + 8 + k * 8);
    // 解碼時間 → 顯示時間（加 ctts）→ 影片時間軸（扣掉 edit list 的起點；沒有 edit list 時瀏覽器照檔案裡的時間）
    let pts, lastD = 0, frag = null;
    if (n === 0) {  // 分段式 MP4：去每一段 moof 裡讀
      const th0 = get(kids(tk.s, tk.e), 'tkhd'); if (!th0) continue;
      const tid = u32(th0.s + (u8(th0.s) === 1 ? 20 : 12));
      const tx = (path(get(top, 'mvex'), 'trex') && kids(get(top, 'mvex').s, get(top, 'mvex').e).filter(b => b.t === 'trex').find(b => u32(b.s + 4) === tid)) || null;
      frag = await fragSamples(tid, tx ? {dur: u32(tx.s + 12), size: u32(tx.s + 16), flags: u32(tx.s + 20)} : {dur: 0, size: 0, flags: 0});
      n = frag.dts.length; if (n < 2 || n > 500000) continue;
      pts = new Float64Array(n); for (let i = 0; i < n; i++) pts[i] = frag.dts[i] + frag.cto[i]; lastD = frag.lastD;
    } else {
      if (n < 2 || n > 500000) continue;
      pts = new Float64Array(n);
      { let t = 0, i = 0; for (let k = 0; k < ne; k++) { const c = u32(stts.s + 8 + k * 8), d = u32(stts.s + 12 + k * 8); for (let j = 0; j < c && i < n; j++) { pts[i++] = t; t += d; } if (c) lastD = d; } }
      const ct = box('ctts');
      if (ct) { const c = u32(ct.s + 4); if (ct.s + 8 + c * 8 <= ct.e) { let i = 0; for (let k = 0; k < c && i < n; k++) { const cnt = u32(ct.s + 8 + k * 8), o = i32(ct.s + 12 + k * 8); for (let j = 0; j < cnt && i < n; j++) pts[i++] += o; } } }
    }
    let mt = 0, delay = 0;
    const el = path(tk, 'edts', 'elst');
    if (el) { const v1 = u8(el.s) === 1, c = u32(el.s + 4), w = v1 ? 20 : 12;
      for (let k = 0; k < c && el.s + 8 + (k + 1) * w <= el.e; k++) { const o = el.s + 8 + k * w, sd = v1 ? u64(o) : u32(o), m = v1 ? i64(o + 8) : i32(o + 4);
        if (m < 0) { if (mvts) delay += sd / mvts; continue; }  // 開頭空白的一段
        mt = m; break; } }
    const pt = new Float64Array(n); for (let i = 0; i < n; i++) pt[i] = delay + (pts[i] - mt) / ts;
    // 照顯示時間排序；edit list 剪掉的開頭幀不算
    const ord = Array.from({length: n}, (_, i) => i).sort((a, b) => pt[a] - pt[b]);
    const half = lastD / ts / 2, vis = ord.filter(i => pt[i] > -half);
    const N = vis.length; if (N < 2) continue;
    const fts = new Float64Array(N + 1); for (let k = 0; k < N; k++) fts[k] = pt[vis[k]];
    fts[N] = fts[N - 1] + (lastD / ts || (fts[N - 1] - fts[0]) / (N - 1));
    // 幀距：主要的那一群算播放幀數；如果同時有「很短」和「很長」兩群（iPhone 慢動作匯出：正常段 1/240 秒、慢放段 1/30 秒），短的那群就是拍攝幀數
    const dd = new Float64Array(N); for (let k = 0; k < N; k++) dd[k] = fts[k + 1] - fts[k];
    const srt = Array.from(dd).filter(x => x > 0).sort((a, b) => a - b); if (srt.length < 2) continue;
    // 先抓中位數附近、再以那群的平均收緊一次（時間單位除不盡時幀距會 2、3、2、3 交錯，平均才準）
    const med = srt[srt.length >> 1], m0 = srt.filter(x => x > med / 1.7 && x < med * 1.7), a0 = m0.reduce((s, x) => s + x, 0) / m0.length;
    const main = srt.filter(x => x > a0 / 1.45 && x < a0 * 1.45);
    const fps = Math.round(main.length / main.reduce((s, x) => s + x, 0) * 100) / 100;
    let capFps = 0, capHow = '';
    const lo5 = srt[Math.floor(srt.length * 0.05)], hi95 = srt[Math.floor(srt.length * 0.95)];
    if (hi95 / lo5 > 3) {
      const g = Math.sqrt(lo5 * hi95), fast = srt.filter(x => x < g), slow = srt.filter(x => x >= g);
      const mf = fast.reduce((s, x) => s + x, 0) / (fast.length || 1), ms = slow.reduce((s, x) => s + x, 0) / (slow.length || 1);
      if (fast.length >= 8 && slow.length >= 8 && ms / mf > 3 && 1 / mf >= 90) { capFps = 1 / mf; capHow = 'vfr'; }
    }
    const mc = parseFloat(meta['com.android.capture.fps']);
    if (!capFps && mc > fps * 1.2 && mc <= 2000) { capFps = mc; capHow = 'meta'; }
    if (capFps) { const std = [60, 90, 100, 120, 180, 200, 240, 300, 360, 400, 480, 500, 720, 960, 1000].find(x => Math.abs(x - capFps) / x < 0.04); capFps = std || Math.round(capFps * 10) / 10; }
    // 直拍的影片：檔案裡是橫的，靠 tkhd 的矩陣轉回來
    const th = get(kids(tk.s, tk.e), 'tkhd'); let rot = 0;
    if (th) { const mo = th.s + 4 + (u8(th.s) === 1 ? 32 : 20) + 16; if (mo + 20 <= th.e) rot = ((Math.round(Math.atan2(i32(mo + 4), i32(mo)) / (Math.PI / 2)) * 90) % 360 + 360) % 360; }
    const info = {N, ft: fts, fps, capFps, capHow, rot, type: '', codec: '', desc: null, cw: 0, ch: 0, wc: null};
    // 編碼設定（avcC／hvcC）
    const sd = box('stsd');
    if (sd && u32(sd.s + 4) >= 1) {
      const es = sd.s + 8, esz = u32(es); info.type = s4(M, es + 4); info.cw = u16(es + 32); info.ch = u16(es + 34);
      const ty = info.type, hx = (v, w = 2) => v.toString(16).toUpperCase().padStart(w, '0');
      for (const b of kids(es + 86, Math.min(sd.e, es + esz))) {
        const c = new Uint8Array(M.buffer, M.byteOffset + b.s, b.e - b.s).slice();
        if (b.t === 'avcC' && c.length > 6 && /^avc[13]$/.test(ty)) { info.desc = c; info.codec = `${ty}.${hx(c[1])}${hx(c[2])}${hx(c[3])}`; }
        if (b.t === 'hvcC' && c.length > 22) {
          let fl = (c[2] << 24 | c[3] << 16 | c[4] << 8 | c[5]) >>> 0, rv = 0;
          for (let k = 0; k < 32; k++) { rv = ((rv << 1) | (fl & 1)) >>> 0; fl >>>= 1; }
          const cons = Array.from(c.slice(6, 12)); while (cons.length && !cons[cons.length - 1]) cons.pop();
          info.desc = c; info.codec = `${/^(hev1|dvhe)$/.test(ty) ? 'hev1' : 'hvc1'}.${['', 'A', 'B', 'C'][c[1] >> 6]}${c[1] & 31}.${rv.toString(16).toUpperCase()}.${c[1] & 32 ? 'H' : 'L'}${c[12]}${cons.map(x => '.' + hx(x, 1)).join('')}`;
        }
      }
    }
    // 每一幀在檔案裡的位置（stsz、stsc、stco／co64、stss）
    try {
      if (!info.codec) throw 0;
      let size, offs, sync;
      if (frag) {
        ({size, offs, sync} = frag);
        if (offs[n - 1] + size[n - 1] > file.size) throw 0;
        if (!sync[0]) sync[0] = 1;
      } else {
      const sz = box('stsz'), sc = box('stsc'), co = box('stco') || box('co64'), ss = box('stss');
      if (!sz || !sc || !co) throw 0;
      const fixed = u32(sz.s + 4); if (u32(sz.s + 8) < n || (!fixed && sz.s + 12 + n * 4 > sz.e)) throw 0;
      size = new Uint32Array(n); for (let i = 0; i < n; i++) size[i] = fixed || u32(sz.s + 12 + i * 4);
      const c64 = co.t === 'co64', nc = u32(co.s + 4); if (co.s + 8 + nc * (c64 ? 8 : 4) > co.e) throw 0;
      const nsc = u32(sc.s + 4); if (!nsc || sc.s + 8 + nsc * 12 > sc.e) throw 0;
      offs = new Float64Array(n); let si = 0;
      for (let e = 0; e < nsc && si < n; e++) {
        const fc = u32(sc.s + 8 + e * 12), spc = u32(sc.s + 12 + e * 12), last = e + 1 < nsc ? u32(sc.s + 8 + (e + 1) * 12) - 1 : nc;
        for (let ch = fc; ch <= last && si < n; ch++) { if (ch < 1 || ch > nc) throw 0; let o = c64 ? u64(co.s + 8 + (ch - 1) * 8) : u32(co.s + 8 + (ch - 1) * 4); for (let k = 0; k < spc && si < n; k++) { offs[si] = o; o += size[si]; si++; } }
      }
      if (si < n || offs[n - 1] + size[n - 1] > file.size) throw 0;
      sync = new Uint8Array(n);
      if (ss) { const c = u32(ss.s + 4); if (ss.s + 8 + c * 4 > ss.e) throw 0; for (let k = 0; k < c; k++) { const x = u32(ss.s + 8 + k * 4) - 1; if (x >= 0 && x < n) sync[x] = 1; } } else sync.fill(1);
      if (!sync[0]) sync[0] = 1;
      }
      // 每一幀給解碼器一個獨一無二的時間戳（微秒），解出來就知道是第幾幀；時間單位除不盡造成同一個時間的幀往後挪 1 微秒
      const us = new Float64Array(n), dec = new Int32Array(N), tsIdx = new Map();
      let prev = -Infinity; for (const i of ord) { us[i] = Math.max(Math.round(pt[i] * 1e6), prev + 1); prev = us[i]; }
      for (let k = 0; k < N; k++) { dec[k] = vis[k]; tsIdx.set(us[vis[k]], k); }
      if (tsIdx.size === N) info.wc = {off: offs, size, sync, us, dec, tsIdx};
    } catch (e) {}
    return info;
  }
  return null;
}
/* 瀏覽器能不能用 WebCodecs 解這支影片（Chrome、Edge、Safari 16.4 以上大多可以） */
export async function wcSupport(v) {
  if (!v || !v.wc || !v.codec || typeof VideoDecoder !== 'function' || typeof EncodedVideoChunk !== 'function') return null;
  const cfg = {codec: v.codec, codedWidth: v.cw, codedHeight: v.ch, description: v.desc};
  try { const s = await VideoDecoder.isConfigSupported(cfg); return s && s.supported ? cfg : null; } catch (e) { return null; }
}

/* 把解碼出來的一幀畫到畫布，轉成影片顯示的方向（直拍的影片檔案裡是橫的，要轉 90°） */
export function drawRotated(ctx, f, W, H, rot) {
  const sw = rot % 180 ? H : W, sh = rot % 180 ? W : H;
  ctx.save(); ctx.translate(W / 2, H / 2); if (rot) ctx.rotate(rot * Math.PI / 180);
  ctx.drawImage(f, -sw / 2, -sh / 2, sw, sh); ctx.restore();
}

/* 用 WebCodecs 從檔案依序解碼第 from～to 幀，每 step 幀呼叫一次：
   draw(frame, i) 要當下把畫面畫走（畫完這一幀就還給解碼器），use(i) 再慢慢算。
   不用一幀一幀跳轉影片：快很多（慢動作幀數多，差最多），而且拿到的一定是那一幀。
   回傳交出去幾幀；解到一半壞掉、卡住就丟錯，由呼叫的地方改回跳轉。alive() 回傳 false 就停 */
export async function decodeFrames({file, info, cfg, from, to, step = 1, alive = () => true, draw, use}) {
  const w = info.wc;
  let ds = Infinity, de = -1;
  for (let i = from; i <= Math.min(to, from + 40); i++) ds = Math.min(ds, w.dec[i]);
  for (let i = Math.max(from, to - 40); i <= to; i++) de = Math.max(de, w.dec[i]);
  while (ds > 0 && !w.sync[ds]) ds--;
  const q = []; let err = null, wake = null, got = 0, lastOut = performance.now();
  const ping = () => { if (wake) { const f = wake; wake = null; f(); } };
  const nap = () => new Promise(r => { wake = r; setTimeout(r, 40); });
  const dec = new VideoDecoder({output: f => { q.push(f); lastOut = performance.now(); ping(); }, error: e => { err = e || new Error('decode error'); ping(); }});
  dec.configure(cfg);
  let buf = null, bo = 0;
  const data = async d => {
    const o = w.off[d], n = w.size[d];
    if (!buf || o < bo || o + n > bo + buf.length) { bo = o; buf = new Uint8Array(await file.slice(o, Math.min(file.size, Math.max(o + n, o + 8e6))).arrayBuffer()); }
    return buf.subarray(o - bo, o - bo + n);
  };
  const drain = async () => {
    while (q.length) {
      const f = q.shift(), i = w.tsIdx.get(f.timestamp), want = i != null && i >= from && i <= to && (i - from) % step === 0 && alive();
      if (want) { try { draw(f, i); } finally { f.close(); } got++; await use(i); } else f.close();
    }
  };
  const stalled = () => { if (performance.now() - lastOut > 15000) throw new Error('解碼卡住'); };
  try {
    for (let d = ds; d <= de && alive(); d++) {
      await drain();
      while (dec.decodeQueueSize > 3 && !err && alive()) { await nap(); await drain(); stalled(); }
      if (err) throw err;
      dec.decode(new EncodedVideoChunk({type: w.sync[d] ? 'key' : 'delta', timestamp: w.us[d], data: await data(d)}));
    }
    if (alive() && !err) {
      let flushing = true; const fl = dec.flush().finally(() => { flushing = false; ping(); });
      fl.catch(() => {});
      while (flushing && !err && alive()) { await nap(); await drain(); stalled(); }
      if (alive() && !err) { await fl; await drain(); }
    }
    if (err) throw err;
  } finally {
    while (q.length) try { q.shift().close(); } catch (e) {}
    try { dec.close(); } catch (e) {}
  }
  return got;
}

// ================= 匯出影片：WebCodecs 編碼＋自己組 MP4 =================
/* 不必把影片即時播一遍、邊播邊錄：一幀一幀畫好直接編碼，不會掉幀，也比較快。
   瀏覽器不支援（沒有 VideoEncoder）就回傳 null，由呼叫的地方改用舊方法 */
export async function pickEncoder(width, height, fps) {
  if (typeof VideoEncoder !== 'function' || typeof VideoFrame !== 'function') return null;
  const bitrate = Math.round(Math.min(12e6, Math.max(2e6, width * height * Math.min(fps, 60) * 0.12)));
  for (const codec of ['avc1.640034', 'avc1.4D0034', 'avc1.42E034', 'avc1.640028', 'avc1.42E01F']) {
    const c = {codec, width, height, bitrate, framerate: Math.max(1, Math.min(240, fps)), avc: {format: 'avc'}};
    try { const s = await VideoEncoder.isConfigSupported(c); if (s && s.supported) return c; } catch (e) {}
  }
  return null;
}
/* 一幀一幀餵進去：add(畫布, 這一幀在新影片的時間（微秒，要遞增）, 這一幀多長)，最後 finish() 拿到 MP4 的 Blob */
export function mp4Encoder(cfg) {
  const samples = []; let err = null, desc = null, k = 0, lastD = 0;
  const enc = new VideoEncoder({
    output: (chunk, meta) => {
      const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); samples.push({d, t: chunk.timestamp, key: chunk.type === 'key'});
      const dd = meta && meta.decoderConfig && meta.decoderConfig.description;
      if (dd && !desc) desc = dd instanceof ArrayBuffer ? new Uint8Array(dd.slice(0)) : new Uint8Array(dd.buffer.slice(dd.byteOffset, dd.byteOffset + dd.byteLength));
    },
    error: e => { err = e || new Error('encode error'); }
  });
  enc.configure(cfg);
  const kfi = Math.max(1, Math.round(Math.min(60, cfg.framerate || 30)));
  return {
    async add(src, t, dur) {
      if (err) throw err;
      lastD = Math.max(1, Math.round(dur));
      const vf = new VideoFrame(src, {timestamp: Math.round(t), duration: lastD});
      try { enc.encode(vf, {keyFrame: k++ % kfi === 0}); } finally { vf.close(); }
      while (enc.encodeQueueSize > 3 && !err) await new Promise(r => setTimeout(r, 2));
      if (err) throw err;
    },
    async finish() {
      await enc.flush(); if (err) throw err;
      try { enc.close(); } catch (e) {}
      if (!samples.length || !desc) throw new Error('編碼器沒有輸出');
      return muxMp4(samples, cfg.width, cfg.height, desc, lastD);
    },
    close() { try { enc.close(); } catch (e) {} }
  };
}
/* 一條 H.264 影像軌的 MP4：ftyp + mdat + moov（全部放在一個 chunk） */
function muxMp4(samples, width, height, avcC, lastDurUs) {
  const TS = 90000, tt = us => Math.round(us * TS / 1e6), n = samples.length;
  const p0 = samples.map(s => tt(s.t)), b0 = Math.min(...p0), p = p0.map(x => x - b0), srt = p.slice().sort((a, b) => a - b);
  let D = 0; for (let k = 0; k < n; k++) D = Math.max(D, srt[k] - p[k]);       // 有 B 幀時，解碼時間要往前挪
  const dts = srt, dur = new Array(n);
  for (let k = 0; k < n - 1; k++) dur[k] = Math.max(1, dts[k + 1] - dts[k]);
  dur[n - 1] = Math.max(1, tt(lastDurUs));
  const mediaDur = dts[n - 1] - dts[0] + dur[n - 1], movDur = Math.round(mediaDur * 1000 / TS);
  const cto = p.map((x, k) => x + D - dts[k]), needCtts = cto.some(x => x !== 0);
  // 小工具
  const u8 = v => [v & 255], u16 = v => [(v >> 8) & 255, v & 255], u32 = v => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
  const s4 = s => [...s].map(c => c.charCodeAt(0));
  const U32 = arr => { const o = new Uint8Array(arr.length * 4), dv = new DataView(o.buffer); arr.forEach((v, i) => dv.setUint32(i * 4, v >>> 0)); return o; };
  const cat = parts => { let L = 0; for (const x of parts) L += x.length; const o = new Uint8Array(L); let i = 0; for (const x of parts) { o.set(x, i); i += x.length; } return o; };
  const box = (type, ...parts) => { const body = cat(parts.map(x => x instanceof Uint8Array ? x : Uint8Array.from(x))); return cat([Uint8Array.from([...u32(body.length + 8), ...s4(type)]), body]); };
  const full = (type, v, fl, ...parts) => box(type, [v, (fl >> 16) & 255, (fl >> 8) & 255, fl & 255], ...parts);
  const runs = arr => { const r = []; for (const x of arr) { if (r.length && r[r.length - 1][1] === x) r[r.length - 1][0]++; else r.push([1, x]); } return r; };
  const matrix = [...u32(0x10000), ...u32(0), ...u32(0), ...u32(0), ...u32(0x10000), ...u32(0), ...u32(0), ...u32(0), ...u32(0x40000000)];
  const ftyp = box('ftyp', s4('isom'), u32(512), s4('isom'), s4('iso2'), s4('avc1'), s4('mp41'));
  let dataLen = 0; for (const s of samples) dataLen += s.d.length;
  const mdatHead = Uint8Array.from([...u32(dataLen + 8), ...s4('mdat')]);
  const first = ftyp.length + mdatHead.length;
  const sttsR = runs(dur), cttsR = runs(cto), keys = []; samples.forEach((s, k) => { if (s.key) keys.push(k + 1); });
  const avc1 = box('avc1', [0, 0, 0, 0, 0, 0], u16(1), u16(0), u16(0), u32(0), u32(0), u32(0), u16(width), u16(height), u32(0x480000), u32(0x480000), u32(0), u16(1), new Uint8Array(32), u16(0x18), u16(0xffff), box('avcC', avcC));
  const stbl = box('stbl',
    full('stsd', 0, 0, u32(1), avc1),
    full('stts', 0, 0, u32(sttsR.length), U32(sttsR.flat())),
    ...(needCtts ? [full('ctts', 0, 0, u32(cttsR.length), U32(cttsR.flat()))] : []),
    ...(keys.length < n ? [full('stss', 0, 0, u32(keys.length), U32(keys))] : []),
    full('stsz', 0, 0, u32(0), u32(n), U32(samples.map(s => s.d.length))),
    full('stsc', 0, 0, u32(1), u32(1), u32(n), u32(1)),
    full('stco', 0, 0, u32(1), u32(first)));
  const minf = box('minf', full('vmhd', 0, 1, u16(0), u16(0), u16(0), u16(0)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), stbl);
  const mdia = box('mdia', full('mdhd', 0, 0, u32(0), u32(0), u32(TS), u32(mediaDur), u16(0x55c4), u16(0)),
    full('hdlr', 0, 0, u32(0), s4('vide'), u32(0), u32(0), u32(0), s4('VideoHandler'), [0]), minf);
  const edts = box('edts', full('elst', 0, 0, u32(1), u32(movDur), u32(D), u16(1), u16(0)));
  const tkhd = full('tkhd', 0, 3, u32(0), u32(0), u32(1), u32(0), u32(movDur), u32(0), u32(0), u16(0), u16(0), u16(0), u16(0), matrix, u32(width * 65536), u32(height * 65536));
  const mvhd = full('mvhd', 0, 0, u32(0), u32(0), u32(1000), u32(movDur), u32(0x10000), u16(0x100), u16(0), u32(0), u32(0), matrix, new Uint8Array(24), u32(2));
  const moov = box('moov', mvhd, box('trak', tkhd, edts, mdia));
  return new Blob([ftyp, mdatHead, ...samples.map(s => s.d), moov], {type: 'video/mp4'});
}

// ================= 存檔：下載或分享 =================
export const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/* iPhone／iPad：跳出分享選單（可以「儲存影片」到相簿、存到檔案、傳 LINE）；其他裝置直接下載。
   要在按鈕的點擊裡直接呼叫（分享選單一定要使用者剛按過東西）。
   下載用的網址留 10 分鐘才收回：大檔案（一分鐘的影片）手機要複製比較久，太早收回會下載失敗 */
export async function saveBlob(blob, name, {share = IOS} = {}) {
  if (share && navigator.canShare) {
    const file = new File([blob], name, {type: blob.type || 'application/octet-stream'});
    if (navigator.canShare({files: [file]})) {
      try { await navigator.share({files: [file]}); return 'shared'; }
      catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
    }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 600000);
  return 'download';
}
