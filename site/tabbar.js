// 手機底部分頁列（Bow 12-14 定案的手機版設計）：今天／行程／加班／報帳／股票／辦公室／更多（報帳 12-23 加）。
// 獨立檔案，只負責連結：頁面載入 /tabbar.css 和 /tabbar.js（defer）就會在 <body> 最後面加一條分頁列；拿掉兩行就恢復原樣，不影響頁面本身。
// 寬度 ≥ 900px（桌機、iPad 橫放）由 tabbar.css 藏起來。家人唯讀（<html data-nav="viewer">）不顯示。
// 目前在哪一頁：<html data-tab="today|diary|ot|expense|stock|office|more">，沒寫就看網址猜。
// 角標：其他程式可呼叫 window.CockpitTabbar.badge('ot', 數量)，0 或空白就拿掉。只寫 textContent。
(function () {
  var HOME = "https://bowsuuse.com", DIARY = "https://bowsuuse.com/diary";
  var TABS = [
    { id: "today", label: "今天", href: HOME + "/apps/today/", d: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" },
    { id: "diary", label: "行程", href: DIARY + "/", d: "M6 5h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM3 10h18M8 3v4M16 3v4" },
    { id: "ot", label: "加班", href: DIARY + "/overtime", d: "M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9v4l2.5 2.5M9 2h6" },
    { id: "expense", label: "報帳", href: DIARY + "/expense", d: "M7 3h10a2 2 0 0 1 2 2v16l-3-2-3 2-3-2-3 2V5a2 2 0 0 1 2-2zM9 8h6M9 12h6M9 16h4" },
    { id: "stock", label: "股票", href: HOME + "/apps/stocks/long/", d: "M3 17l6-6 4 4 8-8M15 7h6v6" },
    { id: "office", label: "辦公室", href: HOME + "/", d: "M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M2 21h20M8 7h4M8 11h4M8 15h4" },
    { id: "more", label: "更多", href: HOME + "/apps/more/", d: "M5 3h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM16 3h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM5 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2zM16 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2z" }
  ];
  var IDS = TABS.map(function (t) { return t.id; });

  /** 目前分頁：data-tab 優先，否則依網址判斷（給測試用，所以不碰 DOM） */
  function current(tab, host, path) {
    if (IDS.indexOf(tab) >= 0) return tab;
    host = String(host || ""); path = String(path || "/");
    if (host.indexOf("diary-bot") === 0) return path.indexOf("/overtime") === 0 ? "ot" : path.indexOf("/expense") === 0 ? "expense" : "diary";
    if (path === "/diary" || path.indexOf("/diary/") === 0) return path.indexOf("/diary/overtime") === 0 ? "ot" : path.indexOf("/diary/expense") === 0 ? "expense" : "diary";
    if (path === "/expense" || path.indexOf("/expense/") === 0) return "expense";
    if (path.indexOf("/apps/today") === 0) return "today";
    if (path.indexOf("/apps/stocks") === 0) return "stock";
    if (path.indexOf("/apps/more") === 0 || path.indexOf("/apps/health") === 0 || path.indexOf("/apps/tasks") === 0) return "more";
    if (path === "/" || path === "/index.html") return "office";
    return "";
  }

  /** 角標文字：正整數才顯示，超過 9 顯示 9+ */
  function badgeText(n) {
    n = Math.floor(Number(n));
    if (!isFinite(n) || n <= 0) return "";
    return n > 9 ? "9+" : String(n);
  }

  var NS = "http://www.w3.org/2000/svg";
  function icon(d) {
    var s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("aria-hidden", "true");
    var p = document.createElementNS(NS, "path");
    p.setAttribute("d", d);
    s.appendChild(p);
    return s;
  }

  var nav = null, pending = {};
  function badge(id, n) {
    pending[id] = n;
    if (!nav) return;
    var b = nav.querySelector('[data-tab-badge="' + id + '"]');
    if (!b) return;
    var t = badgeText(n);
    b.textContent = t;
    b.hidden = !t;
  }

  function mount() {
    var root = document.documentElement;
    if (root.getAttribute("data-nav") === "viewer" || document.querySelector(".ck-tabbar")) return;
    var on = current(root.getAttribute("data-tab"), location.hostname, location.pathname);
    nav = document.createElement("nav");
    nav.className = "ck-tabbar";
    nav.setAttribute("aria-label", "主要分頁");
    TABS.forEach(function (t) {
      var a = document.createElement("a");
      a.href = t.href;
      if (t.id === on) a.setAttribute("aria-current", "page");
      a.appendChild(icon(t.d));
      var l = document.createElement("span");
      l.textContent = t.label;
      a.appendChild(l);
      var b = document.createElement("b");
      b.className = "ck-tab-badge";
      b.setAttribute("data-tab-badge", t.id);
      b.hidden = true;
      a.appendChild(b);
      nav.appendChild(a);
    });
    document.body.appendChild(nav);
    root.classList.add("has-tabbar");
    Object.keys(pending).forEach(function (k) { badge(k, pending[k]); });
  }

  window.CockpitTabbar = { badge: badge, current: current, badgeText: badgeText, TABS: TABS };
  if (typeof document === "undefined") return;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
