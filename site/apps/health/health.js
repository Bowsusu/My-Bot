// 服務狀態頁：讀 /api/health 顯示各服務燈號、最後正常時間與最近變化。
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LABEL = { ok: '正常', warn: '注意', bad: '異常', unknown: '無法判斷' };
  const short = (iso) => (iso ? String(iso).replace('T', ' ').slice(5, 16) : '—');
  const STALE_MIN = 25;

  function render(d) {
    const h = d.health;
    if (!h) { $('sum').textContent = '還沒有收到私人電腦的回報'; return; }
    const mins = Math.round((Date.parse(d.now) - Date.parse(h.received_at)) / 60000);
    const stale = mins > STALE_MIN;
    $('stale').hidden = !stale;
    if (stale) $('stale').textContent = '私人電腦已 ' + (mins >= 120 ? Math.round(mins / 60) + ' 小時' : mins + ' 分鐘') + '沒有回報，可能關機、斷網或健康檢查排程停了。下面是最後一次的結果。';
    const bad = h.checks.filter((c) => c.level === 'bad').length;
    const warn = h.checks.filter((c) => c.level === 'warn').length;
    $('sum').textContent = (bad ? bad + ' 項異常' : warn ? warn + ' 項需要注意' : '全部正常') + '・最後檢查 ' + short(h.updated_at);
    document.title = (bad ? '🔴 ' : '') + '服務狀態｜我的自動化工作站';
    $('list').innerHTML = h.checks.map((c) =>
      '<li><span class="dot ' + esc(c.level) + '" title="' + LABEL[c.level] + '"></span>' +
      '<span class="name">' + esc(c.name) + '</span>' +
      '<span class="when">' + (c.level === 'ok' ? '正常' : '最後正常 ' + short(c.last_ok)) + '</span>' +
      '<span class="detail">' + esc(c.detail) + (c.level !== 'ok' && c.since ? '（' + short(c.since) + ' 起）' : '') + '</span></li>').join('');
    const hist = (h.history || []).slice().reverse();
    $('hist').innerHTML = hist.length ? hist.map((x) =>
      '<li><span class="t">' + short(x.at) + '</span><span class="' + esc(x.level) + '">' + LABEL[x.level] + '</span><span>' + esc(x.name) +
      (x.level === 'ok' ? '' : '：' + esc(x.detail)) + '</span></li>').join('') : '<li>沒有紀錄</li>';
  }

  async function load() {
    try {
      const r = await fetch('/api/health', { cache: 'no-store', credentials: 'same-origin' });
      const d = await r.json();
      if (!d.ok) throw new Error(d.error || '讀取失敗');
      render(d);
    } catch (e) {
      $('sum').textContent = '狀態暫時無法讀取（' + e.message + '）';
    }
  }
  load();
  setInterval(load, 60000);
})();
