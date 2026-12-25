// 台股新手導覽（Bow 12-17）：第一次進長線／短線頁時跳出 3 步說明，看完記在這台裝置（localStorage），不再自動跳。
// 頁首「怎麼看」按鈕可以再看一次。不影響頁面其他功能；拿掉這支檔案頁面照常運作。
(function (root) {
  "use strict";
  var KEY = "stocks-tour-v1";
  var A = root.StocksAdvice;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function showInline() {
    var existing = document.getElementById("stocksTourInline");
    if (existing) { existing.scrollIntoView({ block: "nearest", behavior: "smooth" }); return; }
    var steps = A.TOUR, i = 0;
    var card = el("section", "tour tour-inline");
    card.id = "stocksTourInline";
    card.setAttribute("role", "region");
    card.setAttribute("aria-label", "新手導覽");
    card.style.cssText = "max-width:none;width:auto;box-sizing:border-box;margin:0;box-shadow:var(--st-shadow,none);";
    var dots = el("div", "tour-dots"), title = el("b", "tour-t"), text = el("p", "tour-p");
    var skip = el("button", "st-btn2", "知道了"), prev = el("button", "st-btn2", "上一步"), next = el("button", "st-btn2 p", "下一步");
    [skip, prev, next].forEach(function (b) { b.type = "button"; });
    var btns = el("div", "tour-btns");
    btns.appendChild(skip); btns.appendChild(prev); btns.appendChild(next);
    card.appendChild(dots); card.appendChild(title); card.appendChild(text); card.appendChild(btns);
    var anchor = document.querySelector(".st-cols") || document.querySelector(".st-main") || document.body;
    if (anchor.parentNode && anchor.classList && anchor.classList.contains("st-cols")) {
      anchor.parentNode.insertBefore(card, anchor);
    } else if (anchor.firstChild) {
      anchor.insertBefore(card, anchor.firstChild);
    } else {
      anchor.appendChild(card);
    }
    function draw() {
      var s = steps[i];
      dots.textContent = "";
      steps.forEach(function (_, j) { dots.appendChild(el("i", j === i ? "on" : null)); });
      title.textContent = s.title;
      text.textContent = s.text;
      prev.hidden = i === 0;
      next.textContent = i === steps.length - 1 ? "完成" : "下一步";
    }
    function done() {
      try { localStorage.setItem(KEY, "1"); } catch (e) { /* 無痕模式存不了就算了 */ }
      card.remove();
    }
    skip.addEventListener("click", done);
    prev.addEventListener("click", function () { if (i > 0) { i--; draw(); } });
    next.addEventListener("click", function () { if (i < steps.length - 1) { i++; draw(); } else done(); });
    draw();
  }

  function show() {
    if (document.documentElement.hasAttribute("data-tech")) { showInline(); return; }
    var steps = A.TOUR, i = 0, lit = null;
    var wrap = el("div", "tour-wrap");
    var card = el("div", "tour");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.setAttribute("aria-label", "新手導覽");
    var dots = el("div", "tour-dots"), title = el("b", "tour-t"), text = el("p", "tour-p");
    var skip = el("button", "st-btn2", "略過"), prev = el("button", "st-btn2", "上一步"), next = el("button", "st-btn2 p", "下一步");
    [skip, prev, next].forEach(function (b) { b.type = "button"; });
    var btns = el("div", "tour-btns");
    btns.appendChild(skip); btns.appendChild(prev); btns.appendChild(next);
    card.appendChild(dots); card.appendChild(title); card.appendChild(text); card.appendChild(btns);
    wrap.appendChild(card);
    // 暗底在亮起來的區塊下面、說明框在最上面（說明框不會被亮起來的卡片蓋住）
    var dim = el("div", "tour-dim");
    document.body.appendChild(dim);
    document.body.appendChild(wrap);

    function draw() {
      var s = steps[i];
      dots.textContent = "";
      steps.forEach(function (_, j) { dots.appendChild(el("i", j === i ? "on" : null)); });
      title.textContent = s.title;
      text.textContent = s.text;
      prev.hidden = i === 0;
      next.textContent = i === steps.length - 1 ? "開始使用" : "下一步";
      if (lit) lit.classList.remove("tour-lit");
      lit = document.querySelector(s.target);
      if (lit) { lit.classList.add("tour-lit"); lit.scrollIntoView({ block: "center", behavior: "smooth" }); }
      next.focus();
    }
    function done() {
      try { localStorage.setItem(KEY, "1"); } catch (e) { /* 無痕模式存不了就算了 */ }
      if (lit) lit.classList.remove("tour-lit");
      wrap.remove(); dim.remove();
    }
    skip.addEventListener("click", done);
    prev.addEventListener("click", function () { if (i > 0) { i--; draw(); } });
    next.addEventListener("click", function () { if (i < steps.length - 1) { i++; draw(); } else done(); });
    document.addEventListener("keydown", function esc(e) {
      if (!wrap.isConnected) { document.removeEventListener("keydown", esc); return; }
      if (e.key === "Escape") { document.removeEventListener("keydown", esc); done(); }
    });
    draw();
  }

  function seen() { try { return localStorage.getItem(KEY) === "1"; } catch (e) { return true; } }

  function mount() {
    var h = document.querySelector(".st-head h1");
    if (h) {
      var b = el("button", "st-howto", "怎麼看");
      b.type = "button";
      b.addEventListener("click", show);
      h.appendChild(b);
    }
    if (!seen()) setTimeout(show, 600);   // 等設定區畫好再跳
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  root.StocksTour = { show: show };
})(window);
