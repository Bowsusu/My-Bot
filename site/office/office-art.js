// 虛擬辦公室：角色與牆面物件的向量圖（全部程式畫的原創造型，不用外部圖檔）。
// 只輸出固定的 SVG 字串，顏色只收 #rrggbb，不放任何外部資料。
(function (root) {
  const ok6 = (c) => /^#[0-9a-f]{6}$/i.test(c || '');
  const TINT = { '#2563eb': '#dbeafe', '#ea580c': '#ffedd5', '#0d9488': '#ccfbf1', '#7c3aed': '#ede9fe', '#db2777': '#fce7f3', '#334155': '#fde7d3' };
  const BUBBLE = { warn: ['!', '#f59e0b', '#1c1917'], bad: ['!!', '#dc2626', '#ffffff'], sleep: ['Zz', '#c7d2fe', '#312e81'], unknown: ['?', '#a1a1aa', '#ffffff'], rest: ['休', '#e4e4e7', '#3f3f46'] };
  const K = '#18181b';

  const EYES = {
    open: '<circle cx="51" cy="44" r="3.2" fill="' + K + '"/><circle cx="69" cy="44" r="3.2" fill="' + K + '"/><path d="M54 53q6 5 12 0" stroke="' + K + '" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
    closed: '<path d="M46 45q5 4 10 0M64 45q5 4 10 0" stroke="' + K + '" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M56 55h8" stroke="' + K + '" stroke-width="2.4" stroke-linecap="round"/>',
    x: '<path d="M47 40l8 8M55 40l-8 8M65 40l8 8M73 40l-8 8" stroke="' + K + '" stroke-width="2.6" stroke-linecap="round"/><path d="M51 57q4.5-4 9 0q4.5 4 9 0" stroke="' + K + '" stroke-width="2.4" fill="none" stroke-linecap="round"/>',
    dim: '<circle cx="51" cy="44" r="3" fill="#71717a"/><circle cx="69" cy="44" r="3" fill="#71717a"/><path d="M55 55h10" stroke="#71717a" stroke-width="2.4" stroke-linecap="round"/>',
  };
  // 每個角色一個配件：打卡＝耳機、加班＝眼鏡領帶、行程抓取＝貝雷帽放大鏡、巡查＝警衛帽、秘書＝髮髻、我＝識別證
  const GEAR = {
    punch: { front: '<path d="M36 42a24 24 0 0 1 48 0" stroke="' + K + '" stroke-width="4" fill="none"/><rect x="31" y="38" width="8" height="14" rx="3" fill="' + K + '"/><rect x="81" y="38" width="8" height="14" rx="3" fill="' + K + '"/><path d="M35 51q2 11 15 11" stroke="' + K + '" stroke-width="2.5" fill="none"/>' },
    overtime: { body: '<path d="M60 68l-5 6 5 18 5-18z" fill="' + K + '"/>', front: '<circle cx="51" cy="44" r="7" stroke="' + K + '" stroke-width="2.2" fill="none"/><circle cx="69" cy="44" r="7" stroke="' + K + '" stroke-width="2.2" fill="none"/><path d="M58 44h4" stroke="' + K + '" stroke-width="2.2"/>' },
    diary: { front: '<path d="M37 30q23-20 46 0q-23-7-46 0z" fill="#134e4a"/><circle cx="63" cy="16" r="3.5" fill="#134e4a"/><circle cx="99" cy="80" r="9" fill="#fff" stroke="' + K + '" stroke-width="3"/><path d="M93 87l-7 8" stroke="' + K + '" stroke-width="4" stroke-linecap="round"/>' },
    monitor: { front: '<path d="M37 33q23-24 46 0z" fill="#312e81"/><rect x="33" y="30" width="54" height="6" rx="3" fill="#312e81"/><circle cx="60" cy="23" r="3.5" fill="#facc15"/>' },
    sec: { front: '<circle cx="60" cy="17" r="9" fill="C"/><path d="M48 22q12-8 24 0" stroke="C" stroke-width="5" fill="none"/>' },
    me: { front: '<path d="M44 26q6-12 14-4q6-10 14 2q-14-6-28 2z" fill="#334155"/>', body: '<path d="M48 68l12 22 12-22" stroke="#facc15" stroke-width="3" fill="none"/><rect x="53" y="88" width="14" height="16" rx="3" fill="#fff" stroke="#334155" stroke-width="2"/>' },
  };

  // 角色圖（12-14 起）：Bow 用圖像 AI 產生的原創角色，切成去背 webp 放在 office/chars/（靜態）與 office/chars/anim/（動畫）。
  // 工作中／睡覺／出狀況各一張；注意、待命、沒回報用工作中的圖加泡泡或調暗。沒對應圖的 kind 仍用下面的豆子人。
  const SPRITE = { punch: 'pa', diary: 'pb', overtime: 'wa', monitor: 'wb', sec: 'sa', me: 'me', stocks: 'gf' };
  // 股票看盤員（長頸鹿）：股價資料沒按時更新（黃燈）就直接用「出狀況」的圖
  const WARN_AS_BAD = { gf: true };
  // 「我」＝ Bow 自己的指揮官角色（me-work，只有工作中一張；其他狀態我的座位不顯示角色）
  const CARD = { me: true };
  const POSE = { work: 'work', warn: 'work', rest: 'work', unknown: 'work', sleep: 'sleep', bad: 'bad' };
  function sprite(kind, state) {
    const k = Object.prototype.hasOwnProperty.call(SPRITE, kind) ? SPRITE[kind] : '';
    if (!k) return '';
    const st = POSE[state] ? state : 'work';
    const pose = CARD[k] ? 'work' : st === 'warn' && WARN_AS_BAD[k] ? 'bad' : POSE[st];
    const b = (st === 'warn' && !WARN_AS_BAD[k]) || st === 'unknown' || st === 'rest' ? BUBBLE[st] : null; // 睡覺、出狀況的圖本身就有 Zzz、警示燈
    return '<span class="ob ob-' + st + ' ob-img' + (CARD[k] ? ' ob-card' : '') + (st === 'unknown' ? ' ob-gray' : st === 'rest' ? ' ob-dim' : '') + '">' +
      // 動畫版（chars/anim/，Gemini 影片去背、192px）；系統設定「減少動態」時改用靜態圖
      '<picture><source media="(prefers-reduced-motion: reduce)" srcset="office/chars/' + k + '-' + pose + '.webp">' +
      '<img src="office/chars/anim/' + k + '-' + pose + '.webp" alt="" width="192" height="192" decoding="async" draggable="false"></picture>' +
      (b ? '<svg class="obb" viewBox="0 0 40 34" aria-hidden="true"><rect x="0" y="0" width="40" height="26" rx="13" fill="' + b[1] + '"/><path d="M8 24l-6 9 12-7z" fill="' + b[1] + '"/><text x="20" y="18" text-anchor="middle" font-size="15" font-weight="700" fill="' + b[2] + '" font-family="sans-serif">' + b[0] + '</text></svg>' : '') +
      '</span>';
  }

  /** 角色：kind 見 GEAR；state＝work/rest/warn/bad/sleep/unknown；color＝主色 #rrggbb */
  function bot(kind, state, color) {
    const sp = sprite(kind, state);
    if (sp) return sp;
    const unk = state === 'unknown';
    const base = ok6(color) ? color.toLowerCase() : '#2563eb';
    const c = unk ? '#a1a1aa' : base, head = unk ? '#e4e4e7' : TINT[base] || '#f4f4f5';
    const g = GEAR[kind] || {};
    const eyes = state === 'bad' ? EYES.x : unk ? EYES.dim : state === 'rest' || state === 'sleep' ? EYES.closed : EYES.open;
    const tilt = state === 'sleep' ? ' transform="rotate(-10 60 70)"' : state === 'bad' ? ' transform="rotate(4 60 70)"' : '';
    const b = BUBBLE[state];
    return '<svg viewBox="0 0 120 120" width="100%" height="100%" aria-hidden="true"><g class="ob ob-' + (BUBBLE[state] || state === 'work' ? state : 'work') + '"><g' + tilt + '>' +
      '<rect x="32" y="50" width="56" height="62" rx="14" fill="#cbd5e1"/>' +
      '<rect x="34" y="66" width="52" height="50" rx="20" fill="' + c + '"/>' +
      '<rect x="22" y="92" width="22" height="12" rx="6" fill="' + c + '"/><rect x="76" y="92" width="22" height="12" rx="6" fill="' + c + '"/>' +
      (g.body || '') +
      '<circle cx="60" cy="44" r="24" fill="' + head + '" stroke="' + c + '" stroke-width="3"/>' + eyes +
      (state === 'warn' ? '<path d="M85 30q5 8 0 12q-5-4 0-12z" fill="#38bdf8"/>' : '') +
      (g.front || '').replace(/"C"/g, '"' + c + '"') + '</g>' +
      (b ? '<g><rect x="78" y="2" width="40" height="26" rx="13" fill="' + b[1] + '"/><path d="M86 26l-6 9 12-7z" fill="' + b[1] + '"/><text x="98" y="20" text-anchor="middle" font-size="15" font-weight="700" fill="' + b[2] + '" font-family="sans-serif">' + b[0] + '</text></g>' : '') +
      '</g></svg>';
  }

  // 牆面物件圖示（線條，24×24）：依磚塊 id 對應，其他磚塊用 portal.js 同名的 icon 或通用面板
  const ICON = {
    door: 'M6 3h12v18H6z M9 7h6 M9 10h6 M14 14h1 M3 21h18',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5l3 2',
    board: 'M3 4h18v12H3z M7 20l2-4 M17 20l-2-4 M6 8h8 M6 11h5',
    cal: 'M4 5h16v15H4z M4 10h16 M8 3v4 M16 3v4 M9 14h2 M13 14h2',
    mail: 'M3 6h18v12H3z M3 7l9 6 9-6',
    talk: 'M7 4h10v16H7z M10 8h4 M10 12h4 M12 16h.01',
    chart: 'M4 20V4 M4 20h16 M8 16v-4 M12 16V8 M16 16v-6',
    doc: 'M14 3H7v18h12V8z M14 3v5h5 M9 13h6 M9 17h4',
    folder: 'M3 6h6l2 2h10v11H3z',
    db: 'M5 6c0-3 14-3 14 0v12c0 3-14 3-14 0z M5 6c0 3 14 3 14 0 M5 12c0 3 14 3 14 0',
    gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M12 2.5v3 M12 18.5v3 M2.5 12h3 M18.5 12h3',
    note: 'M5 4h10l4 4v12H5z M9 10h6 M9 14h6',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    flow: 'M5 6h9a3 3 0 0 1 3 3v9 M14 15l3 3 3-3',
    bot: 'M4.5 8h15v11h-15z M12 4v4 M9.5 13.5h.01 M14.5 13.5h.01',
    panel: 'M4 4h16v16H4z M8 9h8 M8 13h5',
  };
  // 預設磚塊 id → 物件：遠端桌面＝機房門、排程＝時鐘、今天＝白板、行事曆＝月曆、郵件＝信箱、AI 助理＝對講機
  const OBJECT_OF = { rdp: ['door', '機房門', '#22d3ee'], s1: ['clock', '時鐘', '#22d3ee'], today: ['board', '白板', '#fbbf24'], s11: ['cal', '月曆', '#f472b6'], s10: ['mail', '信箱', '#f472b6'], s3: ['talk', '對講機', '#a78bfa'] };

  root.OfficeArt = { bot, ICON, OBJECT_OF, SPRITE };
})(typeof window !== 'undefined' ? window : globalThis);
