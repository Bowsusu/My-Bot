// 「今天」儀表板：讀 /api/today，一頁看今天的行程、打卡、加班、服務狀態與接下來 7 天。
// 獨立頁面，只讀資料；加班申請等操作仍在行程頁進行。
// 手機 PWA：可加入主畫面（manifest.webmanifest、sw.js 只快取頁面外殼）。最後一次成功的資料存在這台裝置（localStorage today.last），
// 離線或連不到時顯示那份資料＋明確標示「離線・MM/DD HH:MM 的資料」，不假裝是即時。
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const WD = ['日', '一', '二', '三', '四', '五', '六'];
  const localDate = () => new Date().toLocaleDateString('sv-SE');
  const dt = (s) => new Date(s + 'T00:00:00');
  const md = (s) => (+s.slice(5, 7)) + '/' + (+s.slice(8, 10));
  const wd = (s) => '週' + WD[dt(s).getDay()];
  const hm = (iso) => { if (!iso) return '—'; const d = new Date(iso); return isNaN(d) ? String(iso).slice(5, 16) : pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const hours = (m) => (m / 60).toFixed(1).replace(/\.0$/, '') + ' 小時';
  const ROLE = { TL: '組長', TM: '組員' };
  const LEVEL = { ok: '正常', warn: '注意', bad: '異常', unknown: '無法判斷' };
  const DIARY = 'https://bowsuuse.com/diary/';
  const STALE_MIN = 25;
  const LAST = 'today.last';

  function tick() {
    const d = new Date();
    $('time').textContent = pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function clientName(p) {
    return '<span class="client">' + esc(p.client_zh || p.client) + '</span>' + (p.client_zh ? '<span class="zh">' + esc(p.client) + '</span>' : '');
  }

  // ---------- 今天行程 ----------
  function renderToday(d) {
    if (!d.diary) return '<p class="empty">' + esc(d.diary_error || '沒有行程資料') + '</p>';
    const list = d.diary.today || [];
    if (!list.length) return '<p class="empty">今天沒有行程</p>';
    return list.map((p) => {
      if (p.type !== 'project') return '<div class="other"><b>' + esc(p.activity) + '</b></div>';
      let h = '<div class="proj"><div class="h">' +
        (p.job_url ? '<a class="code" href="' + esc(p.job_url) + '" target="_blank" rel="noopener">' + esc(p.job_no) + '</a>' : '<span class="code">' + esc(p.job_no) + '</span>') +
        clientName(p) + '</div>';
      const meta = [p.activity, p.scope, p.role ? '你是' + ROLE[p.role] + (p.on_site ? '' : '（今天不在名單日期內）') : '',
        p.team_leader && p.role !== 'TL' ? '組長 ' + p.team_leader : '', p.team_size ? p.team_size + ' 人' : ''].filter(Boolean);
      h += '<div class="meta">' + meta.map(esc).join('　·　') + '</div>';
      if (p.address) h += '<div class="addr">📍 ' + esc(p.address) + '</div>';
      if (p.warnings && p.warnings.length) h += '<div class="warns">' + p.warnings.map((w) => '<span class="chip wait">⚠ ' + esc(w) + '</span>').join('') + '</div>';
      if (p.ot) {
        h += '<div class="otl"><span>今晚加班</span><span class="chip ' + esc(p.ot.cls) + '">' + esc(p.ot.text) + '</span>' +
          (p.ot.start ? '<span class="dt">' + esc(p.ot.start) + '–' + esc(p.ot.end) + '</span>' : p.ot_minutes ? '<span class="zh">可申請 ' + hours(p.ot_minutes) + '</span>' : '') + '</div>';
      }
      h += '<div class="acts">';
      if (p.address) {
        h += '<a class="btn pri" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(p.address) + '">Google Maps 導航</a>';
        h += '<button class="btn" type="button" data-copy="' + esc(p.address) + '">複製地址</button>';
      }
      h += '<a class="btn" href="' + DIARY + '">行程頁</a></div>';
      return h + '</div>';
    }).join('');
  }

  // ---------- 打卡 ----------
  function renderPunch(d) {
    const s = d.punch;
    if (!s) return '<p class="empty">今天還沒有收到打卡機器人的回報</p>';
    const need = s.need === true;
    const slot = (name, t) => '<div class="slot"><small>' + name + '</small>' +
      (t ? '<b class="ok">' + esc(t) + '</b>' : need ? '<b class="wait">尚未打卡</b>' : '<b class="off">不需打卡</b>') + '</div>';
    return '<div class="punch">' + slot('上班', s.in) + slot('下班', s.out) + '</div>' +
      '<p class="reason">' + esc(s.reason || (need ? '今天需要打卡' : '今天不需打卡')) + (s.updated_at ? '・更新於 ' + esc(hm(s.updated_at)) : '') + '</p>';
  }

  // ---------- 服務狀態 ----------
  function healthState(d) {
    const h = d.health;
    if (!h) return { cls: 'unknown', text: '還沒有收到私人電腦的回報', stale: false };
    const mins = Math.round((Date.parse(d.now) - Date.parse(h.received_at)) / 60000);
    const bad = h.checks.filter((c) => c.level === 'bad'), warn = h.checks.filter((c) => c.level === 'warn');
    if (mins > STALE_MIN) return { cls: 'bad', text: '私人電腦已 ' + (mins >= 120 ? Math.round(mins / 60) + ' 小時' : mins + ' 分鐘') + '沒有回報', stale: true };
    if (bad.length) return { cls: 'bad', text: bad.map((c) => c.name).join('、') + ' 異常' };
    if (warn.length) return { cls: 'warn', text: warn.map((c) => c.name).join('、') + ' 需要注意' };
    return { cls: 'ok', text: '全部正常' };
  }
  function renderHealth(d) {
    const h = d.health, st = healthState(d);
    if (!h) return '<p class="empty">' + st.text + '</p>';
    return '<p class="big"><span class="dot ' + st.cls + '"></span> ' + esc(st.text) + '</p><ul class="checks">' +
      h.checks.map((c) => '<li><span class="dot ' + esc(c.level) + '" title="' + LEVEL[c.level] + '"></span><span>' + esc(c.name) + '</span>' +
        (c.level !== 'ok' ? '<span class="d">' + esc(c.detail) + '</span>' : '') + '</li>').join('') +
      '</ul><p class="reason">最後檢查 ' + esc(hm(h.updated_at)) + '</p>';
  }

  // ---------- 加班 ----------
  function renderOt(d) {
    if (!d.diary) return '<p class="empty">' + esc(d.diary_error || '沒有加班資料') + '</p>';
    const o = d.diary.overtime, p = o.pending || [], r = o.recent || [];
    let h = '<p class="big"><b>' + p.length + '</b> 筆待申請' + (p.length ? '・共 ' + hours(p.reduce((a, x) => a + x.minutes, 0)) : '') + '</p>';
    if (p.length) {
      h += '<div class="sec">待申請（過去 31 天）</div><ul class="rows">' + p.slice(0, 8).map((x) =>
        '<li><span class="dt">' + md(x.date) + ' ' + wd(x.date) + '</span><span class="tx">' + esc(x.client_zh || x.client) + '</span>' +
        '<span class="chip' + (x.status === '未申請' ? '' : ' bad') + '">' + esc(x.status) + '</span>' +
        '<span class="sm">' + esc(x.job_no) + '・' + esc(x.activity) + '・' + ROLE[x.role] + ' ' + hours(x.minutes) + '</span></li>').join('') + '</ul>';
      if (p.length > 8) h += '<p class="reason">另外 ' + (p.length - 8) + ' 筆，到行程頁查看</p>';
    }
    if (r.length) {
      h += '<div class="sec">最近 14 天</div><ul class="rows">' + r.slice(0, 6).map((x) =>
        '<li><span class="dt">' + md(x.date) + ' ' + wd(x.date) + '</span><span class="tx">' + esc(x.client_zh || x.client) + '</span>' +
        '<span class="chip ' + esc(x.cls) + '">' + esc(x.status) + '</span>' +
        (x.start ? '<span class="sm">' + esc(x.start) + '–' + esc(x.end) + '</span>' : '') + '</li>').join('') + '</ul>';
    }
    if (!p.length && !r.length) h += '<p class="empty">最近沒有需要申請的加班</p>';
    if (o.checked_at) h += '<p class="reason">審核狀態查詢於 ' + esc(hm(o.received_at || o.checked_at)) + '</p>';
    return h;
  }

  // ---------- 接下來 7 天 ----------
  function renderNext(d) {
    if (!d.diary) return '<p class="empty">' + esc(d.diary_error || '沒有行程資料') + '</p>';
    const days = d.diary.upcoming || [];
    if (!days.length) return '<p class="empty">接下來 7 天沒有行程</p>';
    return '<ul class="rows">' + days.map((day) => day.items.map((p, i) =>
      '<li><span class="dt">' + (i ? '' : md(day.date) + ' ' + wd(day.date)) + '</span>' +
      (p.type === 'project'
        ? '<span class="tx">' + esc(p.client_zh || p.client) + '</span><span class="chip">' + esc(p.role ? ROLE[p.role] : p.job_no) + '</span>' +
          '<span class="sm">' + esc(p.activity) + (p.address ? '・' + esc(p.address) : '') + '</span>'
        : '<span class="tx">' + esc(p.activity) + '</span><span></span>') + '</li>').join('')).join('') + '</ul>';
  }

  // ---------- 提醒列 ----------
  function renderAlerts(d) {
    const out = [];
    const hs = healthState(d);
    if (hs.cls === 'bad' || hs.cls === 'warn') out.push({ cls: hs.cls, text: '服務狀態：' + hs.text, href: '/apps/health/' });
    if (d.diary_error) out.push({ cls: 'warn', text: d.diary_error });
    const ds = d.diary && d.diary.diary && d.diary.diary.status;
    if (ds && ds.state && ds.state !== 'ok') out.push({ cls: 'bad', text: '行程抓取：' + (ds.message || ds.state), href: DIARY });
    // 打卡與待申請加班放在最上面的「現在」卡；這裡只放異常，平常不佔版面
    $('alerts').innerHTML = out.map((a) => '<li class="' + a.cls + '"><span class="dot ' + (a.cls || 'unknown') + '"></span><span>' + esc(a.text) + '</span>' +
      (a.href ? '<a href="' + esc(a.href) + '"' + (a.href.startsWith('http') ? ' target="_blank" rel="noopener"' : '') + '>查看 →</a>' : '') + '</li>').join('');
    $('alerts').hidden = !out.length;
  }

  function render(d, opt) {
    const offline = !!(opt && opt.offline);
    document.body.classList.toggle('is-offline', offline);
    $('offline').hidden = !offline;
    if (offline) $('offline').textContent = '離線或暫時連不到：下面是 ' + hm(opt.savedAt) + ' 的資料，不是即時狀態。連上網路後會自動更新。';
    if (window.TodayNow) window.TodayNow.render(d, opt);
    if (window.TodayPhone) window.TodayPhone.render(d, opt);
    const date = d.date;
    $('title').textContent = (+date.slice(5, 7)) + ' 月 ' + (+date.slice(8, 10)) + ' 日　' + wd(date);
    const todays = d.diary ? d.diary.today || [] : [];
    const proj = todays.filter((p) => p.type === 'project');
    $('sub').textContent = !d.diary ? '今天' : proj.length ? '今天有 ' + proj.length + ' 個專案' : todays.length ? '今天：' + todays.map((p) => p.activity).join('、') : '今天沒有行程';
    $('today').innerHTML = renderToday(d);
    $('punch').innerHTML = renderPunch(d);
    $('health').innerHTML = renderHealth(d);
    $('ot').innerHTML = renderOt(d);
    const wait = d.diary && d.diary.overtime ? (d.diary.overtime.pending || []).length : null;
    $('otMate').innerHTML = wait === null || !window.TodayNow ? '' : window.TodayNow.lemon(wait) + '<span class="chip ' + (wait ? 'wait' : '') + '">' + (wait ? wait + ' 件' : '無待申請') + '</span>';
    $('next').innerHTML = renderNext(d);
    // 底部分頁列（/tabbar.js）的加班角標；沒載入分頁列就略過
    if (window.CockpitTabbar) window.CockpitTabbar.badge('ot', d.diary && d.diary.overtime ? (d.diary.overtime.pending || []).length : 0);
    renderAlerts(d);
    $('upd').textContent = offline ? '離線・資料時間 ' + hm(opt.savedAt) : '更新於 ' + hm(new Date().toISOString()).slice(6);
  }

  function saveLast(d) {
    try { localStorage.setItem(LAST, JSON.stringify({ saved_at: new Date().toISOString(), data: d })); } catch (e) { /* 空間不足或私密模式就不存 */ }
  }
  function readLast() {
    try { const v = JSON.parse(localStorage.getItem(LAST)); return v && v.data && v.data.date ? v : null; } catch (e) { return null; }
  }

  async function load() {
    try {
      const r = await fetch('/api/today?date=' + localDate(), { cache: 'no-store', credentials: 'same-origin' });
      const d = await r.json();
      if (!d.ok) throw new Error(d.error || '讀取失敗');
      render(d);
      saveLast(d);
    } catch (e) {
      // 離線、Access 登入過期（被導到登入頁，回應不是 JSON）、伺服器錯誤：有上次的資料就顯示並標示離線
      const last = readLast();
      if (last) render(last.data, { offline: true, savedAt: last.saved_at, error: e.message });
      else $('sub').textContent = '資料暫時無法讀取（' + (navigator.onLine === false ? '目前離線' : e.message) + '），這台裝置也還沒有存過資料';
    }
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-copy]');
    if (!b) return;
    navigator.clipboard.writeText(b.getAttribute('data-copy')).then(() => {
      const t = b.textContent; b.textContent = '已複製'; setTimeout(() => { b.textContent = t; }, 1500);
    });
  });
  tick();
  setInterval(tick, 10000);
  load();
  setInterval(load, 60000);
  window.addEventListener('online', load);
  // 加入主畫面用：只快取頁面外殼（HTML/CSS/JS/圖示），不快取 API 資料
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
})();
