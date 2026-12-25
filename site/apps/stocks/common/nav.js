// 台股三頁共用的上方小分頁（總覽／長線選股／短線選股）、免責說明＋看盤長頸鹿狀態卡。
// 頁面放 <nav id="stSub" data-on="long"></nav>、<div id="stDisc"></div> 和 <div id="stGiraffe"></div> 就好；純連結，不影響其他頁。
(function () {
  "use strict";
  var PAGES = [["overview", "總覽", "/apps/stocks/"], ["long", "長線", "/apps/stocks/long/"], ["short", "短線", "/apps/stocks/short/"]];
  var CHAR_BASE = "/office/chars/";
  var GIRAFFE_COPY = {
    work: ["看盤中", "交易日 08:30–18:00 守望大盤與個股快照，可搭配條件與參考價位檢視。"],
    sleep: ["休市中", "目前非看盤時段，頁面顯示最近一次收盤資料與你設定的條件。"],
    bad: ["資料異常", "目前讀不到最新市場資料，請稍後再試或檢查連線。"]
  };

  function giraffeUrl(pose, anim) {
    var k = GIRAFFE_COPY[pose] ? pose : "work";
    return CHAR_BASE + (anim ? "anim/" : "") + "gf-" + k + ".webp";
  }

  function isMarketHours(now) {
    try {
      var wd = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Taipei", weekday: "short" }).format(now);
      if (wd === "Sat" || wd === "Sun") return false;
      var hm = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit", hour12: false }).format(now).split(":");
      var m = (+hm[0] % 24) * 60 + +hm[1];
      return m >= 8 * 60 + 30 && m < 18 * 60;
    } catch (e) { return true; }
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function mountGiraffe(pose, note) {
    var host = document.getElementById("stGiraffe");
    if (!host) return;
    var k = GIRAFFE_COPY[pose] ? pose : (isMarketHours(new Date()) ? "work" : "sleep");
    var copy = GIRAFFE_COPY[k];
    host.textContent = "";
    host.className = "st-guard " + k;
    var av = el("div", "st-guard-av");
    var pic = document.createElement("picture");
    var src = document.createElement("source");
    src.media = "(prefers-reduced-motion: reduce)";
    src.srcset = giraffeUrl(k);
    var img = document.createElement("img");
    img.src = giraffeUrl(k, true);
    img.alt = "";
    img.width = 48;
    img.height = 48;
    img.decoding = "async";
    img.draggable = false;
    img.addEventListener("error", function () { host.hidden = true; });
    pic.appendChild(src);
    pic.appendChild(img);
    av.appendChild(pic);
    var body = el("div", "st-guard-body");
    var top = el("div", "st-guard-top");
    top.appendChild(el("b", null, "看盤長頸鹿"));
    var badge = el("span", "st-guard-tag " + k);
    badge.appendChild(el("i", null));
    badge.appendChild(document.createTextNode(copy[0]));
    top.appendChild(badge);
    body.appendChild(top);
    body.appendChild(el("p", null, note || copy[1]));
    host.appendChild(av);
    host.appendChild(body);
    host.hidden = false;
  }

  function mount() {
    var nav = document.getElementById("stSub");
    if (nav) {
      var on = nav.getAttribute("data-on");
      nav.setAttribute("aria-label", "股票分頁");
      PAGES.forEach(function (p) {
        var a = document.createElement("a");
        a.href = p[2];
        a.textContent = p[1];
        if (p[0] !== "overview") a.appendChild(el("span", "st-sub-w", "選股"));     // 總覽手機版太窄時由 CSS 收起這兩個字
        if (p[0] === on) a.setAttribute("aria-current", "page");
        nav.appendChild(a);
      });
    }
    var d = document.getElementById("stDisc");
    if (d) {
      d.className = "st-disc";
      var NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg");
      s.setAttribute("width", "16"); s.setAttribute("height", "16"); s.setAttribute("viewBox", "0 0 24 24");
      s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", "2"); s.setAttribute("aria-hidden", "true");
      var p = document.createElementNS(NS, "path");
      p.setAttribute("d", "M12 3l10 18H2zM12 10v4M12 17.5v.5");
      s.appendChild(p);
      d.appendChild(s);
      var t = document.createElement("span");
      t.textContent = "只是篩選參考，不是買賣建議，也不保證賺錢。要不要買、買多少，都由你自己決定。";
      d.appendChild(t);
    }
    mountGiraffe();
  }

  window.StocksMascot = { set: mountGiraffe, url: giraffeUrl };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
})();
