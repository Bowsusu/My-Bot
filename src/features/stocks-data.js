// 台股：私人電腦上傳的資料（全市場快照、盤中價格、持股提醒狀態）。
// 只有私人電腦（Access 服務權杖＋上傳權杖）能寫；頁面只讀。只是篩選參考資料，不是買賣建議。
// KV 用量：快照每天 1～2 次寫入；盤中價格與提醒狀態「內容沒變就不寫」。
import { loadUser } from "./stocks-user.js";

const K = { market: "stocks:market", meta: "stocks:meta", quotes: "stocks:quotes", alerts: "stocks:alerts", signals: "stocks:signals", closeLite: "stocks:close-lite" };
const CODE = /^[0-9A-Z]{4,6}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_MARKET_BYTES = 8_000_000;
const MAX_LITE = 40;
const str = (v, n) => String(v ?? "").slice(0, n);
const numOrNull = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export async function loadMarketMeta(env) {
  const raw = await env.PUNCH_KV.get(K.meta);
  return raw ? JSON.parse(raw) : null;
}

/** 快照原文（JSON 字串）；沒有回 null */
export async function loadMarketRaw(env) {
  return env.PUNCH_KV.get(K.market);
}

export function validateMarket(body) {
  if (!body || typeof body !== "object") throw new Error("格式不正確");
  if (!DATE.test(String(body.date || ""))) throw new Error("date 要是 YYYY-MM-DD");
  if (!Array.isArray(body.stocks) || !body.stocks.length) throw new Error("缺少 stocks");
  if (body.stocks.length > 6000) throw new Error("stocks 太多");
  for (const s of body.stocks) {
    if (!s || !CODE.test(String(s.code || ""))) throw new Error("股票代號不正確：" + str(s && s.code, 10));
    if (typeof s.close !== "number" || !(s.close > 0)) throw new Error("收盤價不正確：" + s.code);
  }
  return { date: body.date, count: body.stocks.length, generated_at: str(body.generated_at, 25) };
}

export async function saveMarket(env, text) {
  if (text.length > MAX_MARKET_BYTES) throw new Error("資料太大");
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error("不是 JSON");
  }
  const meta = { ...validateMarket(body), received_at: new Date().toISOString() };
  await env.PUNCH_KV.put(K.market, text);
  await env.PUNCH_KV.put(K.meta, JSON.stringify(meta));
  await saveCloseLite(env, body);
  return meta;
}

// ---- 精簡收盤價（手機小工具用）：只有 Bow 自己的關注＋持股，不到 5 KB，小工具不必解析 3 MB 快照 ----
/** 純函式：快照裡挑出指定代號，關注在前、最多 40 檔。欄位名稱和 stocks:quotes 相同 */
export function closeLite(market, codes) {
  const want = new Set([...new Set(codes)].slice(0, MAX_LITE)), items = {};
  for (const s of market.stocks) {
    if (want.has(s.code)) items[s.code] = { n: str(s.name, 20), p: s.close, chg: numOrNull(s.chg), pct: numOrNull(s.chg_pct) };
  }
  return { date: market.date, items };
}

/** 附帶工作：失敗只記 log，不影響快照上傳。log 只寫錯誤種類，錯誤內容可能帶到清單 */
async function saveCloseLite(env, market) {
  try {
    const { watch, holdings } = await loadUser(env);
    const codes = [...(watch.codes || []), ...(holdings.items || []).map((h) => h.code)];
    await env.PUNCH_KV.put(K.closeLite, JSON.stringify(closeLite(market, codes)));
  } catch (e) {
    console.log("stocks:close-lite 寫入失敗（快照已存好）：" + ((e && e.name) || "Error"));
  }
}

/** 精簡收盤價 {date, items:{code:{n,p,chg,pct}}}；沒有或壞掉回 null */
export async function loadCloseLite(env) {
  try {
    return JSON.parse(await env.PUNCH_KV.get(K.closeLite));
  } catch {
    return null;
  }
}

// ---- 盤中價格（只有關注＋持股，私人電腦每 30 分鐘左右上傳一次）----
export function validateQuotes(body) {
  if (!body || typeof body.items !== "object" || Array.isArray(body.items)) throw new Error("缺少 items");
  const items = {};
  for (const [code, q] of Object.entries(body.items).slice(0, 200)) {
    if (!CODE.test(code) || !q) continue;
    const p = numOrNull(q.p);
    if (p === null || p <= 0) continue;
    items[code] = { p, chg: numOrNull(q.chg), pct: numOrNull(q.pct), t: str(q.t, 8), n: str(q.n, 12) };
    const h = numOrNull(q.h), l = numOrNull(q.l);
    if (h !== null && l !== null && h >= l) Object.assign(items[code], { h, l });   // 今天最高／最低（大尺寸小工具用）
  }
  return { at: str(body.at, 25), items };
}

export async function loadQuotes(env) {
  const raw = await env.PUNCH_KV.get(K.quotes);
  return raw ? JSON.parse(raw) : null;
}

export async function saveQuotes(env, body) {
  const q = validateQuotes(body);
  return { written: await putIfChanged(env, K.quotes, q, (x) => x.items), count: Object.keys(q.items).length };
}

// ---- 持股提醒狀態（觸發過哪一條規則；「只提醒一次」靠這個）----
const KINDS = ["tp", "sl", "ma"];
export function validateAlerts(body) {
  if (!body || typeof body.items !== "object" || Array.isArray(body.items)) throw new Error("缺少 items");
  const items = {};
  for (const [id, a] of Object.entries(body.items).slice(0, 200)) {
    if (!/^[A-Za-z0-9_-]{1,24}$/.test(id) || !a || !KINDS.includes(a.kind)) continue;
    items[id] = { kind: a.kind, sig: str(a.sig, 80), at: str(a.at, 25), price: numOrNull(a.price), msg: str(a.msg, 120) };
  }
  return { items };
}

// 家人的提醒狀態另存 stocks:alerts:u:<uid>（只顯示在她自己的頁面，不傳 Telegram）
function alertsKey(uid) {
  if (!uid) return K.alerts;
  if (!/^[0-9a-f]{16}$/.test(uid)) throw new Error("使用者代號不正確");
  return K.alerts + ":u:" + uid;
}

export async function loadAlerts(env, uid) {
  const raw = await env.PUNCH_KV.get(alertsKey(uid));
  return raw ? JSON.parse(raw) : { items: {} };
}

export async function saveAlerts(env, body, uid) {
  const a = validateAlerts(body);
  return { written: await putIfChanged(env, alertsKey(uid), a, (x) => x.items), count: Object.keys(a.items).length };
}

// ---- 關注股票的止跌／轉強訊號（Bow 12-19）：私人電腦收盤後算好，家人頁面最上面顯示 ----
// 只是依過去價格算的參考訊號，不是買進建議。rb＝止跌（連跌後收紅站回 5 日線）、up＝轉強（站回月線）。
const SIG_KINDS = ["rb", "up"];
export function validateSignals(body) {
  if (!body || !Array.isArray(body.items)) throw new Error("缺少 items");
  const items = [];
  for (const g of body.items.slice(0, 60)) {
    if (!g || !CODE.test(String(g.code || "")) || !SIG_KINDS.includes(g.kind) || !DATE.test(String(g.d || ""))) continue;
    const p = numOrNull(g.p), ma = numOrNull(g.ma), lo = numOrNull(g.lo), hi = numOrNull(g.hi);
    if (p === null || p <= 0) continue;
    items.push({ code: g.code, kind: g.kind, d: g.d, n: str(g.n, 12), p, ma, lo: lo !== null && hi !== null && lo <= hi ? lo : null,
      hi: lo !== null && hi !== null && lo <= hi ? hi : null, down: Number.isInteger(g.down) ? Math.max(0, Math.min(g.down, 30)) : null });
  }
  return { items };
}

function signalsKey(uid) {
  if (!uid) return K.signals;
  if (!/^[0-9a-f]{16}$/.test(uid)) throw new Error("使用者代號不正確");
  return K.signals + ":u:" + uid;
}

export async function loadSignals(env, uid) {
  const raw = await env.PUNCH_KV.get(signalsKey(uid));
  return raw ? JSON.parse(raw) : { items: [] };
}

export async function saveSignals(env, body, uid) {
  const g = validateSignals(body);
  return { written: await putIfChanged(env, signalsKey(uid), g, (x) => x.items), count: g.items.length };
}

/** 內容（pick 取出的部分）跟 KV 裡一樣就不寫，省 KV 每日寫入額度 */
async function putIfChanged(env, key, value, pick) {
  const old = await env.PUNCH_KV.get(key);
  if (old) {
    try {
      if (JSON.stringify(pick(JSON.parse(old))) === JSON.stringify(pick(value))) return false;
    } catch { /* 舊資料壞掉就覆蓋 */ }
  }
  await env.PUNCH_KV.put(key, JSON.stringify(value));
  return true;
}
