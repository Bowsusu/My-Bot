// 數位工作艙共用導覽列＋風格切換 v2（公開 repo site/cockpit-nav.js；diary-bot 的 src/ui/cockpit.js 是同一份，改一邊要同步）
// 放在 <head>（不要 defer）：先在 <html> 設 data-style 避免閃一下，頁面載入後把導覽列插在 <body> 最前面。
// 風格存在這個網域的 localStorage（cockpit.style）；首頁與行程頁不同網域，連過去時網址帶 ?cs= 讓對方跟上。
// <html data-nav="viewer">：家人唯讀，只留「行程」，不連回工作艙首頁。
// v2 自訂顏色：風格選單「自訂顏色」可針對各區塊（背景、卡片、框線、文字、次要文字、主色、導覽列）用調色盤或 RGB／色碼改色，
// 疊在目前風格上，存 localStorage（cockpit.colors）；跨網域連結帶 ?cc=（例 bg-ffffff.sky-2563eb，0＝沒有自訂）。
// 只接受 #rrggbb，寫進頁面前一律重新驗證；沒自訂的部分自動配對比（例如只改背景，文字會自動變黑或白）。
(function () {
  var KEY = "cockpit.style", STYLES = ["a", "b", "c"], CKEY = "cockpit.colors";
  var PARTS = [["bg", "背景", "整頁底色"], ["bg2", "卡片／區塊", "卡片、輸入框、選單底色"], ["line", "框線", "卡片邊框、分隔線"],
    ["ink", "主要文字", ""], ["mute", "次要文字", "說明、日期等灰字"], ["sky", "主色", "按鈕、連結、重點"], ["nav", "導覽列", "最上面那一條"]];
  var PKEYS = PARTS.map(function (p) { return p[0]; });
  var PRESETS = ["#ffffff", "#f4f4f5", "#e4e4e7", "#a1a1aa", "#62626b", "#18181b", "#0c0e12", "#1e293b",
    "#fdf6e3", "#c2a15a", "#ea580c", "#e11d48", "#7c3aed", "#2563eb", "#0d9488", "#16a34a"];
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

  // ---- 自訂顏色 ----
  function hex2(n) { return ("0" + Math.round(+n).toString(16)).slice(-2); }
  // 使用者輸入：#rrggbb、#rgb、「194, 161, 90」、rgb(194,161,90)、全形逗號或空白分隔；其他一律 null
  function norm(v) {
    v = String(v == null ? "" : v).trim();
    var m = /^#?([0-9a-f]{6})$/i.exec(v);
    if (m) return "#" + m[1].toLowerCase();
    m = /^#?([0-9a-f]{3})$/i.exec(v);
    if (m) return "#" + m[1].split("").map(function (c) { return c + c; }).join("").toLowerCase();
    m = /^(?:rgb\s*\(\s*)?(\d{1,3})\s*[,，\s]\s*(\d{1,3})\s*[,，\s]\s*(\d{1,3})\s*\)?$/i.exec(v);
    if (m && +m[1] < 256 && +m[2] < 256 && +m[3] < 256) return "#" + hex2(m[1]) + hex2(m[2]) + hex2(m[3]);
    return null;
  }
  function ok6(v) { return typeof v === "string" && /^#[0-9a-f]{6}$/.test(v); }
  function clean(o) {
    var r = {};
    if (o && typeof o === "object") PKEYS.forEach(function (k) { var v = norm(o[k]); if (v) r[k] = v; });
    return r;
  }
  function enc(c) { var a = PKEYS.filter(function (k) { return c[k]; }).map(function (k) { return k + "-" + c[k].slice(1); }); return a.length ? a.join(".") : "0"; }
  function dec(q) {
    var r = {};
    String(q).split(".").forEach(function (x) { var m = /^([a-z0-9]{2,4})-([0-9a-f]{6})$/.exec(x); if (m && PKEYS.indexOf(m[1]) >= 0) r[m[1]] = "#" + m[2]; });
    return r;
  }
  function rgbOf(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
  function lum(h) {
    var c = rgbOf(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function readColors() {
    try {
      var u = new URL(location.href), q = u.searchParams.get("cc");
      if (q !== null) {
        var c = dec(q);
        if (Object.keys(c).length) localStorage.setItem(CKEY, JSON.stringify(c)); else localStorage.removeItem(CKEY);
        u.searchParams.delete("cc");
        history.replaceState(history.state, "", u.pathname + u.search + u.hash);
        return c;
      }
      return clean(JSON.parse(localStorage.getItem(CKEY) || "{}"));
    } catch (e) { return {}; }
  }
  var VARS = ["--bg", "--bg2", "--card", "--line", "--ink", "--mute", "--sky", "--skybg", "--nav-bg", "--nav-ink", "--nav-line", "--nav-on", "color-scheme"];
  function paintColors(c) {
    var st = root.style;
    VARS.forEach(function (v) { st.removeProperty(v); });
    function set(v, x) { st.setProperty(v, x); }
    if (ok6(c.bg)) {
      var dark = lum(c.bg) < 0.18;
      set("--bg", c.bg); set("color-scheme", dark ? "dark" : "light");
      // 沒自訂的部分依背景自動配，避免深底深字
      if (!ok6(c.ink)) set("--ink", dark ? "#f4f4f5" : "#18181b");
      if (!ok6(c.mute)) set("--mute", dark ? "#a1a1aa" : "#62626b");
      if (!ok6(c.bg2)) { set("--bg2", "color-mix(in srgb, " + c.bg + " 92%, " + (dark ? "#ffffff" : "#18181b") + ")"); set("--card", "var(--bg2)"); }
      if (!ok6(c.line)) set("--line", "color-mix(in srgb, " + c.bg + " 82%, " + (dark ? "#ffffff" : "#18181b") + ")");
    }
    if (ok6(c.bg2)) { set("--bg2", c.bg2); set("--card", c.bg2); }
    if (ok6(c.line)) set("--line", c.line);
    if (ok6(c.ink)) set("--ink", c.ink);
    if (ok6(c.mute)) set("--mute", c.mute);
    if (ok6(c.sky)) { set("--sky", c.sky); set("--skybg", "color-mix(in srgb, " + c.sky + " 16%, var(--bg))"); }
    if (ok6(c.nav)) {
      var nd = lum(c.nav) < 0.18;
      set("--nav-bg", c.nav); set("--nav-ink", nd ? "#f8fafc" : "#18181b"); set("--nav-line", c.nav);
      set("--nav-on", nd ? "rgba(255,255,255,.14)" : "rgba(0,0,0,.07)");
    } else if (ok6(c.bg) && style !== "b" && style !== "c") {
      set("--nav-bg", "var(--bg)"); set("--nav-ink", "var(--ink)"); set("--nav-line", "var(--line)"); set("--nav-on", "var(--bg2)");
    }
  }
  var colors = readColors();
  paintColors(colors);

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function link(u) {
    try { if (new URL(u).origin === location.origin) return u; } catch (e) { return u; }
    return u + (u.indexOf("?") >= 0 ? "&" : "?") + "cs=" + style + "&cc=" + enc(colors);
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
      ["報帳", DIARY + "/expense"], ["客戶", DIARY + "/clients"], ["派案表", DIARY + "/teams"],
      ["股票", HOME + "/apps/stocks/long/"], ["服務狀態", HOME + "/apps/health/"]];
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
      }).join("") +
      '<button type="button" role="menuitem" data-x="colors" class="ck-cus"><span class="ck-chip x" aria-hidden="true"></span><span>自訂顏色<small>' +
      '各區塊用調色盤或 RGB／色碼</small></span></button></div></div>';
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
      if (b) { apply(b.getAttribute("data-s"), true); open(false); btn.focus(); return; }
      if (e.target.closest("[data-x=colors]")) { open(false); openColors(); }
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
    paintColors(colors);
    sync();
    if (dlg && dlg.open) paintDlg();
  }
  window.addEventListener("storage", function (e) {
    if (e.key === KEY) apply(e.newValue, false);
    if (e.key === CKEY) { try { colors = clean(JSON.parse(e.newValue || "{}")); } catch (err) { colors = {}; } paintColors(colors); sync(); }
  });

  // ---- 自訂顏色對話框 ----
  var dlg, draft = {}, saved = {}, sel = "bg";
  // 目前實際顯示的顏色（含風格與明暗），用來預先填入
  function shown(k) {
    var v = { bg: "--bg", bg2: "--bg2", line: "--line", ink: "--ink", mute: "--mute", sky: "--sky", nav: "--nav-bg" }[k];
    var p = document.createElement("span");
    p.style.color = "var(" + v + ")"; p.style.display = "none";
    document.body.appendChild(p);
    var c = getComputedStyle(p).color; p.remove();
    var m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c);
    if (m) return "#" + hex2(m[1]) + hex2(m[2]) + hex2(m[3]);
    m = /^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/.exec(c);
    if (m) return "#" + hex2(m[1] * 255) + hex2(m[2] * 255) + hex2(m[3] * 255);
    return "#808080";
  }
  function buildDlg() {
    dlg = document.createElement("dialog");
    dlg.className = "ck-dlg";
    dlg.setAttribute("aria-label", "自訂顏色");
    dlg.innerHTML = '<form method="dialog"><h3>自訂顏色</h3><p class="ck-hint">先點一個區塊，再用調色盤、下方常用色，或輸入 RGB（例 194, 161, 90）／色碼（例 #c2a15a）。' +
      '會疊在目前風格上，只存在這台裝置。沒改的區塊照風格，文字顏色會依背景自動配。</p><div class="ck-rows" role="radiogroup" aria-label="區塊">' +
      PARTS.map(function (p) {
        return '<div class="ck-row" data-k="' + p[0] + '"><button type="button" class="ck-pick" role="radio" aria-checked="false"><span class="ck-sw2"></span><span><b>' + p[1] + "</b>" +
          (p[2] ? "<small>" + p[2] + "</small>" : "") + '<em class="ck-tag">自訂</em></span></button>' +
          '<input type="color" aria-label="' + p[1] + ' 調色盤"><input type="text" autocomplete="off" spellcheck="false" aria-label="' + p[1] + ' RGB 或色碼">' +
          '<button type="button" class="ck-clr" aria-label="' + p[1] + ' 還原成風格預設" title="還原成風格預設">↺</button></div>';
      }).join("") + '</div><div class="ck-foot"><div class="ck-ps" aria-label="常用色（套用到選取的區塊）">' +
      PRESETS.map(function (h) { return '<button type="button" data-p="' + h + '" style="background:' + h + '" aria-label="' + h + '"></button>'; }).join("") +
      '</div><p class="ck-warn" role="status"></p><div class="ck-acts"><button type="button" class="ck-rs">全部還原</button><button type="button" class="ck-cc">取消</button>' +
      '<button type="button" class="ck-ok">套用</button></div></div></form>';
    document.body.appendChild(dlg);
    dlg.addEventListener("input", function (e) {
      var row = e.target.closest("[data-k]"); if (!row) return;
      var k = row.getAttribute("data-k"); sel = k;
      if (e.target.type === "color") { var c = norm(e.target.value); if (c) { draft[k] = c; preview(); } return; }
      var v = norm(e.target.value.split("　")[0].replace(/^RGB\s*/i, ""));
      e.target.setAttribute("aria-invalid", String(!v));
      if (v) { draft[k] = v; preview(); }
    });
    dlg.addEventListener("focusin", function (e) { var row = e.target.closest("[data-k]"); if (row && sel !== row.getAttribute("data-k")) { sel = row.getAttribute("data-k"); paintDlg(); } });
    dlg.addEventListener("focusout", function (e) { if (e.target.type === "text") paintDlg(); });
    dlg.addEventListener("click", function (e) {
      var t = e.target, row = t.closest("[data-k]");
      if (t.closest(".ck-pick")) { sel = row.getAttribute("data-k"); paintDlg(); return; }
      if (t.closest(".ck-clr")) { delete draft[row.getAttribute("data-k")]; preview(); return; }
      var p = t.closest("[data-p]");
      if (p) { draft[sel] = norm(p.getAttribute("data-p")); preview(); return; }
      if (t.closest(".ck-rs")) { draft = {}; preview(); return; }
      if (t.closest(".ck-cc")) { colors = saved; paintColors(colors); dlg.close(); return; }
      if (t.closest(".ck-ok")) {
        colors = clean(draft);
        try { if (Object.keys(colors).length) localStorage.setItem(CKEY, JSON.stringify(colors)); else localStorage.removeItem(CKEY); } catch (err) {}
        saved = colors; paintColors(colors); sync(); dlg.close();
      }
    });
    dlg.addEventListener("cancel", function () { colors = saved; paintColors(colors); });
  }
  function preview() { colors = clean(draft); paintColors(colors); paintDlg(); }
  function paintDlg() {
    var now = {};
    PARTS.forEach(function (p) {
      var k = p[0], row = dlg.querySelector('[data-k="' + k + '"]'), v = draft[k] || shown(k), rgb = rgbOf(v);
      now[k] = v;
      row.classList.toggle("on", !!draft[k]);
      row.querySelector(".ck-pick").setAttribute("aria-checked", String(sel === k));
      row.querySelector(".ck-sw2").style.background = v;
      row.querySelector("input[type=color]").value = v;
      var t = row.querySelector("input[type=text]");
      if (document.activeElement !== t) { t.value = v + "　RGB " + rgb.join(", "); t.removeAttribute("aria-invalid"); }
    });
    Array.prototype.forEach.call(dlg.querySelectorAll("[data-p]"), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-p") === now[sel])); });
    // 只在有自訂到相關區塊時提醒（風格原本的配色不囉嗦）
    var w = [], d = function () { return Array.prototype.some.call(arguments, function (k) { return !!draft[k]; }); };
    if (d("ink", "bg") && contrast(now.ink, now.bg) < 4.5) w.push("主要文字和背景太接近，字會看不清楚");
    else if (d("ink", "bg", "bg2") && contrast(now.ink, now.bg2) < 4.5) w.push("主要文字和卡片底色太接近");
    if (d("mute", "bg") && contrast(now.mute, now.bg) < 3) w.push("次要文字太淡");
    if (d("sky") && contrast("#ffffff", now.sky) < 3) w.push("主色太淺，按鈕上的白字會看不清楚");
    dlg.querySelector(".ck-warn").textContent = w.length ? "提醒：" + w.join("；") + "。" : "";
  }
  function openColors() {
    if (!dlg) buildDlg();
    saved = clean(colors); draft = clean(colors);
    paintDlg();
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
    var f = dlg.querySelector('.ck-pick[aria-checked="true"]'); if (f) f.focus();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build); else build();
})();
