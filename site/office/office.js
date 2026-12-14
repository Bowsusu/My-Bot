// 虛擬辦公室（首頁的「辦公室模式」）：把服務變成坐在位子上的員工、把磚塊變成牆上的面板。
// 獨立功能：只寫入 #office、只讀 /api/today（和「今天」儀表板同一份資料）＋磚塊清單；壞掉時切回列表模式即可，原本首頁不受影響。
// 模式存在 localStorage（office.view）：office（預設）或 list。所有外部文字都經 esc() 跳脫，連結只收 https。
(function () {
  const box = document.getElementById('office');
  const S = window.OfficeState, A = window.OfficeArt, W = window.OfficeWeather;
  if (!box || !S || !A || !W) return;
  const VKEY = 'office.view';
  const DIARY = 'https://diary-bot.n91207.workers.dev/';
  const DEF_URL = { diary: DIARY, today: '/apps/today/', health: '/apps/health/' };
  const ROLE = { TL: '組長', TM: '組員' };
  const WD = ['日', '一', '二', '三', '四', '五', '六'];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = (u) => (/^https:\/\//i.test(String(u || '')) || /^\/[a-z0-9/_-]*$/i.test(String(u || '')) ? String(u) : '');
  const cls = (v) => (/^[a-z]+$/.test(String(v || '')) ? v : ''); // class 名稱只收小寫英文
  const ok6 = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '#22d3ee');
  const md = (s) => +String(s).slice(5, 7) + '/' + +String(s).slice(8, 10);
  const wd = (s) => WD[new Date(s + 'T00:00:00').getDay()];
  let data = null, wx = null, cityOpen = false;

  // ---- 模式切換 ----
  const view = () => { try { return localStorage.getItem(VKEY) === 'list' ? 'list' : 'office'; } catch (e) { return 'office'; } };
  function setView(v) {
    try { localStorage.setItem(VKEY, v); } catch (e) {}
    const on = v === 'office';
    box.hidden = !on;
    document.body.classList.toggle('office-on', on);
    const b = document.getElementById('officeBtn');
    if (b) b.hidden = on;
    document.documentElement.classList.remove('office-pre');
    if (on) paint();
  }

  // ---- 磚塊（與首頁同一份：使用者存過的優先，否則 tiles.js 預設） ----
  function tiles() {
    let v = null;
    try { v = JSON.parse(localStorage.getItem('portal.tiles.v1')); } catch (e) {}
    if (!Array.isArray(v)) v = Array.isArray(window.PORTAL_TILES) ? window.PORTAL_TILES : [];
    return v.filter((t) => t && typeof t === 'object' && t.id);
  }
  const tileUrl = (all, id) => { const t = all.find((x) => x.id === id); return safeUrl(t && t.url) || DEF_URL[id] || '#'; };
  const target = (u) => (/^https:/i.test(u) && !u.startsWith(location.origin) ? ' target="_blank" rel="noopener"' : '');

  // ---- 窗外 ----
  function windowSvg(part, kind) {
    const T = { dawn: ['#1e3a8a', '#f97316', '#fde68a', 1, 0, '#1e293b', 0.4], day: ['#0ea5e9', '#7dd3fc', '#e0f2fe', 1, 0, '#334155', 0], dusk: ['#0b1026', '#3b0764', '#be185d', 0, 1, '#0f172a', 0.75], night: ['#020617', '#0b1026', '#1e1b4b', 0, 1, '#0f172a', 1] }[part];
    const dark = part === 'night' || part === 'dusk', grey = kind === 'rain' || kind === 'storm';
    const sky = grey ? (dark ? ['#020617', '#111827', '#1f2937'] : ['#475569', '#64748b', '#94a3b8']) : T.slice(0, 3);
    const sun = grey || kind === 'cloudy' ? 0 : T[3], moon = grey ? 0 : T[4], cloud = kind === 'clear' ? 0 : 1;
    const win = grey && !dark ? 0.5 : T[6], cc = dark ? '#334155' : grey ? '#64748b' : '#f1f5f9';
    const rain = 'M10 -10l-4 14M40 -4l-4 14M70 -12l-4 14M100 -6l-4 14M130 -10l-4 14M160 -2l-4 14M190 -9l-4 14M220 -5l-4 14M250 -11l-4 14M280 -3l-4 14M25 30l-4 14M85 36l-4 14M145 28l-4 14M205 34l-4 14M265 30l-4 14M55 70l-4 14M115 76l-4 14M175 68l-4 14M235 74l-4 14M290 66l-4 14';
    return '<svg viewBox="0 0 300 120" preserveAspectRatio="xMidYMax slice" width="100%" height="100%" aria-hidden="true">' +
      '<defs><linearGradient id="ofSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + sky[0] + '"/><stop offset=".7" stop-color="' + sky[1] + '"/><stop offset="1" stop-color="' + sky[2] + '"/></linearGradient>' +
      '<pattern id="ofWin" width="8" height="10" patternUnits="userSpaceOnUse"><rect x="2" y="2" width="3" height="4" fill="#fde68a"/></pattern></defs>' +
      '<rect width="300" height="120" fill="url(#ofSky)"/>' +
      '<circle cx="250" cy="26" r="12" fill="#fde047" opacity="' + sun + '"/><circle cx="250" cy="26" r="10" fill="#e0f2fe" opacity="' + moon + '"/>' +
      '<g opacity="' + cloud + '" fill="' + cc + '"><ellipse cx="80" cy="24" rx="34" ry="12"/><ellipse cx="104" cy="18" rx="22" ry="12"/><ellipse cx="200" cy="30" rx="40" ry="13"/><ellipse cx="228" cy="22" rx="24" ry="12"/><ellipse cx="20" cy="34" rx="30" ry="10"/></g>' +
      '<path d="M0 120V70h22V52h18v68h14V40h20v80h10V62h26v58h12V30h16l6-10 6 10v90h10V58h24v62h14V46h22v74h12V66h20v54z" fill="' + T[5] + '"/>' +
      '<g opacity="' + win + '"><rect x="56" y="44" width="16" height="74" fill="url(#ofWin)"/><rect x="138" y="34" width="20" height="84" fill="url(#ofWin)"/><rect x="210" y="50" width="18" height="68" fill="url(#ofWin)"/><rect x="96" y="66" width="22" height="52" fill="url(#ofWin)"/></g>' +
      (grey ? '<g class="rain" stroke="#bae6fd" stroke-width="1.2" stroke-linecap="round" opacity=".9"><path d="' + rain + '"/></g>' : '') +
      (kind === 'storm' ? '<path class="bolt" d="M170 8l-14 26h10l-8 22 22-30h-11l9-18z" fill="#fde047"/>' : '') + '</svg>';
  }
  function hm(now) { return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false }).format(now); }
  function windowHtml() {
    const now = new Date(), c = W.city()[0];
    const kind = wx && wx.code !== null ? S.weatherKind(wx.code) : 'clear';
    const t = wx && wx.temp !== null ? '・' + wx.temp + '°C ' + S.WEATHER_ZH[kind] : '';
    let h = '<div class="win" id="ofWin"><div class="sky">' + windowSvg(S.dayPart(S.taipeiMinutes(now)), kind) + '</div>' +
      '<button type="button" class="wlbl mono" id="ofCity" aria-expanded="' + cityOpen + '" title="換城市">' + esc(c) + ' ' + hm(now) + esc(t) + ' ▾</button>';
    if (cityOpen) {
      h += '<div class="cities" role="group" aria-label="選擇城市">' + (c !== '台北' ? '<button type="button" class="home" data-ci="0">回台北</button>' : '') +
        W.CITIES.map((x, i) => '<button type="button" data-ci="' + i + '" aria-pressed="' + (x[0] === c) + '">' + esc(x[0]) + '</button>').join('') + '</div>';
    }
    return h + '</div>';
  }

  // ---- 牆上面板：員工用掉的磚塊（行程、服務狀態）以外，其餘可見磚塊都掛牆上 ----
  function panels(all, d) {
    const used = new Set(S.STAFF.map((p) => p.tile).filter((id) => id !== 'today'));
    return all.filter((t) => !t.hide && !used.has(t.id) && safeUrl(t.url)).map((t) => {
      const o = A.OBJECT_OF[t.id];
      const col = esc(ok6(o ? o[2] : t.c)); // 已驗證是 #rrggbb，再 esc 一次讓掃描工具看得懂
      const lv = S.tileLevel(d, t.hk);
      let info = t.grp || '';
      if (t.id === 'today') { const p = d && d.diary && (d.diary.today || []).find((x) => x.type === 'project'); info = p ? p.job_no + ' ' + String(p.address || '').slice(0, 3) : '今天沒有行程'; }
      if (t.id === 's11') info = d ? md(d.date) + ' 週' + wd(d.date) : ''; // info 下面一律 esc()
      const icon = t.emo && !o ? '<span class="emo" aria-hidden="true">' + esc(t.emo) + '</span>'
        : '<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="' + col + '" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (A.ICON[o ? o[0] : t.icon] || A.ICON.panel) + '"/></svg>';
      const u = safeUrl(t.url);
      return '<a class="obj glass" style="--oc:' + col + '" href="' + esc(u) + '"' + (t.nt === false ? '' : target(u)) + ' aria-label="' + esc((o ? o[1] + '：' : '') + t.name) + '">' +
        (lv ? '<span class="dot ' + cls(lv) + '"></span>' : '') + icon + '<b>' + esc(t.name) + '</b><span class="mono">' + esc(info) + '</span></a>';
    }).join('');
  }

  function deskHtml(p, url) {
    return '<a class="desk ' + cls(p.state) + '" href="' + esc(url) + '"' + target(url) + ' aria-label="' + esc(p.name + '：' + p.label + '，打開' + p.tileName) + '" title="' + esc(p.detail) + '">' +
      '<span class="ring"></span><span class="who">' + A.bot(p.kind, p.state, p.color) + '</span><span class="scr"><i></i></span><span class="top2"></span></a>';
  }

  function todayPanel(d, me) {
    const today = d.diary ? d.diary.today || [] : [];
    let h = '<div class="tp glass"><div class="hd"><span class="mono">TODAY</span><b>' + esc(md(d.date) + '（' + wd(d.date) + '）') + '今日行程</b><span class="sp"></span><a href="' + DIARY + '" target="_blank" rel="noopener">完整行程 →</a></div>';
    if (!d.diary) h += '<p class="em">' + esc(d.diary_error || '行程資料暫時讀不到') + '</p>';
    else if (!today.length) h += '<p class="em">今天沒有行程，好好休息。</p>';
    else h += today.slice(0, 2).map((p) => {
      if (p.type !== 'project') return '<p class="em">' + esc(p.activity) + '</p>';
      const u = safeUrl(p.job_url);
      const code = u ? '<a class="code" href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(p.job_no) + '</a>' : '<span class="code">' + esc(p.job_no) + '</span>';
      const map = p.address ? ' <a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(p.address) + '">導航 ↗</a>' : '';
      const team = [p.team_leader ? '組長 ' + p.team_leader : '', p.team_size ? '共 ' + p.team_size + ' 人' : ''].filter(Boolean).join('・');
      return '<div class="pj"><div><div class="k">PROJECT</div><div>' + code + ' ' + esc(p.activity) + '</div></div>' +
        '<div><div class="k">CLIENT・ROLE</div><div>' + esc(p.client_zh || p.client) + (p.role ? '・<b style="color:#fde68a">' + ROLE[p.role] + '</b>' : '') + '</div></div>' +
        '<div><div class="k">ADDRESS</div><div>' + esc(p.address || '—') + map + '</div></div>' +
        '<div><div class="k">TEAM</div><div>' + esc(team || '—') + '</div></div></div>';
    }).join('');
    const pend = d.diary && d.diary.overtime ? (d.diary.overtime.pending || []).length : 0;
    const next = d.diary ? (d.diary.upcoming || []).find((x) => x.date > d.date) : null;
    const nx = next ? md(next.date) + ' ' + next.items.map((p) => (p.type === 'project' ? p.client_zh || p.client : p.activity)).filter(Boolean).slice(0, 2).join('、') : '';
    h += '<div class="chips mono"><span class="' + (me.state === 'none' ? 'wait' : me.state === 'in' || me.state === 'out' ? 'ok' : '') + '">' + esc(me.inText) + '</span>' +
      '<span' + (me.state === 'out' ? ' class="ok"' : '') + '>' + esc(me.outText) + '</span>' +
      (pend ? '<span class="ot">加班待申請 ' + pend + ' 件</span>' : '') + (nx ? '<span>下一個行程：' + esc(nx) + '</span>' : '') + '</div></div>';
    return h;
  }

  function paint() {
    if (box.hidden) return;
    const d = data || { date: new Date().toLocaleDateString('sv-SE'), now: new Date().toISOString(), health: null, punch: null, diary: null, diary_error: '讀取中…' };
    const now = new Date(), all = tiles();
    const staff = S.staff(d, now), me = S.me(d), stale = S.staleMinutes(d);
    const lost = stale === null || stale > S.STALE_MIN;
    const probs = data ? (d.health && d.health.checks || []).filter((c) => c.level === 'bad' || c.level === 'warn') : [];
    let alert = '';
    if (data && lost) alert = '<div class="alert off" role="status"><b>辦公室停電了</b>・' + (stale === null ? '還沒有收到私人電腦的回報' : '私人電腦 ' + stale + ' 分鐘沒有回報，可能關機、斷網或健康檢查排程停了。') + '</div>';
    else if (probs.length) alert = '<div class="alert" role="status">' + probs.slice(0, 3).map((c) => '<b>' + esc(c.name) + (c.level === 'bad' ? ' 出狀況' : ' 需要注意') + '</b>：' + esc(c.detail)).join('<br>') + '</div>';
    const sumCls = !data ? '' : lost ? 'unknown' : probs.some((c) => c.level === 'bad') ? 'bad' : probs.length ? 'warn' : 'ok';
    const sumTxt = !data ? '讀取中' : lost ? '沒有回報' : probs.length ? probs.length + ' 項需要處理' : '全部正常';
    const meUrl = tileUrl(all, 'today');
    box.innerHTML = '<div class="ow"><div class="top"><h1>數位工作艙<small>DIGITAL COCKPIT</small></h1>' +
      '<span class="sum mono"><span class="dot ' + cls(sumCls) + '"></span>' + esc(sumTxt) + '</span><span class="sp"></span>' +
      '<button type="button" class="btn glass" id="ofList">列表模式</button><button type="button" class="btn glass" id="ofEdit">編輯磚塊</button></div>' + alert +
      '<div class="room"><div class="wall"><div class="wrow">' + windowHtml() + panels(all, d) + '</div>' +
      '<div class="desks">' + staff.map((p) => deskHtml(p, tileUrl(all, p.tile))).join('') + '</div></div>' +
      '<div class="floor">' + staff.map((p) => '<div class="plate glass"><b>' + esc(p.name) + '</b><div class="st ' + cls(p.state) + '"><span class="dot ' + cls(p.state) + '"></span>' + esc(p.label) + '</div>' +
        '<div class="go mono">' + (p.state === 'bad' || p.state === 'warn' ? esc(p.detail) : '→ ' + esc(p.tileName)) + '</div></div>').join('') + '</div>' +
      '<div class="mine"><div class="me"><a class="desk" href="' + esc(meUrl) + '" aria-label="' + esc('我：' + me.label) + '"><span class="ring"></span>' +
        (me.state === 'in' ? '<span class="who">' + A.bot('me', 'work', '#334155') + '</span>' : '<span class="chair"></span><span class="sign mono">' + esc(me.sign) + '</span>') +
        '<span class="scr"><i></i></span><span class="top2"></span></a>' +
        '<div class="plate glass"><b>我（Bow）</b><div class="st ' + (me.state === 'in' ? 'work' : me.state === 'none' ? 'warn' : 'unknown') + '"><span class="dot ' + (me.state === 'in' ? 'ok' : me.state === 'none' ? 'warn' : '') + '"></span>' + esc(me.label) + '</div></div></div>' +
        (data ? todayPanel(d, me) : '<div class="tp glass"><p class="em">讀取中…</p></div>') + '</div></div>' +
      '<p class="note">每個員工和牆上的面板都是一塊磚，點了就打開那個頁面。在「編輯磚塊」新增的磚塊會變成一塊新的發光面板。</p></div>';
  }

  // ---- 事件（委派在 #office 上，重畫不用重綁） ----
  box.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || !box.contains(t)) return;
    if (t.id === 'ofList') setView('list');
    else if (t.id === 'ofEdit') { setView('list'); const b = document.getElementById('editBtn'); if (b) b.click(); }
    else if (t.id === 'ofCity') { cityOpen = !cityOpen; paint(); }
    else if (t.hasAttribute('data-ci')) {
      const pickCity = W.CITIES[Array.prototype.indexOf.call(box.querySelectorAll('.cities button:not(.home)'), t)] || W.CITIES[0]; // 用按鈕在清單的位置選城市，不讀按鈕上的任何文字
      if (!pickCity) return;
      W.setCity(pickCity[0]); cityOpen = false; paint(); W.current(true).then((r) => { wx = r; paint(); }); }
  });
  const bar = document.querySelector('header .bar');
  if (bar && !document.getElementById('officeBtn')) {
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'officeBtn'; b.textContent = '辦公室模式';
    b.addEventListener('click', () => setView('office'));
    bar.insertBefore(b, document.getElementById('editBtn'));
  }

  async function load() {
    try {
      const r = await fetch('/api/today?date=' + new Date().toLocaleDateString('sv-SE'), { cache: 'no-store', credentials: 'same-origin' });
      const d = await r.json();
      if (d && d.ok) data = d;
    } catch (e) { /* 讀不到就維持上一次的畫面 */ }
    paint();
  }
  async function weather() { wx = await W.current(false); paint(); }

  // 從「更多」頁的「編輯捷徑」過來（/#edit）：和辦公室的「編輯磚塊」一樣，切到列表並打開編輯版面
  if (location.hash === '#edit') {
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    setView('list'); const eb = document.getElementById('editBtn'); if (eb) eb.click();
  } else setView(view());
  load(); weather();
  setInterval(load, 60000);
  setInterval(weather, 5 * 60000);
})();
