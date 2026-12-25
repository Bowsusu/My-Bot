// 台股個股詳細頁（Bow 12-17）：點精簡卡片打開。手機整頁、電腦右側抽屜；瀏覽器「上一頁」可關閉。
// 內容：一句話總結 →「現在該怎麼辦」（價格尺＋持股中／想進倉／想出倉）→ 常見錯誤提醒 → 走勢、符合度、數字、理由與風險。
// 只用 createElement＋textContent（資料一律當純文字）。所有說明都是依歷史價位計算的參考，不是買賣建議。
(function (root) {
  "use strict";
  var C = root.StocksCore, U = root.StocksUI, A = root.StocksAdvice;
  var el = U.el, add = U.add;
  var box = null, lastFocus = null, onPop = null;

  function section(title, term, cls) {
    var sec = el("section", "sd-sec" + (cls ? " " + cls : ""));
    sec.setAttribute("data-help-host", "");
    add(sec, add(el("h4", "sd-h"), document.createTextNode(title), term ? U.help(term) : null));
    return sec;
  }

  // 價格尺：停損 — 參考進場區間 — 停利，現價一個點
  function ladderBox(lad, ref) {
    if (!lad) return null;
    var w = el("div", "sd-lad");
    w.setAttribute("role", "img");
    w.setAttribute("aria-label", "參考停損 " + C.fmt(lad.sl) + "、參考進場區間 " + C.fmt(lad.e0) + " 到 " + C.fmt(lad.e1) + "、參考停利 " + C.fmt(lad.tp) + "，現價 " + C.fmt(lad.p));
    var bar = el("div", "sd-bar");
    var zone = el("div", "sd-zone");
    zone.style.left = lad.pos.e0 + "%"; zone.style.width = Math.max(1.5, lad.pos.e1 - lad.pos.e0) + "%";
    var sl = el("div", "sd-tick sl"); sl.style.left = lad.pos.sl + "%";
    var tp = el("div", "sd-tick tp"); tp.style.left = lad.pos.tp + "%";
    var now = el("div", "sd-now"); now.style.left = lad.pos.p + "%";
    add(now, el("span", null, "現價 " + C.fmt(lad.p)));
    add(bar, zone, sl, tp, now);
    var labels = el("div", "sd-labs");
    add(labels, add(el("span", "sl"), el("small", null, (ref.slMine ? "你設的" : "參考") + "停損"), el("b", null, C.fmt(lad.sl))),
      add(el("span", "e"), el("small", null, "參考進場區間"), el("b", null, C.fmt(lad.e0) + "–" + C.fmt(lad.e1))),
      add(el("span", "tp"), el("small", null, (ref.tpMine ? "你設的" : "參考") + "停利"), el("b", null, C.fmt(lad.tp))));
    return add(w, bar, labels);
  }

  function scenarioBox(key, sc, mark) {
    var d = sc[key];
    var ICON = { hold: "◆", enter: "＋", exit: "−" };
    var b = el("div", "sd-sc " + key + (mark ? " on" : ""));
    var head = add(el("div", "sd-sch"), el("i", null, ICON[key]), el("b", null, d.title));
    if (key === "hold") head.appendChild(el("span", "sd-badge", sc.held ? "你有這檔" : "如果你有這檔"));
    add(b, head);
    d.lines.forEach(function (t) { b.appendChild(el("p", null, t)); });
    return b;
  }

  // 你的持股：數量、成本、損益、自己設的提醒規則（只有持有這檔才有）
  function mineBox(o, s) {
    var h = o.hold, H = root.HoldingsCore;
    if (!h || !H || !(h.shares > 0)) return null;
    var px = o.px != null ? o.px : s.close, p = H.pl(h, px), v = p.amt;
    var sec = section("你的持股", null, "sd-mine");
    var grid = el("div", "st-stats"), amt = U.stat("目前損益", v == null ? "—" : (v > 0 ? "▲ +" : v < 0 ? "▼ −" : "") + Math.abs(v).toLocaleString("en-US"), false);
    amt.lastChild.className = v > 0 ? "up" : v < 0 ? "down" : "flat";
    add(grid, U.stat("數量", H.qtyText(h.shares), false), U.stat("成本", C.fmt(h.price), false), amt);
    var chips = H.ruleChips(h, s);
    add(sec, grid, chips.length ? el("p", null, "提醒規則：" + chips.join("、")) : null,
      o.alert ? el("p", "f", "已觸發" + (H.KIND[o.alert.kind] || "") + "：" + (o.alert.msg || "") + "・已傳 Telegram，這條不會再提醒；有新的買賣或改規則後會重新開始") : null);
    var onEdit = o.cardOpts && o.cardOpts.onEdit;
    if (onEdit) {
      if (!o.alert) sec.appendChild(el("p", null, H.statusText(h, px, s)));
      var b = el("button", "st-btn2", "編輯／賣出");
      b.type = "button";
      b.addEventListener("click", function () { close(); onEdit(h); });
      sec.appendChild(b);
    }
    return sec;
  }

  /**
   * 打開詳細頁。o = { r:{s, score?, checks?, buy?, outside?}, side:"long"|"short", hold?, px?, dayChg?, stats?(s), cardOpts? }
   * cardOpts 可有 watched(s)/onWatch(s,btn)/buyHref(s)/onEdit(hold)，沒有就不顯示那個按鈕。
   * hold＋HoldingsCore 有載入時多一格「你的持股」；alert＝這筆已觸發的提醒（沒有就省略）。
   */
  function open(o) {
    close(true);
    var r = o.r, s = r.s, side = o.side || "long";
    lastFocus = document.activeElement;
    var sm = A.summary(s, side, o.px, o.dayChg);
    var sc = A.scenarios(s, side, o.hold, o.px, o.dayChg);
    box = el("div", "sd-wrap");
    var bg = el("div", "sd-bg");
    bg.addEventListener("click", function () { history.back(); });
    var pane = el("div", "sd");
    pane.setAttribute("role", "dialog");
    pane.setAttribute("aria-modal", "true");
    pane.setAttribute("aria-label", s.name + " 詳細");
    var back = el("button", "sd-back", "‹ 返回");
    back.type = "button";
    back.addEventListener("click", function () { history.back(); });
    var bar = add(el("div", "sd-topbar"), back, el("span", "sd-tt", s.name + " " + s.code));

    var tags = el("div", "st-tags");
    if (s.etf) tags.appendChild(el("span", "t g", "ETF"));
    else if (s.ind) tags.appendChild(el("span", "t p", s.ind));
    tags.appendChild(el("span", "t g", s.mkt));
    tags.appendChild(el("span", "t g", side === "short" ? "短線角度" : "長線角度"));
    var head = add(el("div", "st-top sd-head"), add(el("div", "st-name"), add(el("h3", null, s.name + " "), el("span", "code", s.code)), tags),
      add(el("div", "st-px"), el("div", "p", C.fmt(o.px != null ? o.px : s.close)), U.chg(s)));

    var body = el("div", "sd-body");
    add(body, head, add(el("div", "sd-sum " + sm.tone), el("i"), el("b", null, sm.text)));
    if (r.outside && r.outside.length) {
      var ow = el("div", "st-outside");
      ow.appendChild(el("b", null, "不在你的清單裡："));
      r.outside.forEach(function (t) { ow.appendChild(el("span", null, t)); });
      body.appendChild(ow);
    }

    var mine = mineBox(o, s);
    if (mine) body.appendChild(mine);

    // 除權息（30 天內才有）
    if (s.exdiv && root.StocksExdiv) {
      var ex = section("近期" + root.StocksExdiv.tag(s.exdiv).replace(/^\S+ /, ""), null, "sd-ex");
      root.StocksExdiv.lines(s.exdiv, o.hold && o.hold.shares).forEach(function (t) { ex.appendChild(el("p", null, t)); });
      body.appendChild(ex);
    }

    // 過去配息紀錄（近 400 天有配過才有）
    if (s.divh && root.StocksDivhist) {
      var dh = section("過去配息紀錄", null, "sd-dh");
      root.StocksDivhist.lines(s.divh, o.px != null ? o.px : s.close, o.hold && o.hold.shares).forEach(function (t) { dh.appendChild(el("p", null, t)); });
      body.appendChild(dh);
    }

    // 現在該怎麼辦
    var now = section("現在該怎麼辦", "參考價位", "sd-now-sec");
    add(now, ladderBox(A.ladder(s, side, o.px, sc.ref), sc.ref));
    var order = sc.held ? ["hold", "exit", "enter"] : ["enter", "hold", "exit"];
    order.forEach(function (k, i) { now.appendChild(scenarioBox(k, sc, i === 0)); });
    var gl = el("p", "sd-gl");
    gl.setAttribute("data-help-host", "");
    add(gl, document.createTextNode("看不懂的詞："), U.label("分批", "分批"), U.label("減碼", "減碼"), U.label("凹單", "凹單"));
    add(now, gl, el("p", "st-note", "依歷史價位計算的參考，不是買賣建議、不保證獲利。「常見做法」是一般人常用的方式，要不要做、做多少由你決定。"));
    body.appendChild(now);

    // 常見錯誤提醒
    var mk = section("常見錯誤提醒", null, "sd-mis");
    A.mistakes(s, side, o.px).forEach(function (m) {
      mk.appendChild(add(el("div", "sd-mi"), el("b", null, "✕ " + m.title), el("span", null, m.text)));
    });
    body.appendChild(mk);

    // 家人版（html data-tech）：籌碼、K 線、走勢與數字預設收起，按「看更多」才展開；Bow 版照舊直接顯示
    var fold = document.documentElement.hasAttribute("data-tech"), rest = body;
    if (fold) {
      rest = el("div", "sd-extra");
      rest.id = "sdExtra";
      rest.hidden = true;
    }

    // 籌碼（前一個交易日）
    if (s.chip && root.StocksChips) {
      var cd = o.chipDate || (root.StocksLastMarket && root.StocksLastMarket.chip_date) || "";
      var cs = section("籌碼" + (cd ? "（" + cd.slice(5).replace("-", "/") + "）" : ""), "三大法人", "sd-chip");
      root.StocksChips.lines(s.chip).forEach(function (t) { cs.appendChild(el("p", null, t)); });
      var gl2 = el("p", "sd-gl");
      gl2.setAttribute("data-help-host", "");
      add(gl2, document.createTextNode("看不懂的詞："), U.label("融資", "融資"), U.label("融券", "融券"));
      cs.appendChild(gl2);
      rest.appendChild(cs);
    }

    // 走勢、參考價位明細、符合度
    var more = section("走勢與數字", null, "sd-more");
    add(more, U.trendBox(s, side), U.levelBox(side === "short" ? s.lv_short : s.lv_long));
    if (r.checks) more.appendChild(U.scoreBox(r));
    if (o.stats) {
      var grid = el("div", "st-stats");
      o.stats(s).forEach(function (x) { grid.appendChild(U.stat(x[0], x[1], x[2])); });
      more.appendChild(grid);
    }
    if (r.buy !== undefined) more.appendChild(add(el("div", "st-buy"), el("b", null, "預算可買"), document.createTextNode("　" + C.buyText(r.buy))));
    if (r.checks) more.appendChild(add(el("p", "st-p"), el("b", null, r.outside ? "跟你的條件比：" : "為什麼列出來："), document.createTextNode(C.whyText(s, side, r.checks, r.outside))));
    more.appendChild(add(el("p", "st-p warn"), el("b", null, "要注意："), document.createTextNode(C.riskText(s, side))));
    rest.appendChild(more);
    // E 項圖表之後放這裡
    var chartSlot = el("div", "sd-chart");
    chartSlot.id = "sdChart";
    rest.insertBefore(chartSlot, more);
    var drawn = false;
    function draw() { if (!drawn && root.StocksChart) { drawn = true; root.StocksChart.mount(chartSlot, s, side); } }
    if (fold) {
      var tg = el("button", "st-btn2 sd-morebtn", "看更多：籌碼、K 線圖、走勢與數字");
      tg.type = "button";
      tg.setAttribute("aria-expanded", "false");
      tg.setAttribute("aria-controls", "sdExtra");
      tg.addEventListener("click", function () {
        rest.hidden = !rest.hidden;
        tg.setAttribute("aria-expanded", rest.hidden ? "false" : "true");
        tg.textContent = rest.hidden ? "看更多：籌碼、K 線圖、走勢與數字" : "收起";
        if (!rest.hidden) draw();        // 展開後才有寬度可以畫，也省一次下載
      });
      add(body, tg, rest);
    } else draw();

    var co = o.cardOpts || {};
    var btns = el("div", "st-btns sd-btns");
    if (co.onWatch) {
      var w = el("button", "st-btn o", co.watched && co.watched(s) ? "已在關注" : "加入關注");
      w.type = "button";
      w.addEventListener("click", function () { co.onWatch(s, w); });
      btns.appendChild(w);
    }
    if (co.buyHref) { var buy = el("a", "st-btn", o.hold ? "再記錄一筆買進" : "記錄買進"); buy.href = co.buyHref(s); btns.appendChild(buy); }
    if (btns.childNodes.length) body.appendChild(btns);
    body.appendChild(el("p", "st-note sd-foot", "只是依過去價格與你的條件整理的參考，不是買賣建議，也不保證賺錢。要不要買、買多少，都由你自己決定。"));

    add(pane, bar, body);
    add(box, bg, pane);
    document.body.appendChild(box);
    document.documentElement.classList.add("st-lock");
    history.pushState({ sd: s.code }, "", "#s=" + encodeURIComponent(s.code));
    onPop = function () { close(true); };
    window.addEventListener("popstate", onPop);
    back.focus();
  }

  // fromPop＝瀏覽器已經回上一頁了，不要再 back 一次
  function close(fromPop) {
    if (!box) return;
    if (onPop) window.removeEventListener("popstate", onPop);
    onPop = null;
    box.remove();
    box = null;
    document.documentElement.classList.remove("st-lock");
    if (!fromPop && history.state && history.state.sd) history.back();
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && box) history.back(); });

  root.StocksDetail = { open: open, close: close };
})(window);
