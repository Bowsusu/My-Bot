// 家人版「我的股票」（S-家人簡化版）：
// 首屏只留三區：① 我關注的股票（持股＋關注合併，不顯示成本／賺賠／停利停損）、② 現在的狀況（統一訊號藍卡，最多 2 則＋展開）、③ 最近配息。
// 頂列收「查股票」「☰ 更多」（螢幕恆亮、更新頻率、長線／短線／怎麼用收進更多）；成本、賺賠與編輯／移除移至個股詳細頁。
(function (root) {
  "use strict";

  function numVal(v) { return typeof v === "number" && isFinite(v) ? v : null; }
  function mdText(iso) {
    var p = String(iso || "").split("-");
    return p.length >= 3 ? (+p[1]) + "/" + (+p[2]) : String(iso || "");
  }
  function prevWeekdayFallback(iso) {
    var d = new Date(iso + "T00:00:00");
    if (isNaN(d.getTime())) return iso;
    do { d.setDate(d.getDate() - 1); } while (d.getDay() === 0 || d.getDay() === 6);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function numTrim(v) { return String(Math.round(v * 10000) / 10000); }

  function taiwanToday() { return new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); }

  /** 休市日電腦照樣會抓價，但抓到的是上一個交易日的價格：每一檔的價格與漲跌都和收盤快照一樣，就是沒有新成交 */
  function noNewTrade(quotes, byCode) {
    var items = (quotes && quotes.items) || {}, moved = false;
    var codes = Object.keys(items).filter(function (c) { return byCode && byCode[c]; });
    var same = codes.every(function (c) {
      var q = items[c], s = byCode[c];
      if (s.chg) moved = true;
      return q.p === s.close && q.chg === s.chg;
    });
    return same && moved;   // 全部平盤時分不出來，照舊當盤中
  }

  function headerTimeText(quotes, marketDate, byCode) {
    var live = quotes && quotes.at && (!marketDate || String(quotes.at).slice(0, 10) > marketDate);
    if (live && marketDate && noNewTrade(quotes, byCode)) {
      var off = String(quotes.at).slice(0, 10) === taiwanToday() && String(quotes.at).slice(11, 16) >= "09:30";
      return String(marketDate).slice(5).replace("-", "/") + " 收盤" + (off ? "（今天休市）" : "");
    }
    if (live) return "盤中 " + String(quotes.at).slice(11, 16) + " 更新";
    if (marketDate) return String(marketDate).slice(5).replace("-", "/") + " 收盤";
    return "家人版";
  }

  /** 合併持股與關注清單成同一份清單（去重、保有順序，同一代號多筆買進全收進 holds） */
  function mergeStocks(holdingsItems, watchCodes) {
    var holdsByCode = {};
    (holdingsItems || []).forEach(function (h) {
      if (!h || !h.code) return;
      if (!holdsByCode[h.code]) holdsByCode[h.code] = [];
      holdsByCode[h.code].push(h);
    });
    var seen = {}, out = [];
    (watchCodes || []).forEach(function (c) {
      if (!c || seen[c]) return;
      seen[c] = true;
      var list = holdsByCode[c] || [];
      out.push({ code: c, hold: list[0] || null, holds: list });
    });
    (holdingsItems || []).forEach(function (h) {
      if (!h || !h.code || seen[h.code]) return;
      seen[h.code] = true;
      var list = holdsByCode[h.code] || [h];
      out.push({ code: h.code, hold: list[0] || null, holds: list });
    });
    return out;
  }

  /** 將同代號多筆持股合併成一筆總計（總股數與加權平均成本，供個股頁一次算出總張數與總損益） */
  function combineHoldings(holds) {
    var list = (holds || []).filter(function (h) { return h && h.shares > 0; });
    if (!list.length) return (holds && holds[0]) || null;
    if (list.length === 1) return list[0];
    var totalShares = 0, totalCost = 0;
    list.forEach(function (h) {
      totalShares += h.shares;
      totalCost += (numVal(h.price) || 0) * h.shares;
    });
    var first = list[0];
    return {
      id: first.id,
      code: first.code,
      name: first.name,
      date: first.date,
      horizon: first.horizon,
      shares: totalShares,
      price: totalShares > 0 ? totalCost / totalShares : first.price,
      rules: {},
      count: list.length
    };
  }

  /** 單列漲跌：盤中報價優先交給 HoldingsCore.change()（只有 pct 時會反推漲跌元） */
  function rowChange(code, stock, quotes, marketDate, H) {
    if (H && typeof H.change === "function") return H.change(code, stock, quotes, marketDate);
    var np = H && typeof H.nowPrice === "function" ? H.nowPrice(code, stock, quotes, marketDate) : null;
    if (!np) return { chg: null, pct: null };
    var q = np.src === "intraday" ? quotes && quotes.items && quotes.items[code] : null;
    return q
      ? { chg: numVal(q.chg), pct: numVal(q.pct) }
      : { chg: numVal(stock && stock.chg), pct: numVal(stock && stock.chg_pct) };
  }

  /** 合併到價提醒與止跌／轉強訊號，全部輸出統一格式的純白話項目（不含成本／賺賠） */
  function buildStatusItems(holdingsItems, watchCodes, alerts, signals, byCode, H, fmtFn) {
    var out = [], mine = {};
    (watchCodes || []).forEach(function (c) { if (c) mine[c] = true; });
    (holdingsItems || []).forEach(function (h) {
      if (h && h.code) mine[h.code] = true;
      if (!h || !H || typeof H.fired !== "function") return;
      var a = H.fired(h, alerts);
      if (!a) return;
      var s = byCode && byCode[h.code];
      var name = h.name || (s && s.name) || h.code;
      var tSuffix = a.at ? "・" + String(a.at).slice(11, 16) : "";
      var rules = h.rules || {};
      var target = a.kind === "sl" ? rules.sl : a.kind === "tp" ? rules.tp : null;
      var title = a.kind === "sl"
        ? (numVal(target) != null && a.price != null && a.price !== target
          ? name + "跌到 " + fmtFn(a.price) + " 元了（已達停損價 " + fmtFn(target) + " 元）"
          : name + "跌到你設的 " + fmtFn(numVal(target) != null ? target : a.price) + " 元了")
        : a.kind === "ma"
          ? name + "跌破你設的均線（" + fmtFn(a.price) + " 元）"
          : (numVal(target) != null && a.price != null && a.price !== target
            ? name + "漲到 " + fmtFn(a.price) + " 元了（已達停利價 " + fmtFn(target) + " 元）"
            : name + "漲到你設的 " + fmtFn(numVal(target) != null ? target : a.price) + " 元了");
      out.push({
        type: "alert",
        code: h.code,
        label: "到價提醒",
        title: title,
        sub: "要不要賣由你決定" + tSuffix,
        short: name + "到價提醒"
      });
    });
    ((signals && signals.items) || []).forEach(function (g) {
      if (!g || !mine[g.code] || (g.kind !== "rb" && g.kind !== "up")) return;
      var s = byCode && byCode[g.code];
      var name = (s && s.name) || g.n || g.code;
      if (g.kind === "rb") {
        var downTxt = g.down ? "連跌 " + g.down + " 天後，" : "跌了幾天後，";
        out.push({
          type: "sig",
          code: g.code,
          label: "可能止跌",
          title: name + downTxt + "今天漲回來了",
          sub: "只是參考，不是買賣建議",
          short: name + "可能止跌"
        });
      } else {
        out.push({
          type: "sig",
          code: g.code,
          label: "走勢轉強",
          title: name + "站回月線，最近走勢轉強",
          sub: "只是參考，不是買賣建議",
          short: name + "走勢轉強"
        });
      }
    });
    return out;
  }

  /** 從關注清單取出今天起 0～30 天內即將除權息項目，依日期由近到遠排序 */
  function buildExdivItems(mergedList, byCode, Exdiv, todayIso) {
    var out = [];
    var todayMs = Date.parse(todayIso || taiwanToday());
    (mergedList || []).forEach(function (row) {
      var s = byCode && byCode[row.code];
      if (!s || !s.exdiv || !s.exdiv.d) return;
      var e = s.exdiv;
      var days = Math.round((Date.parse(e.d) - todayMs) / 864e5);
      if (!isFinite(days) || days < 0 || days > 30) return;
      var title = e.k === "權" ? "除權" : e.k === "權息" ? "除權息" : "配息";
      var amt = numVal(e.cash) != null
        ? "，每股 " + numTrim(e.cash) + " 元"
        : numVal(e.stk) != null
          ? "，每股配 " + numTrim(e.stk) + " 股"
          : "（金額待公告）";
      var lastIso = Exdiv && typeof Exdiv.prevWeekday === "function" ? Exdiv.prevWeekday(e.d) : prevWeekdayFallback(e.d);
      out.push({
        code: row.code,
        date: e.d,
        main: (s.name || row.code) + " " + mdText(e.d) + " " + title + amt,
        sub: mdText(lastIso) + " 收盤時還持有才領得到"
      });
    });
    out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return out;
  }

  root.FamilyStockCore = {
    headerTimeText: headerTimeText,
    mergeStocks: mergeStocks,
    combineHoldings: combineHoldings,
    rowChange: rowChange,
    buildStatusItems: buildStatusItems,
    buildExdivItems: buildExdivItems
  };

  if (typeof document === "undefined" || !document.getElementById("mine")) return;

  var D = root.StocksData, U = root.StocksUI, H = root.HoldingsCore, A = root.StocksAdvice, C = root.StocksCore;
  var el = U.el, add = U.add;
  var S = { market: null, byCode: {}, user: null, showAllStocks: false, showAllSig: false, showAllDiv: false };
  var $ = function (id) { return document.getElementById(id); };

  function fmt(v, d) { return C.fmt(v, d); }

  function items() { return (S.user.holdings && S.user.holdings.items) || []; }
  function codes() { return (S.user.watch && S.user.watch.codes) || []; }
  function md() { return S.market && S.market.date; }

  function load() {
    return Promise.all([D.market().catch(function () { return {}; }), D.user()]).then(function (x) {
      S.market = x[0].market || null;
      S.byCode = {};
      if (S.market) S.market.stocks.forEach(function (s) { S.byCode[s.code] = s; });
      S.user = x[1];
      render();
    }).catch(function (e) {
      $("mine").textContent = "";
      $("mine").appendChild(el("div", "fam-msg", "讀取失敗：" + e.message));
    });
  }

  function render() {
    var d = md();
    $("when").textContent = headerTimeText(S.user.quotes, d, S.byCode);
    var every = (S.user.watch && S.user.watch.quote_every) || 15;
    if ($("freq")) $("freq").value = String(every);

    var merged = mergeStocks(items(), codes());
    renderWatchList(merged);
    renderStatus();
    renderDividends(merged);
  }

  function renderWatchList(merged) {
    var meta = $("watchMeta");
    meta.textContent = "";
    if (merged.length) {
      meta.appendChild(document.createTextNode(merged.length + " 檔"));
      meta.appendChild(el("span", "fam-hide-m", "・點一下看詳細"));
    }
    var box = $("mine");
    box.textContent = "";
    if (!merged.length) {
      box.appendChild(el("div", "fam-empty", "還沒有關注的股票。按下面「＋ 加一檔股票」加進來，或按右上角「查股票」先看看。"));
      return;
    }
    var limit = 6;
    var visible = (!S.showAllStocks && merged.length > limit) ? merged.slice(0, limit) : merged;
    var list = el("div", "fam-list");
    visible.forEach(function (entry) { list.appendChild(stockRow(entry.code, entry.hold, entry.holds)); });
    box.appendChild(list);
    if (merged.length > limit) {
      var toggle = el("button", "fam-more fam-more-list", S.showAllStocks ? "收合清單" : "看全部 " + merged.length + " 檔 ›");
      toggle.type = "button";
      toggle.addEventListener("click", function () { S.showAllStocks = !S.showAllStocks; renderWatchList(merged); });
      box.appendChild(toggle);
    }
  }

  function stockRow(code, h, holds) {
    var list = holds && holds.length ? holds : (h ? [h] : []);
    var s = S.byCode[code];
    var np = H.nowPrice(code, s, S.user.quotes, md());
    var c = rowChange(code, s, S.user.quotes, md(), H);
    var chg = c.chg, pct = c.pct;
    var ref = chg != null ? chg : pct;
    var cls = ref > 0 ? "up" : ref < 0 ? "down" : "flat";
    var name = (s && s.name) || (h && h.name) || (S.user.quotes && S.user.quotes.items && S.user.quotes.items[code] && S.user.quotes.items[code].n) || code;

    var row = el("button", "fam-row");
    row.type = "button";
    var left = el("div", "fam-row-l");
    left.appendChild(el("span", "fam-row-name", name));
    left.appendChild(el("span", "fam-row-code fam-hide-m", code));
    if (list.length) left.appendChild(el("span", "fam-tag", list.length > 1 ? "我有買 " + list.length + " 筆" : "我有買"));

    var right = el("div", "fam-row-r");
    right.appendChild(el("span", "fam-row-px", np ? fmt(np.p) : "—"));
    var chgTxt = chg == null && pct == null
      ? "—"
      : chg == null
        ? (pct > 0 ? "▲ " : pct < 0 ? "▼ " : "") + fmt(Math.abs(pct), 1) + "%"
        : (chg > 0 ? "▲ " : chg < 0 ? "▼ " : "") + fmt(Math.abs(chg)) + (pct != null ? "（" + fmt(Math.abs(pct), 1) + "%）" : "");
    right.appendChild(el("span", "fam-row-chg " + cls, chgTxt));

    add(row, left, right, el("span", "fam-row-go", "›"));
    row.addEventListener("click", function () {
      if (s) openStock(code, list);
      else if (list.length > 1) openLotPickerSheet(list);
      else if (h) openSheet({ hold: h });
      else openMissingWatchSheet(code, name);
    });
    return row;
  }

  function renderStatus() {
    var box = $("alerts");
    box.textContent = "";
    var list = buildStatusItems(items(), codes(), S.user.alerts, S.user.signals, S.byCode, H, fmt);
    $("statusMeta").textContent = list.length ? list.length + " 則" : "";
    if (!list.length) {
      var empty = el("div", "fam-empty-card");
      add(empty, el("p", "fam-empty-m", "今天沒有特別的提醒或訊號"), el("div", "fam-empty-s", "有到價或止跌／轉強狀況時會顯示在這裡"));
      box.appendChild(empty);
      return;
    }
    var visible = S.showAllSig ? list : list.slice(0, 2);
    visible.forEach(function (it) {
      var card = el("button", "fam-sig");
      card.type = "button";
      card.setAttribute("role", it.type === "alert" ? "alert" : "status");
      add(card, el("span", "fam-sig-lb", it.label), el("p", "fam-sig-m", it.title), el("div", "fam-sig-s", it.sub));
      card.addEventListener("click", function () { openStock(it.code); });
      box.appendChild(card);
    });
    if (list.length > 2) {
      var rest = list.slice(2);
      var txt = S.showAllSig
        ? "收合其他 " + rest.length + " 則"
        : "還有 " + rest.length + " 則：" + rest[0].short + (rest.length > 1 ? " 等" : "") + " ›";
      var more = el("button", "fam-more", txt);
      more.type = "button";
      more.addEventListener("click", function () { S.showAllSig = !S.showAllSig; renderStatus(); });
      box.appendChild(more);
    }
  }

  function renderDividends(merged) {
    var box = $("divCard");
    box.textContent = "";
    var list = buildExdivItems(merged, S.byCode, root.StocksExdiv, taiwanToday());
    $("divMeta").textContent = list.length > 1 ? list.length + " 檔" : "";
    if (!list.length) {
      var empty = el("div", "fam-div-card is-empty");
      add(empty, el("p", "fam-div-m", "最近 30 天內沒有要除權息"), el("div", "fam-div-s", "你關注的股票有即將配息時，會提醒你哪天前要持有"));
      box.appendChild(empty);
      return;
    }
    var visible = S.showAllDiv ? list : list.slice(0, 1);
    visible.forEach(function (it) {
      var card = el("button", "fam-div-card");
      card.type = "button";
      add(card, el("p", "fam-div-m", it.main), el("div", "fam-div-s", it.sub));
      card.addEventListener("click", function () { openStock(it.code); });
      box.appendChild(card);
    });
    if (list.length > 1) {
      var rest = list.length - 1;
      var more = el("button", "fam-more", S.showAllDiv ? "收合其他配息" : "還有 " + rest + " 檔即將配息 ›");
      more.type = "button";
      more.addEventListener("click", function () { S.showAllDiv = !S.showAllDiv; renderDividends(merged); });
      box.appendChild(more);
    }
  }

  function saveWatch(list) {
    var every = (S.user.watch && S.user.watch.quote_every) || 15;
    return D.save("watch", { codes: list, quote_every: every }).then(function (j) { S.user.watch = j.watch; });
  }
  function saveHoldings(list) {
    return D.save("holdings", { items: list }).then(function (j) { S.user.holdings = j.holdings; });
  }

  // ---- 個股詳細頁（沿用共用 StocksDetail，傳入 onEdit；同代號多筆持股在頁內列出各筆編輯）----
  function openStock(code, holdsArg) {
    var s = S.byCode[code];
    if (!s) return;
    var holds = Array.isArray(holdsArg) ? holdsArg.slice() : (holdsArg ? [holdsArg] : []);
    if (!holds.length) items().forEach(function (h) { if (h.code === code) holds.push(h); });
    var hold = combineHoldings(holds);
    var side = hold && hold.horizon === "short" ? "short" : "long";
    var np = H.nowPrice(code, s, S.user.quotes, md());
    var c = rowChange(code, s, S.user.quotes, md(), H);
    root.StocksDetail.open({
      r: { s: s },
      side: side,
      hold: hold,
      px: np && np.p,
      dayChg: c && (c.pct != null ? c.pct : c.chg),
      cardOpts: {
        watched: function () { return codes().indexOf(code) >= 0; },
        onWatch: function (x, btn) {
          if (codes().indexOf(code) >= 0) {
            if (btn.dataset.sure !== "1") {
              btn.dataset.sure = "1";
              btn.textContent = "再按一次移除關注";
              return;
            }
            btn.disabled = true;
            saveWatch(codes().filter(function (c) { return c !== code; })).then(function () {
              btn.dataset.sure = "";
              btn.textContent = "加入關注";
              btn.disabled = false;
              render();
            }).catch(function (e) { btn.textContent = "沒移除：" + e.message; btn.disabled = false; });
            return;
          }
          btn.disabled = true;
          saveWatch(codes().concat([code])).then(function () {
            btn.textContent = "已在關注";
            btn.disabled = false;
            render();
          }).catch(function (e) { btn.textContent = "沒加成功：" + e.message; btn.disabled = false; });
        },
        buyHref: function () { return "/family/stocks/?add=" + encodeURIComponent(code) + "&h=" + side; },
        onEdit: holds.length > 1
          ? function () { setTimeout(function () { openLotPickerSheet(holds); }, 40); }
          : (holds.length === 1 ? function (h) { setTimeout(function () { openSheet({ hold: h }); }, 40); } : null)
      }
    });

    if (holds.length > 1) {
      var mineSec = document.querySelector(".sd-wrap .sd-mine");
      if (mineSec) {
        Array.prototype.slice.call(mineSec.querySelectorAll("p, button.st-btn2")).forEach(function (n) { n.remove(); });
        var lotsBox = el("div", "fam-lots");
        holds.forEach(function (lot, idx) {
          var row = el("div", "fam-lot");
          var info = el("div", "fam-lot-info");
          var rules = H.ruleChips(lot, s);
          var desc = "第 " + (idx + 1) + " 筆：" + H.qtyText(lot.shares) + "・買在 " + fmt(lot.price) + " 元";
          info.appendChild(el("div", "fam-lot-main", desc));
          if (rules.length) info.appendChild(el("div", "fam-lot-sub", "提醒：" + rules.join("、")));
          var editBtn = el("button", "fam-lot-btn", "編輯／刪除");
          editBtn.type = "button";
          editBtn.addEventListener("click", function () {
            root.StocksDetail.close();
            setTimeout(function () { openSheet({ hold: lot }); }, 40);
          });
          add(row, info, editBtn);
          lotsBox.appendChild(row);
        });
        mineSec.appendChild(lotsBox);
      }
    }
  }

  function openLotPickerSheet(holds) {
    closeSheet();
    sheet = el("div");
    var bg = el("div", "fam-sheet-bg");
    bg.addEventListener("click", closeSheet);
    var box = el("div", "fam-sheet");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    var name = (holds[0] && (holds[0].name || holds[0].code)) || "";
    add(box, el("h2", null, "要修改哪一筆？" + (name ? "（" + name + "）" : "")));
    holds.forEach(function (lot, idx) {
      var b = el("button", "fam-btn", "第 " + (idx + 1) + " 筆：" + H.qtyText(lot.shares) + "・買在 " + fmt(lot.price) + " 元");
      b.type = "button";
      b.addEventListener("click", function () { openSheet({ hold: lot }); });
      box.appendChild(b);
    });
    var cancel = el("button", "fam-btn s", "取消");
    cancel.type = "button";
    cancel.addEventListener("click", closeSheet);
    box.appendChild(cancel);
    add(sheet, bg, box);
    document.body.appendChild(sheet);
    cancel.focus();
  }

  // ---- 加一檔／修改（底部彈出）----
  var sheet = null;
  function closeSheet() { if (sheet) { sheet.remove(); sheet = null; } }
  function num(v) { var n = parseFloat(String(v).replace(/,/g, "")); return isFinite(n) && n > 0 ? n : null; }

  function openMissingWatchSheet(code, name) {
    closeSheet();
    sheet = el("div");
    var bg = el("div", "fam-sheet-bg");
    bg.addEventListener("click", closeSheet);
    var box = el("div", "fam-sheet");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    var del = el("button", "fam-btn d", "從關注清單移除");
    var cancel = el("button", "fam-btn s", "關閉");
    del.type = cancel.type = "button";
    cancel.addEventListener("click", closeSheet);
    del.addEventListener("click", function () {
      saveWatch(codes().filter(function (c) { return c !== code; })).then(function () { closeSheet(); render(); });
    });
    add(sheet, bg, add(box, el("h2", null, name + " " + code), el("p", "fam-hint", "這檔目前還沒有市場資料，收盤後會更新。"), add(el("div", "fam-btns"), del, cancel)));
    document.body.appendChild(sheet);
    cancel.focus();
  }

  function openSheet(o) {
    closeSheet();
    o = o || {};
    var h = o.hold || null, code = h ? h.code : o.code || "", mode = h ? "buy" : "";
    sheet = el("div");
    var bg = el("div", "fam-sheet-bg");
    bg.addEventListener("click", closeSheet);
    var box = el("div", "fam-sheet");
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    var title = el("h2", null, h ? "修改：" + (h.name || h.code) : "加一檔股票");
    var err = el("p", "fam-err");
    err.setAttribute("role", "alert");
    add(sheet, bg, add(box, title));

    var picked = el("div", "fam-hint");
    if (!h) {
      var inp = el("input");
      inp.type = "search";
      inp.placeholder = "代號或名稱，如 2330";
      var pick = el("div", "pick");
      var lb = add(el("label"), el("span", null, "哪一檔？"), inp);
      inp.addEventListener("input", function () {
        pick.textContent = "";
        if (!S.market || inp.value.trim().length < 1) return;
        C.find(S.market.stocks, inp.value).slice(0, 8).forEach(function (s) {
          var b = el("button", null, s.name + " " + s.code);
          b.type = "button";
          b.addEventListener("click", function () { choose(s.code); pick.textContent = ""; inp.value = ""; });
          pick.appendChild(b);
        });
      });
      add(box, lb, pick, picked);
    }

    var choice = el("div", "fam-choice");
    var bBuy = el("button", null, "💰 我買了"), bWatch = el("button", null, "👀 只是想看看");
    bBuy.type = bWatch.type = "button";
    add(choice, bBuy, bWatch);
    if (!h) box.appendChild(choice);

    var fPrice = el("input"), fQty = el("input"), fUnit = el("select"), fTp = el("input"), fSl = el("input");
    [fPrice, fQty, fTp, fSl].forEach(function (x) { x.inputMode = "decimal"; });
    [["lot", "張"], ["share", "股（零股）"]].forEach(function (u) {
      var op = el("option", null, u[1]); op.value = u[0]; fUnit.appendChild(op);
    });
    var buyBox = add(el("div"),
      add(el("label"), el("span", null, "買進價格（每股幾元）"), fPrice),
      add(el("div", "row"), add(el("label"), el("span", null, "買了多少"), fQty), add(el("label"), el("span", null, "單位"), fUnit)),
      add(el("div", "row"), add(el("label"), el("span", null, "停利價（可不填）"), fTp), add(el("label"), el("span", null, "停損價（可不填）"), fSl)),
      el("p", "fam-hint", "停利價：漲到這個價格提醒你；停損價：跌到這個價格提醒你。碰到時會出現在「現在的狀況」裡（只提醒一次）。"));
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
      if (h.shares % 1000 === 0) { fQty.value = String(h.shares / 1000); fUnit.value = "lot"; }
      else { fQty.value = String(h.shares); fUnit.value = "share"; }
      if (h.rules && h.rules.tp) fTp.value = String(h.rules.tp);
      if (h.rules && h.rules.sl) fSl.value = String(h.rules.sl);
      setMode("buy");
    } else if (code) {
      choose(code);
      setMode(o.buy ? "buy" : "");
    }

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
      var rec = {
        id: h ? h.id : "",
        code: code,
        name: (s && s.name) || (h && h.name) || "",
        date: h ? h.date : new Date().toISOString().slice(0, 10),
        price: price,
        shares: shares,
        horizon: h ? h.horizon : (o.side === "short" ? "short" : "long"),
        note: h ? h.note : "",
        rules: { tp: tp, sl: sl, ma: h && h.rules ? h.rules.ma : null }
      };
      var list = h ? items().map(function (x) { return x.id === h.id ? rec : x; }) : items().concat([rec]);
      save.disabled = true;
      saveHoldings(list).then(function () { closeSheet(); render(); })
        .catch(function (e) { save.disabled = false; err.textContent = "沒存成功：" + e.message; });
    });
    document.body.appendChild(sheet);
    (h ? fPrice : box.querySelector("input") || save).focus();
  }

  // ---- 頂列「查股票」＋「☰ 更多」選單 ----
  function toggleSearch(open) {
    var wrap = $("famSearchWrap"), btn = $("btnSearch");
    var show = typeof open === "boolean" ? open : wrap.hidden;
    if (show) toggleMenu(false);
    wrap.hidden = !show;
    btn.setAttribute("aria-expanded", String(show));
    if (show) {
      $("famQ").focus();
    } else {
      $("famPick").textContent = "";
      $("famQ").value = "";
    }
  }

  function toggleMenu(open) {
    var wrap = $("famMenuWrap"), btn = $("btnMenu");
    var show = typeof open === "boolean" ? open : wrap.hidden;
    if (show) toggleSearch(false);
    wrap.hidden = !show;
    btn.setAttribute("aria-expanded", String(show));
    if (show) $("btnMenuClose").focus();
  }

  function search() {
    var q = $("famQ").value.trim(), pick = $("famPick");
    pick.textContent = "";
    if (!q || !S.market) return;
    var hits = C.find(S.market.stocks, q).slice(0, 8);
    if (!hits.length) {
      pick.appendChild(el("p", "fam-note", "找不到「" + q + "」，試試 4 碼代號（例如 2330）或公司簡稱。"));
      return;
    }
    if (hits.length === 1) {
      toggleSearch(false);
      openStock(hits[0].code);
      return;
    }
    pick.appendChild(el("p", "fam-note", "找到幾檔，點一個："));
    hits.forEach(function (h) {
      var b = el("button", null, h.name + " " + h.code);
      b.type = "button";
      b.addEventListener("click", function () { toggleSearch(false); openStock(h.code); });
      pick.appendChild(b);
    });
  }

  $("btnSearch").addEventListener("click", function () { toggleSearch(); });
  $("btnSearchClose").addEventListener("click", function () { toggleSearch(false); $("btnSearch").focus(); });
  $("famSearch").addEventListener("submit", function (e) { e.preventDefault(); search(); });

  $("btnMenu").addEventListener("click", function () { toggleMenu(); });
  $("btnMenuClose").addEventListener("click", function () { toggleMenu(false); $("btnMenu").focus(); });
  $("famMenuBg").addEventListener("click", function () { toggleMenu(false); $("btnMenu").focus(); });

  $("addBtn").addEventListener("click", function () { openSheet({}); });
  $("freq").addEventListener("change", function () {
    var v = parseInt($("freq").value, 10);
    D.save("watch", { codes: codes(), quote_every: v }).then(function (j) { S.user.watch = j.watch; render(); });
  });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (sheet) closeSheet();
    else if (!$("famMenuWrap").hidden) { toggleMenu(false); $("btnMenu").focus(); }
    else if (!$("famSearchWrap").hidden) { toggleSearch(false); $("btnSearch").focus(); }
  });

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
})(typeof window !== "undefined" ? window : globalThis);
