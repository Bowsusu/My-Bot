// 手機「關注股價」小工具（Scriptable）：GET /api/widget/stocks，唯讀。和「今天」小工具同一套驗證（只收小工具權杖或本人登入）。
// 只回小工具要顯示的最少資料：關注清單前 10 檔的名稱、價格、漲跌、今天高低、是否持有，更新時間，已觸發提醒的持股名稱。不含成本、張數、損益。
// 價格來自私人電腦上傳的 stocks:quotes（盤中每 30 分鐘、收盤後一次）；關注的股票還沒有盤中價格時（剛加入、還沒開盤），才讀收盤快照補上。
import * as data from "./stocks-data.js";
import { loadUser, ruleSig } from "./stocks-user.js";

const KIND = { tp: "停利", sl: "停損", ma: "跌破均線" };
const MAX = 10;   // 大尺寸 10 檔，中尺寸由小工具自己取前 6 檔

/** 「盤中 10:30」或「12/16 收盤」 */
export function quoteLabel(quotes) {
  const at = String((quotes && quotes.at) || "");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(at)) return "";
  const items = Object.values((quotes && quotes.items) || {});
  const isClose = items.length > 0 && items.every((q) => q.t === "收盤");
  return isClose ? `${+at.slice(5, 7)}/${+at.slice(8, 10)} 收盤` : `盤中 ${at.slice(11, 16)}`;
}

/** 純函式。market＝收盤快照裡用得到的幾檔 {date, items:{code:{n,p,pct}}}：盤中價格還沒有的股票先用收盤價補上。 */
export function buildStocksWidget({ watch, quotes, holdings, alerts, market }) {
  const q = { ...((market && market.items) || {}), ...((quotes && quotes.items) || {}) };
  const hs = (holdings && holdings.items) || [];
  const names = {};
  for (const h of hs) if (h.name) names[h.code] = h.name;
  const items = ((watch && watch.codes) || []).slice(0, MAX).map((code) => {
    const x = q[code];
    const it = { code, name: (x && x.n) || names[code] || "", p: x ? x.p : null, pct: x && typeof x.pct === "number" ? x.pct : null };
    if (x && typeof x.chg === "number") it.chg = x.chg;
    if (x && typeof x.h === "number" && typeof x.l === "number") Object.assign(it, { h: x.h, l: x.l });
    if (hs.some((h) => h.code === code)) it.held = true;   // 只標「有持有」，不給成本、張數
    return it;
  });
  const a = (alerts && alerts.items) || {};
  const fired = hs
    .filter((h) => a[h.id] && a[h.id].sig === ruleSig(h))
    .map((h) => ({ name: h.name || h.code, kind: KIND[a[h.id].kind] || "" }))
    .slice(0, 5);
  let label = quoteLabel(quotes);
  if (!label && market && /^\d{4}-\d{2}-\d{2}$/.test(market.date || "") && items.some((it) => it.p !== null)) {
    label = `${+market.date.slice(5, 7)}/${+market.date.slice(8, 10)} 收盤`;
  }
  return { label, at: (quotes && quotes.at) || "", items, fired };
}

/** 收盤快照裡挑出指定代號的名稱、收盤價、漲跌幅（只在盤中價格缺股票時才讀快照） */
export function pickMarket(raw, codes) {
  if (!raw || !codes.length) return null;
  let d;
  try { d = JSON.parse(raw); } catch { return null; }
  const want = new Set(codes), items = {};
  for (const s of d.stocks || []) {
    if (want.has(s.code)) items[s.code] = { n: s.name || "", p: s.close ?? null, chg: typeof s.chg === "number" ? s.chg : null, pct: typeof s.chg_pct === "number" ? s.chg_pct : null };
  }
  return { date: d.date || "", items };
}

export async function loadStocksWidget(env) {
  const [u, quotes, alerts] = await Promise.all([loadUser(env), data.loadQuotes(env), data.loadAlerts(env)]);
  const have = (quotes && quotes.items) || {};
  const missing = ((u.watch && u.watch.codes) || []).slice(0, MAX).filter((c) => !have[c]);
  const market = missing.length ? pickMarket(await data.loadMarketRaw(env), missing) : null;
  return buildStocksWidget({ watch: u.watch, quotes, holdings: u.holdings, alerts, market });
}
