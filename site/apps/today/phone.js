// 「今天」頁的手機版畫面（Bow 12-14 定案設計稿「手機・今天」）。
// 獨立檔案：today.js 讀到資料後呼叫 window.TodayPhone.render(d, opt)；沒載入這支就照舊只有桌機版。
// 寬度 < 760px 由 phone.css 顯示這一區、藏起桌機版；資料和桌機版同一份（/api/today），只讀不做任何打卡或送出。
// 所有外部文字都經 esc()；連結只用固定網址或 encodeURIComponent。
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const WD = ['日', '一', '二', '三', '四', '五', '六'];
  const ROLE = { TL: 'Leader', TM: 'Member' };
  const DIARY = 'https://bowsuuse.com/diary/';
  const STALE_MIN = 25;
  const md = (s) => (+s.slice(5, 7)) + '/' + (+s.slice(8, 10));
  const wd = (s) => '週' + WD[new Date(s + 'T00:00:00').getDay()];
  const hours = (m) => (m / 60).toFixed(1).replace(/\.0$/, '') + ' 小時';
  const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
  const ICON = {
    nav: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l18-8-8 18-2-8z"/></svg>',
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>'
  };

  /** 問候語：依時間 */
  function greet(h) { return h < 5 ? '夜深了' : h < 11 ? '早安' : h < 14 ? '午安' : h < 18 ? '下午好' : '晚安'; }

  /** 服務狀態小膠囊：{cls, text} */
  function healthPill(d) {
    const h = d.health;
    if (!h || !h.checks) return { cls: 'unknown', text: '沒有回報' };
    const mins = Math.round((Date.parse(d.now) - Date.parse(h.received_at)) / 60000);
    if (mins > STALE_MIN) return { cls: 'bad', text: '電腦沒回報' };
    const total = h.checks.length, ok = h.checks.filter((c) => c.level === 'ok').length;
    const bad = h.checks.some((c) => c.level === 'bad');
    return { cls: bad ? 'bad' : ok === total ? 'ok' : 'warn', text: '服務 ' + ok + '/' + total };
  }

  /** 明天（或下一個有行程的日子）的一行摘要 */
  function nextDay(d) {
    for (const day of (d.diary && d.diary.upcoming) || []) {
      if (day.date <= d.date || !day.items || !day.items.length) continue;
      const n = daysBetween(d.date, day.date);
      const p = day.items.find((x) => x.type === 'project') || day.items[0];
      return { when: n === 1 ? '明天' : n === 2 ? '後天' : md(day.date) + ' ' + wd(day.date), text: p.type === 'project' ? (p.client_zh || p.client) : p.activity };
    }
    return null;
  }

  function punchCard(d) {
    const s = d.punch;
    const ph = window.TodayNow ? window.TodayNow.punchPhase(s, new Date().getHours() * 60 + new Date().getMinutes()) : null;
    const need = s && s.need === true;
    const slot = (name, t) => '<div class="ph-slot' + (t ? '' : ' empty') + '"><small>' + name + '</small>' +
      (t ? '<b class="ok">' + esc(t) + ICON.check + '</b>' : '<b class="off">' + (need ? '還沒打' : s ? '不用打' : '—') + '</b>') + '</div>';
    return '<section class="ph-card"><div class="ph-who">' + (window.TodayNow ? window.TodayNow.captain(d) : '') + '<div><h2>今日打卡</h2><span class="ph-mute">' + esc(ph ? ph.sub || '' : '') + '</span></div></div>' +
      (s ? '<div class="ph-two">' + slot('上班', s.in) + slot('下班', s.out) + '</div>' : '<p class="ph-mute">今天還沒有收到打卡回報</p>') +
      (ph && ph.urgent ? '<p class="ph-urgent">' + esc(ph.text) + '</p>' : '') + '</section>';
  }

  function projectCard(p) {
    const chips = [p.role ? '<span class="ph-chip cy">' + esc(ROLE[p.role] || p.role) + '</span>' : '',
      p.team_size ? '<span class="ph-chip vi">團隊 ' + esc(p.team_size) + ' 人</span>' : '',
      p.job_no ? '<span class="ph-chip">' + esc(p.job_no) + '</span>' : ''].join('');
    let h = '<section class="ph-card"><div class="ph-row"><span class="ph-tag gold">今天</span><span class="ph-mute">' + esc(p.activity || '') + '</span></div>' +
      '<h2 class="ph-client">' + esc(p.client_zh || p.client) + (p.client_zh && p.client ? '<small>' + esc(p.client) + '</small>' : '') + '</h2>' +
      (chips ? '<div class="ph-chips">' + chips + '</div>' : '') +
      (p.address ? '<div class="ph-addr">' + esc(p.address) + '</div>' : '') +
      (p.warnings && p.warnings.length ? '<div class="ph-warn">' + p.warnings.map(esc).join('・') + '</div>' : '') +
      '<div class="ph-btns">';
    if (p.address) h += '<a class="ph-btn line" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(p.address) + '">' + ICON.nav + '導航</a>';
    h += '<a class="ph-btn soft" href="' + DIARY + '">看專案詳情</a></div></section>';
    return h;
  }

  function todayCards(d) {
    if (!d.diary) return '<section class="ph-card"><p class="ph-mute">' + esc(d.diary_error || '沒有行程資料') + '</p></section>';
    const list = d.diary.today || [];
    const proj = list.filter((p) => p.type === 'project');
    if (proj.length) return proj.map(projectCard).join('');
    const other = list.map((p) => p.activity).filter(Boolean).join('、');
    return '<section class="ph-card"><div class="ph-row"><span class="ph-tag gold">今天</span></div><h2 class="ph-client">' + esc(other || '今天沒有行程') + '</h2></section>';
  }

  function otCard(d) {
    const o = d.diary && d.diary.overtime;
    if (!o) return '';
    const p = o.pending || [];
    const mate = window.TodayNow ? window.TodayNow.lemon(p.length) : '';
    if (!p.length) return '<a class="ph-line" href="' + DIARY + '">' + mate + '<span><span class="ph-mute">加班　</span>沒有要申請的</span>' + ICON.chev + '</a>';
    const first = p[0];
    const mins = p.reduce((a, x) => a + (x.minutes || 0), 0);
    return '<section class="ph-card ot"><div class="ph-ot">' + mate + '<div class="ph-ot-tx"><small>待申請加班 ' + p.length + ' 筆</small>' +
      '<b>' + esc(first.client_zh || first.client) + ' ' + esc(md(first.date)) + '</b>' +
      '<span>' + (p.length > 1 ? '另外 ' + (p.length - 1) + ' 筆・' : '') + '共 ' + hours(mins) + '</span></div>' +
      '<a class="ph-btn ot" href="' + DIARY + '">申請</a></div></section>';
  }

  function render(d, opt) {
    const box = document.getElementById('phone');
    if (!box) return;
    const offline = opt && opt.offline;
    const now = new Date();
    const hp = healthPill(d);
    const nx = nextDay(d);
    let h = '<header class="ph-head"><div><div class="ph-mute">' + (+d.date.slice(5, 7)) + ' 月 ' + (+d.date.slice(8, 10)) + ' 日　星期' + WD[new Date(d.date + 'T00:00:00').getDay()] + '</div>' +
      '<h1>' + greet(now.getHours()) + '，Bow</h1></div>' +
      '<a class="ph-pill" href="/apps/health/"><span class="ph-dot ' + hp.cls + '"></span>' + esc(hp.text) + '</a></header>';
    if (offline) h += '<p class="ph-offline" role="status">離線：這是 ' + esc(String(opt.savedAt || '').slice(11, 16)) + ' 的資料</p>';
    h += punchCard(d) + todayCards(d);
    if (nx) h += '<a class="ph-line" href="' + DIARY + '"><span><span class="ph-mute">' + esc(nx.when) + '　</span>' + esc(nx.text) + '</span>' + ICON.chev + '</a>';
    h += otCard(d);
    box.innerHTML = h;
    box.hidden = false;
  }

  window.TodayPhone = { render, greet, healthPill, nextDay };
})();
