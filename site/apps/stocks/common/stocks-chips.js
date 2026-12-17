// 籌碼面（Bow 12-17）：快照欄位 chip＝{f 外資, t 投信, d 自營商（張，正＝買超）, f5/t5 近 5 日合計, fs/ts 連續天數, m/mc 融資餘額/增減, s/sc 融券}。
// 資料是「前一個交易日」的（融資融券晚上才公布），日期在快照 chip_date。只描述過去，不是預測。
// 這支只負責文字＋卡片一行、詳細頁一段；拿掉這支檔案，股票頁其他功能照常。
(function (root) {
  "use strict";
  function n(v) { return typeof v === "number" && isFinite(v) ? v : null; }
  function lots(v) { var a = Math.abs(v); return a >= 10000 ? (a / 10000).toFixed(1) + " 萬張" : a.toLocaleString("en-US") + " 張"; }

  var GLOSS = {
    "三大法人": "外資（外國投資機構）、投信（國內基金公司）、自營商（券商自己的錢）。資金大，常被當成「大戶在做什麼」的參考。",
    "融資": "跟券商借錢買股票，通常是散戶。融資增加＝借錢買的人變多；股價跌時這些人可能被迫賣，會讓跌勢更急。",
    "融券": "跟券商借股票先賣，等跌了再買回來還，是在賭會跌。"
  };
  var EX = {
    "三大法人": "例：外資連 3 天買超，就像大賣場連續幾天大量進貨，代表大戶最近看好；但大戶也會看錯。",
    "融資": "例：融資增加 5%，像很多人刷卡買同一樣東西；價格一跌，刷卡的人壓力最大、最容易急著賣。",
    "融券": "例：融券很多的股票，如果反而上漲，借券的人要趕快買回來，有時會漲得更快（軋空）。"
  };
  if (root.StocksAdvice) {
    for (var k in GLOSS) root.StocksAdvice.EXTRA_GLOSSARY[k] = GLOSS[k];
    for (var j in EX) root.StocksAdvice.EXAMPLES[j] = EX[j];
  }

  function who(name, v, s) {
    if (n(v) === null || v === 0) return null;
    if (n(s) !== null && Math.abs(s) >= 2) return name + "連 " + Math.abs(s) + " 天" + (s > 0 ? "買超" : "賣超");
    return name + (v > 0 ? "買超" : "賣超");
  }
  function marginPct(c) { return n(c.m) && c.m > 0 && n(c.mc) ? c.mc / (c.m - c.mc || c.m) * 100 : null; }

  /** 卡片一行：{text, tone:up|down|flat}；沒有資料回 null */
  function line(c) {
    if (!c) return null;
    var parts = [who("外資", c.f, c.fs), who("投信", c.t, c.ts)].filter(Boolean);
    var mp = marginPct(c);
    if (mp !== null && Math.abs(mp) >= 1) parts.push("融資" + (mp > 0 ? "增" : "減") + " " + Math.abs(mp).toFixed(1) + "%");
    if (!parts.length) return { text: "法人沒有明顯買賣", tone: "flat" };
    var buy = (c.f > 0 ? 1 : c.f < 0 ? -1 : 0) + (c.t > 0 ? 1 : c.t < 0 ? -1 : 0);
    return { text: parts.join("、"), tone: buy >= 2 ? "up" : buy <= -2 ? "down" : "flat" };
  }

  /** 詳細頁幾句白話 */
  function lines(c) {
    if (!c) return [];
    var out = [];
    if (n(c.f) !== null) {
      out.push("外資" + (c.f === 0 ? "沒有買賣" : (c.f > 0 ? "買超 " : "賣超 ") + lots(c.f)) +
        (n(c.fs) !== null && Math.abs(c.fs) >= 2 ? "，已連 " + Math.abs(c.fs) + " 天" + (c.fs > 0 ? "買" : "賣") : "") +
        (n(c.f5) !== null ? "；近 5 天合計" + (c.f5 >= 0 ? "買超 " : "賣超 ") + lots(c.f5) : "") + "。");
      out.push("投信" + (c.t === 0 ? "沒有買賣" : (c.t > 0 ? "買超 " : "賣超 ") + lots(c.t)) +
        (n(c.ts) !== null && Math.abs(c.ts) >= 2 ? "，已連 " + Math.abs(c.ts) + " 天" + (c.ts > 0 ? "買" : "賣") : "") + "；自營商" +
        (c.d === 0 ? "沒有買賣" : (c.d > 0 ? "買超 " : "賣超 ") + lots(c.d)) + "。");
    }
    var mp = marginPct(c);
    if (n(c.m) !== null) {
      out.push("融資餘額 " + lots(c.m) + (mp !== null && c.mc !== 0 ? "，比前一天" + (c.mc > 0 ? "增加 " : "減少 ") + lots(c.mc) + "（" + Math.abs(mp).toFixed(1) + "%）" : "") +
        (mp !== null && mp >= 3 ? "；借錢買的人變多，股價回檔時賣壓可能比較重" : mp !== null && mp <= -3 ? "；借錢買的人在退場" : "") + "。");
      if (n(c.s) && c.s > 0) out.push("融券餘額 " + lots(c.s) + (c.sc ? "（" + (c.sc > 0 ? "增加 " : "減少 ") + lots(c.sc) + "）" : "") + "。");
    }
    out.push("法人買不代表一定會漲，賣也不代表一定會跌，只是看大戶最近的動作。");
    return out;
  }

  root.StocksChips = { line: line, lines: lines, GLOSS: GLOSS };
})(typeof window !== "undefined" ? window : globalThis);
