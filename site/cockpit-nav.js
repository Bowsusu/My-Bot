// 數位工作艙共用導覽列＋風格切換 v1（公開 repo site/cockpit-nav.js；diary-bot 的 src/ui/cockpit.js 是同一份，改一邊要同步）
// 放在 <head>（不要 defer）：先在 <html> 設 data-style 避免閃一下，頁面載入後把導覽列插在 <body> 最前面。
// 風格存在這個網域的 localStorage（cockpit.style）；首頁與行程頁不同網域，連過去時網址帶 ?cs= 讓對方跟上。
// <html data-nav="viewer">：家人唯讀，只留「行程」，不連回工作艙首頁。
(function () {
  var KEY = "cockpit.style", STYLES = ["a", "b", "c"];
  var HOME = "https://bowsuuse.com", DIARY = "https://diary-bot.n91207.workers.dev";
  var NAMES = { a: ["白灰", "預設，跟隨手機的淺色／深色"], b: ["深色導覽列", "內容淺色，頂端一條深色"], c: ["深色駕駛艙", "整站固定深色"] };
  var root = document.documentElement;
  function read() {
    try {
      var u = new URL(location.href), q = u.searchParams.get("cs");
      if (STYLES.indexOf(q) >= 0) {
        localStorage.setItem(KEY, q);
        u.searchParams.delete("cs");
        history.replaceState(history.state, "", u.pathname + u.search + u.hash);
        return q;
      }
      var s = localStorage.getItem(KEY);
      return STYLES.indexOf(s) >= 0 ? s : "a";
    } catch (e) { return "a"; }
  }
  var style = read();
  root.setAttribute("data-style", style);

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function link(u) {
    try { if (new URL(u).origin === location.origin) return u; } catch (e) { return u; }
    return u + (u.indexOf("?") >= 0 ? "&" : "?") + "cs=" + style;
  }
  function same(u) {
    try {
      var x = new URL(u), p = location.pathname === "/diary" ? "/" : location.pathname;
      return x.origin === location.origin && x.pathname === p;
    } catch (e) { return false; }
  }
  var nav, menu, btn;
  function build() {
    var viewer = root.getAttribute("data-nav") === "viewer";
    var links = viewer ? [["行程", DIARY + "/"]] : [
      ["今天", HOME + "/apps/today/"], ["行程", DIARY + "/"], ["加班月報", DIARY + "/report"],
      ["客戶", DIARY + "/clients"], ["派案表", DIARY + "/teams"], ["服務狀態", HOME + "/apps/health/"]];
    var logo = '<i aria-hidden="true"></i><span>工作艙</span>';
    var h = '<div class="ck-links">' +
      (viewer ? '<span class="ck-logo">' + logo + "</span>"
              : '<a class="ck-logo" data-u="' + HOME + '/" href="' + esc(link(HOME + "/")) + '"' + (same(HOME + "/") ? ' aria-current="page"' : "") + ' aria-label="工作艙首頁">' + logo + "</a>") +
      links.map(function (l) {
        return '<a data-u="' + esc(l[1]) + '" href="' + esc(link(l[1])) + '"' + (same(l[1]) ? ' aria-current="page"' : "") + ">" + esc(l[0]) + "</a>";
      }).join("") + "</div>" +
      '<div class="ck-sw"><button type="button" aria-haspopup="true" aria-expanded="false" aria-label="切換風格">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3v18M12 3a9 9 0 0 1 0 18"/></svg><span>風格</span></button>' +
      '<div class="ck-menu" role="menu" hidden><p>依心情切換，這台裝置會記住</p>' +
      STYLES.map(function (s) {
        return '<button type="button" role="menuitemradio" data-s="' + s + '" aria-checked="false"><span class="ck-chip ' + s + '" aria-hidden="true"></span><span>' +
          NAMES[s][0] + "<small>" + NAMES[s][1] + "</small></span></button>";
      }).join("") + "</div></div>";
    nav = document.createElement("nav");
    nav.className = "ck-nav";
    nav.setAttribute("aria-label", "工作艙導覽");
    nav.innerHTML = h;
    document.body.insertBefore(nav, document.body.firstChild);
    menu = nav.querySelector(".ck-menu");
    btn = nav.querySelector(".ck-sw>button");
    btn.addEventListener("click", function () { open(menu.hidden); });
    menu.addEventListener("click", function (e) {
      var b = e.target.closest("[data-s]");
      if (b) { apply(b.getAttribute("data-s"), true); open(false); btn.focus(); }
    });
    menu.addEventListener("keydown", function (e) { if (e.key === "Escape") { open(false); btn.focus(); } });
    document.addEventListener("click", function (e) { if (!menu.hidden && !nav.querySelector(".ck-sw").contains(e.target)) open(false); });
    sync();
  }
  function open(on) {
    menu.hidden = !on;
    btn.setAttribute("aria-expanded", String(on));
    if (on) { var c = menu.querySelector('[aria-checked="true"]'); if (c) c.focus(); }
  }
  function sync() {
    if (!nav) return;
    nav.querySelectorAll("[data-s]").forEach(function (b) { b.setAttribute("aria-checked", String(b.getAttribute("data-s") === style)); });
    nav.querySelectorAll("a[data-u]").forEach(function (a) { a.href = link(a.getAttribute("data-u")); });
  }
  function apply(s, save) {
    if (STYLES.indexOf(s) < 0) return;
    style = s;
    root.setAttribute("data-style", s);
    if (save) { try { localStorage.setItem(KEY, s); } catch (e) {} }
    sync();
  }
  window.addEventListener("storage", function (e) { if (e.key === KEY) apply(e.newValue, false); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build); else build();
})();
