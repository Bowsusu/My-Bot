// 手機「關注股價」小工具（Scriptable）：GET /api/widget/stocks，唯讀。和「今天」小工具同一套驗證（只收小工具權杖或本人登入）。
// 只回小工具要顯示的最少資料：關注清單前 6 檔的名稱、價格、漲跌幅，更新時間，已觸發提醒的持股名稱。不含成本、張數、損益。
// 不讀 3 MB 的全市場快照：價格來自私人電腦上傳的 stocks:quotes（盤中每 30 分鐘、收盤後一次）。
import * as data from "./stocks-data.js";
import { loadUser, ruleSig } from "./stocks-user.js";

const KIND = { tp: "停利", sl: "停損", ma: "跌破均線" };
const MAX = 6;

/** 「盤中 10:30」或「12/16 收盤」 */
export function quoteLabel(quotes) {
  const at = String((quotes && quotes.at) || "");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(at)) return "";
  const items = Object.values((quotes && quotes.items) || {});
  const isClose = items.length > 0 && items.every((q) => q.t === "收盤");
  return isClose ? `${+at.slice(5, 7)}/${+at.slice(8, 10)} 收盤` : `盤中 ${at.slice(11, 16)}`;
}

/** 純函式 */
export function buildStocksWidget({ watch, quotes, holdings, alerts }) {
  const q = (quotes && quotes.items) || {};
  const hs = (holdings && holdings.items) || [];
  const names = {};
  for (const h of hs) if (h.name) names[h.code] = h.name;
  const items = ((watch && watch.codes) || []).slice(0, MAX).map((code) => {
    const x = q[code];
    return { code, name: (x && x.n) || names[code] || "", p: x ? x.p : null, pct: x && typeof x.pct === "number" ? x.pct : null };
  });
  const a = (alerts && alerts.items) || {};
  const fired = hs
    .filter((h) => a[h.id] && a[h.id].sig === ruleSig(h))
    .map((h) => ({ name: h.name || h.code, kind: KIND[a[h.id].kind] || "" }))
    .slice(0, 5);
  return { label: quoteLabel(quotes), at: (quotes && quotes.at) || "", items, fired };
}

export async function loadStocksWidget(env) {
  const [u, quotes, alerts] = await Promise.all([loadUser(env), data.loadQuotes(env), data.loadAlerts(env)]);
  return buildStocksWidget({ watch: u.watch, quotes, holdings: u.holdings, alerts });
}
