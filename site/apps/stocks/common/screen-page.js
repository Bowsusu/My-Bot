// 長線／短線選股頁共用的流程：讀快照與設定 → 畫設定區 → 每次改設定就重新篩選 → 畫結果卡片。
// 各頁只要呼叫 StocksScreenPage.start({ side, chips, advDef, advLabels, defaults, stats, sorts })。
(function (root) {
  "use strict";
  var C = root.StocksCore, D = root.StocksData, U = root.StocksUI;
  var PAGE = 15;
  // 「已在關注」「記錄買進」要去的頁面；家人版（/family/stocks/）會先設 window.StocksLinks 改成自己的頁面
  var LINKS = root.StocksLinks || {
    watch: "/apps/stocks/#watch",
    buy: function (code, side) { return "/apps/stocks/?add=" + encodeURIComponent(code) + "&h=" + side; }
  };

  function start(cfg) {
    var el = U.el, add = U.add;
    var list = document.getElementById("list"), count = document.getElementById("count"), when = document.getElementById("when");
    var market = null, user = null, results = [], shown = PAGE, sortBy = "score";
    var state = { presets: [], active: "" };
    var watch = { codes: [], quote_every: 30 };

    function msg(t) { list.textContent = ""; list.appendChild(el("div", "st-msg", t)); }
    msg("讀取股票資料中…");

    function savePresets() {
      if (!user) return;
      var all = user.presets || { long: [], short: [], active: {} };
      all[cfg.side] = state.presets;
      all.active = all.active || {};
      all.active[cfg.side] = state.active;
      D.save("presets", all).then(function (j) { user.presets = j.presets; }).catch(function (e) { when.textContent = "設定沒存成功：" + e.message; });
    }

    // ---- 查個股（Bow 12-17）：不管符不符合，用這頁的條件與算法看一檔 ----
    var look = document.getElementById("lookup"), lookOut = el("div", "st-lookres"), lookCode = "";
    lookOut.setAttribute("aria-live", "polite");
    function cardOpts(extra) {
      var o = {
        stats: cfg.stats,
        watched: function (s) { return watch.codes.indexOf(s.code) >= 0; },
        onWatch: function (s, btn) {
          if (watch.codes.indexOf(s.code) >= 0) { location.href = LINKS.watch; return; }
          btn.disabled = true;
          var codes = watch.codes.concat([s.code]);
          D.save("watch", { codes: codes, quote_every: watch.quote_every }).then(function (j) {
            watch = j.watch; btn.textContent = "已在關注"; btn.disabled = false;
          }).catch(function (e) { btn.textContent = "沒加成功：" + e.message; btn.disabled = false; });
        },
        buyHref: function (s) { return LINKS.buy(s.code, cfg.side); }
      };
      for (var k in extra) o[k] = extra[k];
      return o;
    }
    function showLookup() {
      lookOut.textContent = "";
      if (!lookCode || !market) return;
      var s = null;
      market.stocks.forEach(function (x) { if (x.code === lookCode) s = x; });
      var cur = state.presets.filter(function (p) { return p.name === state.active; })[0] || state.presets[0];
      var r = C.evaluate(s, cur, cfg.side);
      if (!r) return;
      var close = el("button", "st-btn2", "關閉");
      close.type = "button";
      close.addEventListener("click", function () { lookCode = ""; showLookup(); });
      add(lookOut, add(el("div", "st-lookhead"), el("b", null, "查個股：" + s.name + " " + s.code), close),
        U.mini(r, cfg.side, { onOpen: openDetail }));
    }
    if (look) {
      var form = el("form", "st-look"), inp = el("input", "st-in"), btn = el("button", "st-btn2 p", "查詢"), pick = el("div", "st-pick");
      form.setAttribute("role", "search");
      inp.type = "search"; inp.placeholder = document.documentElement.hasAttribute("data-tech") ? "查個股：代號或名稱，如 2330、台積電" : "代號或名稱";   // Bow 版縮短，手機才不會被截斷
      inp.setAttribute("aria-label", "查個股");
      btn.type = "submit";
      function go(code) {
        lookCode = code; pick.textContent = ""; inp.value = ""; showLookup();
        lookOut.scrollIntoView({ block: "start", behavior: "smooth" });
        var c = lookOut.querySelector(".st-mini");
        if (c) c.click();     // 查到就直接打開詳細頁
      }
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        pick.textContent = "";
        if (!market) return;
        var hits = C.find(market.stocks, inp.value);
        if (!hits.length) { pick.appendChild(el("p", "st-p s", "找不到「" + inp.value.trim() + "」，試試 4～6 碼代號或公司簡稱。")); return; }
        if (hits.length === 1) { go(hits[0].code); return; }
        pick.appendChild(el("p", "st-p s", "找到幾檔，點一個："));
        hits.forEach(function (h) {
          var b = el("button", "st-chip", h.name + " " + h.code);
          b.type = "button";
          b.addEventListener("click", function () { go(h.code); });
          pick.appendChild(b);
        });
      });
      add(look, add(form, inp, btn), pick);
      list.parentNode.insertBefore(lookOut, count);
    }

    // 點精簡卡片 → 詳細頁（持有中就帶入自己的持股與停利停損）
    function openDetail(r) {
      var hold = null;
      ((user && user.holdings && user.holdings.items) || []).forEach(function (h) { if (h.code === r.s.code && !hold) hold = h; });
      root.StocksDetail.open({ r: r, side: cfg.side, hold: hold, stats: cfg.stats, cardOpts: cardOpts({}) });
    }

    function render() {
      showLookup();
      list.textContent = "";
      var sorted = results.slice();
      if (sortBy !== "score") sorted.sort(cfg.sorts[sortBy].fn);
      count.hidden = false;
      count.textContent = "";
      var sel = el("select");
      sel.setAttribute("aria-label", "排序");
      Object.keys(cfg.sorts).forEach(function (k) { var o = el("option", null, "依" + cfg.sorts[k].label + "排序"); o.value = k; if (k === sortBy) o.selected = true; sel.appendChild(o); });
      sel.addEventListener("change", function () { sortBy = sel.value; shown = PAGE; render(); });
      add(count, add(el("span"), el("b", null, String(results.length)), document.createTextNode(" 檔符合")), sel);
      if (!results.length) { list.appendChild(el("div", "st-msg", "沒有符合的股票。試著放寬價格範圍、提高預算，或少選幾個條件。")); return; }
      sorted.slice(0, shown).forEach(function (r) {
        list.appendChild(U.mini(r, cfg.side, { onOpen: openDetail }));
      });
      if (sorted.length > shown) {
        var more = el("button", "st-more", "再顯示 " + Math.min(PAGE, sorted.length - shown) + " 檔（共 " + sorted.length + " 檔）");
        more.type = "button";
        more.addEventListener("click", function () { shown += PAGE; render(); });
        list.appendChild(more);
      }
    }

    function onChange(preset) {
      if (!market) return;
      results = C.screen(market.stocks, preset, cfg.side);
      shown = PAGE;
      render();
    }

    Promise.all([D.market(), D.user().catch(function () { return null; })]).then(function (x) {
      market = x[0].market;
      user = x[1];
      var d = market.date || "";
      when.textContent = "股票 · " + d.slice(5).replace("-", "/") + " 收盤資料" + (x[0].stale ? "（離線，舊資料）" : "");
      if (user) watch = user.watch || watch;
      var p = user && user.presets;
      state.presets = (p && p[cfg.side] && p[cfg.side].length) ? p[cfg.side] : cfg.defaults.map(function (q) { return JSON.parse(JSON.stringify(q)); });
      state.active = (p && p.active && p.active[cfg.side]) || state.presets[0].name;
      U.settings(document.getElementById("settings"), cfg.chips, cfg.advDef, cfg.advLabels, state, onChange, savePresets);
    }).catch(function (e) { msg(e.message); when.textContent = "股票"; });
  }

  root.StocksScreenPage = { start: start };
})(window);
