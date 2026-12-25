// 台股頁共用的「算」：篩選、符合度、預算可買幾張、白話說明文字。純函式，不碰畫面、不連網（test/stocks-core.test.mjs）。
// 只是篩選參考，不是買賣建議；文字一律描述「過去到今天」，不寫成預測或保證。
(function (root) {
  "use strict";

  // ---- 名詞白話解釋（頁面上的「?」）----
  var GLOSSARY = {
    "殖利率": "用現在的股價買進，一年大約能領回股價的幾 % 當股利。像存款利率，但不保證每年都一樣。",
    "本益比": "股價是公司一年賺的錢（每股）的幾倍。數字越小代表越「便宜」，但便宜也可能有原因。",
    "股價淨值比": "股價是公司帳面淨值的幾倍。小於 1 代表股價比帳面價值還低。",
    "均線": "最近 N 天收盤價的平均。5 日線看一週、月線（20 日）看一個月、季線（60 日）看三個月、年線（240 日）看一年。",
    "月線": "最近 20 個交易日（約一個月）收盤價的平均。",
    "季線": "最近 60 個交易日（約三個月）收盤價的平均。",
    "年線": "最近 240 個交易日（約一年）收盤價的平均。",
    "量能": "今天成交量是前 20 天平均的幾倍。大於 1.5 倍代表最近很多人在買賣。",
    "成交量": "一天之中買賣了多少張（1 張＝1,000 股）。量太小的股票想賣時可能賣不掉。",
    "符合度": "這檔股票有多符合你自己設的條件（每個條件達成就加分）。不是會漲的機率，也不是推薦買進。",
    "走勢": "看最近 3 個月股價和月線、季線的位置。只描述過去到今天發生的事。",
    "走勢傾向": "找這檔股票過去和今天類似的情況，統計之後 5 個交易日上漲幾次。依過去統計推估，不是預測，常常會不準。",
    "參考價位": "依過去價格（均線、高低點、殖利率）算出來的參考進場區間、停利、停損價位。不是買賣建議，價格不一定會到。",
    "停利": "漲到這個價格就考慮賣出、把賺的錢拿回來。",
    "停損": "跌到這個價格就考慮賣出，避免越賠越多。",
    "ETF": "一次買進一籃子股票的基金，在股市像股票一樣買賣，風險比單買一家公司分散。",
    "零股": "不到 1,000 股（1 張）的買賣。錢不夠買一整張時可以用零股買。",
    "盤中更新": "週一到五 9:00–13:30 每隔一段時間更新一次價格，會比看盤軟體慢一點。",
    "損益": "現在的市值減掉你買進的成本，還沒扣手續費和稅。",
    "市值": "現在價格 × 你持有的股數。",
    "大公司": "這裡用「每天成交金額很大」來找，通常是大型、熱門的公司。",
    "波動": "價格每天上下變動的幅度。波動大代表一天可能漲跌很多。"
  };

  // ---- 長線、短線的生活化選項 ----
  var LONG_CHIPS = [
    { id: "dividend", label: "穩穩配息" },
    { id: "cheap", label: "價格不貴" },
    { id: "big", label: "大公司" },
    { id: "nochase", label: "不追高" },
    { id: "etf", label: "含 ETF", filter: true }
  ];
  var SHORT_CHIPS = [
    { id: "hot", label: "最近變熱門" },
    { id: "cross", label: "剛站上月線" },
    { id: "high", label: "創近期新高" },
    { id: "liquid", label: "成交量夠大好買賣" }
  ];
  var LONG_DEFAULT = { dy_min: 5, pe_max: 15, pb_max: 1.5, value_min: 300, volat_max: 2.2 };   // value_min：每日成交金額（百萬元）
  var SHORT_DEFAULT = { vr_min: 1.5, lots_min: 1000, r5_warn: 8 };

  function n(v) { return typeof v === "number" && isFinite(v) ? v : null; }
  function adv(preset, def) {
    var a = (preset && preset.adv) || {}, o = {};
    for (var k in def) o[k] = n(a[k]) !== null ? a[k] : def[k];
    return o;
  }
  function fmt(v, d) {
    if (n(v) === null) return "—";
    return Number(v).toLocaleString("zh-TW", { minimumFractionDigits: d || 0, maximumFractionDigits: d == null ? 2 : d });
  }

  /** 預算可買：整張數、零股數、花費、剩下；買不起 1 股回 null */
  function affordable(budget, price) {
    if (!(price > 0)) return null;
    if (n(budget) === null || budget <= 0) return { lots: null, odd: null, cost: null, left: null };
    var lots = Math.floor(budget / (price * 1000));
    var odd = Math.floor((budget - lots * price * 1000) / price);
    if (lots === 0 && odd === 0) return null;
    var cost = Math.round((lots * 1000 + (lots ? 0 : odd)) * price);
    if (lots) odd = 0;     // 買得起整張就只算整張，剩下的錢另外顯示
    return { lots: lots, odd: odd, cost: cost, left: Math.round(budget - cost) };
  }

  function buyText(a) {
    if (!a) return "預算不夠買 1 股";
    if (a.lots === null) return "沒有設定預算";
    if (a.lots > 0) return a.lots + " 張（約 " + fmt(a.cost, 0) + " 元）" + (a.left >= 1000 ? "，剩 " + fmt(a.left, 0) + " 元" : "");
    return "0 張＋" + fmt(a.odd, 0) + " 股（零股，約 " + fmt(a.cost, 0) + " 元）";
  }

  // ---- 長線條件 ----
  function longChecks(s, chips, a) {
    var out = [];
    var on = function (id) { return chips.indexOf(id) >= 0; };
    if (on("dividend") && !s.etf) out.push({ label: "配息穩", ok: n(s.dy) !== null && s.dy >= a.dy_min && (n(s.volat) === null || s.volat <= a.volat_max) });
    if (on("dividend") && s.etf) out.push({ label: "價格穩", ok: n(s.volat) !== null && s.volat <= a.volat_max });
    if (on("cheap") && !s.etf) out.push({ label: "價格不貴", ok: (n(s.pe) !== null && s.pe <= a.pe_max) || (n(s.pb) !== null && s.pb <= a.pb_max) });
    if (on("big")) out.push({ label: "大公司", ok: n(s.vol5) !== null && s.vol5 * s.close / 1e6 >= a.value_min });
    if (on("nochase")) {
      var far = n(s.ma60) !== null && s.close > s.ma60 * 1.05;
      out.push({ label: far ? "離季線偏高" : "沒有追高", ok: n(s.ma60) !== null && !far && !(n(s.r20) !== null && s.r20 > 10) });
    }
    return out;
  }

  // ---- 短線條件 ----
  function shortChecks(s, chips, a) {
    var out = [];
    var on = function (id) { return chips.indexOf(id) >= 0; };
    if (on("hot")) out.push({ label: "變熱門", ok: n(s.vr) !== null && s.vr >= a.vr_min });
    if (on("cross")) out.push({ label: "站上月線", ok: !!s.cross20 || (n(s.ma20) !== null && s.close > s.ma20 && s.close <= s.ma20 * 1.03) });
    if (on("high")) out.push({ label: "創 20 日新高", ok: !!s.new_hi20 });
    if (on("liquid")) out.push({ label: "量夠大", ok: n(s.lots) !== null && s.lots >= a.lots_min });
    if (n(s.r5) !== null && s.r5 >= a.r5_warn) out.push({ label: "5 天已漲 " + fmt(s.r5, 0) + "%", ok: false, warn: true });
    return out;
  }

  /**
   * 篩選＋算符合度。side: "long" | "short"。
   * 價格範圍、預算（連 1 股都買不起）是硬條件；生活化選項是軟條件，算進符合度。
   * 回傳 [{s, score, checks, buy}]，依符合度排序（同分看殖利率／量能）。符合度 ≥ 60 才列出。
   */
  function screen(stocks, preset, side) {
    preset = preset || {};
    var chips = Array.isArray(preset.chips) ? preset.chips : [];
    var a = adv(preset, side === "short" ? SHORT_DEFAULT : LONG_DEFAULT);
    var res = [];
    (stocks || []).forEach(function (s) {
      if (!s || !(s.close > 0)) return;
      if (side === "long" && s.etf && chips.indexOf("etf") < 0) return;
      if (side === "short" && s.etf) return;   // 短線只看個股
      if (n(preset.pmin) !== null && preset.pmin > 0 && s.close < preset.pmin) return;
      if (n(preset.pmax) !== null && preset.pmax > 0 && s.close > preset.pmax) return;
      var buy = affordable(preset.budget, s.close);
      if (!buy) return;
      var checks = side === "short" ? shortChecks(s, chips, a) : longChecks(s, chips, a);
      if (buy.lots === 0) checks.push({ label: "買不到整張", ok: false, warn: true });
      var scored = checks.filter(function (c) { return !c.warn; });
      var met = scored.filter(function (c) { return c.ok; }).length;
      var score = scored.length ? Math.round(met / scored.length * 100) : 100;
      if (checks.some(function (c) { return c.warn; }) && score === 100) score = 90;   // 有警示就不給滿分
      if (score < 60) return;
      res.push({ s: s, score: score, checks: checks, buy: buy });
    });
    res.sort(function (x, y) {
      if (y.score !== x.score) return y.score - x.score;
      return side === "short" ? (n(y.s.vr) || 0) - (n(x.s.vr) || 0) : (n(y.s.dy) || 0) - (n(x.s.dy) || 0);
    });
    return res;
  }

  /**
   * 查個股：不管有沒有符合，照同一套條件算一檔的符合度，並說明哪些硬條件（價格、預算、ETF）沒過。
   * 回傳 {s, score, checks, buy, outside:[白話原因]}；找不到回 null。
   */
  function evaluate(s, preset, side) {
    if (!s || !(s.close > 0)) return null;
    preset = preset || {};
    var chips = Array.isArray(preset.chips) ? preset.chips : [];
    var a = adv(preset, side === "short" ? SHORT_DEFAULT : LONG_DEFAULT);
    var out = [];
    if (side === "long" && s.etf && chips.indexOf("etf") < 0) out.push("這是 ETF，你這組設定沒勾「含 ETF」");
    if (side === "short" && s.etf) out.push("這是 ETF，短線清單只列個股");
    if (n(preset.pmin) !== null && preset.pmin > 0 && s.close < preset.pmin) out.push("股價 " + fmt(s.close) + " 低於你設的最低股價 " + fmt(preset.pmin));
    if (n(preset.pmax) !== null && preset.pmax > 0 && s.close > preset.pmax) out.push("股價 " + fmt(s.close) + " 高於你設的最高股價 " + fmt(preset.pmax));
    var buy = affordable(preset.budget, s.close);
    if (!buy) out.push("你的預算連 1 股都買不到");
    var checks = side === "short" ? shortChecks(s, chips, a) : longChecks(s, chips, a);
    if (buy && buy.lots === 0) checks.push({ label: "買不到整張", ok: false, warn: true });
    var scored = checks.filter(function (c) { return !c.warn; });
    var met = scored.filter(function (c) { return c.ok; }).length;
    var score = scored.length ? Math.round(met / scored.length * 100) : 100;
    if (checks.some(function (c) { return c.warn; }) && score === 100) score = 90;
    if (score < 60) out.push("符合度不到 60%，所以清單裡沒列");
    return { s: s, score: score, checks: checks, buy: buy, outside: out };
  }

  /** 代號或名稱找股票：完全相同的代號 → 完全相同的名稱 → 名稱開頭相同 → 名稱包含（最多回 8 檔） */
  function find(stocks, q) {
    q = String(q || "").trim();
    if (!q) return [];
    var up = q.toUpperCase(), all = stocks || [];
    var exact = all.filter(function (s) { return s.code === up || s.name === q; });
    if (exact.length) return exact.slice(0, 8);
    var starts = all.filter(function (s) { return s.code.indexOf(up) === 0 || s.name.indexOf(q) === 0; });
    var has = all.filter(function (s) { return starts.indexOf(s) < 0 && s.name.indexOf(q) >= 0; });
    // 同一層裡成交量大的先列（大家常查的股票排前面）
    var byLots = function (a, b) { return (n(b.lots) || 0) - (n(a.lots) || 0); };
    return starts.sort(byLots).concat(has.sort(byLots)).slice(0, 8);
  }

  // ---- 白話說明 ----
  function trendWord(t) {
    return { "上升": "緩步上升", "盤整": "盤整", "下跌": "往下走", "剛轉強": "剛轉強", "剛轉弱": "剛轉弱" }[t] || "資料不夠";
  }
  function trendKind(t) { return t === "上升" || t === "剛轉強" ? "up" : t === "下跌" || t === "剛轉弱" ? "down" : "flat"; }

  function statusText(s, side) {
    var parts = [];
    var t = s.trend;
    if (t === "上升") parts.push("股價慢慢往上，在季線之上");
    else if (t === "下跌") parts.push("股價往下走，在季線之下");
    else if (t === "剛轉強") parts.push("最近幾天站上季線，剛轉強");
    else if (t === "剛轉弱") parts.push("最近幾天跌破季線，剛轉弱");
    else if (t === "盤整") parts.push("價格在一個區間來回，沒有明顯方向");
    else parts.push("歷史資料還不夠，先不判斷走勢");
    if (side !== "short" && n(s.dy) !== null) parts.push("殖利率 " + fmt(s.dy, 1) + "%" + (s.dy >= 5 ? "屬於偏高" : s.dy >= 3 ? "普通" : "偏低"));
    if (side !== "short" && n(s.pe) !== null) parts.push("本益比 " + fmt(s.pe, 0) + (s.pe <= 12 ? " 偏便宜" : s.pe <= 20 ? " 不算貴" : " 偏貴"));
    if (n(s.vr) !== null) parts.push(s.vr >= 1.5 ? "成交量是平常的 " + fmt(s.vr, 1) + " 倍" : s.vr <= 0.6 ? "成交量比平常少" : "成交量平穩");
    return parts.join("；") + "。";
  }

  function tendText(td) {
    if (!td || !td.n) return "過去沒有足夠的類似情況，先不判斷。";
    var pct = Math.round(td.up / td.n * 100);
    var t = "過去類似走勢 " + td.n + " 次，之後 5 個交易日內上漲 " + td.up + " 次（" + pct + "%）";
    return t + (td.few ? "；次數少，參考價值較低。" : "。");
  }

  function whyText(s, side, checks, outside) {
    var ok = checks.filter(function (c) { return c.ok; }).map(function (c) { return c.label; });
    var t = ok.length ? "符合你設的「" + ok.join("、") + "」" : outside && outside.length ? "你設的條件都還沒達到" : "在你設的價格與預算範圍內";
    if (side === "short" && n(s.vr) !== null && s.vr >= 1.5) t += "；今天成交量是平常的 " + fmt(s.vr, 1) + " 倍";
    if (side !== "short" && n(s.volat) !== null && s.volat <= 1.5) t += "；過去 3 個月價格起伏小";
    return t + "。";
  }

  function riskText(s, side) {
    var r = [];
    if (s.etf) r.push("ETF 也會跌；高股息 ETF 遇到景氣差時配息可能減少");
    else if (side === "short") r.push("短線價格一天可能上下 5% 以上");
    if (n(s.r5) !== null && s.r5 >= 8) r.push("5 天已漲 " + fmt(s.r5, 0) + "%，容易回檔");
    if (n(s.volat) !== null && s.volat >= 3) r.push("波動大，一天常上下 " + fmt(s.volat, 0) + "% 以上");
    if (side !== "short" && !s.etf && n(s.pe) === null) r.push("最近沒有獲利（本益比算不出來）");
    if (n(s.lots) !== null && s.lots < 200) r.push("成交量小，想賣時可能不好賣");
    if (side !== "short" && !s.etf) r.push("配息多少每年可能不同");
    return r.join("；") + "。";
  }

  function levelNote(lv) {
    if (!lv) return "";
    var tag = lv.kind + "參考";
    if (lv.gap > 0) return tag + "・現價在區間上方 +" + fmt(lv.gap, 1) + "%";
    if (lv.gap < 0) return tag + "・現價在區間下方 " + fmt(lv.gap, 1) + "%";
    return tag + "・現價在區間內";
  }

  function fmtMD(iso) {
    var s = String(iso || "");
    return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(5, 10).replace("-", "/") : s;
  }

  /** 本益比、殖利率資料日期與快照日期不同時回傳小字提醒；相同或缺乏日期時回傳 "" */
  function valuationNote(market, mkt) {
    if (!market || !market.date || !market.valuation_date) return "";
    var md = String(market.date), vd = market.valuation_date;
    if (typeof vd === "string") return vd !== md ? "本益比、殖利率為 " + fmtMD(vd) + " 資料" : "";
    if (mkt) {
      var d = vd[mkt];
      return d && d !== md ? "本益比、殖利率為 " + fmtMD(d) + " 資料" : "";
    }
    var keys = Object.keys(vd).filter(function (k) { return !!vd[k]; });
    var diffs = keys.filter(function (k) { return vd[k] !== md; });
    if (!diffs.length) return "";
    var first = vd[diffs[0]];
    if (diffs.length === keys.length && diffs.every(function (k) { return vd[k] === first; })) {
      return "本益比、殖利率為 " + fmtMD(first) + " 資料";
    }
    return "本益比、殖利率為 " + diffs.map(function (k) { return k + " " + fmtMD(vd[k]); }).join("、") + " 資料";
  }

  var api = {
    GLOSSARY: GLOSSARY, LONG_CHIPS: LONG_CHIPS, SHORT_CHIPS: SHORT_CHIPS, LONG_DEFAULT: LONG_DEFAULT, SHORT_DEFAULT: SHORT_DEFAULT,
    affordable: affordable, buyText: buyText, screen: screen, evaluate: evaluate, find: find, fmt: fmt,
    trendWord: trendWord, trendKind: trendKind, statusText: statusText, tendText: tendText,
    whyText: whyText, riskText: riskText, levelNote: levelNote, valuationNote: valuationNote
  };
  root.StocksCore = api;
})(typeof window !== "undefined" ? window : globalThis);
