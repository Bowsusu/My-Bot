// 「今天」頁最上面的「現在」卡：打卡時段倒數與狀態、下一場專案、待處理加班數量。
// 獨立檔案：today.js 有載入它才顯示（window.TodayNow.render）；判斷函式也給測試用。只讀資料，不做任何打卡動作。
// 打卡時段和私人電腦打卡小幫手的預設值相同（python/.env 的 IN_START/IN_END/OUT_START/OUT_END），改那邊時這裡一起改。
(function () {
  const WIN = { in: ['08:20', '08:50'], out: ['16:45', '18:00'] };
  const ROLE = { TL: '組長', TM: '組員' };
  const WD = ['日', '一', '二', '三', '四', '五', '六'];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toMin = (hm) => +hm.slice(0, 2) * 60 + +hm.slice(3, 5);
  const dur = (m) => (m >= 60 ? Math.floor(m / 60) + ' 小時' + (m % 60 ? ' ' + (m % 60) + ' 分' : '') : Math.max(1, m) + ' 分');

  /** 打卡現況。punch：/api/today 的 punch；nowMin：現在是當天第幾分鐘。回傳 {state, cls, text, sub} */
  function punchPhase(punch, nowMin, win = WIN) {
    if (!punch) return { state: 'unknown', cls: 'unknown', text: '還沒有收到打卡回報', sub: '' };
    if (punch.need === false) return { state: 'none', cls: 'off', text: '今日不用打卡', sub: punch.reason || '' };
    if (punch.need !== true) return { state: 'unknown', cls: 'unknown', text: '還不知道今天要不要打卡', sub: punch.reason || '' };
    const [is, ie] = win.in.map(toMin), [os, oe] = win.out.map(toMin);
    const done = (t) => '已打 ' + t;
    if (!punch.in) {
      if (nowMin < is) return { state: 'before-in', cls: 'wait', text: '上班未打', sub: '上班打卡 ' + win.in[0] + ' 開始，還有 ' + dur(is - nowMin), countdown: is - nowMin };
      if (nowMin < ie) return { state: 'in-window', cls: 'wait', text: '上班未打', sub: '上班打卡時段中，' + win.in[1] + ' 截止，剩 ' + dur(ie - nowMin), countdown: ie - nowMin, urgent: true };
      if (!punch.out && nowMin < os) return { state: 'missed-in', cls: 'bad', text: '上班卡沒打', sub: '上班時段（' + win.in.join('–') + '）已過' };
    }
    const inText = punch.in ? '上班' + done(punch.in) : '上班未打';
    if (!punch.out) {
      if (nowMin < os) return { state: 'before-out', cls: 'ok', text: inText, sub: '下班打卡 ' + win.out[0] + ' 開始，還有 ' + dur(os - nowMin), countdown: os - nowMin };
      if (nowMin < oe) return { state: 'out-window', cls: 'wait', text: inText + '・下班未打', sub: '下班打卡時段中，' + win.out[1] + ' 截止，剩 ' + dur(oe - nowMin), countdown: oe - nowMin, urgent: true };
      return { state: 'missed-out', cls: 'bad', text: inText + '・下班卡沒打', sub: '下班時段（' + win.out.join('–') + '）已過' };
    }
    return { state: 'done', cls: punch.in ? 'ok' : 'wait', text: (punch.in ? '上班 ' + punch.in + '・' : '上班未打・') + '下班 ' + punch.out, sub: punch.in ? '今天打卡完成' : '' };
  }

  const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);

  /** 下一場專案：今天有就是今天的，否則接下來 7 天裡第一個專案。回傳 {date, when, p} 或 null */
  function nextProject(diary, today) {
    if (!diary) return null;
    const t = (diary.today || []).find((p) => p.type === 'project');
    if (t) return { date: today, when: '今天', p: t };
    for (const day of diary.upcoming || []) {
      if (day.date <= today) continue;
      const p = (day.items || []).find((x) => x.type === 'project');
      if (p) {
        const n = daysBetween(today, day.date);
        return { date: day.date, when: n === 1 ? '明天' : n === 2 ? '後天' : n + ' 天後', p };
      }
    }
    return null;
  }

  // 角色原圖（跟首頁辦公室同一套 /office/chars/，不重畫不換色）：動畫版為主，系統設定「減少動態」時用靜態圖
  const CHARS = '/office/chars/';
  function charImg(code, pose, alt) {
    const f = code + '-' + pose + '.webp';
    return '<span class="td-char"><picture><source media="(prefers-reduced-motion: reduce)" srcset="' + CHARS + f + '">' +
      '<img src="' + CHARS + 'anim/' + f + '" alt="' + esc(alt) + '" width="56" height="56" decoding="sync" fetchpriority="high" draggable="false"></picture></span>';
  }
  // 船長企鵝：服務有異常時是出錯的樣子，其他時候工作中；檸檬芽：有待申請加班時工作中，沒有時打瞌睡
  const captain = (d) => charImg('pa', ((d.health && d.health.checks) || []).some((c) => c.level === 'bad') ? 'bad' : 'work', '打卡小幫手（船長企鵝）');
  const lemon = (n) => charImg('wa', n ? 'work' : 'sleep', '加班小幫手（檸檬芽）');
  // 圖讀不到（離線或檔案不在）就把外框一起拿掉，不留破圖
  if (typeof document !== 'undefined') document.addEventListener('error', (e) => {
    const box = e.target && e.target.closest && e.target.closest('.td-char');
    if (box) box.remove();
  }, true);

  function pills(d) {
    const s = d.punch, out = [];
    if (s && s.need === true) out.push(s.out ? ['ok', '已打下班卡'] : s.in ? ['ok', '已打上班卡'] : ['wait', '待打卡']);
    const checks = d.health && d.health.checks;
    if (checks) { const n = checks.filter((c) => c.level === 'bad' || c.level === 'warn').length; out.push(n ? ['wait', n + ' 項提醒'] : ['ok', '系統正常']); }
    return out.map((p) => '<span class="chip ' + p[0] + '">' + p[1] + '</span>').join('');
  }

  function render(d, opt) {
    const box = document.getElementById('now');
    if (!box) return;
    const now = new Date();
    const offline = opt && opt.offline;
    const ph = punchPhase(d.punch, now.getHours() * 60 + now.getMinutes());
    const np = nextProject(d.diary, d.date);
    const pend = d.diary && d.diary.overtime ? (d.diary.overtime.pending || []).length : null;
    const md = (s) => (+s.slice(5, 7)) + '/' + (+s.slice(8, 10)) + ' 週' + WD[new Date(s + 'T00:00:00').getDay()];
    let h = '<div class="nw nwp ' + esc(ph.cls) + (ph.urgent && !offline ? ' urgent' : '') + '">' + captain(d) + '<div class="nw-tx"><small>打卡</small><b>' + esc(ph.text) + '</b>' +
      (ph.sub ? '<span>' + esc(offline && ph.countdown ? '（離線，狀態可能已改變）' + ph.sub : ph.sub) + '</span>' : '') + '</div><div class="nw-pills">' + (offline ? '' : pills(d)) + '</div></div>';
    h += '<div class="nw"><small>下一場專案</small>' + (np
      ? '<b>' + esc(np.when) + '・' + esc(np.p.client_zh || np.p.client || np.p.job_no) + '</b><span>' + esc(md(np.date)) +
        (np.p.role ? '・' + ROLE[np.p.role] : '') + (np.p.address ? '・' + esc(np.p.address) : '') + '</span>'
      : '<b>' + (d.diary ? '7 天內沒有專案' : '—') + '</b><span>' + esc(d.diary ? '' : d.diary_error || '') + '</span>') + '</div>';
    h += '<div class="nw' + (pend ? ' wait' : '') + '"><small>待處理加班</small><b>' + (pend === null ? '—' : pend + ' 筆') + '</b><span>' +
      (pend ? '<a href="https://bowsuuse.com/diary/">去申請 →</a>' : pend === 0 ? '沒有要申請的' : '') + '</span></div>';
    box.innerHTML = h;
    box.hidden = false;
  }

  window.TodayNow = { punchPhase, nextProject, render, WIN, captain, lemon };
})();
