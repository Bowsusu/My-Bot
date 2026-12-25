// 台股「現在該怎麼辦」白話說明（純函式，不碰畫面、不連網；test/stocks-advice.test.mjs）。
// 一句話總結、三種情境（持股中／想進倉／想出倉）、常見錯誤提醒、名詞的生活化例子。
// 原則（Bow 12-17）：全部依歷史價位計算，只描述「什麼情況、常見做法」，不是買賣建議、不保證獲利；
// 不寫「可以考慮進場」「建議買進」這種像叫人買的話。
(function (root) {
  "use strict";

  function n(v) { return typeof v === "number" && isFinite(v) ? v : null; }
  function f(v, d) {
    if (n(v) === null) return "—";
    return Number(v).toLocaleString("zh-TW", { minimumFractionDigits: d || 0, maximumFractionDigits: d == null ? 2 : d });
  }

  // ---- 名詞的生活化例子（「?」展開時接在解釋下面）----
  var EXAMPLES = {
    "殖利率": "例：股價 100 元、一年配 5 元，殖利率就是 5%，像把 100 元存銀行一年領 5 元利息。",
    "本益比": "例：一家早餐店一年賺 10 萬，有人出價 150 萬買下，本益比就是 15（要 15 年才回本）。",
    "股價淨值比": "例：一間房子帳面值 1,000 萬，用 800 萬買到，就是 0.8 倍。",
    "均線": "例：月線 100 元，代表過去一個月大家平均用 100 元買到；股價在均線上，表示最近買的人大多有賺。",
    "月線": "例：月線 50 元、股價 55 元，代表這一個月買進的人平均賺約 10%。",
    "季線": "例：季線像這三個月的「平均成本」，股價跌破它，代表這三個月買的人多數在賠。",
    "年線": "例：年線是一整年的平均價，長線存股的人常用它判斷趨勢有沒有變壞。",
    "量能": "例：平常一天賣 100 碗麵，今天賣 200 碗，量能就是 2 倍，代表突然很多人來。",
    "成交量": "例：像菜市場的人潮，人少的攤位，你想把東西賣掉可能等很久。",
    "符合度": "例：你想找「便宜、配息、大公司」三個條件，符合兩個就是 67%。跟會不會漲無關。",
    "走勢": "例：像看一個人最近三個月的體重紀錄，只能說過去是增是減，不能保證下個月。",
    "走勢傾向": "例：過去 20 次類似情況，之後 5 天有 12 次漲，就寫 60%；但第 21 次照樣可能跌。",
    "參考價位": "例：像買菜心裡的價格：多少以下算便宜（進場區間）、多少該收手（停利）、多少就認賠（停損）。",
    "停利": "例：買 100 元，設停利 120 元，漲到 120 就先把賺的 20 元收回口袋。",
    "停損": "例：買 100 元，設停損 90 元，跌到 90 就賣，最多賠 10%，不讓小傷變重傷。",
    "ETF": "例：像買一盒綜合水果，不用只押一種；其中一顆壞掉，整盒影響比較小。",
    "零股": "例：台積電一張要上百萬，錢不夠時可以只買 10 股。",
    "盤中更新": "例：像每 30 分鐘看一次比分，不是每一球都即時轉播。",
    "損益": "例：花 10 萬買、現在值 11 萬，損益就是賺 1 萬（還沒扣手續費和稅）。",
    "市值": "例：持有 2,000 股、現價 50 元，市值就是 10 萬元。",
    "大公司": "例：每天成交好幾億的股票，像大賣場，隨時都有人買賣。",
    "波動": "例：每天上下 1% 像搭公車，每天上下 5% 像坐雲霄飛車。",
    "分批": "例：準備 9 萬，先買 3 萬，跌到區間下緣再買 3 萬，剩下 3 萬留著，不會一次全押在最高點。",
    "減碼": "例：持有 3 張，先賣 1 張把部分獲利收回，剩下 2 張繼續看。",
    "凹單": "例：說好跌到 90 就賣，到了卻想「再等等就會回來」，結果跌到 70。"
  };
  var EXTRA_GLOSSARY = {
    "分批": "把要買（或賣）的錢分成好幾次，不在同一個價格一次做完。",
    "減碼": "賣掉手上一部分股票，不是全部賣光。",
    "凹單": "價格已經到了自己設的停損，卻捨不得賣、一直等它漲回來。"
  };

  // ---- 一句話總結（卡片上那一行）----
  // tone：up＝偏強（紅）、down＝偏弱（綠）、flat＝中性、warn＝要留意（黃）
  function lvOf(s, side) { return side === "short" ? s.lv_short : s.lv_long; }

  function summary(s, side, px, dayChg) {
    var p = n(px) !== null ? px : s.close, lv = lvOf(s, side), t = s.trend;
    var dc = n(dayChg) !== null ? dayChg : (n(s.chg_pct) !== null ? s.chg_pct : s.chg);
    var dayUp = n(dc) !== null && dc > 0;
    if (lv && n(lv.sl) !== null && p < lv.sl) return { text: dayUp ? "今天有漲，但仍在參考停損之下，留意風險" : "已跌破參考停損，留意風險", tone: "warn" };
    if (t === "下跌") return { text: dayUp ? (side === "short" ? "今天有漲，但短線趨勢還沒轉強" : "今天有漲，但長線趨勢還沒轉強") : "目前偏弱，先觀察", tone: "down" };
    if (t === "剛轉弱") return { text: dayUp ? (side === "short" ? "今天有漲，但剛跌破月線，短線還沒轉強" : "今天有漲，但剛跌破季線，長線趨勢還沒轉強") : "剛跌破季線轉弱，先觀察", tone: "down" };
    if (n(s.r5) !== null && s.r5 >= 8) return { text: "5 天漲了 " + f(s.r5, 0) + "%，小心追高", tone: "warn" };
    if (lv && n(lv.tp) !== null && p >= lv.tp) return { text: "已到參考停利附近", tone: "warn" };
    if (lv && lv.gap > 5) return { text: (t === "上升" || t === "剛轉強" ? "走勢偏強，但" : "") + "離參考區間偏遠，別追高", tone: "warn" };
    if (t === "剛轉強") return { text: "剛站上季線轉強，等站穩再看", tone: "up" };
    if (lv && lv.gap === 0) return { text: t === "上升" ? "走勢偏強，價格在參考區間內" : "價格在參考區間內，走勢平穩", tone: t === "上升" ? "up" : "flat" };
    if (lv && lv.gap < 0) return { text: "低於參考區間，等止跌再看", tone: "down" };
    if (t === "上升") return { text: "走勢偏強，價格略高於參考區間", tone: "up" };
    if (t === "盤整") return { text: "區間盤整，沒有明顯方向", tone: "flat" };
    return { text: "資料還不夠，先觀察", tone: "flat" };
  }

  var MA_NAME = { 5: "5 日線", 20: "月線", 60: "季線", 240: "年線" };

  /**
   * 三種情境的白話說明。hold（可省略）＝這檔的持股 {price, shares, rules:{tp, sl, ma}}；有設自己的停利停損就用自己的。
   * 回傳 { hold:{title,lines}, enter:{…}, exit:{…}, held:bool, ref:{entry,tp,sl,ma20,ma60} }，每段 2～4 句。
   */
  function scenarios(s, side, hold, px, dayChg) {
    var p = n(px) !== null ? px : s.close, lv = lvOf(s, side) || null, t = s.trend;
    var dc = n(dayChg) !== null ? dayChg : (n(s.chg_pct) !== null ? s.chg_pct : s.chg);
    var dayUp = n(dc) !== null && dc > 0;
    var r = (hold && hold.rules) || {};
    var sl = n(r.sl) !== null ? r.sl : lv && lv.sl, slMine = n(r.sl) !== null;
    var tp = n(r.tp) !== null ? r.tp : lv && lv.tp, tpMine = n(r.tp) !== null;
    var slTxt = n(sl) !== null ? (slMine ? "你設的停損 " : "參考停損 ") + f(sl) : null;
    var tpTxt = n(tp) !== null ? (tpMine ? "你設的停利 " : "參考停利 ") + f(tp) : null;
    var lineName = side === "short" ? "月線" : "季線", line = side === "short" ? s.ma20 : s.ma60;
    var weak = t === "下跌" || t === "剛轉弱", strong = t === "上升" || t === "剛轉強";

    // 持股中
    var h = [];
    if (n(sl) !== null && p < sl) {
      h.push("現價 " + f(p) + " 已低於" + slTxt + "。停損就是事先跟自己說好的底線，到了就照計畫處理，別一直等它漲回來（凹單）。");
    } else if (n(tp) !== null && p >= tp) {
      h.push("已到" + tpTxt + "附近。常見做法是先減碼一部分（例如 1/3 或一半）把獲利收回，剩下的看會不會跌破" + lineName + "再決定。");
    } else if (weak) {
      h.push((dayUp ? "今天雖然有漲，但股價還在" : "股價在") + lineName + "下方，" + (dayUp ? (side === "short" ? "短線" : "長線") + "趨勢還沒轉強。" : "走勢偏弱。") + "先確認" + (slTxt ? slTxt : "停損價") + " 還記得；收盤跌破就照計畫處理。");
      var gain = hold && n(hold.price) !== null ? p > hold.price : null;
      if (gain !== false) h.push((gain ? "你現在有賺，" : "如果現在有賺，") + "常見做法是先減碼一部分，降低風險。");
    } else if (strong) {
      h.push("走勢還在往上、在" + lineName + "之上，當初持有的理由還在，續抱的條件沒有變。");
      if (slTxt) h.push("把" + slTxt + "記好；收盤跌破再處理，不用每天盯盤。");
    } else {
      h.push("價格在一個區間來回，沒有明顯方向。續抱的話把" + (slTxt || "停損價") + "記好，不用每天盯。");
    }
    if (hold && n(hold.price) !== null) {
      var g = (p / hold.price - 1) * 100;
      h.push("你的成本 " + f(hold.price) + "，目前" + (g >= 0 ? "賺" : "賠") + "約 " + f(Math.abs(g), 1) + "%（未扣手續費與稅）。");
    }

    // 想進倉
    var e = [];
    if (!lv) {
      e.push("歷史資料還不夠，算不出參考價位。資料不足時，等走勢明朗再看比較保險。");
    } else {
      var rng = f(lv.entry[0]) + "–" + f(lv.entry[1]);
      if (n(lv.sl) !== null && p < lv.sl) e.push("價格已經跌破參考停損，代表跌勢比平常深。等重新站回" + lineName + "、不再創新低後再看。");
      else if (lv.gap > 0) e.push("現價比參考進場區間 " + rng + " 高約 " + f(lv.gap, 1) + "%。等價格回到區間，或回測" + lineName + "不跌破再看；急著買容易買在高點。");
      else if (lv.gap < 0) e.push("現價比參考進場區間 " + rng + " 低約 " + f(Math.abs(lv.gap), 1) + "%，最近跌得比平常多。先等止跌（例如不再創新低、重新站上 5 日線）再看，不要越跌越買。");
      else e.push("現價在參考進場區間 " + rng + " 內。要買的話，常見做法是分批：先買一部分，跌到區間下緣再買，不要一次買滿。");
      if (weak && !(n(lv.sl) !== null && p < lv.sl)) e.push("走勢偏弱時，參考價位也會跟著往下調，等走勢穩定比較保險。");
      if (n(s.r5) !== null && s.r5 >= 8) e.push("5 天已漲 " + f(s.r5, 0) + "%，短時間漲多容易回檔，別急著追。");
      if (n(lv.sl) !== null) e.push("進場前先決定停損：參考停損 " + f(lv.sl) + "（從區間上緣算約 " + f((lv.sl / lv.entry[1] - 1) * 100, 0) + "%），跌到就認賠。");
    }

    // 想出倉
    var x = [];
    if (slTxt) x.push("收盤跌破" + slTxt + "：照計畫出場，這時最容易捨不得，但凹單常讓小賠變大賠。");
    if (tpTxt) x.push("漲到" + tpTxt + "：常見做法是先賣一部分（例如一半），剩下的等跌破" + (side === "short" ? "5 日線" : "月線") + "再賣，不用賣在最高點。");
    if (n(r.ma) !== null && MA_NAME[r.ma]) x.push("你有設跌破" + MA_NAME[r.ma] + "提醒：收到 Telegram 時，就是檢查要不要出場的時候。");
    var below = n(line) !== null && p < line, lp = n(line) !== null ? "（" + f(line) + "）" : "";
    if (side === "short") x.push("短線看的是動能：" + (below ? "現在已在月線" + lp + "下方，熱度退了，這時是檢查要不要出場的時候。" : "連續幾天量縮、跌破月線" + lp + "，表示熱度退了。"));
    else x.push("長線看的是理由：" + (below ? "現在已在季線" + lp + "下方，" : "跌破季線" + lp + "或配息變少時，") + "重新想一下當初買它的原因還在不在。");

    return {
      held: !!hold,
      hold: { title: "持股中怎麼做", lines: h },
      enter: { title: "想進倉怎麼做", lines: e },
      exit: { title: "想出倉怎麼做", lines: x },
      ref: { entry: lv ? lv.entry : null, tp: tp, sl: sl, tpMine: tpMine, slMine: slMine, line: line, lineName: lineName }
    };
  }

  // ---- 常見錯誤提醒：依這檔現在的狀況挑 2～3 則 ----
  var MISTAKES = {
    allin: ["不要一次買滿", "分 2～3 批買，買錯了還有錢調整；一次買滿，跌下去只能乾著急。"],
    hold: ["跌破停損別凹單", "停損是事先跟自己的約定。到了就照做，小賠出場，留得青山在。"],
    chase: ["不要因為漲很多才追", "連漲好幾天才想買，常常買在最高點；等回到參考區間再說。"],
    catch: ["不要越跌越買", "跌破停損還一直加碼「攤平」，很容易越賠越多。先等止跌。"],
    one: ["不要把錢都押同一檔", "單一股票最好不超過總資金的兩三成，一家出事不會全倒。"],
    loan: ["不要借錢買股票", "股價下跌時還要付利息，壓力大就容易做錯決定。"]
  };
  function mistakes(s, side, px) {
    var p = n(px) !== null ? px : s.close, lv = lvOf(s, side);
    var out = [];
    if (lv && n(lv.sl) !== null && p < lv.sl) out.push("catch", "hold");
    else if ((n(s.r5) !== null && s.r5 >= 8) || (lv && lv.gap > 5)) out.push("chase", "allin");
    else out.push("allin", "hold");
    out.push(side === "short" ? "loan" : "one");
    return out.map(function (k) { return { id: k, title: MISTAKES[k][0], text: MISTAKES[k][1] }; });
  }

  /** 價格尺：停損、進場區間、停利、現價放在同一條線上的位置（0～100%）。缺資料回 null */
  function ladder(s, side, px, ref) {
    var p = n(px) !== null ? px : s.close;
    var lv = lvOf(s, side);
    if (!lv) return null;
    var sl = ref && n(ref.sl) !== null ? ref.sl : lv.sl, tp = ref && n(ref.tp) !== null ? ref.tp : lv.tp;
    var pts = [sl, lv.entry[0], lv.entry[1], tp, p].filter(function (v) { return n(v) !== null; });
    var lo = Math.min.apply(null, pts), hi = Math.max.apply(null, pts), pad = (hi - lo) * 0.08 || 1;
    lo -= pad; hi += pad;
    var at = function (v) { return Math.round((v - lo) / (hi - lo) * 1000) / 10; };
    return { sl: sl, tp: tp, e0: lv.entry[0], e1: lv.entry[1], p: p,
      pos: { sl: at(sl), tp: at(tp), e0: at(lv.entry[0]), e1: at(lv.entry[1]), p: at(p) } };
  }

  // ---- 新手導覽（首次進頁 3 步）----
  var TOUR = [
    { title: "1. 先設定你的條件", text: "在「設定」填總預算、股價範圍，勾選想找哪一種（例如穩穩配息）。清單會依你的條件即時列出。", target: "#settings" },
    { title: "2. 看卡片的一句話", text: "每張卡片有一句白話總結（例如「目前偏弱，先觀察」）和符合度。符合度只代表符合你的條件，不是會漲的機率。", target: "#list" },
    { title: "3. 點卡片看「現在該怎麼辦」", text: "點開後有持股中、想進倉、想出倉三種情況的說明，還有參考價位和常見錯誤提醒。都只是依歷史價位計算的參考，不是買賣建議。", target: "#list" }
  ];

  root.StocksAdvice = { EXAMPLES: EXAMPLES, EXTRA_GLOSSARY: EXTRA_GLOSSARY, MISTAKES: MISTAKES, TOUR: TOUR,
    summary: summary, scenarios: scenarios, mistakes: mistakes, ladder: ladder };
})(typeof window !== "undefined" ? window : globalThis);
