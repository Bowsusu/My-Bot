// 台股頁共用的「畫面」：「?」名詞解釋、選股結果卡片、設定區（設定組、預算、價格、生活化選項）。
// 只用 createElement＋textContent 建畫面（資料來自網路，一律當純文字）。
(function (root) {
  "use strict";
  var C = root.StocksCore;
  var NS = "http://www.w3.org/2000/svg";

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function add(parent) {
    for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]);
    return parent;
  }

  // ---- 「?」：點一下在旁邊展開一句白話，再點收起 ----
  function help(term) {
    var b = el("button", "st-q", "?");
    b.type = "button";
    b.setAttribute("aria-label", term + "是什麼");
    b.setAttribute("aria-expanded", "false");
    b.addEventListener("click", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      var host = b.closest("[data-help-host]") || b.parentNode;
      var open = host.querySelector(".st-tip[data-term='" + term + "']");
      document.querySelectorAll(".st-tip").forEach(function (t) { t.remove(); });
      document.querySelectorAll(".st-q[aria-expanded=true]").forEach(function (q) { q.setAttribute("aria-expanded", "false"); });
      if (open) return;
      var tip = el("div", "st-tip");
      tip.setAttribute("role", "note");
      tip.setAttribute("data-term", term);
      var A = root.StocksAdvice;
      add(tip, el("b", null, term), document.createTextNode("：" + (C.GLOSSARY[term] || (A && A.EXTRA_GLOSSARY[term]) || "")));
      if (A && A.EXAMPLES[term]) add(tip, el("span", "st-ex", A.EXAMPLES[term]));   // 生活化例子
      host.appendChild(tip);
      b.setAttribute("aria-expanded", "true");
    });
    return b;
  }
  function label(text, term) { return add(el("span", "st-lbl", text), help(term || text)); }

  // ---- 小圖：收盤價＋季線 ----
  function spark(values, ma, color, label) {
    var s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 300 54");
    s.setAttribute("preserveAspectRatio", "none");
    s.setAttribute("role", "img");
    s.setAttribute("aria-label", label);
    s.setAttribute("class", "st-spark");
    var all = (values || []).concat(ma || []).filter(function (v) { return typeof v === "number"; });
    if (all.length < 2) return s;
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), span = hi - lo || 1;
    function line(vs, stroke, dash) {
      if (!vs || vs.length < 2) return;
      var pts = vs.map(function (v, i) { return (i / (vs.length - 1) * 300).toFixed(1) + "," + (50 - (v - lo) / span * 46).toFixed(1); }).join(" ");
      var p = document.createElementNS(NS, "polyline");
      p.setAttribute("points", pts);
      p.setAttribute("fill", "none");
      p.setAttribute("stroke", stroke);
      p.setAttribute("stroke-width", dash ? "1.5" : "2");
      p.setAttribute("stroke-linejoin", "round");
      if (dash) p.setAttribute("stroke-dasharray", "4 3");
      s.appendChild(p);
    }
    line(ma, "#fbbf24", true);
    line(values, color, false);
    return s;
  }

  var KIND_COLOR = { up: "#f87171", flat: "#c3cee0", down: "#4ade80" };
  function chg(s) {
    var c = s.chg || 0;
    var cls = c > 0 ? "up" : c < 0 ? "down" : "flat";
    var arrow = c > 0 ? "▲ " : c < 0 ? "▼ " : "";
    return el("div", "st-chg " + cls, arrow + C.fmt(Math.abs(c)) + (s.chg_pct != null ? "（" + C.fmt(Math.abs(s.chg_pct), 1) + "%）" : ""));
  }

  function scoreBox(r) {
    var box = el("div", "st-score");
    box.setAttribute("data-help-host", "");
    var ring = el("div", "st-ring", r.score + "%");
    ring.style.setProperty("--deg", Math.round(r.score * 3.6) + "deg");
    ring.setAttribute("role", "img");
    ring.setAttribute("aria-label", "符合度 " + r.score + "%");
    var right = el("div", "st-score-r");
    add(right, label("符合你條件的程度", "符合度"));
    var chips = el("div", "st-checks");
    r.checks.forEach(function (c) { chips.appendChild(el("span", c.ok ? "ok" : "no", (c.ok ? "✓ " : "△ ") + c.label)); });
    add(right, chips);
    return add(box, ring, right);
  }

  function trendBox(s, side) {
    var kind = C.trendKind(s.trend);
    var box = el("div", "st-box");
    box.setAttribute("data-help-host", "");
    var head = add(el("div", "st-row"), label("近 3 個月走勢", "走勢"),
      el("span", "st-tag " + kind, (kind === "up" ? "▲ " : kind === "down" ? "▼ " : "■ ") + C.trendWord(s.trend)));
    var legend = add(el("div", "st-legend"), el("span", "c", "━ 收盤價"), el("span", "m", "┅ 季線（60 日平均）"));
    var now = add(el("p", "st-p"), el("b", "c", "現在狀況："), document.createTextNode(C.statusText(s, side)));
    var td = s.tend || {};
    var bias = add(el("div", "st-row st-sep"), label("接下來的傾向", "走勢傾向"), el("span", "st-bias b" + (td.bias || "中性"), td.bias || "中性"));
    return add(box, head, spark(s.spark, s.spark_ma60, KIND_COLOR[kind], "近 3 個月走勢圖，" + C.trendWord(s.trend)), legend, now, bias,
      el("p", "st-p s", C.tendText(td)), el("p", "st-note", "依過去統計推估，不是預測，常常會不準。"));
  }

  function levelBox(lv) {
    if (!lv) return null;
    var box = el("div", "st-box st-lv");
    box.setAttribute("data-help-host", "");
    add(box, add(el("div", "st-row"), label("參考價位"), el("span", "st-gap", C.levelNote(lv))));
    [["參考進場區間", C.fmt(lv.entry[0]) + " – " + C.fmt(lv.entry[1]), "e", lv.basis.entry],
      ["參考停利", C.fmt(lv.tp), "tp", lv.basis.tp], ["參考停損", C.fmt(lv.sl), "sl", lv.basis.sl]].forEach(function (x) {
      add(box, add(el("div", "st-lvrow"), el("span", "k", x[0]), add(el("span", "v"), el("b", x[2], x[1]), el("small", null, x[3]))));
    });
    return add(box, el("p", "st-note", "依過去價格算出來的參考價位，不是買賣建議、不保證會到；要不要進出場由你決定。"));
  }

  function stat(lbl, val, term) {
    var d = el("div", "st-stat");
    d.setAttribute("data-help-host", "");
    return add(d, term === false ? el("span", "st-lbl", lbl) : label(lbl, term), el("b", null, val));
  }

  /** 一檔結果卡片。side: long|short；opts.stats(s) 回傳三格數字；opts.onWatch(s)、opts.buyHref(s) */
  function card(r, side, opts) {
    var s = r.s;
    var a = el("article", "st-card");
    var top = el("div", "st-top");
    var name = add(el("div", "st-name"), add(el("h3", null, s.name + " "), el("span", "code", s.code)));
    var tags = el("div", "st-tags");
    if (s.etf) tags.appendChild(el("span", "t g", "ETF"));
    else if (s.ind) tags.appendChild(el("span", "t p", s.ind));
    tags.appendChild(el("span", "t g", s.mkt));
    add(name, tags);
    add(top, name, add(el("div", "st-px"), el("div", "p", C.fmt(s.close)), chg(s)));
    if (r.outside && r.outside.length) {
      var ow = el("div", "st-outside");
      ow.appendChild(el("b", null, "不在你的清單裡："));
      r.outside.forEach(function (t) { ow.appendChild(el("span", null, t)); });
      add(a, top, ow);
      top = null;
    }
    add(a, top, scoreBox(r), trendBox(s, side), levelBox(side === "short" ? s.lv_short : s.lv_long));
    var grid = el("div", "st-stats");
    opts.stats(s).forEach(function (x) { grid.appendChild(stat(x[0], x[1], x[2])); });
    add(a, grid, add(el("div", "st-buy"), el("b", null, "預算可買"), document.createTextNode("　" + C.buyText(r.buy))),
      add(el("p", "st-p"), el("b", null, opts.lookup ? "跟你的條件比：" : "為什麼列出來："), document.createTextNode(C.whyText(s, side, r.checks, opts.lookup && r.outside))),
      add(el("p", "st-p warn"), el("b", null, "要注意："), document.createTextNode(C.riskText(s, side))));
    var btns = el("div", "st-btns");
    var w = el("button", "st-btn o", opts.watched && opts.watched(s) ? "已在關注" : "加入關注");
    w.type = "button";
    w.addEventListener("click", function () { opts.onWatch(s, w); });
    var buy = el("a", "st-btn", "記錄買進");
    buy.href = opts.buyHref(s);
    add(a, add(btns, w, buy));
    return a;
  }

  // ---- 精簡卡片（Bow 12-17 選「精簡卡＋點開詳細頁」）：名稱、價格、一句話總結、符合度、小走勢圖；整張可點 ----
  var TONE_COLOR = { up: "#f87171", down: "#4ade80", flat: "#8b9ab3", warn: "#fcd34d" };
  function mini(r, side, opts) {
    var s = r.s, A = root.StocksAdvice;
    var sm = A ? A.summary(s, side) : { text: C.trendWord(s.trend), tone: "flat" };
    var a = el("article", "st-card st-mini");
    a.tabIndex = 0;
    a.setAttribute("role", "button");
    a.setAttribute("aria-label", s.name + " " + s.code + "，" + sm.text + "，看詳細");
    var tags = el("div", "st-tags");
    if (s.etf) tags.appendChild(el("span", "t g", "ETF"));
    else if (s.ind) tags.appendChild(el("span", "t p", s.ind));
    var name = add(el("div", "st-name"), add(el("h3", null, s.name + " "), el("span", "code", s.code)), tags);
    var top = add(el("div", "st-top"), name, add(el("div", "st-px"), el("div", "p", C.fmt(s.close)), chg(s)));
    var line = add(el("div", "st-sum1 " + sm.tone), el("i"), el("span", null, sm.text));
    var kind = C.trendKind(s.trend);
    var sp = spark(s.spark, s.spark_ma60, KIND_COLOR[kind], "近 3 個月走勢，" + C.trendWord(s.trend));
    sp.setAttribute("class", "st-spark st-mspark");
    var chipLine = s.chip && root.StocksChips ? root.StocksChips.line(s.chip) : null;
    var foot = el("div", "st-mfoot");
    if (r.score != null) {
      var pill = el("span", "st-pill", "符合度 " + r.score + "%");
      add(foot, pill);
    }
    if (r.outside && r.outside.length) add(foot, el("span", "st-pill w", "不在你的清單裡"));
    if (s.exdiv && root.StocksExdiv) add(foot, el("span", "st-pill x", "💰 " + root.StocksExdiv.tag(s.exdiv)));
    add(foot, el("span", "st-go", "現在該怎麼辦 ›"));
    var divLine = s.divh && root.StocksDivhist ? root.StocksDivhist.line(s.divh) : "";
    add(a, top, line, chipLine ? add(el("div", "st-chip1 " + chipLine.tone), el("small", null, "籌碼"), el("span", null, chipLine.text)) : null,
      divLine ? el("div", "st-divline", divLine) : null, sp, foot);
    a.addEventListener("click", function () { opts.onOpen(r, a); });
    a.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); opts.onOpen(r, a); } });
    return a;
  }

  // ---- 設定區 ----
  function money(v) { return v == null ? "" : String(v); }

  /**
   * 設定區：設定組選單、存成新組、總預算、股價範圍、生活化選項、進階條件。
   * state = { presets: [...], active: "名稱" }；onChange(preset) 每次改動呼叫（頁面重新篩選）；onSave(presets, active) 存到伺服器。
   */
  function settings(host, chipsDef, advDef, advLabels, state, onChange, onSave) {
    host.textContent = "";
    var cur = state.presets.filter(function (p) { return p.name === state.active; })[0] || state.presets[0];
    var row = el("div", "st-preset");
    var sel = el("select", "st-in");
    sel.setAttribute("aria-label", "設定組");
    state.presets.forEach(function (p) { var o = el("option", null, p.name); o.value = p.name; if (p === cur) o.selected = true; sel.appendChild(o); });
    sel.addEventListener("change", function () { state.active = sel.value; onSave(); settings(host, chipsDef, advDef, advLabels, state, onChange, onSave); });
    var saveNew = el("button", "st-btn2", "存成新組");
    saveNew.type = "button";
    add(row, el("label", "st-k", "設定組"), sel, saveNew);
    var newRow = el("form", "st-new");
    newRow.hidden = true;
    var nameIn = el("input", "st-in");
    nameIn.maxLength = 20;
    nameIn.placeholder = "新設定組名稱，例如：小資存股";
    nameIn.setAttribute("aria-label", "新設定組名稱");
    var ok = el("button", "st-btn2 p", "存");
    ok.type = "submit";
    add(newRow, nameIn, ok);
    saveNew.addEventListener("click", function () { newRow.hidden = !newRow.hidden; if (!newRow.hidden) nameIn.focus(); });
    newRow.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var nm = nameIn.value.trim().slice(0, 20);
      if (!nm) return;
      var copy = JSON.parse(JSON.stringify(cur));
      copy.name = nm;
      state.presets = state.presets.filter(function (p) { return p.name !== nm; }).concat([copy]);
      state.active = nm;
      onSave();
      settings(host, chipsDef, advDef, advLabels, state, onChange, onSave);
    });

    function numField(lbl, key, ph, unit) {
      var wrap = el("label", "st-field");
      var inp = el("input", "st-in num");
      inp.type = "number";
      inp.inputMode = "numeric";
      inp.min = "0";
      inp.placeholder = ph;
      inp.value = money(cur[key]);
      inp.setAttribute("aria-label", lbl + (unit ? "（" + unit + "）" : ""));
      inp.addEventListener("input", function () { var v = parseFloat(inp.value); cur[key] = isFinite(v) && v >= 0 ? v : null; changed(); });
      return { wrap: add(wrap, el("span", "st-k", lbl), inp), inp: inp };
    }
    var budget = numField("總預算（元）", "budget", "例如 100000", "元");
    var pmin = numField("最低股價", "pmin", "不限", "元");
    var pmax = numField("最高股價", "pmax", "不限", "元");
    var grid = add(el("div", "st-grid3"), budget.wrap, pmin.wrap, pmax.wrap);

    var chips = el("div", "st-chips");
    chipsDef.forEach(function (c) {
      var b = el("button", "st-chip", c.label);
      b.type = "button";
      var on = (cur.chips || []).indexOf(c.id) >= 0;
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.addEventListener("click", function () {
        var list = (cur.chips || []).slice(), i = list.indexOf(c.id);
        if (i >= 0) list.splice(i, 1); else list.push(c.id);
        cur.chips = list;
        b.setAttribute("aria-pressed", i >= 0 ? "false" : "true");
        changed();
      });
      chips.appendChild(b);
    });

    var advWrap = el("details", "st-adv");
    var sum = el("summary", null, "");
    advWrap.appendChild(sum);
    var advGrid = el("div", "st-grid3");
    advGrid.setAttribute("data-help-host", "");
    function advSummary() {
      var a = cur.adv || {};
      sum.textContent = "進階條件：" + advLabels.slice(0, 2).map(function (x) { return x[1] + " " + x[2] + " " + C.fmt(a[x[0]] != null ? a[x[0]] : advDef[x[0]]) + (x[3] === "%" ? "%" : x[3] ? " " + x[3] : ""); }).join("、");
    }
    advLabels.forEach(function (x) {
      var key = x[0];
      var wrap = el("label", "st-field");
      var inp = el("input", "st-in num");
      inp.type = "number";
      inp.step = "any";
      inp.value = (cur.adv && cur.adv[key] != null) ? cur.adv[key] : advDef[key];
      inp.setAttribute("aria-label", x[1]);
      inp.addEventListener("input", function () {
        var v = parseFloat(inp.value);
        cur.adv = cur.adv || {};
        if (isFinite(v)) cur.adv[key] = v; else delete cur.adv[key];
        advSummary();
        changed();
      });
      add(advGrid, add(wrap, add(el("span", "st-k"), document.createTextNode(x[1] + (x[2] ? " " + x[2] : "") + (x[3] ? "（" + x[3] + "）" : "")), x[4] ? help(x[4]) : null), inp));
    });
    advSummary();
    add(advWrap, advGrid);

    var t = null;
    function changed() {
      onChange(cur);
      clearTimeout(t);
      t = setTimeout(onSave, 1200);   // 停手 1.2 秒才存，少寫幾次
    }
    add(host, row, newRow, grid, add(el("div", "st-k"), document.createTextNode("想找哪一種？（可複選）")), chips, advWrap);
    onChange(cur);
  }

  root.StocksUI = { el: el, add: add, help: help, label: label, card: card, mini: mini, settings: settings, spark: spark, chg: chg,
    scoreBox: scoreBox, trendBox: trendBox, levelBox: levelBox, stat: stat, TONE_COLOR: TONE_COLOR };
})(typeof window !== "undefined" ? window : globalThis);
