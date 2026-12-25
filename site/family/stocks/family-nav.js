// 家人版股票頁共用：分頁導覽（4 頁大按鈕或首頁「☰ 更多」選單）、免責一句、把「加入關注／記錄買進」導回家人版首頁。
// 只在 /family/stocks/ 底下的頁面載入；不影響 Bow 的 /apps/stocks/。
(function (root) {
  "use strict";
  var HOME = "/family/stocks/";
  root.StocksLinks = {
    watch: HOME,
    buy: function (code, side) { return HOME + "?add=" + encodeURIComponent(code) + "&h=" + side; }
  };
  // K 線圖：家人版預設看 20 天（媽媽 12-19 反饋），之後她自己放大縮小會記住
  root.StocksChartDefaultShow = 20;
  root.StocksChartPrefKey = "fam-chart-pref";
  var PAGES = [["mine", "⭐", "我的股票", HOME], ["long", "📈", "長線存股", HOME + "long/"],
    ["short", "⚡", "短線選股", HOME + "short/"], ["help", "❓", "怎麼用", HOME + "help/"]];

  function renderLinks(nav) {
    if (!nav) return;
    var on = nav.getAttribute("data-on");
    nav.setAttribute("aria-label", "股票分頁");
    PAGES.forEach(function (p) {
      var a = document.createElement("a");
      a.href = p[3];
      var i = document.createElement("span"); i.setAttribute("aria-hidden", "true"); i.textContent = p[1];
      a.appendChild(i);
      a.appendChild(document.createTextNode(p[2]));
      if (p[0] === on) a.setAttribute("aria-current", "page");
      nav.appendChild(a);
    });
  }

  function mount() {
    renderLinks(document.getElementById("famNav"));
    renderLinks(document.getElementById("famMenuNav"));
    // B7：家人版長線／短線「查個股」輸入框提示字縮短，避免手機／桌機被截斷
    var lookIn = document.querySelector("#lookup input[type='search']");
    if (lookIn && lookIn.placeholder && lookIn.placeholder.length > 14) {
      lookIn.placeholder = "代號或名稱，如 2330";
    }
    var d = document.getElementById("famDisc");
    if (d) d.textContent = "⚠ 只是參考，不是買賣建議，也不保證賺錢。要不要買、買多少，都由你自己決定。";
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})(window);
