// 個股 K 線圖（Bow 12-17，第 E 項）：K 棒、均線（5/20/60）、布林通道、成交量；手機輕量 SVG，可左右滑看更早，
// 布林與成交量可開關；台股紅漲綠跌。標籤不重疊：價格刻度固定在右側、點選的那根 K 棒資料顯示在圖上方一列（不用浮動標籤）。
// 資料：GET /api/stocks/chart/N（N＝代號字元碼加總 % 32，和私人電腦 stocks/chart.py 一樣）→ {d:[日期], s:{代號:[[開,高,低,收,張]|null]}}，
// 這裡挑出那一檔（工作艙不解析，省 CPU）。舊日子沒有開高低就用收盤補（畫成一條橫線）。
// 詳細頁有 #sdChart 時呼叫 StocksChart.mount(slot, s)；拿掉這支檔案，詳細頁其他部分照常。
(function (root) {
  "use strict";
  var AX = 56;                    // 右邊價格刻度寬度（12px 字放得下 1,234.5）
  var NS = "http://www.w3.org/2000/svg";
  var UP = "#f87171", DOWN = "#4ade80", MA_C = { 5: "#fbbf24", 20: "#22d3ee", 60: "#c084fc" }, BOLL = "#64748b", KD_C = { k: "#f472b6", d: "#60a5fa" };
  var SHOW = 60;          // 預設一次看 60 根（約 3 個月）
  var MIN = 20, MAX = 120, LEVELS = [20, 60, 120];   // 放大縮小：按鈕跳 20/60/120 根，雙指可停在中間
  var PREF = root.StocksChartPrefKey || "stocks-chart-pref";   // 家人版用自己的 key 與預設天數（family-nav.js 設定）
  if (root.StocksChartDefaultShow >= MIN && root.StocksChartDefaultShow <= MAX) SHOW = root.StocksChartDefaultShow;

  // ---------- 純函式（test/stocks-chart.test.mjs）----------
  function ma(c, n) {
    var out = [], sum = 0;
    for (var i = 0; i < c.length; i++) {
      sum += c[i];
      if (i >= n) sum -= c[i - n];
      out.push(i >= n - 1 ? sum / n : null);
    }
    return out;
  }
  function boll(c, n, k) {
    var mid = ma(c, n), up = [], dn = [];
    for (var i = 0; i < c.length; i++) {
      if (mid[i] == null) { up.push(null); dn.push(null); continue; }
      var s = 0;
      for (var j = i - n + 1; j <= i; j++) s += (c[j] - mid[i]) * (c[j] - mid[i]);
      var sd = Math.sqrt(s / n);
      up.push(mid[i] + k * sd); dn.push(mid[i] - k * sd);
    }
    return { mid: mid, up: up, dn: dn };
  }
  /** KD（9 日 RSV，K、D 各 1/3 平滑，起始 50）。x：1＝K 往上穿過 D（黃金交叉）、-1＝往下穿過（死亡交叉）、0＝沒有 */
  function kd(h, l, c, n) {
    n = n || 9;
    var K = [], D = [], X = [], k = 50, d = 50;
    for (var i = 0; i < c.length; i++) {
      if (i < n - 1) { K.push(null); D.push(null); X.push(0); continue; }
      var hh = -Infinity, ll = Infinity;
      for (var j = i - n + 1; j <= i; j++) { hh = Math.max(hh, h[j]); ll = Math.min(ll, l[j]); }
      var rsv = hh > ll ? (c[i] - ll) / (hh - ll) * 100 : 50;
      k = k * 2 / 3 + rsv / 3; d = d * 2 / 3 + k / 3;
      var pk = K[i - 1], pd = D[i - 1];
      X.push(pk == null ? 0 : (pk <= pd && k > d) ? 1 : (pk >= pd && k < d) ? -1 : 0);
      K.push(k); D.push(d);
    }
    return { k: K, d: D, x: X };
  }
  /** 好讀的刻度：大約 count 個、間隔是 1/2/5×10^n */
  function ticks(lo, hi, count) {
    var span = hi - lo || Math.abs(hi) || 1, raw = span / (count || 4);
    var p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
    var step = (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p, out = [];
    for (var v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v * 1e6) / 1e6);
    return out;
  }
  function fmt(v) {
    if (v == null) return "—";
    return Number(v).toLocaleString("zh-TW", { maximumFractionDigits: v >= 100 ? 1 : 2 });
  }
  function shardOf(code) { var t = 0; for (var i = 0; i < code.length; i++) t += code.charCodeAt(i); return t % 32; }
  function pick(sh, code) {
    var rows = sh && sh.s && sh.s[code];
    if (!rows) return null;
    var out = { d: [], o: [], h: [], l: [], c: [], v: [] };
    rows.forEach(function (r, i) {
      if (!r || !(r[3] > 0)) return;
      var c = r[3];
      out.d.push(sh.d[i]); out.c.push(c); out.v.push(r[4] || 0);
      out.o.push(r[0] > 0 ? r[0] : c); out.h.push(r[1] > 0 ? r[1] : c); out.l.push(r[2] > 0 ? r[2] : c);
    });
    return out.c.length ? out : null;
  }
  function vol(l) { return l >= 10000 ? (l / 10000).toFixed(1) + " 萬張" : Math.round(l).toLocaleString("en-US") + " 張"; }

  // ---------- 畫面 ----------
  function svg(tag, attrs) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function pref() {
    var p;
    try { p = JSON.parse(localStorage.getItem(PREF)); } catch (e) { p = null; }
    p = p || { boll: true, vol: true };
    if (p.kd === undefined) p.kd = true;     // KD 後來才加（12-17），舊設定預設打開
    return p;
  }
  /** 存的天數不合理就用預設 */
  function zoomOf(z) { return z >= MIN && z <= MAX ? Math.round(z) : SHOW; }
  /** 按鈕：往下一個檔位（dir -1 放大＝天數變少） */
  function step(cur, dir) {
    if (dir < 0) { for (var i = LEVELS.length - 1; i >= 0; i--) if (LEVELS[i] < cur) return LEVELS[i]; return MIN; }
    for (var j = 0; j < LEVELS.length; j++) if (LEVELS[j] > cur) return LEVELS[j];
    return MAX;
  }
  function savePref(p) { try { localStorage.setItem(PREF, JSON.stringify(p)); } catch (e) { /* 不存也沒關係 */ } }

  function draw(box, data, st) {
    var W = box.clientWidth || 340, PW = W - AX;            // 右邊 AX 放價格刻度
    var PH = 190, VH = st.pref.vol ? 54 : 0, GAP = st.pref.vol ? 10 : 0, XH = 18;
    var KG = st.pref.kd ? 12 : 0, KH = st.pref.kd ? 70 : 0, KT = PH + GAP + VH + KG, H = KT + KH + XH;   // KD 那格在成交量下面
    var n = data.c.length, end = Math.min(n, Math.max(st.end, Math.min(st.show, n))), start = Math.max(0, end - st.show);
    st.end = end;
    var cnt = end - start, bw = PW / st.show, body = Math.min(14, Math.max(1.5, bw * 0.62));
    var lo = Infinity, hi = -Infinity, vmax = 0;
    for (var i = start; i < end; i++) {
      lo = Math.min(lo, data.l[i]); hi = Math.max(hi, data.h[i]); vmax = Math.max(vmax, data.v[i]);
      if (st.pref.boll && st.bo.up[i] != null) { lo = Math.min(lo, st.bo.dn[i]); hi = Math.max(hi, st.bo.up[i]); }
      [5, 20, 60].forEach(function (m) { var v = st.ma[m][i]; if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); } });   // 均線也包進來（Bow 12-17：放大時看得到季線）
    }
    var pad = (hi - lo) * 0.06 || 1;
    lo -= pad; hi += pad;
    var y = function (v) { return 8 + (hi - v) / (hi - lo) * (PH - 16); };
    var x = function (i) { return (i - start + (st.show - cnt)) * bw + bw / 2; };
    var s = svg("svg", { viewBox: "0 0 " + W + " " + H, width: W, height: H, role: "img",
      "aria-label": "K 線圖，" + data.d[start] + " 到 " + data.d[end - 1] + "，最後收盤 " + fmt(data.c[end - 1]) });
    // 線條只畫在價格區（超出範圍的均線不會跑到成交量或日期上）
    var cid = "scclip" + Math.random().toString(36).slice(2, 8), defs = svg("defs", {}), cp = svg("clipPath", { id: cid });
    cp.appendChild(svg("rect", { x: 0, y: 0, width: PW, height: PH }));
    defs.appendChild(cp); s.appendChild(defs);
    var plot = svg("g", { "clip-path": "url(#" + cid + ")" });
    var gridG = svg("g", {});
    s.appendChild(gridG);
    s.appendChild(plot);          // 布林、均線在 K 棒下面一層
    // 價格格線＋右側刻度
    ticks(lo, hi, 4).forEach(function (t) {
      gridG.appendChild(svg("line", { x1: 0, x2: PW, y1: y(t), y2: y(t), stroke: "#1c2638", "stroke-width": 1 }));
      var lyy = Math.min(PH - 8, Math.max(8, y(data.c[end - 1])));
      if (Math.abs(y(t) - lyy) < 14) return;      // 被最後收盤價標籤蓋到的刻度不寫
      var tx = svg("text", { x: W - 4, y: y(t) + 4, "text-anchor": "end", class: "sc-ax" });
      tx.textContent = fmt(t);
      s.appendChild(tx);
    });
    // 布林
    function path(arr, color, dash, width) {
      var d = "", pen = false;
      for (var i = start; i < end; i++) {
        if (arr[i] == null) { pen = false; continue; }
        d += (pen ? "L" : "M") + x(i).toFixed(1) + " " + y(arr[i]).toFixed(1);
        pen = true;
      }
      if (d) plot.appendChild(svg("path", { d: d, fill: "none", stroke: color, "stroke-width": width || 1.3, "stroke-dasharray": dash || "", "stroke-linejoin": "round" }));
    }
    if (st.pref.boll) {
      var area = "", back = "";
      for (var b = start; b < end; b++) if (st.bo.up[b] != null) {
        area += (area ? "L" : "M") + x(b).toFixed(1) + " " + y(st.bo.up[b]).toFixed(1);
        back = "L" + x(b).toFixed(1) + " " + y(st.bo.dn[b]).toFixed(1) + back;
      }
      if (area) plot.appendChild(svg("path", { d: area + back + "Z", fill: "rgba(100,116,139,.12)", stroke: "none" }));
      path(st.bo.up, BOLL, "3 3", 1); path(st.bo.dn, BOLL, "3 3", 1);
    }
    // K 棒（紅漲綠跌；平盤用灰）
    for (var k = start; k < end; k++) {
      var o = data.o[k], c = data.c[k], col = c > o ? UP : c < o ? DOWN : "#8b9ab3", cx = x(k);
      s.appendChild(svg("line", { x1: cx, x2: cx, y1: y(data.h[k]), y2: y(data.l[k]), stroke: col, "stroke-width": 1 }));
      var top = y(Math.max(o, c)), bh = Math.max(1, Math.abs(y(o) - y(c)));
      s.appendChild(svg("rect", { x: cx - body / 2, y: top, width: body, height: bh, fill: col }));
      if (st.pref.vol && vmax) {
        var vh = data.v[k] / vmax * VH;
        s.appendChild(svg("rect", { x: cx - body / 2, y: PH + GAP + VH - vh, width: body, height: vh, fill: col, opacity: 0.55 }));
      }
    }
    [5, 20, 60].forEach(function (m) { path(st.ma[m], MA_C[m], "", 1.4); });

    // 選到的那根：直線
    if (st.sel != null && st.sel >= start && st.sel < end) {
      s.appendChild(svg("line", { x1: x(st.sel), x2: x(st.sel), y1: 0, y2: KT + KH, stroke: "#e6edf7", "stroke-width": 1, opacity: 0.5 }));
    }
    // 最後收盤價標在右側刻度上（蓋住刻度、不和 K 棒重疊）
    var last = data.c[end - 1], ly = Math.min(PH - 8, Math.max(8, y(last)));
    s.appendChild(svg("rect", { x: PW + 2, y: ly - 9, width: AX - 4, height: 18, rx: 4, fill: data.c[end - 1] >= (data.c[end - 2] || last) ? UP : DOWN }));
    var lt = svg("text", { x: W - 4, y: ly + 4, "text-anchor": "end", class: "sc-last" });
    lt.textContent = fmt(last);
    s.appendChild(lt);
    // 月份（同一個月只標一次，間隔不夠就跳過，避免重疊）
    var lastM = "", lastX = -99;
    for (var j = start; j < end; j++) {
      var mo = data.d[j].slice(5, 7), lab = "";
      if (lastM !== "" && mo !== lastM) lab = Number(mo) + "月";                       // 只標換月的地方
      else if (st.show <= 30 && (end - 1 - j) % 5 === 0) lab = Number(mo) + "/" + Number(data.d[j].slice(8, 10));   // 放大時每 5 根標日期
      if (lab && x(j) > 16 && x(j) < PW - 16 && x(j) - lastX > 38) {   // 太靠邊、太擠就不標
        var t = svg("text", { x: x(j), y: H - 4, "text-anchor": "middle", class: "sc-ax" });
        t.textContent = lab;
        s.appendChild(t);
        lastX = x(j);
      }
      lastM = mo;
    }
    // KD 那格：80／20 參考線、K（粉）D（藍）、交叉點小三角（▲ 黃金交叉、▼ 死亡交叉，只描述發生過的事）
    if (st.pref.kd) {
      var ky = function (v) { return KT + 4 + (100 - v) / 100 * (KH - 8); };
      s.appendChild(svg("line", { x1: 0, x2: PW, y1: KT - KG / 2, y2: KT - KG / 2, stroke: "#1c2638" }));
      [80, 20].forEach(function (v) {
        s.appendChild(svg("line", { x1: 0, x2: PW, y1: ky(v), y2: ky(v), stroke: "#2a3650", "stroke-dasharray": "3 3" }));
        var kt = svg("text", { x: W - 4, y: ky(v) + 4, "text-anchor": "end", class: "sc-ax" });
        kt.textContent = String(v);
        s.appendChild(kt);
      });
      var kl = svg("text", { x: 4, y: KT + 12, class: "sc-ax" });
      kl.textContent = "KD";
      s.appendChild(kl);
      var kdp = function (arr, color) {
        var d = "", pen = false;
        for (var i = start; i < end; i++) {
          if (arr[i] == null) { pen = false; continue; }
          d += (pen ? "L" : "M") + x(i).toFixed(1) + " " + ky(arr[i]).toFixed(1);
          pen = true;
        }
        if (d) s.appendChild(svg("path", { d: d, fill: "none", stroke: color, "stroke-width": 1.4, "stroke-linejoin": "round" }));
      };
      kdp(st.kd.k, KD_C.k); kdp(st.kd.d, KD_C.d);
      for (var q = start; q < end; q++) {
        var xx = st.kd.x[q];
        if (!xx) continue;
        var cy = ky(st.kd.k[q]), cxx = x(q), r = 4;
        var tri = xx > 0 ? "M" + cxx + " " + (cy + 3) + "l" + (-r) + " " + (r * 1.6) + "h" + (r * 2) + "Z"      // ▲ 在交叉點下方
                         : "M" + cxx + " " + (cy - 3) + "l" + (-r) + " " + (-r * 1.6) + "h" + (r * 2) + "Z";   // ▼ 在交叉點上方
        s.appendChild(svg("path", { d: tri, fill: xx > 0 ? UP : DOWN }));
        if (q === st.sel) {   // 點到交叉那天：三角加外框
          s.appendChild(svg("circle", { cx: cxx, cy: xx > 0 ? cy + 3 + r : cy - 3 - r, r: r + 4, fill: "none", stroke: "#e6edf7", "stroke-width": 1.2 }));
        }
      }
    }
    if (st.pref.vol) s.appendChild(svg("line", { x1: 0, x2: PW, y1: PH + GAP / 2, y2: PH + GAP / 2, stroke: "#1c2638" }));
    box.textContent = "";
    box.appendChild(s);
    st.geo = { start: start, end: end, bw: bw, cnt: cnt, PW: PW };
  }

  function info(row, data, i, st) {
    row.textContent = "";
    var up = data.c[i] >= (i ? data.c[i - 1] : data.o[i]);
    var add = function (k, v, cls) { var s = el("span", cls); s.appendChild(el("small", null, k)); s.appendChild(document.createTextNode(v)); row.appendChild(s); };
    add("", data.d[i].slice(5).replace("-", "/"), "d");
    add("開 ", fmt(data.o[i])); add("高 ", fmt(data.h[i])); add("低 ", fmt(data.l[i]));
    add("收 ", fmt(data.c[i]), up ? "up" : "down");
    add("量 ", vol(data.v[i]));
    var m = el("div", "sc-ma");
    [5, 20, 60].forEach(function (n) { var v = st.ma[n][i]; var s = el("span", "m" + n, (n === 5 ? "5日 " : n === 20 ? "月線 " : "季線 ") + fmt(v)); m.appendChild(s); });
    if (st.pref.boll && st.bo.up[i] != null) m.appendChild(el("span", "mb", "布林 " + fmt(st.bo.dn[i]) + "–" + fmt(st.bo.up[i])));
    if (st.pref.kd && st.kd.k[i] != null) {
      m.appendChild(el("span", "mk", "K " + st.kd.k[i].toFixed(0)));
      m.appendChild(el("span", "md", "D " + st.kd.d[i].toFixed(0)));
      if (st.kd.x[i]) m.appendChild(el("span", st.kd.x[i] > 0 ? "up" : "down", st.kd.x[i] > 0 ? "▲ 這天黃金交叉（K 往上穿過 D）" : "▼ 這天死亡交叉（K 往下穿過 D）"));
      else {   // 這天沒交叉：寫出前一次交叉是哪一天（Bow 12-17：要看得出是哪一天）
        for (var p = i - 1; p >= 0 && !st.kd.x[p]; p--) { /* 往前找 */ }
        if (p >= 0) m.appendChild(el("span", st.kd.x[p] > 0 ? "up" : "down", "上次" + (st.kd.x[p] > 0 ? "黃金交叉 ▲ " : "死亡交叉 ▼ ") + data.d[p].slice(5).replace("-", "/")));
      }
    }
    row.appendChild(m);
  }

  function build(slot, data, s) {
    var p0 = pref();
    var st = { end: data.c.length, sel: data.c.length - 1, pref: p0, show: zoomOf(p0.zoom), ma: { 5: ma(data.c, 5), 20: ma(data.c, 20), 60: ma(data.c, 60) }, bo: boll(data.c, 20, 2), kd: kd(data.h, data.l, data.c, 9) };
    slot.textContent = "";
    slot.className = "sd-chart sd-sec";
    var head = el("div", "sc-head");
    var h = el("h4", "sd-h", "K 線圖");
    var tg = el("div", "sc-tg");
    [["boll", "布林"], ["vol", "成交量"], ["kd", "KD"]].forEach(function (x) {
      var b = el("button", "sc-chip", x[1]);
      b.type = "button";
      b.setAttribute("aria-pressed", st.pref[x[0]] ? "true" : "false");
      b.addEventListener("click", function () {
        st.pref[x[0]] = !st.pref[x[0]];
        b.setAttribute("aria-pressed", st.pref[x[0]] ? "true" : "false");
        savePref(st.pref); redraw();
      });
      tg.appendChild(b);
    });
    head.appendChild(h); head.appendChild(tg);
    var legend = el("div", "sc-legend");
    [["m5", "5 日"], ["m20", "月線"], ["m60", "季線"]].forEach(function (x) { legend.appendChild(el("span", x[0], x[1])); });
    legend.appendChild(el("span", "up", "▲ 紅＝收漲"));
    legend.appendChild(el("span", "down", "▼ 綠＝收跌"));
    var row = el("div", "sc-info");
    var box = el("div", "sc-box");
    box.tabIndex = 0;
    box.setAttribute("aria-label", "K 線圖，左右滑動或用方向鍵看更早的日子");
    var nav = el("div", "sc-nav");
    var older = el("button", "st-btn2", "‹ 更早"), newer = el("button", "st-btn2", "最新 ›");
    older.type = newer.type = "button";
    var range = el("span", "sc-range");
    var zoom = el("div", "sc-zoom");
    var zOut = el("button", "st-btn2 sc-z", "－"), zIn = el("button", "st-btn2 sc-z", "＋"), zLab = el("span", "sc-zl");
    zOut.type = zIn.type = "button";
    zOut.setAttribute("aria-label", "縮小（看更多天）"); zIn.setAttribute("aria-label", "放大（看更少天、K 棒變粗）");
    zoom.appendChild(zOut); zoom.appendChild(zLab); zoom.appendChild(zIn);
    nav.appendChild(older); nav.appendChild(range); nav.appendChild(zoom); nav.appendChild(newer);
    var note = el("p", "st-note", "點 K 棒或成交量看那天的數值；按 ＋／－ 或兩指捏合放大縮小。布林通道＝月線上下各 2 個標準差，價格大多在這個範圍內波動。KD：粉線 K、藍線 D，▲＝K 往上穿過 D（黃金交叉）、▼＝往下穿過（死亡交叉），只標出過去發生的事，不是買賣訊號。圖只畫過去的價格，不是預測。");
    slot.appendChild(head); slot.appendChild(legend); slot.appendChild(row); slot.appendChild(box); slot.appendChild(nav); slot.appendChild(note);

    function redraw() {
      draw(box, data, st);
      if (st.sel == null || st.sel < st.geo.start || st.sel >= st.geo.end) st.sel = st.geo.end - 1;
      draw(box, data, st);
      info(row, data, st.sel, st);
      range.textContent = data.d[st.geo.start].slice(5).replace("-", "/") + " – " + data.d[st.geo.end - 1].slice(5).replace("-", "/");
      zLab.textContent = st.show + " 天";
      zIn.disabled = st.show <= MIN; zOut.disabled = st.show >= Math.min(MAX, Math.max(MIN, data.c.length));
      older.disabled = st.geo.start === 0;
      newer.disabled = st.geo.end === data.c.length;
    }
    function shift(k) { st.end = Math.max(Math.min(st.show, data.c.length), Math.min(data.c.length, st.end + k)); st.sel = null; redraw(); }
    // 放大縮小：右邊（最新那端）固定，只改看幾天
    function setShow(n) {
      n = Math.max(MIN, Math.min(MAX, Math.round(n)));
      if (n === st.show) return;
      st.show = n; st.pref.zoom = n; savePref(st.pref); redraw();
    }
    zIn.addEventListener("click", function () { setShow(step(st.show, -1)); });
    zOut.addEventListener("click", function () { setShow(step(st.show, 1)); });
    older.addEventListener("click", function () { shift(-Math.round(st.show * 2 / 3)); });
    newer.addEventListener("click", function () { st.end = data.c.length; st.sel = data.c.length - 1; redraw(); });
    box.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { e.preventDefault(); shift(-10); }
      if (e.key === "ArrowRight") { e.preventDefault(); shift(10); }
      if (e.key === "+" || e.key === "=") { e.preventDefault(); setShow(step(st.show, -1)); }
      if (e.key === "-") { e.preventDefault(); setShow(step(st.show, 1)); }
    });
    // 左右滑：拖曳超過半根 K 棒就移動；只是點一下就選那一根；兩指捏合＝放大縮小
    var pts = {}, sx = null, moved = 0, base = 0, pinch = null;
    function dist() { var k = Object.keys(pts); return k.length < 2 ? 0 : Math.abs(pts[k[0]] - pts[k[1]]); }
    box.addEventListener("pointerdown", function (e) {
      pts[e.pointerId] = e.clientX;
      try { box.setPointerCapture(e.pointerId); } catch (er) { /* 舊瀏覽器 */ }
      if (Object.keys(pts).length === 2) { pinch = { d: dist() || 1, show: st.show }; sx = null; moved = 1; return; }
      sx = e.clientX; moved = 0; base = st.end;
    });
    box.addEventListener("pointermove", function (e) {
      if (!(e.pointerId in pts)) return;
      pts[e.pointerId] = e.clientX;
      if (pinch) { var d = dist(); if (d > 10) setShow(pinch.show * pinch.d / d); return; }   // 手指張開＝放大（天數變少）
      if (sx == null) return;
      var bars = Math.round((sx - e.clientX) / st.geo.bw);
      if (Math.abs(sx - e.clientX) > 6) moved = 1;
      if (moved && base + bars !== st.end) { st.end = base + bars; st.sel = null; redraw(); }
    });
    function up(e) {
      delete pts[e.pointerId];
      if (pinch) { if (!Object.keys(pts).length) pinch = null; sx = null; return; }
      if (e.type === "pointerup" && sx != null && !moved) {
        var r = box.getBoundingClientRect(), px = (e.clientX - r.left) * (st.geo.PW + AX) / r.width;
        if (px <= st.geo.PW) {
          var i = st.geo.start + Math.floor(px / st.geo.bw) - (st.show - st.geo.cnt);
          if (i >= st.geo.start && i < st.geo.end) { st.sel = i; draw(box, data, st); info(row, data, i, st); }
        }
      }
      sx = null;
    }
    box.addEventListener("pointerup", up);
    box.addEventListener("pointercancel", up);
    // 電腦：觸控板捏合（ctrl＋滾輪）也能縮放；一般滾輪照常捲頁面
    box.addEventListener("wheel", function (e) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      setShow(st.show * (e.deltaY > 0 ? 1.15 : 1 / 1.15));
    }, { passive: false });
    box.style.touchAction = "pan-y";      // 上下捲頁面照常，左右交給圖
    var rt = null;
    window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(redraw, 150); });
    redraw();
  }

  function mount(slot, s) {
    if (!slot || !s) return;
    slot.textContent = "";
    var wait = el("p", "st-note", "K 線圖讀取中…");
    slot.appendChild(wait);
    fetch("/api/stocks/chart/" + shardOf(s.code), { credentials: "same-origin" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        var d = pick(j, s.code);
        if (!d || d.c.length < 2) { slot.textContent = ""; slot.className = "sd-chart"; return; }
        build(slot, d, s);
      })
      .catch(function () { slot.textContent = ""; slot.className = "sd-chart"; });
  }

  root.StocksChart = { mount: mount, ma: ma, boll: boll, kd: kd, ticks: ticks, shardOf: shardOf, pick: pick, step: step, zoomOf: zoomOf };
})(typeof window !== "undefined" ? window : globalThis);
