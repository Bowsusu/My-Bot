// 長線存股頁（設計稿 Main artboard）：生活化選項（穩穩配息、價格不貴、大公司、不追高、含 ETF），參考價位用長線算法。
(function () {
  "use strict";
  var C = window.StocksCore;
  window.StocksScreenPage.start({
    side: "long",
    chips: C.LONG_CHIPS,
    advDef: C.LONG_DEFAULT,
    // [欄位, 說明, 符號, 單位, 「?」名詞]
    advLabels: [["dy_min", "殖利率", "≥", "%", "殖利率"], ["pe_max", "本益比", "≤", "", "本益比"], ["pb_max", "股價淨值比", "≤", "", "股價淨值比"],
      ["volat_max", "每日波動", "≤", "%", "波動"], ["value_min", "每日成交金額", "≥", "百萬元", "大公司"]],
    defaults: [{ name: "保守存股", budget: 100000, pmin: 20, pmax: 150, chips: ["dividend", "cheap", "etf"], adv: {} }],
    stats: function (s) {
      return s.etf
        ? [["殖利率", "—", "殖利率"], ["本益比", "—", "本益比"], ["近一年漲跌", s.r250 == null ? "—" : (s.r250 > 0 ? "+" : "") + C.fmt(s.r250, 0) + "%", false]]
        : [["殖利率", s.dy == null ? "—" : C.fmt(s.dy, 1) + "%", "殖利率"], ["本益比", C.fmt(s.pe, 1), "本益比"], ["股價淨值比", C.fmt(s.pb, 2), "股價淨值比"]];
    },
    sorts: {
      score: { label: "符合度" },
      dy: { label: "殖利率", fn: function (a, b) { return (b.s.dy || 0) - (a.s.dy || 0); } },
      pe: { label: "本益比低", fn: function (a, b) { return (a.s.pe || 999) - (b.s.pe || 999); } },
      price: { label: "股價低", fn: function (a, b) { return a.s.close - b.s.close; } }
    }
  });
})();
