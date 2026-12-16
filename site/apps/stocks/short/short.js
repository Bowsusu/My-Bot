// 短線選股頁（設計稿 Short artboard）：生活化選項（最近變熱門、剛站上月線、創近期新高、成交量夠大），只看個股，參考價位用短線算法。
(function () {
  "use strict";
  var C = window.StocksCore;
  function signed(v, d) { return v == null ? "—" : (v >= 0.05 ? "+" : "") + C.fmt(v, d) + "%"; }
  window.StocksScreenPage.start({
    side: "short",
    chips: C.SHORT_CHIPS,
    advDef: C.SHORT_DEFAULT,
    // [欄位, 說明, 符號, 單位, 「?」名詞]
    advLabels: [["vr_min", "成交量是平常的", "≥", "倍", "量能"], ["lots_min", "每天成交", "≥", "張", "成交量"],
      ["r5_warn", "5 天已漲超過", "", "% 就提醒", false]],
    defaults: [{ name: "小資短線", budget: 50000, pmin: 10, pmax: 100, chips: ["hot", "cross", "liquid"], adv: {} }],
    stats: function (s) {
      return [["量能", s.vr == null ? "—" : C.fmt(s.vr, 1) + " 倍", "量能"], ["月線", C.fmt(s.ma20, 1), "月線"], ["5 日漲跌", signed(s.r5, 1), false]];
    },
    sorts: {
      score: { label: "符合度" },
      vr: { label: "量能大", fn: function (a, b) { return (b.s.vr || 0) - (a.s.vr || 0); } },
      r5: { label: "5 日漲幅小", fn: function (a, b) { return (a.s.r5 || 0) - (b.s.r5 || 0); } },
      price: { label: "股價低", fn: function (a, b) { return a.s.close - b.s.close; } }
    }
  });
})();
