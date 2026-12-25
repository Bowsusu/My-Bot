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

  // 角色原圖（跟首頁辦公室同一位健康巡查員，不重畫不換色）：有異常或電腦沒回報＝出錯，還沒有資料＝打瞌睡，其他＝工作中
  let shown = '';
  function mate(pose) {
    if (pose === shown) return;
    shown = pose;
    const f = 'wb-' + pose + '.webp';
    $('mate').hidden = false;
    $('mate').innerHTML = '<picture><source media="(prefers-reduced-motion: reduce)" srcset="/office/chars/' + f + '"><img src="/office/chars/anim/' + f + '" alt="健康巡查員（紫帽工程師）" decoding="async"></picture>';
  }
  $('mate').addEventListener('error', () => { $('mate').hidden = true; }, true); // 圖讀不到就收掉外框，不留破圖

  function render(d) {
    const h = d.health;
    if (!h) { mate('sleep'); $('pills').innerHTML = ''; $('sum').textContent = '還沒有收到私人電腦的回報'; return; }
    const mins = Math.round((Date.parse(d.now) - Date.parse(h.received_at)) / 60000);
    const stale = mins > STALE_MIN;
    $('stale').hidden = !stale;
    if (stale) $('stale').textContent = '私人電腦已 ' + (mins >= 120 ? Math.round(mins / 60) + ' 小時' : mins + ' 分鐘') + '沒有回報，可能關機、斷網或健康檢查排程停了。下面是最後一次的結果。';
    const bad = h.checks.filter((c) => c.level === 'bad').length;
    const warn = h.checks.filter((c) => c.level === 'warn').length;
    $('sum').textContent = (bad ? bad + ' 項異常' : warn ? warn + ' 項需要注意' : '全部正常') + '・最後檢查 ' + short(h.updated_at);
    mate(bad || stale ? 'bad' : 'work');
    const ok = h.checks.filter((c) => c.level === 'ok').length;
    $('pills').innerHTML = [['ok', ok, '正常'], ['warn', warn, '注意'], ['bad', bad, '異常']].filter((p) => p[1]).map((p) => '<span class="pill ' + p[0] + '">' + p[1] + ' 項' + p[2] + '</span>').join('');
    document.title = (bad ? '🔴 ' : '') + '服務狀態｜數位工作艙';
    $('list').innerHTML = h.checks.map((c) =>
      '<li class="' + esc(c.level) + '"><span class="dot ' + esc(c.level) + '" title="' + LABEL[c.level] + '"></span>' +
      '<span class="name">' + esc(c.name) + '</span>' +
      '<span class="when"><span class="pill ' + esc(c.level) + '">' + (LABEL[c.level] || '') + '</span>' + (c.level === 'ok' ? '' : '最後正常 ' + short(c.last_ok)) + '</span>' +
      '<span class="detail">' + esc(c.detail) + (c.level !== 'ok' && c.since ? '（' + short(c.since) + ' 起）' : '') + '</span>' +
      items(c) + '</li>').join('');
    const hist = (h.history || []).slice().reverse();
    $('hist').innerHTML = hist.length ? hist.map((x) =>
      '<li><span class="t">' + short(x.at) + '</span><span class="pill ' + esc(x.level) + '">' + LABEL[x.level] + '</span><span>' + esc(x.name) +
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
