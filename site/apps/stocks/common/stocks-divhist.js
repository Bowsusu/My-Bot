// 過去的除息／配息紀錄（Bow 12-19：上一次＋近一年合計＋填息；卡片一小行＋詳細頁一段）。
// 快照欄位 divh＝{d 上一次除權息日, k 息|權|權息, c 每股現金（分不出來是 null）, v 每股配發價值, pre 除權息前收盤,
//   f 第幾個交易日填息（還沒是 null）, y 近一年 v 合計, n 近一年次數}，由私人電腦收盤後放進去。
// 這支只負責文字（純函式）；拿掉這支檔案，股票頁其他功能照常。只描述過去，不是預測。
(function (root) {
  "use strict";
  function n(v) { return typeof v === "number" && isFinite(v) ? v : null; }
  function num(v) { return String(Math.round(v * 1000) / 1000); }
  function part(iso) { var a = String(iso).split("-"); return { y: +a[0], m: +a[1], d: +a[2] }; }
  function md(iso) { var p = part(iso); return p.m + "/" + p.d; }
  function ymd(iso) { var p = part(iso); return p.y + "/" + p.m + "/" + p.d; }
  var WORD = { "息": "填息", "權": "填權", "權息": "填權息" };

  /** 這次配了什麼：「2.5 元」「配股」「1.8 元＋配股」「現金＋配股（約 3.6 元）」 */
  function what(h) {
    if (h.k === "息") return num(h.c != null ? h.c : h.v) + " 元";
    if (h.k === "權") return "配股";
    return n(h.c) ? num(h.c) + " 元＋配股" : "現金＋配股（約 " + num(h.v) + " 元）";
  }
  function fill(h) {
    var w = WORD[h.k] || "填息";
    if (n(h.f) == null) return "還沒" + w;
    return h.f === 1 ? "當天就" + w : "第 " + h.f + " 個交易日" + w;
  }

  /** 卡片一小行：「💵 上次 6/3 配 2.5 元・第 4 個交易日填息・近一年 4 次共 3.2 元」 */
  function line(h) {
    if (!h || !h.d) return "";
    var t = "💵 上次 " + md(h.d) + " 配 " + what(h) + "・" + fill(h);
    if (h.n > 1 && n(h.y)) t += "・近一年 " + h.n + " 次共約 " + num(h.y) + " 元";
    return t;
  }

  /** 詳細頁說明：幾句白話。price＝現在價格、shares＝持有股數（都可省略） */
  function lines(h, price, shares) {
    if (!h || !h.d) return [];
    var out = ["上一次是 " + ymd(h.d) + "，每股配 " + what(h) + "。"];
    if (n(h.pre)) {
      var f = n(h.f) == null
        ? "除" + (h.k === "息" ? "息" : "權息") + "前一天收盤 " + C(h.pre) + " 元，到現在收盤還沒回到這個價格（還沒" + WORD[h.k] + "）。"
        : "除" + (h.k === "息" ? "息" : "權息") + "前一天收盤 " + C(h.pre) + " 元，" + (h.f === 1 ? "當天收盤就回到這個價格" : "第 " + h.f + " 個交易日收盤回到這個價格") + "（" + WORD[h.k] + "）。";
      out.push(f);
    }
    if (n(h.y)) {
      var t = "近一年配了 " + h.n + " 次，合計每股約 " + num(h.y) + " 元";
      if (n(price) && price > 0) t += "，用現在價格算大約是 " + (Math.round(h.y / price * 1000) / 10) + "%";
      if (shares) t += "；照你現在的 " + shares.toLocaleString("en-US") + " 股算，大約 " + Math.round(h.y * shares).toLocaleString("en-US") + " 元";
      out.push(t + "。");
    }
    if (h.k !== "息") out.push("配股的部分照除權參考價折算成元，實際拿到的是股票。");
    out.push("「填息」是除息後股價漲回除息前的價格；這只是過去的紀錄，以後配多少、會不會填息都不一定。");
    return out;
  }
  function C(v) { return String(Math.round(v * 100) / 100); }

  root.StocksDivhist = { line: line, lines: lines, what: what, fill: fill };
})(typeof window !== "undefined" ? window : globalThis);
