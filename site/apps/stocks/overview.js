// 股票總覽（Bow 版首頁）：4 格統計＋我的持股表＋關注清單表，一屏看完漲跌、提醒、配息。
// 點一列開個股詳細（stocks-detail.js）；記錄／編輯持股用 hold-sheet.js；關注清單存 PUT /api/stocks/watch（最多 50 檔）。
// 舊的「我的持股」「關注」兩頁都轉到這裡；/apps/stocks/?add=代號&h=long|short 會直接打開「記錄買進」。
(function () {
  "use strict";
  var D = window.StocksData, U = window.StocksUI, H = window.HoldingsCore, A = window.StocksAdvice, C = window.StocksCore;
  var el = U.el, add = U.add;
  var FOLD = 6;                    // 超過 6 檔先收起來，按「看全部」
  var S = { market: null, byCode: {}, items: [], quotes: null, alerts: null, codes: [], every: 30, allH: false, allW: false, sorting: false };
  function $(id) { return document.getElementById(id); }
  var err = $("addErr"), form = $("addForm"), input = $("addIn");

  function today() { return new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); }
  function money(v) { return v == null ? "—" : Math.round(v).toLocaleString("en-US"); }
  function cls(v) { return v > 0 ? "up" : v < 0 ? "down" : "flat"; }
  function tri(v) { return v > 0 ? "▲" : v < 0 ? "▼" : ""; }
  function signed(v) { return v == null ? "—" : (v > 0 ? "▲ +" : v < 0 ? "▼ −" : "") + money(Math.abs(v)); }
  function mdate() { return S.market && S.market.date; }
  function button(text, c, fn) { var b = el("button", c, text); b.type = "button"; b.addEventListener("click", fn); return b; }

  function load() {
    Promise.all([D.market().catch(function () { return {}; }), D.user()]).then(function (res) {
      var u = res[1];
      S.market = res[0].market || null;
      S.byCode = {};
      if (S.market) S.market.stocks.forEach(function (s) {
        S.byCode[s.code] = s;
        var o = el("option", null, s.name); o.value = s.code; o.label = s.name; $("ovCodes").appendChild(o);
      });
      S.items = (u.holdings && u.holdings.items) || [];
      S.codes = (u.watch && u.watch.codes) || [];
      S.every = (u.watch && u.watch.quote_every) || 30;
      S.quotes = u.quotes; S.alerts = u.alerts;
      renderMarket();
      render();
      fromUrl();
    }).catch(function (e) {
      $("when").textContent = "讀取失敗";
      ["hBody", "wBody"].forEach(function (id) { fill($(id), el("div", "st-msg", "讀取失敗：" + e.message + "。稍後再重新整理。")); });
    });
  }

  function fill(host) {
    host.textContent = "";
    for (var i = 1; i < arguments.length; i++) if (arguments[i]) host.appendChild(arguments[i]);
  }

  // ---------- 上方 ----------
  function renderWhen() {
    var q = S.quotes, md = mdate();
    var live = q && q.at && (!md || String(q.at).slice(0, 10) > md);
    var t = live ? "盤中 " + String(q.at).slice(11, 16) + " 更新" : md ? md.slice(5).replace("-", "/") + " 收盤資料" : "還沒有收盤資料";
    $("when").textContent = t + "・盤中每 " + S.every + " 分鐘更新";
  }

  function renderMarket() {
    var x = S.market && S.market.index, d = window.StocksMarketBar.describe(x), host = $("ovMkt");
    host.hidden = !d;
    if (!d) return;
    host.className = "ov-mkt " + d.tone;
    var p = Math.abs(x.chg_pct).toFixed(1) + "%";
    var tip = el("p", "ov-mkttip", d.text);
    tip.hidden = true;
    var b = button("", "ov-mktbtn", function () { tip.hidden = !tip.hidden; b.setAttribute("aria-expanded", tip.hidden ? "false" : "true"); });
    b.setAttribute("aria-expanded", "false");
    add(b, add(el("span", "ov-mkth"), el("b", null, "大盤 "), el("span", "ov-w num", Math.round(x.close).toLocaleString("en-US") + " "), el("span", "num " + cls(x.chg), tri(x.chg) + p)),
      el("span", "ov-mktt", x.above ? "在季線之上，偏多" : "跌破季線，偏弱"));
    fill(host, b, tip);
  }

  function renderStats(rows) {
    var t = H.total(rows) || { cost: 0, value: 0, amt: null, pct: null };
    var amt = $("ovAmt");
    amt.className = "ov-num " + (t.amt == null ? "flat" : cls(t.amt));
    amt.textContent = signed(t.amt);
    if (t.pct != null) amt.appendChild(el("small", null, "（" + H.fmtPct(t.pct) + "）"));
    $("ovCost").textContent = money(t.cost);
    $("ovValue").textContent = money(t.value);
    $("ovSub").textContent = rows.length ? "成本 " + money(t.cost) + "・市值 " + money(t.value) : "還沒有持股";
    var box = $("ovAttn"), list = H.attention(S.items, S.alerts, S.codes, S.byCode, today());
    box.textContent = "";
    if (!list.length) box.appendChild(el("span", "ov-none", "今天沒有要注意的"));
    list.forEach(function (x) { box.appendChild(pill(x.text, x.kind === "fired" ? "w" : "")); });
  }

  // ---------- 表格共用 ----------
  function pill(text, c) { var p = el("span", "ov-pill" + (c ? " " + c : "")); if (c) p.appendChild(el("i")); p.appendChild(document.createTextNode(text)); return p; }
  function td(c) { var t = el("td", c); for (var i = 1; i < arguments.length; i++) if (arguments[i]) t.appendChild(typeof arguments[i] === "string" ? document.createTextNode(arguments[i]) : arguments[i]); return t; }
  function table(label, heads, rows) {
    var t = el("table", "ov-tbl"), tr = el("tr");
    t.setAttribute("aria-label", label);
    heads.forEach(function (h) {
      var th = el("th", h[1]);
      th.scope = "col";
      if (h[2]) add(th, el("span", "ov-w", h[0]), el("span", "ov-m", h[2])); else th.textContent = h[0];
      tr.appendChild(th);
    });
    var b = el("tbody");
    rows.forEach(function (r) { b.appendChild(r); });
    return add(t, add(el("thead"), tr), b);
  }
  /** 一整列可點；鍵盤與報讀用名稱那顆按鈕 */
  function rowOf(name, code, extra, onOpen) {
    var tr = el("tr"), b = onOpen ? button("", "ov-name", null) : el("span", "ov-name");
    add(b, el("b", null, name), el("span", "code", code + (extra || "")));
    if (onOpen) {
      tr.className = "go";
      tr.addEventListener("click", onOpen);       // 按鈕的點擊會冒泡到這裡，只開一次
    }
    return { tr: tr, name: b };
  }
  function changeEl(c, short) {
    if (c.pct == null && c.chg == null) return el("span", "num flat", "—");
    var v = c.chg != null ? c.chg : c.pct, pct = c.pct == null ? "" : Math.abs(c.pct).toFixed(1) + "%";
    return el("span", "num " + cls(v), short || c.chg == null ? tri(v) + pct : tri(v) + C.fmt(Math.abs(c.chg)) + (pct ? "（" + pct + "）" : ""));
  }
  function divEl(d) { return !d ? el("span", "flat", "—") : d.kind === "soon" ? pill(d.text) : el("span", "ov-last", d.text); }
  function moreBtn(n, open, fn) { return n > FOLD ? button(open ? "只看前 " + FOLD + " 檔" : "看全部（" + n + "）", "st-btn2", fn) : null; }

  function openDetail(s, hold, px) {
    var side = hold && hold.horizon === "short" ? "short" : "long";
    var c = H.change(s.code, s, S.quotes, mdate());
    window.StocksDetail.open({ r: { s: s }, side: side, hold: hold, px: px, dayChg: c && (c.pct != null ? c.pct : c.chg), alert: hold ? H.fired(hold, S.alerts) : null, cardOpts: {
      buyHref: function (x) { return "/apps/stocks/?add=" + encodeURIComponent(x.code) + "&h=" + side; },
      onEdit: hold ? function (h) { window.StocksHoldSheet.open(h); } : null
    } });
  }

  // ---------- 我的持股 ----------
  function render() {
    renderWhen();
    var md = mdate(), rows = S.items.map(function (h) {
      var s = S.byCode[h.code], np = H.nowPrice(h.code, s, S.quotes, md);
      return { h: h, s: s, np: np, pl: H.pl(h, np && np.p) };
    });
    renderStats(rows);
    $("hCount").textContent = S.items.length + " 筆";
    if (!rows.length) {
      var empty = el("div", "st-msg ov-empty");
      add(empty, el("p", null, "還沒有持股。持股需手動記錄，不會自動同步券商；點下方按鈕記錄買進，就能看損益、設停利停損提醒。"),
        button("＋ 記錄持股", "st-btn2 p ov-empty-cta", function () { window.StocksHoldSheet.open(null); }));
      fill($("hBody"), empty);
    } else {
      var show = S.allH ? rows : rows.slice(0, FOLD), m = moreBtn(rows.length, S.allH, function () { S.allH = !S.allH; render(); });
      fill($("hBody"), table("我的持股", [["股票", "", "股票／提醒"], ["現價", "r"], ["漲跌", "r ov-w"], ["數量", "r ov-w"], ["成本", "r ov-w"], ["損益", "r"],
        ["提醒", "ov-w"], ["停利／停損", "ov-w"], ["配息", "ov-w"]], show.map(holdRow)), m ? add(el("div", "ov-bar"), m) : null);
    }
    renderWatch();
  }

  function rulesText(h) {
    var r = h.rules || {}, a = r.tp == null && r.sl == null ? "" : (r.tp == null ? "—" : r.tp) + " / " + (r.sl == null ? "—" : r.sl);
    var ma = r.ma ? "跌破" + (H.MA_NAME[r.ma] || r.ma + " 日線") : "";
    return a && ma ? a + "・" + ma : a || ma;
  }

  function holdRow(x) {
    var h = x.h, s = x.s, f = H.fired(h, S.alerts), c = H.change(h.code, s, S.quotes, mdate()), d = H.dividend(s, today()), rules = rulesText(h);
    var o = rowOf(h.name || (s && s.name) || h.code, h.code, "・" + (h.horizon === "short" ? "短線" : "長線"), function () {
      if (s) openDetail(s, h, x.np && x.np.p); else window.StocksHoldSheet.open(h);
    });
    var sub = el("div", "ov-sub ov-m");
    if (f) sub.appendChild(pill(H.firedText(h, f), "w"));
    if (d) sub.appendChild(divEl(d));
    var mc = add(el("span", "ov-m"), changeEl(c, true));
    return add(o.tr, td("n", o.name, sub.childNodes.length ? sub : null), td("r num", x.np ? C.fmt(x.np.p) : "—", mc), td("r ov-w", changeEl(c)),
      td("r num ov-w", H.qtyText(h.shares)), td("r num ov-w", C.fmt(h.price)), td("r num go " + cls(x.pl.amt), signed(x.pl.amt)),
      td("ov-w", f ? pill(H.firedText(h, f), "w") : el("span", "flat", rules ? "還沒觸發" : "—")), td("num ov-w" + (rules ? "" : " flat"), rules || "未設"), td("ov-w go", divEl(d)));
  }

  // ---------- 關注清單 ----------
  function renderWatch() {
    $("wCount").textContent = S.codes.length + " 檔・前 6 檔顯示在小工具";
    var host = $("wBody"), n = S.codes.length;
    if (!n) return fill(host, el("div", "st-msg", "還沒有關注的股票。輸入代號或名稱加入；在長線、短線頁按「加入關注」也可以。"));
    var sort = button(S.sorting ? "整理好了" : "整理清單", "st-btn2" + (S.sorting ? " p" : ""), function () { S.sorting = !S.sorting; renderWatch(); });
    if (S.sorting) return fill(host, sortList(), add(el("div", "ov-bar"), freqField(), sort));
    var held = {};
    S.items.forEach(function (h) { if (!held[h.code]) held[h.code] = h; });
    var show = S.allW ? S.codes : S.codes.slice(0, FOLD);
    fill(host, table("關注清單", [["股票", "", "股票／配息"], ["現價", "r"], ["漲跌", "r"], ["近 3 月", "ov-w"], ["一句話", "ov-w"], ["配息", "ov-w"]],
      show.map(function (code) { return watchRow(code, held[code]); })),
      add(el("div", "ov-bar"), moreBtn(n, S.allW, function () { S.allW = !S.allW; renderWatch(); }), sort));
  }

  function nameOf(code) { var s = S.byCode[code], q = S.quotes && S.quotes.items && S.quotes.items[code]; return s ? s.name : (q && q.n) || code; }

  function watchRow(code, hold) {
    var s = S.byCode[code], np = H.nowPrice(code, s, S.quotes, mdate()), c = H.change(code, s, S.quotes, mdate()), d = H.dividend(s, today());
    var o = rowOf(nameOf(code), code, "", s ? function () { openDetail(s, hold, np && np.p); } : null);
    if (hold) o.name.appendChild(pill("持有中"));
    var sm = s ? A.summary(s, "long", np && np.p, c && (c.pct != null ? c.pct : c.chg)) : null, sp = null;
    if (s) {
      sp = U.spark(s.spark, null, U.TONE_COLOR[cls(c.pct)], s.name + " 近 3 個月收盤價");
      sp.setAttribute("class", "ov-spark");
    }
    return add(o.tr, td("n", o.name, d ? add(el("div", "ov-sub ov-m"), divEl(d)) : null), td("r num", np ? C.fmt(np.p) : "—"), td("r go", changeEl(c)),
      td("ov-w", sp), td("ov-w ov-say", sm ? sm.text : "沒有收盤資料"), td("ov-w" + (s ? " go" : ""), divEl(d)));
  }

  function sortList() {
    var ul = el("ul", "ov-sort");
    S.codes.forEach(function (code, i) {
      var nm = nameOf(code), li = add(el("li"), add(el("span", "ov-name"), el("b", null, nm), el("span", "code", code)));
      [["▲", -1, "往上移"], ["▼", 1, "往下移"]].forEach(function (x) {
        var b = button(x[0], "st-btn2", function () { move(i, x[1]); });
        b.setAttribute("aria-label", nm + " " + x[2]);
        b.disabled = x[1] < 0 ? i === 0 : i === S.codes.length - 1;
        li.appendChild(b);
      });
      var del = button("×", "st-btn2", function () { S.codes = S.codes.filter(function (c) { return c !== code; }); save(); });
      del.setAttribute("aria-label", "從關注移除 " + nm);
      ul.appendChild(add(li, del));
    });
    return ul;
  }

  function freqField() {
    var sel = el("select", "st-in");
    [5, 15, 30, 60].forEach(function (m) { var o = el("option", null, "每 " + m + " 分鐘"); o.value = m; sel.appendChild(o); });
    sel.value = String(S.every);
    sel.addEventListener("change", function () { S.every = parseInt(sel.value, 10); save(); });
    return add(el("label", "ov-freq"), el("span", null, "盤中更新頻率"), sel);
  }

  function move(i, d) {
    var j = i + d, c = S.codes.slice(), t = c[i];
    if (j < 0 || j >= c.length) return;
    c[i] = c[j]; c[j] = t;
    S.codes = c;
    save();
  }

  function save() {
    render();
    D.save("watch", { codes: S.codes, quote_every: S.every }).then(function (j) {
      err.textContent = "";
      S.codes = j.watch.codes; S.every = j.watch.quote_every;
    }).catch(function (e) { err.textContent = "存檔失敗：" + e.message; });
  }

  form.addEventListener("submit", function (e) {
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
    if (S.codes.length > FOLD) S.allW = true;      // 新加的排在最後，展開才看得到
    input.value = "";
    err.textContent = "";
    save();
  });

  $("wAddTg").addEventListener("click", function () {
    var on = form.classList.toggle("on");
    $("wAddTg").setAttribute("aria-expanded", on ? "true" : "false");
    if (on) input.focus();
  });
  $("addBtn").addEventListener("click", function () { window.StocksHoldSheet.open(null); });

  /** 從長線／短線／詳細頁按「記錄買進」過來：?add=代號&h=long|short；#watch＝捲到關注清單 */
  function fromUrl() {
    var q = new URLSearchParams(location.search), c = q.get("add");
    if (location.hash === "#watch") $("watch").scrollIntoView({ block: "start" });
    if (!c) return;
    history.replaceState(null, "", location.pathname);
    window.StocksHoldSheet.open(null, { code: c.toUpperCase(), h: q.get("h") });
  }

  window.StocksHoldSheet.init(S, render);
  load();
})();
