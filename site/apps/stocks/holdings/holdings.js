// 我的持股頁（設計稿 Holdings、AddHolding artboard）：總損益、每筆持股損益與提醒規則、「已觸發」標示、記錄買進／編輯／刪除。
// 持股存在工作艙 KV（PUT /api/stocks/holdings），不進 repo；私人電腦用同一份資料檢查停利停損並傳 Telegram（只提醒一次）。
(function () {
  "use strict";
  var C = window.StocksCore, D = window.StocksData, U = window.StocksUI, H = window.HoldingsCore;
  var el = U.el, add = U.add;
  var MA_CHOICES = [5, 20, 60, 240];        // 收盤快照有算的均線
  var S = { market: null, byCode: {}, items: [], quotes: null, alerts: null, watch: null };
  var list = document.getElementById("list"), sum = document.getElementById("sum"), when = document.getElementById("when");

  function money(v) { return v == null ? "—" : Math.round(v).toLocaleString("en-US"); }
  function signCls(v) { return v > 0 ? "up" : v < 0 ? "down" : "flat"; }
  function arrow(v) { return v > 0 ? "▲ +" : v < 0 ? "▼ −" : ""; }
  function msg(t) { list.textContent = ""; list.appendChild(el("div", "st-msg", t)); }

  function load() {
    Promise.all([D.market().catch(function (e) { return { error: e.message }; }), D.user()]).then(function (res) {
      var m = res[0], u = res[1];
      if (!u.ok) throw new Error(u.error || "讀不到持股");
      S.market = m.market || null;
      S.byCode = {};
      if (S.market) S.market.stocks.forEach(function (s) { S.byCode[s.code] = s; });
      S.items = (u.holdings && u.holdings.items) || [];
      S.quotes = u.quotes; S.alerts = u.alerts; S.watch = u.watch;
      render();
      openFromUrl();
    }).catch(function (e) { msg("讀取失敗：" + e.message + "。稍後再重新整理。"); });
  }

  function headerText() {
    var q = S.quotes, md = S.market && S.market.date;
    if (q && q.at && (!md || String(q.at).slice(0, 10) > md)) {
      var every = (S.watch && S.watch.quote_every) || 30;
      return "股票 · 盤中 " + String(q.at).slice(11, 16) + " 更新・每 " + every + " 分鐘";
    }
    return md ? "股票 · " + md.slice(5).replace("-", "/") + " 收盤資料" : "股票 · 還沒有收盤資料";
  }

  function rows() {
    return S.items.map(function (h) {
      var s = S.byCode[h.code], np = H.nowPrice(h.code, s, S.quotes, S.market && S.market.date);
      return { h: h, s: s, np: np, pl: H.pl(h, np && np.p) };
    });
  }

  function render() {
    when.textContent = headerText();
    var rs = rows();
    renderSum(H.total(rs));
    list.textContent = "";
    list.className = "st-hlist";
    if (!rs.length) {
      list.appendChild(el("div", "st-msg", "還沒有持股。買了之後按上面的「記錄買進」，就能看損益、設停利停損提醒。"));
      return;
    }
    rs.forEach(function (x) { list.appendChild(card(x)); });
  }

  function renderSum(t) {
    sum.hidden = !t;
    if (!t) return;
    sum.textContent = "";
    var big = el("div", "st-big " + signCls(t.amt));
    big.textContent = t.amt == null ? "—" : arrow(t.amt) + money(Math.abs(t.amt));
    if (t.pct != null) add(big, el("small", null, "（" + H.fmtPct(t.pct) + "）"));
    var g = el("div", "st-sum2");
    add(g, add(el("div", "st-stat"), el("span", "st-k", "投入成本"), el("b", null, money(t.cost))),
      add(el("div", "st-stat"), U.label("現在市值", "市值"), el("b", null, money(t.value))));
    add(sum, U.label("目前總損益", "損益"), big, g, el("p", "st-note", "紅色＝賺、綠色＝賠（台股習慣）；未扣手續費與稅。"));
  }

  function card(x) {
    var h = x.h, f = H.fired(h, S.alerts);
    var a = el("article", "st-card st-hold" + (f ? " fired" : ""));
    var left = add(el("div", "st-name"), add(el("h3", null, (h.name || (x.s && x.s.name) || "") + " "), el("span", "code", h.code)),
      el("div", "st-sub2", H.qtyText(h.shares) + "・成本 " + h.price + "・現價 " + (x.np ? x.np.p : "—") + (h.horizon === "short" ? "・短線" : "・長線")));
    var right = el("div", "st-pl " + signCls(x.pl.amt));
    right.textContent = x.pl.amt == null ? "—" : arrow(x.pl.amt) + money(Math.abs(x.pl.amt));
    if (x.pl.pct != null) add(right, el("small", null, "（" + H.fmtPct(x.pl.pct) + "）"));
    add(a, add(el("div", "st-top"), left, right));
    if (f) {
      add(a, add(el("div", "st-fired"), el("b", null, "已觸發" + (H.KIND[f.kind] || "")),
        el("span", null, (f.msg || "") + "・已傳 Telegram，這條不會再提醒")));
    }
    var chips = H.ruleChips(h, x.s);
    if (chips.length) {
      var cw = el("div", "st-rules");
      chips.forEach(function (t) { cw.appendChild(el("span", null, t)); });
      a.appendChild(cw);
    }
    a.appendChild(el("p", "st-note", f ? "有新的買賣或改規則後，提醒會重新開始" : H.statusText(h, x.np && x.np.p, x.s)));
    if (x.s && window.StocksDetail) {
      var A = window.StocksAdvice, side = h.horizon === "short" ? "short" : "long";
      var sm = A.summary(x.s, side, x.np && x.np.p);
      a.appendChild(add(el("div", "st-sum1 " + sm.tone), el("i"), el("span", null, sm.text)));
      if (x.s.exdiv && window.StocksExdiv) a.appendChild(el("div", "st-exline", "💰 " + window.StocksExdiv.tag(x.s.exdiv) + "・點「現在該怎麼辦」看說明"));
      if (x.s.divh && window.StocksDivhist) a.appendChild(el("div", "st-divline", window.StocksDivhist.line(x.s.divh)));
    }
    var b = el("button", "st-btn2", "編輯／賣出");
    b.type = "button";
    b.addEventListener("click", function () { openSheet(h); });
    if (x.s && window.StocksDetail) {
      var go = el("button", "st-btn2 p", "現在該怎麼辦");
      go.type = "button";
      go.addEventListener("click", function () {
        window.StocksDetail.open({ r: { s: x.s }, side: h.horizon === "short" ? "short" : "long", hold: h, px: x.np && x.np.p,
          cardOpts: { buyHref: function (s) { return "/apps/stocks/holdings/?add=" + encodeURIComponent(s.code) + "&h=" + (h.horizon || "long"); } } });
      });
      a.appendChild(add(el("div", "st-btns"), b, go));
    } else a.appendChild(b);
    return a;
  }

  // ---------- 記錄買進／編輯（底部彈出）----------
  var sheet = document.getElementById("sheet"), bg = document.getElementById("sheetBg"), lastFocus = null;

  function closeSheet() {
    sheet.hidden = true; bg.hidden = true;
    document.documentElement.classList.remove("st-lock");
    if (lastFocus) lastFocus.focus();
  }
  bg.addEventListener("click", closeSheet);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !sheet.hidden) closeSheet(); });
  document.getElementById("addBtn").addEventListener("click", function () { openSheet(null); });

  function field(lbl, input, term) {
    return add(el("label", "st-field"), term ? U.label(lbl, term) : el("span", "st-k", lbl), input);
  }
  function input(type, val, ph) {
    var i = el("input", "st-in" + (type === "number" ? " num" : ""));
    i.type = type;
    if (type === "number") { i.step = "any"; i.inputMode = "decimal"; }
    if (val != null) i.value = val;
    if (ph) i.placeholder = ph;
    return i;
  }
  function toggle(lbl, term, on, ctrl) {
    var w = el("div", "st-tg");
    var sw = el("button", "st-sw");
    sw.type = "button"; sw.setAttribute("role", "switch"); sw.setAttribute("aria-label", lbl);
    function set(v) { sw.setAttribute("aria-checked", v ? "true" : "false"); ctrl.disabled = !v; }
    sw.addEventListener("click", function () { set(sw.getAttribute("aria-checked") !== "true"); });
    set(on);
    add(w, U.label(lbl, term), add(el("span", "st-tgr"), ctrl, sw));
    return { node: w, on: function () { return sw.getAttribute("aria-checked") === "true"; }, set: set };
  }

  function openSheet(h, pre) {
    lastFocus = document.activeElement;
    var edit = !!h;
    pre = pre || {};
    var s0 = h ? S.byCode[h.code] : pre.code ? S.byCode[pre.code] : null;
    sheet.textContent = "";
    var top = add(el("div", "st-sh-top"), el("h2", null, edit ? "編輯持股" : "記錄買進"));
    top.firstChild.id = "sheetTitle";
    var cancel = el("button", "st-link", "取消");
    cancel.type = "button";
    cancel.addEventListener("click", closeSheet);
    top.appendChild(cancel);

    var code = input("text", h ? h.code : s0 ? s0.code : "", "輸入代號或名稱，例如 2412、中華電");
    code.setAttribute("list", "stCodes");
    code.autocomplete = "off";
    var dl = el("datalist");
    dl.id = "stCodes";
    if (S.market) S.market.stocks.forEach(function (s) { var o = el("option"); o.value = s.code; o.label = s.name; o.textContent = s.name; dl.appendChild(o); });
    var picked = el("div", "st-k");
    var today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
    var date = input("date", h ? h.date : today);
    var price = input("number", h ? h.price : s0 ? s0.close : "");
    var lots = h ? (h.shares % 1000 === 0 ? h.shares / 1000 : h.shares) : 1;
    var unit = h && h.shares % 1000 !== 0 ? "odd" : "lot";
    var qty = input("number", lots);
    qty.step = "1"; qty.inputMode = "numeric";
    var seg = el("div", "st-seg"), bLot = el("button", null, "張"), bOdd = el("button", null, "股");
    [bLot, bOdd].forEach(function (b) { b.type = "button"; seg.appendChild(b); });
    var costLine = el("span", "st-k");
    var horizon = h ? h.horizon : pre.h === "short" ? "short" : "long";
    var hSeg = el("div", "st-seg"), hL = el("button", null, "長線存股"), hS = el("button", null, "短線");
    [hL, hS].forEach(function (b) { b.type = "button"; hSeg.appendChild(b); });

    var r = (h && h.rules) || {};
    var tpIn = input("number", r.tp), slIn = input("number", r.sl);
    var maSel = el("select", "st-in");
    MA_CHOICES.forEach(function (d) { var o = el("option", null, H.MA_NAME[d] + "（" + d + " 日）"); o.value = d; maSel.appendChild(o); });
    maSel.value = String(r.ma || 60);
    var tTp = toggle("停利：漲到", "停利", r.tp != null, tpIn);
    var tSl = toggle("停損：跌到", "停損", r.sl != null, slIn);
    var tMa = toggle("跌破均線", "均線", !!r.ma, maSel);
    var lvBtn = el("button", "st-lvbtn");
    lvBtn.type = "button";
    var err = el("p", "st-err");
    err.setAttribute("role", "alert");

    function stock() { return S.byCode[code.value.trim().toUpperCase()] || null; }
    function shares() { var q = parseInt(qty.value, 10); return q > 0 ? (unit === "lot" ? q * 1000 : q) : 0; }
    function refresh() {
      var s = stock();
      picked.textContent = s ? s.name + "・" + s.mkt + "・收盤 " + s.close : code.value ? "找不到這個代號（輸入 4～6 碼代號）" : "";
      bLot.setAttribute("aria-pressed", unit === "lot"); bOdd.setAttribute("aria-pressed", unit === "odd");
      hL.setAttribute("aria-pressed", horizon === "long"); hS.setAttribute("aria-pressed", horizon === "short");
      var p = parseFloat(price.value), sh = shares();
      costLine.textContent = (unit === "lot" ? "1 張 = 1,000 股" : "零股") + (p > 0 && sh ? "・成本約 " + money(p * sh) + " 元" : "");
      var lv = s && (horizon === "short" ? s.lv_short : s.lv_long);
      lvBtn.hidden = !lv;
      if (lv) {
        lvBtn.textContent = "";
        add(lvBtn, add(el("span"), document.createTextNode("帶入參考價位"),
          el("small", null, (horizon === "short" ? "短線" : "長線") + "參考：停利 " + lv.tp + "・停損 " + lv.sl + "（依過去價格算的）")), el("b", null, "帶入"));
      }
    }
    code.addEventListener("input", function () {
      var v = code.value.trim();
      if (!S.byCode[v.toUpperCase()] && S.market) {            // 打名稱也可以：完全相同的名稱就換成代號
        var m = S.market.stocks.filter(function (s) { return s.name === v; });
        if (m.length === 1) code.value = m[0].code;
      }
      var s = stock();
      if (s && !edit) price.value = s.close;
      refresh();
    });
    [price, qty].forEach(function (i) { i.addEventListener("input", refresh); });
    bLot.addEventListener("click", function () { unit = "lot"; refresh(); });
    bOdd.addEventListener("click", function () { unit = "odd"; refresh(); });
    hL.addEventListener("click", function () { horizon = "long"; refresh(); });
    hS.addEventListener("click", function () { horizon = "short"; refresh(); });
    lvBtn.addEventListener("click", function () {
      var s = stock(), lv = s && (horizon === "short" ? s.lv_short : s.lv_long);
      if (!lv) return;
      tpIn.value = lv.tp; slIn.value = lv.sl; tTp.set(true); tSl.set(true);
    });

    var save = el("button", "st-btn2 p st-save", "儲存");
    save.type = "button";
    save.addEventListener("click", function () {
      var s = stock(), p = parseFloat(price.value), sh = shares();
      err.textContent = "";
      if (!s) return (err.textContent = "請選一檔股票（輸入代號）");
      if (!(p > 0)) return (err.textContent = "請填買進價格");
      if (!sh) return (err.textContent = "請填數量");
      var tp = tTp.on() ? parseFloat(tpIn.value) : null, sl = tSl.on() ? parseFloat(slIn.value) : null;
      if (tTp.on() && !(tp > 0)) return (err.textContent = "停利價格要填數字，或把停利關掉");
      if (tSl.on() && !(sl > 0)) return (err.textContent = "停損價格要填數字，或把停損關掉");
      if (tp != null && tp <= p) return (err.textContent = "停利價要比買進價高");
      if (sl != null && sl >= p) return (err.textContent = "停損價要比買進價低");
      var item = { id: h ? h.id : "", code: s.code, name: s.name, date: date.value, price: p, shares: sh, horizon: horizon,
        note: h ? h.note : "", rules: { tp: tp, sl: sl, ma: tMa.on() ? parseInt(maSel.value, 10) : null } };
      var next = S.items.slice();
      if (h) next = next.map(function (x) { return x.id === h.id ? item : x; }); else next.push(item);
      persist(next, save);
    });

    add(sheet, el("div", "st-grab"), top, field("股票", code), dl, picked,
      add(el("div", "st-sh2"), field("買進日期", date), field("買進價格（元）", price)),
      add(el("div", "st-field"), el("span", "st-k", "數量"), add(el("div", "st-qty"), qty, seg), costLine),
      add(el("div", "st-field"), el("span", "st-k", "打算長抱還是短線？（參考價位跟著換）"), hSeg),
      lvBtn,
      add(el("div", "st-rulebox"), el("div", "st-k", "什麼時候提醒我（盤中與收盤後檢查，每條只提醒一次）"), tTp.node, tSl.node, tMa.node),
      err, save);
    if (edit) {
      var del = el("button", "st-btn2 st-del", "賣掉了／刪除這筆");
      del.type = "button";
      del.addEventListener("click", function () {
        if (del.getAttribute("data-sure") !== "1") { del.setAttribute("data-sure", "1"); del.textContent = "再按一次確定刪除"; return; }
        persist(S.items.filter(function (x) { return x.id !== h.id; }), del);
      });
      sheet.appendChild(del);
    }
    refresh();
    sheet.hidden = false; bg.hidden = false;
    document.documentElement.classList.add("st-lock");
    (edit ? price : code).focus();

    function persist(next, btn) {
      btn.disabled = true;
      D.save("holdings", { items: next }).then(function (j) {
        btn.disabled = false;
        if (!j.ok) { err.textContent = "存檔失敗：" + (j.error || ""); return; }
        S.items = (j.holdings && j.holdings.items) || next;
        closeSheet();
        render();
      }).catch(function (e) { btn.disabled = false; err.textContent = "存檔失敗：" + e.message; });
    }
  }

  /** 從長線／短線頁按「記錄買進」過來：?add=代號&h=long|short */
  function openFromUrl() {
    var q = new URLSearchParams(location.search), c = q.get("add");
    if (!c) return;
    history.replaceState(null, "", location.pathname);
    openSheet(null, { code: c.toUpperCase(), h: q.get("h") });
  }

  load();
})();
