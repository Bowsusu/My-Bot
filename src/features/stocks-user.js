// 台股：Bow 自己在頁面上設定的資料（選股設定組、持股、關注清單）。存在 Cloudflare KV，不進 repo。
// 只有通過 Access 的人能讀寫（工作艙只有 Bow）。私人電腦用服務權杖讀持股與關注清單來做提醒與盤中價格。
// 家人（Bow 12-17：媽媽）各自一份，KV key 加上 uid（email 雜湊，見 lib/family.js）：stocks:u:<uid>:presets…；
// Bow 的 key 不變。家人名單 stocks:family:users 給私人電腦知道要抓哪些人的關注與持股。
const K = { presets: "stocks:presets", holdings: "stocks:holdings", watch: "stocks:watch" };
export const UID = /^[0-9a-f]{16}$/;
export const FAMILY_USERS = "stocks:family:users";
export function keysFor(uid) {
  if (!uid) return K;
  if (!UID.test(uid)) throw new Error("使用者代號不正確");
  return { presets: `stocks:u:${uid}:presets`, holdings: `stocks:u:${uid}:holdings`, watch: `stocks:u:${uid}:watch` };
}
const CODE = /^[0-9A-Z]{4,6}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const KEY = /^[a-z][a-z0-9_]{0,19}$/;
const str = (v, n) => String(v ?? "").trim().slice(0, n);
const num = (v, min, max) => (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : null);
const MA_DAYS = [5, 10, 20, 60, 120, 240];
export const QUOTE_EVERY = [5, 15, 30, 60];   // Bow 12-17 加 5 分鐘   // 盤中更新頻率（分鐘）可選值

async function load(env, key, empty) {
  const raw = await env.PUNCH_KV.get(key);
  return raw ? JSON.parse(raw) : empty;
}

// ---- 選股設定組（長線、短線各自多組）----
function cleanPreset(p) {
  if (!p || typeof p !== "object") return null;
  const name = str(p.name, 20);
  if (!name) return null;
  const adv = {};
  if (p.adv && typeof p.adv === "object") {
    for (const [k, v] of Object.entries(p.adv).slice(0, 20)) {
      if (KEY.test(k) && (typeof v === "boolean" || num(v, -1e6, 1e9) !== null)) adv[k] = v;
    }
  }
  return {
    name,
    budget: num(p.budget, 0, 1e9),
    pmin: num(p.pmin, 0, 1e5),
    pmax: num(p.pmax, 0, 1e5),
    chips: (Array.isArray(p.chips) ? p.chips : []).slice(0, 12).map((c) => str(c, 20)).filter(Boolean),
    adv,
  };
}

export function validatePresets(body) {
  const out = { long: [], short: [], active: { long: "", short: "" } };
  for (const side of ["long", "short"]) {
    const list = Array.isArray(body && body[side]) ? body[side] : [];
    const seen = new Set();
    for (const p of list.slice(0, 20)) {
      const c = cleanPreset(p);
      if (c && !seen.has(c.name)) {
        seen.add(c.name);
        out[side].push(c);
      }
    }
    const act = str(body && body.active && body.active[side], 20);
    out.active[side] = seen.has(act) ? act : (out[side][0] ? out[side][0].name : "");
  }
  return out;
}

// ---- 持股 ----
export function validateHoldings(body) {
  const list = Array.isArray(body && body.items) ? body.items : null;
  if (!list) throw new Error("缺少 items");
  if (list.length > 100) throw new Error("持股最多 100 筆");
  const ids = new Set();
  const items = list.map((h, i) => {
    if (!h || !CODE.test(String(h.code || ""))) throw new Error(`第 ${i + 1} 筆股票代號不正確`);
    const price = num(h.price, 0.01, 1e5);
    const shares = Number.isInteger(h.shares) ? num(h.shares, 1, 1e8) : null;
    if (price === null) throw new Error(`第 ${i + 1} 筆買進價格不正確`);
    if (shares === null) throw new Error(`第 ${i + 1} 筆股數不正確`);
    let id = str(h.id, 24);
    if (!/^[A-Za-z0-9_-]{1,24}$/.test(id) || ids.has(id)) id = "h" + Date.now().toString(36) + i;
    ids.add(id);
    const r = h.rules || {};
    return {
      id, code: h.code, name: str(h.name, 20),
      date: DATE.test(String(h.date || "")) ? h.date : "",
      price, shares,
      horizon: h.horizon === "short" ? "short" : "long",
      note: str(h.note, 100),
      rules: {
        tp: num(r.tp, 0.01, 1e5), sl: num(r.sl, 0.01, 1e5),
        ma: MA_DAYS.includes(r.ma) ? r.ma : null,
      },
    };
  });
  return { items, updated_at: new Date().toISOString() };
}

/** 規則簽章：持股的價格、股數或規則改了，舊的「已提醒」就失效、重新開始（頁面與私人電腦用同一個算法） */
export function ruleSig(h) {
  const r = h.rules || {};
  return [r.tp ?? "", r.sl ?? "", r.ma ?? "", h.price, h.shares].join("|");
}

// ---- 關注清單 ----
export function validateWatch(body) {
  const codes = Array.isArray(body && body.codes) ? body.codes : null;
  if (!codes) throw new Error("缺少 codes");
  const uniq = [...new Set(codes.map((c) => String(c || "").trim().toUpperCase()).filter((c) => CODE.test(c)))];
  if (uniq.length > 50) throw new Error("關注清單最多 50 檔");
  const every = QUOTE_EVERY.includes(body.quote_every) ? body.quote_every : 30;
  return { codes: uniq, quote_every: every, updated_at: new Date().toISOString() };
}

export async function loadUser(env, uid) {
  const k = keysFor(uid);
  const [presets, holdings, watch] = await Promise.all([
    load(env, k.presets, { long: [], short: [], active: { long: "", short: "" } }),
    load(env, k.holdings, { items: [] }),
    load(env, k.watch, { codes: [], quote_every: uid ? 15 : 30 }),   // 家人預設每 15 分鐘
  ]);
  return { presets, holdings, watch };
}

export async function savePresets(env, body, uid) {
  const v = validatePresets(body);
  await env.PUNCH_KV.put(keysFor(uid).presets, JSON.stringify(v));
  return v;
}

export async function saveHoldings(env, body, uid) {
  const v = validateHoldings(body);
  await env.PUNCH_KV.put(keysFor(uid).holdings, JSON.stringify(v));
  if (uid) await registerFamily(env, uid);
  return v;
}

export async function saveWatch(env, body, uid) {
  const v = validateWatch(body);
  await env.PUNCH_KV.put(keysFor(uid).watch, JSON.stringify(v));
  if (uid) await registerFamily(env, uid);
  return v;
}

// ---- 家人名單（只在第一次存持股／關注時寫一次）----
export async function familyUids(env) {
  const list = await load(env, FAMILY_USERS, []);
  return Array.isArray(list) ? list.filter((u) => UID.test(u)).slice(0, 10) : [];
}

async function registerFamily(env, uid) {
  const list = await familyUids(env);
  if (list.includes(uid)) return;
  if (list.length >= 10) throw new Error("家人帳號已滿 10 個");
  await env.PUNCH_KV.put(FAMILY_USERS, JSON.stringify([...list, uid]));
}
