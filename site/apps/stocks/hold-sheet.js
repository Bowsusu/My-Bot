// 記錄買進／編輯／刪除持股的彈出視窗（總覽頁用）。持股存在工作艙 KV（PUT /api/stocks/holdings），不進 repo。
// 用法：StocksHoldSheet.init(S, saved) → StocksHoldSheet.open(持股或 null, {code, h})。S 要有 market、byCode、items；存好後呼叫 saved()。
(function () {
  "use strict";
  var D = window.StocksData, U = window.StocksUI, H = window.HoldingsCore;
  var el = U.el, add = U.add;
  var MA_CHOICES = [5, 20, 60, 240];        // 收盤快照有算的均線
  var S = null, saved = function () {};

  function money(v) { return v == null ? "—" : Math.round(v).toLocaleString("en-US"); }

  var sheet = document.getElementById("sheet"), bg = document.getElementById("sheetBg"), lastFocus = null;

  function closeSheet() {
    sheet.hidden = true; bg.hidden = true;
    document.documentElement.classList.remove("st-lock");
    if (lastFocus) lastFocus.focus();
  }
  bg.addEventListener("click", closeSheet);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !sheet.hidden) closeSheet(); });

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
        saved();
      }).catch(function (e) { btn.disabled = false; err.textContent = "存檔失敗：" + e.message; });
    }
  }

  window.StocksHoldSheet = { init: function (state, onSaved) { S = state; saved = onSaved; }, open: openSheet };
})();
