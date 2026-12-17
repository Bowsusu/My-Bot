// 除權息（Bow 12-17）：快照欄位 exdiv＝30 天內要除權息 {d, k:息|權|權息, cash?, stk?, sub?}，由私人電腦收盤後放進去。
// 這支只負責文字（純函式）＋卡片小標籤、詳細頁一段說明；拿掉這支檔案，股票頁其他功能照常。
(function (root) {
  "use strict";
  var WD = "日一二三四五六";
  function n(v) { return typeof v === "number" && isFinite(v) ? v : null; }
  function md(iso) { var d = new Date(iso + "T00:00:00"); return (d.getMonth() + 1) + "/" + d.getDate() + "（" + WD[d.getDay()] + "）"; }
  function num(v) { return String(Math.round(v * 10000) / 10000); }
  function prevWeekday(iso) {
    var d = new Date(iso + "T00:00:00");
    do { d.setDate(d.getDate() - 1); } while (d.getDay() === 0 || d.getDay() === 6);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  var TITLE = { "息": "除息", "權": "除權", "權息": "除權息" };

  /** 卡片標籤：「12/30 除息 1.9 元」 */
  function tag(e) {
    if (!e || !e.d) return "";
    var d = new Date(e.d + "T00:00:00");
    return (d.getMonth() + 1) + "/" + d.getDate() + " " + TITLE[e.k] + (n(e.cash) ? " " + num(e.cash) + " 元" : "");
  }

  /** 詳細頁說明：幾句白話。shares＝持有股數（可省略） */
  function lines(e, shares) {
    if (!e || !e.d) return [];
    var t = TITLE[e.k], out = [md(e.d) + t + "。"];
    if (n(e.cash)) {
      out.push("每股現金股利 " + num(e.cash) + " 元" + (shares ? "，你持有 " + shares.toLocaleString("en-US") + " 股，約可領 " + Math.round(e.cash * shares).toLocaleString("en-US") + " 元（會扣補充保費與匯費）" : "") + "。");
      out.push("除息當天開盤參考價會先扣掉 " + num(e.cash) + " 元，看起來像跌了，其實是把股利從股價拿出來發給你，不是真的跌。");
    } else if (e.k !== "權") out.push("現金股利金額還沒公告。");
    if (n(e.stk)) out.push("配股：每 1 股配 " + num(e.stk) + " 股，股價會依比例調低，但股數變多，總價值不變。");
    if (e.sub) out.push("這次是現金增資（可以花錢認購新股），股價會依比例調整；不認購不會少錢，但持股比例會變小。");
    out.push("要在 " + md(prevWeekday(e.d)) + "收盤時還持有，才領得到；之後才買就領不到這次的。");
    return out;
  }

  root.StocksExdiv = { tag: tag, lines: lines, prevWeekday: prevWeekday };
})(typeof window !== "undefined" ? window : globalThis);
