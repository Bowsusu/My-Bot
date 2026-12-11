// 首頁「今天」儀表板：讀 /api/today（和 /apps/today/ 同一份資料），在首頁上半部顯示今天行程、打卡、加班待申請、服務狀態、接下來幾天。
// 獨立功能檔：只寫入 #dash；讀取失敗就保持隱藏，首頁其他部分照常。資料一律用 esc() 跳脫後才放進 HTML。
(function () {
  const box = document.getElementById('dash');
  if (!box) return;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const WD = ['日', '一', '二', '三', '四', '五', '六'];
  const DIARY = 'https://diary-bot.n91207.workers.dev/';
  const ROLE = { TL: '組長', TM: '組員' };
  const localDate = () => new Date().toLocaleDateString('sv-SE');
  const md = (s) => (+s.slice(5, 7)) + '/' + (+s.slice(8, 10));
  const wd = (s) => '週' + WD[new Date(s + 'T00:00:00').getDay()];
  const hours = (m) => (m / 60).toFixed(1).replace(/\.0$/, '') + 'h';
  const name = (p) => p.client_zh || p.client || '';
  const safeUrl = (u) => /^https:\/\//i.test(String(u || '')) ? u : '';

  function health(d) {
    const h = d.health;
    if (!h) return { cls: 'unknown', text: '還沒有收到回報' };
    const mins = Math.round((Date.parse(d.now) - Date.parse(h.received_at)) / 60000);
    if (mins > 25) return { cls: 'bad', text: '私人電腦 ' + (mins >= 120 ? Math.round(mins / 60) + ' 小時' : mins + ' 分鐘') + '沒有回報' };
    const bad = h.checks.filter((c) => c.level === 'bad'), warn = h.checks.filter((c) => c.level === 'warn');
    if (bad.length) return { cls: 'bad', text: bad.map((c) => c.name).join('、') + ' 異常' };
    if (warn.length) return { cls: 'warn', text: warn.map((c) => c.name).join('、') + ' 需要注意' };
    return { cls: 'ok', text: h.checks.length + ' 項全部正常' };
  }

  function todayBox(d) {
    const list = d.diary ? d.diary.today || [] : [];
    let h = '<div class="bx"><h2>今天行程<a href="' + DIARY + '">行程頁 →</a></h2>';
    if (!d.diary) return h + '<p class="em">' + esc(d.diary_error || '沒有行程資料') + '</p></div>';
    if (!list.length) return h + '<p class="em">今天沒有行程</p></div>';
    return h + list.map((p) => {
      if (p.type !== 'project') return '<div class="pj"><b>' + esc(p.activity) + '</b></div>';
      const url = safeUrl(p.job_url);
      let x = '<div class="pj"><div class="pt">' + (url ? '<a class="code" href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(p.job_no) + '</a>' : '<span class="code">' + esc(p.job_no) + '</span>') +
        '<span class="cl">' + esc(name(p)) + '</span>' + (p.role ? '<span class="role' + (p.role === 'TL' ? ' tl' : '') + '">' + ROLE[p.role] + '</span>' : '') + '</div>' +
        '<div class="mt">' + esc([p.activity, p.address].filter(Boolean).join('・')) + '</div>';
      if (p.ot) x += '<div class="mt">今晚加班：' + esc(p.ot.text) + (p.ot.start ? ' ' + esc(p.ot.start) + '–' + esc(p.ot.end) : '') + '</div>';
      x += '<div class="acts">' + (p.address ? '<a class="btn pri" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(p.address) + '">導航</a>' : '') +
        '<a class="btn" href="' + DIARY + '">加班申請</a></div>';
      return x + '</div>';
    }).join('') + '</div>';
  }

  function nextBox(d) {
    const days = d.diary ? d.diary.upcoming || [] : [];
    if (!days.length) return '';
    return '<div class="bx"><h2>接下來 7 天</h2><ul class="rows">' + days.slice(0, 7).map((day) => day.items.map((p, i) =>
      '<li><span class="d">' + (i ? '' : md(day.date) + ' ' + wd(day.date).slice(1)) + '</span><span class="t">' +
      (p.type === 'project' ? '<b>' + esc(name(p)) + '</b> ' + esc(p.activity) : esc(p.activity)) + '</span><span class="d">' + (p.role ? ROLE[p.role] : '') + '</span></li>').join('')).join('') + '</ul></div>';
  }

  function punchBox(d) {
    const s = d.punch;
    if (!s) return '<div class="bx"><h2>今日打卡</h2><p class="em">還沒有收到回報</p></div>';
    const slot = (n, t) => '<div><small>' + n + '</small>' + (t ? '<b class="ok">' + esc(t) + '</b>' : s.need ? '<b class="wait">尚未打卡</b>' : '<b class="off">不需打卡</b>') + '</div>';
    return '<div class="bx"><h2>今日打卡</h2><div class="slots">' + slot('上班', s.in) + slot('下班', s.out) + '</div></div>';
  }

  function otBox(d) {
    if (!d.diary) return '';
    const p = (d.diary.overtime && d.diary.overtime.pending) || [];
    return '<div class="bx ot"><h2>加班待申請<a href="' + DIARY + '">' + p.length + ' 筆 →</a></h2>' + (p.length
      ? '<ul class="rows">' + p.slice(0, 3).map((x) => '<li><span class="d">' + md(x.date) + '</span><span class="t">' + esc(name(x)) + '</span><span class="d">' + (ROLE[x.role] || '') + ' ' + hours(x.minutes) + '</span></li>').join('') + '</ul>'
      : '<p class="em">沒有待申請的加班</p>') + '</div>';
  }

  function healthBox(d) {
    const st = health(d);
    return '<div class="bx"><h2>服務狀態<a href="/apps/health/">詳細 →</a></h2><p class="em" style="color:var(--ink)"><span class="dot ' + st.cls + '"></span>' + esc(st.text) + '</p></div>';
  }

  function headline(d) {
    const proj = d.diary ? (d.diary.today || []).filter((p) => p.type === 'project') : [];
    const other = d.diary ? (d.diary.today || []).filter((p) => p.type !== 'project') : [];
    const h = new Date().getHours(), hi = h < 11 ? '早安，' : h >= 18 ? '晚安，' : '';
    if (proj.length) return hi + '今天去' + proj.map(name).join('、');
    if (other.length) return hi + '今天：' + other.map((p) => p.activity).join('、');
    return hi + (d.diary ? '今天沒有行程' : '今天');
  }

  function render(d) {
    const pend = d.diary ? ((d.diary.overtime && d.diary.overtime.pending) || []).length : 0;
    const st = health(d);
    const sub = [md(d.date) + ' ' + wd(d.date), pend ? pend + ' 筆加班待申請' : '', st.cls === 'ok' ? '服務正常' : '服務：' + st.text].filter(Boolean).join('・');
    box.innerHTML = '<h2 class="dh">' + esc(headline(d)) + '</h2><p class="ds">' + esc(sub) + '</p><div class="dg"><div class="col">' + todayBox(d) + nextBox(d) +
      '</div><div class="col side">' + punchBox(d) + healthBox(d) + otBox(d) + '</div></div>';
    box.hidden = false;
    document.body.classList.add('has-dash');
  }

  async function load() {
    try {
      const r = await fetch('/api/today?date=' + localDate(), { cache: 'no-store', credentials: 'same-origin' });
      const d = await r.json();
      if (!d || !d.ok) return;
      render(d);
    } catch (e) { /* 讀不到就維持原本首頁 */ }
  }
  load();
  setInterval(load, 60000);
})();
