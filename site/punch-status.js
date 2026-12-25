// 打卡狀態列：讀 /api/punch-status 顯示今天的上／下班打卡時間。獨立檔案，壞掉也不影響磚塊。
(function () {
  const box = document.getElementById('punch');
  if (!box) return;
  const today = () => new Date().toLocaleDateString('sv-SE');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const slot = (name, t, need) =>
    '<span><span class="lbl">' + name + '</span> ' +
    (t ? '<span class="t ok">' + esc(t) + '</span>' : '<span class="t ' + (need ? 'wait' : 'off') + '">' + (need ? '尚未打卡' : '—') + '</span>') + '</span>';

  async function load() {
    try {
      const r = await fetch('/api/punch-status', { cache: 'no-store', credentials: 'same-origin' });
      const d = await r.json();
      if (!d.ok) throw new Error(d.error || '讀取失敗');
      const s = d.status;
      let html = '<b>今日打卡</b>';
      if (!s || s.date !== today()) {
        html += '<span class="off">今天還沒有收到打卡機器人的回報</span>';
      } else {
        const need = s.need === true;
        html += slot('上班', s.in, need) + slot('下班', s.out, need);
        if (!need) html += '<span class="off">' + esc(s.reason || '今天不需打卡') + '</span>';
      }
      if (s && s.updated_at) html += '<span class="upd">更新於 ' + esc(String(s.updated_at).replace('T', ' ').slice(5, 16)) + '</span>';
      box.innerHTML = html;
      box.hidden = false;
    } catch (e) {
      box.innerHTML = '<b>今日打卡</b><span class="off">狀態暫時無法讀取</span>';
      box.hidden = false;
    }
  }
  load();
  setInterval(load, 60000);
})();
