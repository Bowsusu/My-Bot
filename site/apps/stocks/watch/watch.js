// 關注清單頁（設計稿 Watch artboard）：Bow 自己加的股票、價格與漲跌、近 3 個月小圖、持有中標示、順序（前 6 檔上小工具）、盤中更新頻率。
// 清單存在工作艙 KV（PUT /api/stocks/watch，最多 50 檔）；私人電腦依頻率抓這些股票（加持股）的盤中價格。
(function () {
  "use strict";
  var D = window.StocksData, U = window.StocksUI, H = window.HoldingsCore;
  var el = U.el, add = U.add;
  var S = { market: null, byCode: {}, codes: [], every: 30, quotes: null, held: {} };
  var list = document.getElementById("list"), when = document.getElementById("when"), err = document.getElementById("addErr");
  var input = document.getElementById("addIn"), freq = document.getElementById("freq");

  function load() {
    Promise.all([D.market().catch(function () { return {}; }), D.user()]).then(function (res) {
      var u = res[1];
      if (!u.ok) throw new Error(u.error || "讀不到關注清單");
      S.market = res[0].market || null;
      S.byCode = {};
      var dl = document.getElementById("stCodes");
      if (S.market) S.market.stocks.forEach(function (s) {
        S.byCode[s.code] = s;
        var o = el("option"); o.value = s.code; o.label = s.name; o.textContent = s.name; dl.appendChild(o);
      });
      S.codes = (u.watch && u.watch.codes) || [];
      S.every = (u.watch && u.watch.quote_every) || 30;
      S.quotes = u.quotes;
      S.held = {};
      ((u.holdings && u.holdings.items) || []).forEach(function (h) { if (!S.held[h.code]) S.held[h.code] = h; });
      freq.value = String(S.every);
      render();
    }).catch(function (e) { list.textContent = ""; list.appendChild(el("li", "st-msg", "讀取失敗：" + e.message)); });
  }

  function headerText() {
    var q = S.quotes, md = S.market && S.market.date;
    if (q && q.at && (!md || String(q.at).slice(0, 10) > md)) return "股票 · 盤中 " + String(q.at).slice(11, 16) + " 更新";
    return md ? "股票 · " + md.slice(5).replace("-", "/") + " 收盤資料" : "股票 · 還沒有收盤資料";
  }

  function render() {
    when.textContent = headerText();
    document.getElementById("wCount").textContent = S.codes.length + " 檔";
    list.textContent = "";
    if (!S.codes.length) {
      list.appendChild(el("li", "st-msg", "還沒有關注的股票。上面輸入代號或名稱加入；在長線、短線頁按「加入關注」也可以。"));
      return;
    }
    S.codes.forEach(function (code, i) { list.appendChild(row(code, i)); });
  }

  function row(code, i) {
    var s = S.byCode[code], md = S.market && S.market.date;
    var np = H.nowPrice(code, s, S.quotes, md);
    var q = S.quotes && S.quotes.items && S.quotes.items[code];
    var pct = np && np.src === "intraday" && q ? q.pct : s ? s.chg_pct : null;
    var cls = pct > 0 ? "up" : pct < 0 ? "down" : "flat";
    var li = el("li", "st-wrow" + (i < 6 ? " w6" : ""));
    var mv = el("div", "st-mv");
    [["▲", -1, "往上移"], ["▼", 1, "往下移"]].forEach(function (b) {
      var btn = el("button", null, b[0]);
      btn.type = "button";
      btn.setAttribute("aria-label", (s ? s.name : code) + " " + b[2]);
      btn.disabled = (b[1] < 0 && i === 0) || (b[1] > 0 && i === S.codes.length - 1);
      btn.addEventListener("click", function () { move(i, b[1]); });
      mv.appendChild(btn);
    });
    var nm = add(el("div", "st-wname"), el("b", null, s ? s.name : (q && q.n) || code),
      add(el("span", "code", code), S.held[code] ? el("span", "held", "持有中") : null));
    var color = cls === "up" ? "#f87171" : cls === "down" ? "#4ade80" : "#8b9ab3";
    var sp = U.spark(s && s.spark, null, color, (s ? s.name : code) + " 近 3 個月收盤價");
    sp.setAttribute("class", "st-wspark");
    var px = add(el("div", "st-wpx"), el("b", null, np ? String(np.p) : "—"),
      el("span", cls, pct == null ? "" : (pct > 0 ? "▲ " : pct < 0 ? "▼ " : "") + Math.abs(pct).toFixed(1) + "%"));
    var del = el("button", "st-wdel", "×");
    del.type = "button";
    del.setAttribute("aria-label", "從關注移除 " + (s ? s.name : code));
    del.addEventListener("click", function () { S.codes = S.codes.filter(function (c) { return c !== code; }); save(); });
    if (s && window.StocksDetail) {
      // 點名稱或小圖 → 詳細頁「現在該怎麼辦」（持有中就用持股的長短線與停利停損）
      nm.classList.add("st-wopen");
      nm.tabIndex = 0;
      nm.setAttribute("role", "button");
      nm.setAttribute("aria-label", s.name + " 現在該怎麼辦");
      var open = function () {
        var h = S.held[code] && S.held[code] !== true ? S.held[code] : null;
        window.StocksDetail.open({ r: { s: s }, side: h && h.horizon === "short" ? "short" : "long", hold: h, px: np && np.p,
          cardOpts: { buyHref: function (x) { return "/apps/stocks/holdings/?add=" + encodeURIComponent(x.code) + "&h=long"; } } });
      };
      nm.addEventListener("click", open);
      sp.addEventListener("click", open);
      nm.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
      var sm = window.StocksAdvice.summary(s, "long", np && np.p);
      nm.appendChild(el("span", "st-wsum " + sm.tone, sm.text));
      if (s.exdiv && window.StocksExdiv) nm.appendChild(el("span", "st-wex", "💰 " + window.StocksExdiv.tag(s.exdiv)));
      if (s.divh && window.StocksDivhist) nm.appendChild(el("span", "st-divline", window.StocksDivhist.line(s.divh)));
    }
    add(li, mv, nm, sp, px, del);
    return li;
  }

  function move(i, d) {
    var j = i + d;
    if (j < 0 || j >= S.codes.length) return;
    var c = S.codes.slice(); var t = c[i]; c[i] = c[j]; c[j] = t;
    S.codes = c;
    save();
  }

  function save() {
    render();
    D.save("watch", { codes: S.codes, quote_every: S.every }).then(function (j) {
      if (!j.ok) { err.textContent = "存檔失敗：" + (j.error || ""); return; }
      err.textContent = "";
      S.codes = j.watch.codes; S.every = j.watch.quote_every;
    }).catch(function (e) { err.textContent = "存檔失敗：" + e.message; });
  }

  document.getElementById("addForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var v = input.value.trim(), code = v.toUpperCase();
    if (!S.byCode[code] && S.market) {
      var m = S.market.stocks.filter(function (s) { return s.name === v; });
      if (m.length === 1) code = m[0].code;
    }
    if (!/^[0-9A-Z]{4,6}$/.test(code) || (S.market && !S.byCode[code])) { err.textContent = "找不到「" + v + "」，請輸入 4～6 碼代號或完整名稱"; return; }
    if (S.codes.indexOf(code) >= 0) { err.textContent = "已經在關注清單裡了"; return; }
    if (S.codes.length >= 50) { err.textContent = "關注清單最多 50 檔"; return; }
    S.codes = S.codes.concat([code]);
    input.value = "";
    save();
  });
  freq.addEventListener("change", function () { S.every = parseInt(freq.value, 10); save(); });

  load();
})();
