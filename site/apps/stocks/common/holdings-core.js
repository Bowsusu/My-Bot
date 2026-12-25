// 我的持股的純計算（不碰 DOM，Node 測試也能跑）：現價取哪一個、損益、規則簽章、提醒狀態、白話狀態。
(function (root) {
  "use strict";
  var MA_NAME = { 5: "週線", 10: "10 日線", 20: "月線", 60: "季線", 120: "半年線", 240: "年線" };
  var KIND = { tp: "停利", sl: "停損", ma: "跌破均線" };

  function n(v) { return typeof v === "number" && isFinite(v) ? v : null; }
  function r2(v) { return Math.round(v * 100) / 100; }

  /** 規則簽章：和工作艙 stocks-user.js、私人電腦 stocks/alerts.py 同一個算法；改了規則或買賣，提醒重新開始 */
  function ruleSig(h) {
    var r = h.rules || {};
    return [r.tp == null ? "" : r.tp, r.sl == null ? "" : r.sl, r.ma == null ? "" : r.ma, h.price, h.shares].join("|");
  }

  /** 現價：盤中價格比收盤快照新就用盤中，否則用收盤。回傳 {p, src:"intraday"|"close", at} 或 null */
  function nowPrice(code, stock, quotes, marketDate) {
    var q = quotes && quotes.items && quotes.items[code];
    var qDay = quotes && quotes.at ? String(quotes.at).slice(0, 10) : "";
    if (q && n(q.p) && (!stock || !marketDate || qDay > marketDate)) return { p: q.p, src: "intraday", at: q.t || String(quotes.at).slice(11, 16) };
    if (stock && n(stock.close)) return { p: stock.close, src: "close", at: marketDate || "" };
    return null;
  }

  function qtyText(shares) {
    if (shares % 1000 === 0) return (shares / 1000) + " 張";
    if (shares > 1000) return Math.floor(shares / 1000) + " 張 " + (shares % 1000) + " 股";
    return shares + " 股";
  }

  /** 一筆持股的損益（未扣手續費與稅） */
  function pl(h, price) {
    var cost = h.price * h.shares;
    if (!n(price)) return { cost: cost, value: null, amt: null, pct: null };
    var value = price * h.shares;
    return { cost: cost, value: value, amt: Math.round(value - cost), pct: r2((price / h.price - 1) * 100) };
  }

  function total(rows) {
    var cost = 0, value = 0, ok = true;
    rows.forEach(function (x) { cost += x.pl.cost; if (x.pl.value == null) ok = false; else value += x.pl.value; });
    if (!rows.length) return null;
    return { cost: Math.round(cost), value: ok ? Math.round(value) : null, amt: ok ? Math.round(value - cost) : null,
      pct: ok && cost ? r2((value / cost - 1) * 100) : null };
  }

  /** 這筆有沒有「已觸發」：提醒狀態的簽章跟現在規則一樣才算（改過規則就重新開始） */
  function fired(h, alerts) {
    var a = alerts && alerts.items && alerts.items[h.id];
    return a && a.sig === ruleSig(h) ? a : null;
  }

  function pctFrom(target, base) { return r2((target / base - 1) * 100); }

  function ruleChips(h, stock) {
    var r = h.rules || {}, out = [];
    if (n(r.tp)) out.push("停利 " + fmtPct(pctFrom(r.tp, h.price)) + "（" + r.tp + "）");
    if (n(r.sl)) out.push("停損 " + fmtPct(pctFrom(r.sl, h.price)) + "（" + r.sl + "）");
    if (r.ma) out.push("跌破" + (MA_NAME[r.ma] || r.ma + " 日線") + " " + r.ma + " 日");
    return out;
  }

  function fmtPct(v) { return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1).replace(/\.0$/, "") + "%"; }

  /** 還沒觸發時的白話狀態：離哪條規則最近 */
  function statusText(h, price, stock) {
    var r = h.rules || {};
    if (!n(r.tp) && !n(r.sl) && !r.ma) return "還沒設提醒規則・點「編輯」可以設停利停損";
    if (!n(price)) return "還沒有價格資料";
    var parts = [];
    if (n(r.tp)) parts.push("離停利還差 " + Math.max(0, pctFrom(r.tp, price)).toFixed(1) + "%");
    if (n(r.sl)) parts.push("離停損還有 " + Math.max(0, -pctFrom(r.sl, price)).toFixed(1) + "%");
    var maKey = r.ma ? "ma" + r.ma : "";
    if (r.ma && stock && n(stock[maKey])) parts.push((MA_NAME[r.ma] || r.ma + " 日線") + " " + stock[maKey]);
    return "還沒觸發・" + parts.join("・") + "・盤中與收盤後都會檢查";
  }

  /** 漲跌：跟 nowPrice 用同一個來源（盤中就用盤中的漲跌）。回傳 {chg, pct}，沒有就是 null */
  function change(code, stock, quotes, marketDate) {
    var np = nowPrice(code, stock, quotes, marketDate);
    if (!np) return { chg: null, pct: null };
    var q = np.src === "intraday" ? quotes.items[code] : null;
    if (!q) return { chg: n(stock.chg), pct: n(stock.chg_pct) };
    var chg = n(q.chg), pct = n(q.pct);
    if (chg == null && pct != null) chg = r2(q.p - q.p / (1 + pct / 100));
    return { chg: chg, pct: pct };
  }

  /** 配息欄：30 天內要除權息的優先（soon），沒有就用上次配息（last）；都沒有回 null。today 是 YYYY-MM-DD */
  function dividend(stock, today) {
    if (!stock) return null;
    var e = stock.exdiv, h = stock.divh;
    if (e && e.d && root.StocksExdiv) {
      var days = Math.round((Date.parse(e.d) - Date.parse(today)) / 864e5);
      if (days >= 0 && days <= 30) return { kind: "soon", text: root.StocksExdiv.tag(e) };
    }
    if (h && h.d && root.StocksDivhist) {
      var a = String(h.d).split("-");
      return { kind: "last", text: "上次 " + (+a[1]) + "/" + (+a[2]) + (h.k === "權" ? " 配股" : " 配 " + root.StocksDivhist.what(h)) };
    }
    return null;
  }

  /** 已觸發的短標籤：「已觸發停利 90」「已觸發跌破季線」 */
  function firedText(h, a) {
    var r = h.rules || {};
    if (a.kind === "ma") return "已觸發跌破" + (MA_NAME[r.ma] || "均線");
    return "已觸發" + (KIND[a.kind] || "提醒") + (n(r[a.kind]) ? " " + r[a.kind] : "");
  }

  /** 「今天要注意」：各種已觸發幾筆＋持股與關注裡 30 天內要除權息幾檔（同一檔只算一次） */
  function attention(holds, alerts, codes, byCode, today) {
    var out = [], cnt = {}, seen = {}, div = 0;
    holds.forEach(function (h) { var a = fired(h, alerts); if (a) cnt[a.kind] = (cnt[a.kind] || 0) + 1; });
    ["tp", "sl", "ma"].forEach(function (k) { if (cnt[k]) out.push({ kind: "fired", text: "已觸發" + KIND[k] + " " + cnt[k] }); });
    holds.map(function (h) { return h.code; }).concat(codes).forEach(function (c) {
      if (seen[c]) return;
      seen[c] = true;
      var d = dividend(byCode[c], today);
      if (d && d.kind === "soon") div++;
    });
    if (div) out.push({ kind: "div", text: "30 天內除息 " + div });
    return out;
  }

  /** 自己清單裡的報價有沒有新成交。休市日電腦也會抓到上一個交易日的價格，所以跟快照比：
   *  只比快照裡有漲跌的股票，過半和快照相同就是沒有新成交；全部平盤時分不出來，當作有 */
  function newTrade(items, byCode, codes) {
    var own = codes.filter(function (c, i) { return items[c] && codes.indexOf(c) === i; });
    var moved = own.filter(function (c) { return byCode[c] && byCode[c].chg; });
    var same = moved.filter(function (c) { return items[c].p === byCode[c].close && items[c].chg === byCode[c].chg; });
    return own.length > 0 && same.length * 2 <= moved.length;
  }

  /** 資料時間：有新成交寫「盤中 HH:MM 更新」，否則寫「MM/DD 收盤資料」。
   *  codes＝這一頁自己的持股＋關注；now＝毫秒（測試用）。手機小工具 src/features/stocks-widget.js 字樣相同（但不比價格），要一起改 */
  function timeText(quotes, marketDate, byCode, codes, now) {
    var at = String((quotes && quotes.at) || ""), day = at.slice(0, 10), wd = new Date(day + "T00:00:00Z").getUTCDay();
    if (at.length >= 16 && wd >= 1 && wd <= 5 && (!marketDate || day > marketDate) && newTrade(quotes.items || {}, byCode || {}, codes)) return "盤中 " + at.slice(11, 16) + " 更新";
    if (!marketDate) return "還沒有收盤資料";
    var tw = new Date((now == null ? Date.now() : now) + 8 * 3600e3), off = tw.getUTCDay() % 6 === 0;
    var late = tw.getUTCHours() >= 16 && marketDate < tw.toISOString().slice(0, 10);
    return marketDate.slice(5).replace("-", "/") + " 收盤資料" + (off ? "（週末休市）" : late ? "（今天休市或還沒公布）" : "");
  }

  root.HoldingsCore = { change: change, dividend: dividend, firedText: firedText, attention: attention,
    ruleSig: ruleSig, nowPrice: nowPrice, qtyText: qtyText, pl: pl, total: total, fired: fired,
    ruleChips: ruleChips, statusText: statusText, fmtPct: fmtPct, timeText: timeText, MA_NAME: MA_NAME, KIND: KIND };
})(typeof window !== "undefined" ? window : globalThis);
