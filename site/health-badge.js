// 首頁服務狀態列：一行摘要＋連到服務狀態頁。獨立檔案，壞掉也不影響磚塊與打卡狀態。
(function () {
  const box = document.getElementById('health');
  if (!box) return;
  async function load() {
    try {
      const r = await fetch('/api/health', { cache: 'no-store', credentials: 'same-origin' });
      const d = await r.json();
      if (!d.ok || !d.health) throw 0;
      const h = d.health;
      const stale = (Date.parse(d.now) - Date.parse(h.received_at)) / 60000 > 25;
      const bad = h.checks.filter((c) => c.level === 'bad');
      const warn = h.checks.filter((c) => c.level === 'warn');
      let cls = 'ok', text = '全部正常';
      if (stale) { cls = 'bad'; text = '私人電腦超過 25 分鐘沒有回報'; }
      else if (bad.length) { cls = 'bad'; text = bad.map((c) => c.name).join('、') + ' 異常'; }
      else if (warn.length) { cls = 'warn'; text = warn.map((c) => c.name).join('、') + ' 需要注意'; }
      box.className = 'health ' + cls;
      box.innerHTML = '<span class="dot"></span><b>服務狀態</b><span class="txt"></span><span class="go">查看 →</span>';
      box.querySelector('.txt').textContent = text;
      box.hidden = false;
    } catch (e) {
      box.hidden = true;
    }
  }
  load();
  setInterval(load, 60000);
})();
