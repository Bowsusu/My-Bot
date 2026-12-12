// 服務狀態頁：讀 /api/health 顯示各服務燈號、最後正常時間與最近變化。
(function () {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LABEL = { ok: '正常', warn: '注意', bad: '異常', unknown: '無法判斷' };
  const short = (iso) => (iso ? String(iso).replace('T', ' ').slice(5, 16) : '—');
  const STALE_MIN = 25;

  // 細項（例如「開機檢查」的每一項）：有問題的排前面，有問題時預設展開
  function items(c) {
    if (!Array.isArray(c.items) || !c.items.length) return '';
    const order = { bad: 0, warn: 1, unknown: 2, ok: 3 };
    const list = c.items.slice().sort((a, b) => (order[a.level] ?? 2) - (order[b.level] ?? 2));
    const probs = list.filter((i) => i.level !== 'ok').length;
    return '<details class="items"' + (probs ? ' open' : '') + '><summary>' + (probs ? probs + ' 項有問題，' : '') + '看全部 ' + list.length + ' 項</summary><ul>' +
      list.map((i) => '<li><span class="dot ' + esc(i.level) + '" title="' + (LABEL[i.level] || '') + '"></span><span>' + esc(i.name) + '</span><span class="idetail">' + esc(i.detail) + '</span></li>').join('') +
      '</ul></details>';
  }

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
    document.title = (bad ? '🔴 ' : '') + '服務狀態｜數位工作艙';
    $('list').innerHTML = h.checks.map((c) =>
      '<li><span class="dot ' + esc(c.level) + '" title="' + LABEL[c.level] + '"></span>' +
      '<span class="name">' + esc(c.name) + '</span>' +
      '<span class="when">' + (c.level === 'ok' ? '正常' : '最後正常 ' + short(c.last_ok)) + '</span>' +
      '<span class="detail">' + esc(c.detail) + (c.level !== 'ok' && c.since ? '（' + short(c.since) + ' 起）' : '') + '</span>' +
      items(c) + '</li>').join('');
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
