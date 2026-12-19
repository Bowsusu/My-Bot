// 家人版「我的股票」（Bow 12-17，媽媽用；設計稿 mock-a-full）：上面「我買的」（她的持股）、下面「我在看的」（她的關注），
// 每檔只放價格＋一句白話；碰到停利停損就在最上面大大提醒（只顯示在這頁，不傳 Telegram）。
// 資料走同一組 /api/stocks/*，但家人網址的伺服器只會讀寫「她自己的」那一份（src/features/stocks-family.js）。
(function () {
  "use strict";
  var D = window.StocksData, U = window.StocksUI, H = window.HoldingsCore, A = window.StocksAdvice, C = window.StocksCore;
  var el = U.el, add = U.add;
  var S = { market: null, byCode: {}, user: null };
  var $ = function (id) { return document.getElementById(id); };

  function fmt(v, d) { return C.fmt(v, d); }
  function money(v) { return Math.abs(Math.round(v)).toLocaleString("zh-TW"); }

  function load() {
    return Promise.all([D.market().catch(function () { return {}; }), D.user()]).then(function (x) {
      S.market = x[0].market || null;
      S.byCode = {};
      if (S.market) S.market.stocks.forEach(function (s) { S.byCode[s.code] = s; });
      S.user = x[1];
      render();
    }).catch(function (e) { $("mine").textContent = ""; $("mine").appendChild(el("div", "fam-msg", "讀取失敗：" + e.message)); });
  }

  function items() { return (S.user.holdings && S.user.holdings.items) || []; }
  function codes() { return (S.user.watch && S.user.watch.codes) || []; }
  function md() { return S.market && S.market.date; }

  function render() {
    var q = S.user.quotes, d = md();
    var live = q && q.at && (!d || String(q.at).slice(0, 10) > d);
    $("when").textContent = "家人版 · 這頁的資料只有你自己看得到";
    var every = (S.user.watch && S.user.watch.quote_every) || 15;
    $("freq").value = String(every);
    $("every").textContent = live ? "盤中每 " + every + " 分鐘更新" : "收盤資料";
    $("at").textContent = live ? String(q.at).slice(11, 16) + " 更新" : d ? d.slice(5).replace("-", "/") + " 收盤" : "";
    renderAlerts();
    var box = $("mine");
    box.textContent = "";
    var hs = items(), held = {};
    add(box, add(el("h2", "fam-sec", "💰 我買的 "), el("small", null, hs.length + " 筆")));
    if (!hs.length) box.appendChild(el("div", "fam-empty", "還沒有記錄買的股票。按下面「＋ 加一檔股票」，選「我買了」就可以記下來，碰到你設的停利停損會在最上面提醒你。"));
    hs.forEach(function (h) { held[h.code] = true; box.appendChild(card(h.code, h)); });
    var ws = codes();
    add(box, add(el("h2", "fam-sec", "👀 我在看的 "), el("small", null, "關注 " + ws.length + " 檔")));
    if (!ws.length) box.appendChild(el("div", "fam-empty", "還沒有想看的股票。按「＋ 加一檔股票」選「只是想看看」，或在長線、短線頁按「加入關注」。"));
    ws.forEach(function (c) { box.appendChild(card(c, null)); });
  }

  var KIND = { tp: ["停利提醒", "漲到", "碰到你設的停利價。"], sl: ["停損提醒", "跌到", "碰到你設的停損價。"], ma: ["跌破均線提醒", "跌到", "跌破你設的均線。"] };
  function renderAlerts() {
    var box = $("alerts");
    box.textContent = "";
    items().forEach(function (h) {
      var a = H.fired(h, S.user.alerts);
      if (!a) return;
      var k = KIND[a.kind] || KIND.tp, s = S.byCode[h.code];
      var name = h.name || (s && s.name) || h.code;
      var div = el("div", "fam-alert " + a.kind);
      div.setAttribute("role", "alert");
      add(div, el("span", "ic", "🔔"), add(el("div"), el("span", "t", k[0]),
        el("div", "m", name + " " + k[1] + " " + fmt(a.price) + " 元了"),
        el("div", "s", k[2] + "只是提醒，要不要賣你自己決定。" + (a.at ? "（" + String(a.at).slice(5, 16).replace("T", " ").replace("-", "/") + "）" : ""))));
      box.appendChild(div);
    });
    renderSignals(box);
  }

  // 關注股票的止跌／轉強訊號（Bow 12-19，私人電腦收盤後算好）：藍色卡片，只是參考訊號，不是叫她買
  var SIG = { rb: ["🌱", "止跌訊號", "5 日線"], up: ["📈", "轉強訊號", "月線"] };
  function day(d) { return String(d).slice(5).replace("-", "/"); }
  function renderSignals(box) {
    var list = (S.user.signals && S.user.signals.items) || [], mine = {};
    codes().forEach(function (c) { mine[c] = true; });
    list.forEach(function (g) {
      if (!mine[g.code] || !SIG[g.kind]) return;
      var k = SIG[g.kind], s = S.byCode[g.code];
      var name = (s && s.name) || g.n || g.code;
      var what = g.kind === "rb"
        ? (g.down ? "跌了 " + g.down + " 天後收紅，" : "跌了幾天後收紅，") + "站回 5 日線"
        : "站回月線（最近 20 天的平均價）";
      var div = el("div", "fam-sig " + g.kind);
      div.setAttribute("role", "status");
      var s2 = el("div", "s");
      add(s2, document.createTextNode(day(g.d) + " 收盤 "), el("b", null, fmt(g.p)), document.createTextNode(" 元。"));
      if (g.lo != null && g.hi != null) add(s2, document.createTextNode("參考進場區間 "), el("b", null, fmt(g.lo) + "～" + fmt(g.hi)), document.createTextNode(" 元。"));
      add(div, el("span", "ic", k[0]), add(el("div"), el("span", "t", k[1]), el("div", "m", name + " " + what), s2,
        el("div", "f", "只是用過去價格算的參考訊號，不是叫你買，也不保證會漲。收盤又跌回「" + k[2] + "」下面，這個訊號就不算了。")));
      box.appendChild(div);
    });
  }

  function card(code, h) {
    var s = S.byCode[code];
    var np = H.nowPrice(code, s, S.user.quotes, md());
    var q = S.user.quotes && S.user.quotes.items && S.user.quotes.items[code];
    var intra = np && np.src === "intraday" && q;
    var chg = intra ? q.chg : s ? s.chg : null, pct = intra ? q.pct : s ? s.chg_pct : null;
    var cls = chg > 0 ? "up" : chg < 0 ? "down" : "flat";
    var c = el("div", "fam-card");
    var name = (s && s.name) || (h && h.name) || (q && q.n) || code;
    add(c, add(el("div", "fam-r"), add(el("div"), el("h3", null, name), el("span", "code", code)),
      add(el("div", "fam-px"), el("div", "v", np ? fmt(np.p) : "—"),
        el("div", "g " + cls, chg == null ? "" : (chg > 0 ? "▲ " : chg < 0 ? "▼ " : "") + fmt(Math.abs(chg)) + (pct != null ? "（" + fmt(Math.abs(pct), 1) + "%）" : "")))));
    var side = h && h.horizon === "short" ? "short" : "long";
    if (s) {
      var sm = A.summary(s, side, np && np.p);
      var today = chg > 0 ? "今天上漲，" : chg < 0 ? "今天下跌，" : "今天平盤，";
      var say = el("div", "fam-say tone-" + sm.tone);
      add(say, document.createTextNode(today), el("b", null, sm.text), document.createTextNode("。"));
      c.appendChild(say);
    } else {
      c.appendChild(el("div", "fam-say flat", "還沒有這檔的資料（收盤後會更新）。"));
    }
    if (s && s.divh && window.StocksDivhist) c.appendChild(el("div", "fam-div", window.StocksDivhist.line(s.divh)));
    if (h) {
      var pl = H.pl(h, np && np.p);
      var r = add(el("div", "fam-hold"), el("span", null, "你有 " + H.qtyText(h.shares) + "，買在 " + fmt(h.price)));
      if (pl.amt != null) r.appendChild(el("span", pl.amt > 0 ? "up" : pl.amt < 0 ? "down" : "flat", (pl.amt > 0 ? "賺 " : pl.amt < 0 ? "賠 " : "") + money(pl.amt) + " 元"));
      c.appendChild(r);
      var rules = H.ruleChips(h, s);
      c.appendChild(el("div", "fam-hint", rules.length ? "提醒：" + rules.join("・") : "還沒設停利停損，按「修改」可以設"));
    }
    var btns = el("div", "fam-btns");
    if (s) {
      var more = el("button", "fam-btn", "看更多說明 ›");
      more.type = "button";
      more.addEventListener("click", function () {
        window.StocksDetail.open({ r: { s: s }, side: side, hold: h, px: np && np.p,
          cardOpts: { buyHref: function () { return "/family/stocks/?add=" + encodeURIComponent(code) + "&h=" + side; } } });
      });
      btns.appendChild(more);
    }
    var edit = el("button", "fam-btn s", h ? "修改" : "移除");
    edit.type = "button";
    if (h) edit.addEventListener("click", function () { openSheet({ hold: h }); });
    else edit.addEventListener("click", function () {
      if (edit.dataset.sure !== "1") { edit.dataset.sure = "1"; edit.textContent = "再按一次移除"; edit.classList.add("d"); return; }
      saveWatch(codes().filter(function (x) { return x !== code; })).then(render);
    });
    btns.appendChild(edit);
    c.appendChild(btns);
    return c;
  }

  function saveWatch(list) {
    var every = (S.user.watch && S.user.watch.quote_every) || 15;
    return D.save("watch", { codes: list, quote_every: every }).then(function (j) { S.user.watch = j.watch; });
  }
  function saveHoldings(list) {
    return D.save("holdings", { items: list }).then(function (j) { S.user.holdings = j.holdings; });
  }

  // ---- 加一檔／修改（底部彈出）----
  var sheet = null;
  function closeSheet() { if (sheet) { sheet.remove(); sheet = null; } }
  function num(v) { var n = parseFloat(String(v).replace(/,/g, "")); return isFinite(n) && n > 0 ? n : null; }

  function openSheet(o) {
    closeSheet();
    o = o || {};
    var h = o.hold || null, code = h ? h.code : o.code || "", mode = h ? "buy" : "";
    sheet = el("div");
    var bg = el("div", "fam-sheet-bg");
    bg.addEventListener("click", closeSheet);
    var box = el("div", "fam-sheet");
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
    var title = el("h2", null, h ? "修改：" + (h.name || h.code) : "加一檔股票");
    var err = el("p", "fam-err");
    err.setAttribute("role", "alert");
    add(sheet, bg, add(box, title));

    // 1. 選股票
    var picked = el("div", "fam-hint");
    if (!h) {
      var inp = el("input"); inp.type = "search"; inp.placeholder = "輸入代號或名稱，例如 2330 或 台積電";
      var pick = el("div", "pick");
      var lb = add(el("label"), el("span", null, "哪一檔？"), inp);
      inp.addEventListener("input", function () {
        pick.textContent = "";
        if (!S.market || inp.value.trim().length < 1) return;
        C.find(S.market.stocks, inp.value).slice(0, 8).forEach(function (s) {
          var b = el("button", null, s.name + " " + s.code); b.type = "button";
          b.addEventListener("click", function () { choose(s.code); pick.textContent = ""; inp.value = ""; });
          pick.appendChild(b);
        });
      });
      add(box, lb, pick, picked);
    }
    // 2. 買了／只是看看
    var choice = el("div", "fam-choice");
    var bBuy = el("button", null, "💰 我買了"), bWatch = el("button", null, "👀 只是想看看");
    bBuy.type = bWatch.type = "button";
    add(choice, bBuy, bWatch);
    if (!h) box.appendChild(choice);
    // 3. 買了要填的
    var fPrice = el("input"), fQty = el("input"), fUnit = el("select"), fTp = el("input"), fSl = el("input");
    [fPrice, fQty, fTp, fSl].forEach(function (x) { x.inputMode = "decimal"; });
    [["lot", "張"], ["share", "股（零股）"]].forEach(function (u) { var op = el("option", null, u[1]); op.value = u[0]; fUnit.appendChild(op); });
    var buyBox = add(el("div"),
      add(el("label"), el("span", null, "買進價格（每股幾元）"), fPrice),
      add(el("div", "row"), add(el("label"), el("span", null, "買了多少"), fQty), add(el("label"), el("span", null, "單位"), fUnit)),
      add(el("div", "row"), add(el("label"), el("span", null, "停利價（可不填）"), fTp), add(el("label"), el("span", null, "停損價（可不填）"), fSl)),
      el("p", "fam-hint", "停利價：漲到這個價格提醒你；停損價：跌到這個價格提醒你。碰到時這頁最上面會出現大大的提醒（只提醒一次）。"));
    buyBox.style.display = "none";
    buyBox.style.flexDirection = "column";
    buyBox.style.gap = "10px";
    box.appendChild(buyBox);

    function setMode(m) {
      mode = m;
      bBuy.setAttribute("aria-pressed", String(m === "buy"));
      bWatch.setAttribute("aria-pressed", String(m === "watch"));
      buyBox.style.display = m === "buy" ? "flex" : "none";
    }
    bBuy.addEventListener("click", function () { setMode("buy"); });
    bWatch.addEventListener("click", function () { setMode("watch"); });

    function choose(c) {
      code = c;
      var s = S.byCode[c];
      picked.textContent = s ? "選了：" + s.name + " " + c + "（收盤 " + fmt(s.close) + " 元）" : "選了：" + c;
      if (s && !fPrice.value) fPrice.value = String(s.close);
    }
    if (h) {
      fPrice.value = String(h.price);
      if (h.shares % 1000 === 0) { fQty.value = String(h.shares / 1000); fUnit.value = "lot"; } else { fQty.value = String(h.shares); fUnit.value = "share"; }
      if (h.rules && h.rules.tp) fTp.value = String(h.rules.tp);
      if (h.rules && h.rules.sl) fSl.value = String(h.rules.sl);
      setMode("buy");
    } else if (code) { choose(code); setMode(o.buy ? "buy" : ""); }

    var save = el("button", "fam-btn p", h ? "儲存" : "加進去"), cancel = el("button", "fam-btn s", "取消");
    save.type = cancel.type = "button";
    cancel.addEventListener("click", closeSheet);
    var row = add(el("div", "fam-btns"), save, cancel);
    add(box, err, row);
    if (h) {
      var del = el("button", "fam-btn d", "刪除這筆");
      del.type = "button";
      del.addEventListener("click", function () {
        if (del.dataset.sure !== "1") { del.dataset.sure = "1"; del.textContent = "確定刪除？再按一次"; return; }
        saveHoldings(items().filter(function (x) { return x.id !== h.id; })).then(function () { closeSheet(); render(); })
          .catch(function (e) { err.textContent = "沒刪成功：" + e.message; });
      });
      box.appendChild(del);
    }
    save.addEventListener("click", function () {
      err.textContent = "";
      if (!code) { err.textContent = "先選一檔股票"; return; }
      if (!mode) { err.textContent = "選「我買了」或「只是想看看」"; return; }
      if (mode === "watch") {
        if (codes().indexOf(code) >= 0) { closeSheet(); return; }
        save.disabled = true;
        saveWatch(codes().concat([code])).then(function () { closeSheet(); render(); })
          .catch(function (e) { save.disabled = false; err.textContent = "沒加成功：" + e.message; });
        return;
      }
      var price = num(fPrice.value), qty = num(fQty.value);
      if (!price) { err.textContent = "買進價格要填數字"; return; }
      if (!qty || Math.round(qty) !== qty) { err.textContent = "數量要填整數"; return; }
      var shares = fUnit.value === "lot" ? qty * 1000 : qty;
      var tp = num(fTp.value), sl = num(fSl.value);
      if (tp && tp <= price) { err.textContent = "停利價要比買進價高"; return; }
      if (sl && sl >= price) { err.textContent = "停損價要比買進價低"; return; }
      var s = S.byCode[code];
      var rec = { id: h ? h.id : "", code: code, name: (s && s.name) || (h && h.name) || "", date: h ? h.date : new Date().toISOString().slice(0, 10),
        price: price, shares: shares, horizon: h ? h.horizon : (o.side === "short" ? "short" : "long"), note: h ? h.note : "",
        rules: { tp: tp, sl: sl, ma: h && h.rules ? h.rules.ma : null } };
      var list = h ? items().map(function (x) { return x.id === h.id ? rec : x; }) : items().concat([rec]);
      save.disabled = true;
      saveHoldings(list).then(function () { closeSheet(); render(); })
        .catch(function (e) { save.disabled = false; err.textContent = "沒存成功：" + e.message; });
    });
    document.body.appendChild(sheet);
    (h ? fPrice : box.querySelector("input") || save).focus();
  }

  // ---- 最上面的查股票（媽媽 12-19：搜尋要顯眼）：找到點一下就開詳細頁，裡面可以加入關注或記錄買進 ----
  function openStock(code) {
    var s = S.byCode[code];
    if (!s) return;
    var hold = null;
    items().forEach(function (h) { if (h.code === code && !hold) hold = h; });
    var side = hold && hold.horizon === "short" ? "short" : "long";
    var np = H.nowPrice(code, s, S.user.quotes, md());
    window.StocksDetail.open({ r: { s: s }, side: side, hold: hold, px: np && np.p, cardOpts: {
      watched: function () { return codes().indexOf(code) >= 0; },
      onWatch: function (x, btn) {
        if (codes().indexOf(code) >= 0) { btn.textContent = "已在「我在看的」"; return; }
        btn.disabled = true;
        saveWatch(codes().concat([code])).then(function () { btn.textContent = "已加入「我在看的」"; btn.disabled = false; render(); })
          .catch(function (e) { btn.textContent = "沒加成功：" + e.message; btn.disabled = false; });
      },
      buyHref: function () { return "/family/stocks/?add=" + encodeURIComponent(code) + "&h=" + side; }
    } });
  }
  function search() {
    var q = $("famQ").value.trim(), pick = $("famPick");
    pick.textContent = "";
    if (!q || !S.market) return;
    var hits = C.find(S.market.stocks, q).slice(0, 8);
    if (!hits.length) { pick.appendChild(el("p", "fam-note", "找不到「" + q + "」，試試 4 碼代號（例如 2330）或公司簡稱。")); return; }
    if (hits.length === 1) { $("famQ").value = ""; $("famQ").blur(); openStock(hits[0].code); return; }
    pick.appendChild(el("p", "fam-note", "找到幾檔，點一個："));
    hits.forEach(function (h) {
      var b = el("button", null, h.name + " " + h.code);
      b.type = "button";
      b.addEventListener("click", function () { pick.textContent = ""; $("famQ").value = ""; openStock(h.code); });
      pick.appendChild(b);
    });
  }
  $("famSearch").addEventListener("submit", function (e) { e.preventDefault(); search(); });

  $("addBtn").addEventListener("click", function () { openSheet({}); });
  $("freq").addEventListener("change", function () {
    var v = parseInt($("freq").value, 10);
    D.save("watch", { codes: codes(), quote_every: v }).then(function (j) { S.user.watch = j.watch; render(); });
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeSheet(); });

  // 從長線／短線頁的「記錄買進」過來：?add=代號&h=long|short
  var qs = new URLSearchParams(location.search);
  load().then(function () {
    if (qs.get("add") && S.user) {
      openSheet({ code: qs.get("add").toUpperCase(), buy: true, side: qs.get("h") });
      history.replaceState(null, "", location.pathname);
    }
  });
  // 盤中每 5 分鐘自動重新整理價格（頁面開著才會）
  setInterval(function () {
    var now = new Date(), m = now.getHours() * 60 + now.getMinutes(), wd = now.getDay();
    if (wd >= 1 && wd <= 5 && m >= 540 && m <= 820 && !sheet && !document.querySelector(".sd-wrap")) load();
  }, 5 * 60 * 1000);
})();
