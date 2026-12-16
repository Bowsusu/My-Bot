// 台股四頁共用的上方小分頁（長線存股／短線選股／我的持股／關注）＋免責說明。
// 頁面放 <nav id="stSub" data-on="long"></nav> 和 <div id="stDisc"></div> 就好；純連結，不影響其他頁。
(function () {
  "use strict";
  var PAGES = [["long", "長線存股", "/apps/stocks/long/"], ["short", "短線選股", "/apps/stocks/short/"],
    ["holdings", "我的持股", "/apps/stocks/holdings/"], ["watch", "關注", "/apps/stocks/watch/"]];
  function mount() {
    var nav = document.getElementById("stSub");
    if (nav) {
      var on = nav.getAttribute("data-on");
      nav.setAttribute("aria-label", "股票分頁");
      PAGES.forEach(function (p) {
        var a = document.createElement("a");
        a.href = p[2];
        a.textContent = p[1];
        if (p[0] === on) a.setAttribute("aria-current", "page");
        nav.appendChild(a);
      });
    }
    var d = document.getElementById("stDisc");
    if (d) {
      d.className = "st-disc";
      var NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg");
      s.setAttribute("width", "16"); s.setAttribute("height", "16"); s.setAttribute("viewBox", "0 0 24 24");
      s.setAttribute("fill", "none"); s.setAttribute("stroke", "#fbbf24"); s.setAttribute("stroke-width", "2"); s.setAttribute("aria-hidden", "true");
      var p = document.createElementNS(NS, "path");
      p.setAttribute("d", "M12 3l10 18H2zM12 10v4M12 17.5v.5");
      s.appendChild(p);
      d.appendChild(s);
      var t = document.createElement("span");
      t.textContent = "只是篩選參考，不是買賣建議，也不保證賺錢。要不要買、買多少，都由你自己決定。";
      d.appendChild(t);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})();
