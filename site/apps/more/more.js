// 「更多」頁（手機設計稿 More artboard）：服務狀態一覽、其他功能 3×3、加入主畫面提示。
// 獨立功能：只讀 /api/health 與磚塊清單（tiles.js／使用者存過的磚塊），不改任何資料；所有文字用 textContent 寫入。
(function () {
  'use strict';
  var DIARY = 'https://diary-bot.n91207.workers.dev';
  var MANUAL = 'https://claude.ai/artifact/MfyY6NHKCbRA2JUpZMAVBf';
  var STALE_MIN = 25;
  var LV = { ok: ['#34d399', '正常'], warn: ['#fbbf24', '注意'], bad: ['#f87171', '異常'], unknown: ['#8b9ab3', '無法判斷'] };
  var CY = ['rgba(34,211,238,0.12)', '#22d3ee'], PU = ['rgba(167,139,250,0.14)', '#c4b5fd'], OR = ['rgba(251,146,60,0.14)', '#fdba74'];
  var NS = 'http://www.w3.org/2000/svg';

  /** 網址只收 https 或站內路徑 */
  function safeUrl(u) {
    u = String(u || '');
    return /^https:\/\//i.test(u) || /^\/[a-z0-9/_#?=.-]*$/i.test(u) ? u : '';
  }

  /** 磚塊網址：使用者存過的磚塊優先，否則 tiles.js 預設 */
  function tileUrl(id, def) {
    var list = null;
    try { list = JSON.parse(localStorage.getItem('portal.tiles.v1')); } catch (e) {}
    if (!Array.isArray(list)) list = Array.isArray(window.PORTAL_TILES) ? window.PORTAL_TILES : [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return safeUrl(list[i].url) || def;
    return def;
  }

  /** 功能清單（順序照設計稿）。act＝不是連結，按了做事。 */
  function apps() {
    return [
      { n: '加班月報', p: OR, href: DIARY + '/report', d: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
      { n: '客戶名稱', p: CY, href: DIARY + '/clients', d: 'M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16M9 8h6M9 12h6M9 16h4' },
      { n: '派案匯入', p: PU, href: DIARY + '/teams', d: 'M12 3v12M7 10l5 5 5-5M4 21h16' },
      { n: '遠端桌面', p: CY, href: tileUrl('rdp', ''), d: 'M3 4h18v12H3zM8 20h8M12 16v4' },
      { n: '行事曆', p: PU, href: tileUrl('s11', 'https://calendar.google.com'), d: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4' },
      { n: '郵件', p: OR, href: tileUrl('s10', 'https://mail.google.com'), d: 'M3 5h18v14H3zM3 6l9 7 9-7' },
      { n: '操作手冊', p: CY, href: MANUAL, d: 'M4 4h11a3 3 0 0 1 3 3v14H7a3 3 0 0 1-3-3zM18 17H7' },
      { n: '風格顏色', p: PU, act: 'style', d: 'M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.2-1.7-.4-1 .3-2.3 1.4-2.3H17a4 4 0 0 0 4-4c0-5.5-4-10-9-10z' },
      { n: '編輯捷徑', p: OR, href: '/#edit', d: 'M12 5v14M5 12h14' }
    ];
  }

  /** 服務狀態列：[{n,c,t}]；給測試用，不碰 DOM */
  function services(d) {
    var h = d && d.health;
    if (!h || !Array.isArray(h.checks)) return [];
    return h.checks.map(function (c) {
      var lv = LV[c.level] || LV.unknown;
      return { n: String(c.name || c.key || ''), c: lv[0], t: lv[1] };
    });
  }

  /** 「N 分鐘前回報」與是否太久沒回報 */
  function when(d) {
    var h = d && d.health;
    if (!h || !h.received_at) return { t: '還沒有回報', stale: true };
    var m = Math.max(0, Math.round((Date.parse(d.now || new Date().toISOString()) - Date.parse(h.received_at)) / 60000));
    var t = m < 1 ? '剛剛回報' : m < 120 ? m + ' 分鐘前回報' : Math.round(m / 60) + ' 小時前回報';
    return { t: t, stale: m > STALE_MIN };
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function icon(d) {
    var s = document.createElementNS(NS, 'svg');
    [['width', '22'], ['height', '22'], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.8'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']].forEach(function (a) { s.setAttribute(a[0], a[1]); });
    var p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    s.appendChild(p);
    return s;
  }

  function renderApps(box) {
    apps().forEach(function (a) {
      var href = safeUrl(a.href);
      if (!a.act && !href) return; // 沒設定網址就不顯示
      var b = a.act ? el('button', 'mo-app') : el('a', 'mo-app');
      if (a.act) { b.type = 'button'; b.dataset.act = a.act; }
      else {
        b.href = href;
        if (/^https:/i.test(href) && href.indexOf(location.origin) !== 0) { b.target = '_blank'; b.rel = 'noopener'; }
      }
      var ic = el('span');
      ic.style.setProperty('--b', a.p[0]);
      ic.style.setProperty('--c', a.p[1]);
      ic.appendChild(icon(a.d));
      b.appendChild(ic);
      b.appendChild(document.createTextNode(a.n));
      box.appendChild(b);
    });
    box.addEventListener('click', function (e) {
      var t = e.target.closest('[data-act="style"]');
      if (!t) return;
      e.preventDefault();
      e.stopPropagation(); // 不然 cockpit-nav 的「點外面就關」會馬上把選單關掉
      var sw = document.querySelector('.ck-sw>button');
      if (sw) { sw.click(); sw.focus(); }
    });
  }

  function renderSvc(d) {
    var box = document.getElementById('svc'), w = document.getElementById('svcWhen');
    var list = services(d), k = when(d);
    w.textContent = k.t;
    w.classList.toggle('stale', k.stale);
    box.textContent = '';
    if (!list.length) { box.appendChild(el('div', 'mo-s', '沒有資料')); return; }
    list.forEach(function (s) {
      var r = el('div', 'mo-s');
      r.style.setProperty('--c', s.c);
      r.appendChild(el('i'));
      r.appendChild(el('b', '', s.n));
      r.appendChild(el('em', '', s.t));
      box.appendChild(r);
    });
  }

  function load() {
    fetch('/api/health', { cache: 'no-store', credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) { if (!d || !d.ok) throw new Error((d && d.error) || '讀取失敗'); renderSvc(d); })
      .catch(function () { var w = document.getElementById('svcWhen'); if (w) { w.textContent = '暫時無法讀取'; w.classList.add('stale'); } });
  }

  window.CockpitMore = { services: services, when: when, apps: apps, safeUrl: safeUrl };
  if (typeof document === 'undefined' || !document.getElementById('apps')) return;
  renderApps(document.getElementById('apps'));
  // 已經從主畫面打開（App 模式）就不用再提示
  var standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  if (standalone) document.getElementById('pwa').hidden = true;
  load();
  setInterval(load, 60000);
})();
