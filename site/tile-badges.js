// 首頁磚塊右上角的狀態小圓點：正常（綠）、需要注意（黃）、異常（紅）、資料過期（灰）。
// 資料來自既有的服務狀態 /api/health（以及排程清單 /api/tasks），對應關係寫在 tiles.js 的 hk 欄位。
// 獨立檔案：讀不到資料就不顯示圓點，不影響磚塊本身；磚塊重畫（搜尋、編輯）後自動補上。
(function () {
  const HEALTH_STALE_MIN = 25, TASKS_STALE_MIN = 45;
  const RANK = { ok: 0, unknown: 1, warn: 2, bad: 3 };
  const LABEL = { ok: '正常', warn: '需要注意', bad: '異常', stale: '資料過期' };
  const mins = (now, iso) => (Date.parse(now) - Date.parse(iso)) / 60000;

  function worst(rows) {
    let lv = null; const probs = [];
    rows.forEach((r) => {
      const l = r.level === 'unknown' ? 'warn' : r.level;
      if (!(l in RANK)) return;
      if (lv === null || RANK[l] > RANK[lv]) lv = l;
      if (l !== 'ok') probs.push(r.name);
    });
    return lv && { level: lv, probs };
  }

  /** hk：'*'、'tasks' 或檢查代號陣列；回傳 {level, probs} 或 null（不顯示） */
  function levelFor(hk, health, tasks) {
    if (!hk) return null;
    if (hk === 'tasks') {
      const s = tasks && tasks.tasks;
      if (!s || !Array.isArray(s.tasks)) return null;
      if (mins(tasks.now, s.received_at) > TASKS_STALE_MIN) return { level: 'stale', probs: [] };
      return worst(s.tasks);
    }
    const h = health && health.health;
    if (!h || !Array.isArray(h.checks)) return null;
    const rows = hk === '*' ? h.checks : Array.isArray(hk) ? h.checks.filter((c) => hk.includes(c.key)) : [];
    if (!rows.length) return null;
    if (mins(health.now, h.received_at) > HEALTH_STALE_MIN) return { level: 'stale', probs: [] };
    return worst(rows);
  }

  window.TileBadges = { levelFor };
  if (typeof document === 'undefined') return;
  const board = document.getElementById('board');
  if (!board) return;
  const HK = {};
  (window.PORTAL_TILES || []).forEach((t) => { if (t && t.id && t.hk) HK[t.id] = t.hk; });
  let health = null, tasks = null;

  function paint() {
    board.querySelectorAll('.tile[data-id]').forEach((el) => {
      const r = levelFor(HK[el.dataset.id], health, tasks);
      let b = el.querySelector(':scope > .tb');
      if (!r) { if (b) b.remove(); return; }
      if (!b) { b = document.createElement('span'); el.appendChild(b); }
      b.className = 'tb ' + r.level;
      const text = LABEL[r.level] + (r.probs.length ? '：' + r.probs.join('、') : '');
      b.title = text; b.setAttribute('role', 'img'); b.setAttribute('aria-label', '狀態 ' + text);
    });
  }

  async function get(url) {
    try {
      const r = await fetch(url, { cache: 'no-store', credentials: 'same-origin' });
      const d = await r.json();
      return d && d.ok ? d : null;
    } catch (e) { return null; }
  }

  async function load() {
    const needTasks = Object.values(HK).includes('tasks');
    [health, tasks] = await Promise.all([get('/api/health'), needTasks ? get('/api/tasks') : null]);
    paint();
  }
  // 首頁每次重畫磚塊（搜尋、編輯、排序）都會換掉內容，重畫後補上圓點
  new MutationObserver((list) => { if (list.some((m) => m.target === board)) paint(); }).observe(board, { childList: true });
  load();
  setInterval(load, 60000);
})();
