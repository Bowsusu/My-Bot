// 手機「關注股價」小工具（Scriptable）：GET /api/widget/stocks，唯讀。和「今天」小工具同一套驗證（只收小工具權杖或本人登入）。
// 只回小工具要顯示的最少資料：關注清單前 10 檔的名稱、價格、漲跌、今天高低、是否持有，更新時間，已觸發提醒的持股名稱。不含成本、張數、損益。
// 價格來自私人電腦上傳的 stocks:quotes（盤中每 30 分鐘、收盤後一次）；關注的股票還沒有盤中價格時（剛加入、還沒開盤），才讀收盤快照補上。
// 快照約 3 MB，解析會超過免費方案每次 10 毫秒的上限，所以平常只讀 stocks:meta 的日期，不比價格。
import * as data from "./stocks-data.js";
import { loadUser, ruleSig } from "./stocks-user.js";

const KIND = { tp: "停利", sl: "停損", ma: "跌破均線" };
const MAX = 10;   // 大尺寸 10 檔，中尺寸由小工具自己取前 6 檔

/** 資料時間：「盤中 10:30 更新」或「12/16 收盤資料」。
 *  字樣和網頁 site/apps/stocks/common/holdings-core.js 的 timeText 相同，要一起改（測試會比對）。
 *  差別：這裡只看日期，不跟快照比價格；休市日靠私人電腦不上傳報價 */
export function quoteLabel(quotes, date, codes, now = Date.now()) {
  const at = String((quotes && quotes.at) || ""), day = at.slice(0, 10), wd = new Date(day + "T00:00:00Z").getUTCDay();
  const items = (quotes && quotes.items) || {};
  if (at.length >= 16 && wd >= 1 && wd <= 5 && (!date || day > date) && codes.some((c) => items[c])) return `盤中 ${at.slice(11, 16)} 更新`;
  if (!date) return "還沒有收盤資料";
  const tw = new Date(now + 8 * 3600e3), off = tw.getUTCDay() % 6 === 0;
  const late = tw.getUTCHours() >= 16 && date < tw.toISOString().slice(0, 10);
  return date.slice(5).replace("-", "/") + " 收盤資料" + (off ? "（週末休市）" : late ? "（今天休市或還沒公布）" : "");
}

/** 自己的全部代號：關注＋持股（和總覽同一份） */
const ownCodes = (watch, holdings) => [...((watch && watch.codes) || []), ...((holdings && holdings.items) || []).map((h) => h.code)];

/** 純函式。market＝收盤快照裡用得到的幾檔 {date, items:{code:{n,p,pct}}}：盤中價格還沒有的股票先用收盤價補上。 */
export function buildStocksWidget({ watch, quotes, holdings, alerts, market, now }) {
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
  return { label: quoteLabel(quotes, (market && market.date) || "", ownCodes(watch, holdings), now), at: (quotes && quotes.at) || "", items, fired };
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
  const [u, quotes, alerts, meta] = await Promise.all([loadUser(env), data.loadQuotes(env), data.loadAlerts(env), data.loadMarketMeta(env)]);
  const have = (quotes && quotes.items) || {};
  const missing = ((u.watch && u.watch.codes) || []).slice(0, MAX).filter((c) => !have[c]);
  const market = (missing.length && pickMarket(await data.loadMarketRaw(env), missing)) || { date: (meta && meta.date) || "", items: {} };
  return buildStocksWidget({ watch: u.watch, quotes, holdings: u.holdings, alerts, market });
}
