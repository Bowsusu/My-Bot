// 虛擬辦公室：狀態判斷（純函式，不碰畫面，Node 測試直接載入）。
// 輸入是 /api/today 的資料（health、punch、diary），輸出是每個角色、我的座位、牆上面板要顯示什麼。
(function (root) {
  const STALE_MIN = 25; // 與服務狀態頁相同：超過 25 分鐘沒回報＝私人電腦失聯
  const LABEL = { work: '工作中', rest: '待命', warn: '注意', bad: '出狀況', sleep: '睡覺', unknown: '沒回報' };

  /** 台北時間的「時:分」→ 分鐘數 */
  function taipeiMinutes(now) {
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', hour12: false }).format(now).split(':');
    return (+p[0] % 24) * 60 + +p[1];
  }
  const isNight = (m) => m >= 23 * 60 || m < 7 * 60; // 夜間勿擾 23:00–07:00

  /** 台北的星期幾（0＝週日） */
  function taipeiWeekday(now) {
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Taipei', weekday: 'short' }).format(now));
  }
  /** 看盤時間：週一到五 08:30–18:00（盤中 9:00–13:30，收盤資料 15:30–18:00 整理） */
  function marketHours(now) {
    const w = taipeiWeekday(now), m = taipeiMinutes(now);
    return w >= 1 && w <= 5 && m >= 8 * 60 + 30 && m < 18 * 60;
  }

  /** 窗外時段：清晨 06–09、白天 09–17、黃昏 17–19、夜晚 19–06 */
  function dayPart(m) {
    if (m >= 6 * 60 && m < 9 * 60) return 'dawn';
    if (m >= 9 * 60 && m < 17 * 60) return 'day';
    if (m >= 17 * 60 && m < 19 * 60) return 'dusk';
    return 'night';
  }

  /** Open-Meteo 的 weather_code → clear / cloudy / rain / storm */
  function weatherKind(code) {
    const c = +code;
    if (!Number.isFinite(c)) return 'clear';
    if (c >= 95) return 'storm';
    if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
    if (c <= 2) return 'clear';
    return 'cloudy';
  }
  const WEATHER_ZH = { clear: '晴', cloudy: '多雲', rain: '雨', storm: '雷雨' };

  /** 服務回報是否過期（分鐘數；沒有資料回 null） */
  function staleMinutes(d) {
    const h = d && d.health;
    if (!h || !h.received_at) return null;
    const m = Math.round((Date.parse(d.now) - Date.parse(h.received_at)) / 60000);
    return Number.isFinite(m) ? m : null;
  }

  function check(d, key) {
    const h = d && d.health;
    return h && Array.isArray(h.checks) ? h.checks.find((c) => c.key === key) || null : null;
  }

  /** 行程抓取的「上次成功 MM/DD」不是今天時，說明為什麼（週一到五 18:00～22:30 才抓）；是今天或看不懂就回空字串 */
  function diaryNote(d, detail, now) {
    const x = /^上次成功 (\d\d\/\d\d) /.exec(detail || '');
    if (!x || x[1] === new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Taipei', month: '2-digit', day: '2-digit' }).format(now)) return '';
    const p = d && d.punch, keep = '，先用 ' + x[1] + ' 的資料，不是過期';
    if (taipeiWeekday(now) % 6 === 0) return '（今天週末不抓行程' + keep + '）';
    return '（' + (p && p.need === false ? '今天放假，' : '') + '晚上 18:00～22:30 才會再抓' + keep + '）';
  }

  // 員工名單：key＝服務狀態的檢查代號；nightShift＝夜間照常上班（加班申請不受勿擾限制、巡查員夜班）
  const STAFF = [
    { id: 'sec', name: '行程秘書', kind: 'sec', color: '#db2777', key: 'diary_web', tile: 'diary', tileName: '專案行程' },
    { id: 'punch', name: '打卡小幫手', kind: 'punch', color: '#2563eb', key: 'punch_bot', tile: 'today', tileName: '今天' },
    { id: 'ot', name: '加班小幫手', kind: 'overtime', color: '#ea580c', key: 'overtime_bot', tile: 'diary', tileName: '加班申請', nightShift: true },
    { id: 'diary', name: '行程抓取員', kind: 'diary', color: '#0d9488', key: 'diary', tile: 'health', tileName: '服務狀態' },
    { id: 'stocks', name: '看盤長頸鹿', kind: 'stocks', color: '#eab308', key: 'stocks', tile: 'stocks', tileName: '股票', market: true },
    { id: 'monitor', name: '健康巡查員', kind: 'monitor', color: '#7c3aed', key: '', tile: 'health', tileName: '服務狀態', nightShift: true },
  ];

  /** 每位員工的狀態：{ ...員工, state, label, detail } */
  function staff(d, now) {
    const m = taipeiMinutes(now), night = isNight(m), stale = staleMinutes(d);
    const lost = stale === null || stale > STALE_MIN;
    return STAFF.map((p) => {
      let state, detail;
      if (lost) {
        state = 'unknown';
        detail = stale === null ? '還沒有收到私人電腦的回報' : '私人電腦 ' + stale + ' 分鐘沒有回報';
      } else if (!p.key) {
        const h = d.health.checks || [];
        const bad = h.filter((c) => c.level === 'bad').length, warn = h.filter((c) => c.level === 'warn').length;
        state = 'work';
        detail = bad || warn ? '巡邏發現 ' + (bad ? bad + ' 項異常' : '') + (bad && warn ? '、' : '') + (warn ? warn + ' 項注意' : '') : h.length + ' 項全部正常';
      } else {
        const c = check(d, p.key);
        const lv = c ? c.level : 'unknown';
        state = lv === 'ok' ? 'work' : lv === 'warn' || lv === 'bad' ? lv : 'unknown';
        detail = c ? c.detail || LABEL[state] : '服務狀態沒有這一項';
        if (p.key === 'diary' && lv === 'ok') detail += diaryNote(d, detail, now);
      }
      if (state === 'work' && night && !p.nightShift) { state = 'sleep'; detail = '夜間休息，07:00 上工'; }
      else if (state === 'work' && p.market && !marketHours(now)) {
        state = 'sleep';
        detail = (detail ? detail + '；' : '') + (taipeiWeekday(now) % 6 === 0 ? '週末休市' : '收盤了，週一到五 9:00 開盤');
      }
      return Object.assign({}, p, { state, label: LABEL[state], detail });
    });
  }

  /** 我的座位：in 上班中 / out 已下班 / none 還沒打卡 / off 今天不用打卡 / unknown 沒有資料 */
  function me(d) {
    const p = d && d.punch;
    if (!p) return { state: 'unknown', label: '還沒收到打卡回報', sign: '狀態未知', inText: '上班卡 —', outText: '下班卡 —' };
    if (p.need === false && !p.in) return { state: 'off', label: p.reason || '今天不用打卡', sign: '今天休假', inText: '不需打卡', outText: '—' };
    if (p.out) return { state: 'out', label: '已下班・' + p.out + ' 下班卡', sign: '已下班 ' + p.out, inText: '上班卡 ' + (p.in || '—') + ' ✓', outText: '下班卡 ' + p.out + ' ✓' };
    if (p.in) return { state: 'in', label: '上班中・' + p.in + ' 上班卡', sign: '', inText: '上班卡 ' + p.in + ' ✓', outText: '下班提醒 16:45–18:00' };
    return { state: 'none', label: '還沒打上班卡', sign: '還沒到', inText: '上班卡 未打', outText: '下班卡 —' };
  }

  /** 服務檢查代號（陣列、'*'）→ 最差的燈號 ok/warn/bad，資料過期或沒有回 'unknown'，沒設定回 '' */
  function tileLevel(d, hk) {
    if (!hk || hk === 'tasks') return '';
    const h = d && d.health, stale = staleMinutes(d);
    if (!h || !Array.isArray(h.checks) || stale === null || stale > STALE_MIN) return 'unknown';
    const rows = hk === '*' ? h.checks : Array.isArray(hk) ? h.checks.filter((c) => hk.includes(c.key)) : [];
    if (!rows.length) return '';
    const rank = { ok: 0, unknown: 1, warn: 2, bad: 3 };
    return rows.reduce((a, c) => (rank[c.level] > rank[a] ? c.level : a), 'ok');
  }

  root.OfficeState = { taipeiMinutes, taipeiWeekday, marketHours, isNight, dayPart, weatherKind, WEATHER_ZH, staleMinutes, diaryNote, staff, me, tileLevel, STAFF, STALE_MIN };
})(typeof window !== 'undefined' ? window : globalThis);
