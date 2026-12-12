// 排程任務頁：讀 /api/tasks 顯示私人電腦工作排程器的唯讀清單（燈號、觸發時間、上次／下次執行、上次結果）。
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LABEL = { ok: '正常', warn: '注意', bad: '異常', unknown: '無法判斷' };
  const short = (iso) => (iso ? String(iso).replace('T', ' ').slice(5, 16) : '—');
  const STALE_MIN = 45; // 沒變化時最多 30 分鐘上傳一次，再多給 15 分鐘

  function row(t) {
    const off = t.enabled === false;
    const meta = [t.state, t.logon].filter(Boolean).map(esc).join('・');
    return '<li class="' + (off ? 'off' : '') + '"><span class="dot ' + esc(t.level) + '" title="' + (LABEL[t.level] || '') + '"></span>' +
      '<span class="name">' + esc(t.name) + (off ? '<span class="tag">已停用</span>' : '') + '</span>' +
      '<span class="meta">' + meta + '</span>' +
      (t.desc ? '<span class="desc">' + esc(t.desc) + '</span>' : '') +
      '<dl>' +
      '<dt>觸發</dt><dd>' + esc(t.schedule || '—') + '</dd>' +
      '<dt>上次</dt><dd>' + short(t.last_run) + (t.result ? '<span class="code">' + esc(t.result) + '</span>' : '') + '</dd>' +
      '<dt>下次</dt><dd>' + short(t.next_run) + '</dd>' +
      '<dt>判斷</dt><dd class="lv ' + esc(t.level) + '">' + esc(t.detail || LABEL[t.level] || '') + '</dd>' +
      '</dl></li>';
  }

  function render(d) {
    const s = d.tasks;
    if (!s || !s.tasks) { $('sum').textContent = '還沒有收到私人電腦的排程清單'; return; }
    const mins = Math.round((Date.parse(d.now) - Date.parse(s.received_at)) / 60000);
    const stale = mins > STALE_MIN;
    $('stale').hidden = !stale;
    if (stale) $('stale').textContent = '資料過期：私人電腦已 ' + (mins >= 120 ? Math.round(mins / 60) + ' 小時' : mins + ' 分鐘') + '沒有更新排程清單，可能關機、斷網或健康監控停了。下面是最後一次的資料，不是即時狀態。';
    const bad = s.tasks.filter((t) => t.level === 'bad').length;
    const warn = s.tasks.filter((t) => t.level === 'warn' || t.level === 'unknown').length;
    $('sum').textContent = s.tasks.length + ' 個排程・' + (bad ? bad + ' 個異常' : warn ? warn + ' 個需要注意' : '全部正常') + '・資料時間 ' + short(s.updated_at);
    document.title = (bad ? '🔴 ' : '') + '排程任務｜數位工作艙';
    $('list').innerHTML = s.tasks.map(row).join('');
  }

  async function load() {
    try {
      const r = await fetch('/api/tasks', { cache: 'no-store', credentials: 'same-origin' });
      const d = await r.json();
      if (!d.ok) throw new Error(d.error || '讀取失敗');
      render(d);
    } catch (e) {
      $('sum').textContent = '排程清單暫時無法讀取（' + e.message + '）';
    }
  }
  load();
  setInterval(load, 60000);
})();
