// 家人網址（FAMILY_HOST）的全部路由。只開放股票：讀全市場快照／K 線圖、讀寫「她自己的」設定、持股、關注。
// 打卡、加班、今天、健康、行程（/diary）、小工具、上傳路由在這個網址一律不存在。
// 她看不到 Bow 的持股、關注、提醒；盤中價格也只回她自己清單裡的股票。
import { verifyFamily } from "../lib/family.js";
import { handleStocks } from "./stocks-api.js";
import * as data from "./stocks-data.js";
import * as user from "./stocks-user.js";

export const FAMILY_HOME = "/family/stocks/";

// 家人網址只給得到家人版頁面和它用到的共用檔；Bow 的其他頁面、程式一律 404。
// 家人頁多用一支共用檔時要加在這裡（test/stocks-family.test.mjs 會逐頁檢查，漏加會失敗）。
const FAMILY_FILES = new Set([
  "/icons/cockpit-180.png", "/icons/cockpit-192.png",
  "/apps/stocks/long/long.js", "/apps/stocks/short/short.js",
  ...["stocks.css", "stocks-detail.css", "holdings-core.js", "screen-page.js", "stocks-advice.js", "stocks-chart.js", "stocks-chips.js",
    "stocks-core.js", "stocks-data.js", "stocks-detail.js", "stocks-divhist.js", "stocks-exdiv.js", "stocks-market-bar.js",
    "stocks-tour.js", "stocks-ui.js"].map((f) => "/apps/stocks/common/" + f),
]);

/** 這個靜態路徑能不能給家人網址。家人檔名都是英數字，有 % 編碼的一律不給（避免繞路） */
export function familyMayRead(path) {
  if (path.includes("%") || path.includes("\\")) return false;
  return path === "/family/stocks" || path.startsWith(FAMILY_HOME) || FAMILY_FILES.has(path);
}

/** 她自己的盤中價格：只留她關注＋持股的代號（共用的 stocks:quotes 也有 Bow 的股票） */
export function pickQuotes(quotes, u) {
  if (!quotes || !quotes.items) return quotes;
  const mine = new Set([...(u.watch.codes || []), ...(u.holdings.items || []).map((h) => h.code)]);
  const items = {};
  for (const [c, q] of Object.entries(quotes.items)) if (mine.has(c)) items[c] = q;
  return { ...quotes, items };
}

export async function handleFamily(request, env, url, json) {
  const path = url.pathname;
  if (!path.startsWith("/api/")) {
    if (path === "/" || path === "") return Response.redirect(new URL(FAMILY_HOME, url).toString(), 302);
    if (!familyMayRead(path)) return json({ ok: false, error: "找不到這個路徑" }, 404);
    return env.ASSETS.fetch(request);
  }
  let who;
  try {
    who = await verifyFamily(request, env);
  } catch (e) {
    return json({ ok: false, error: "未授權：" + e.message }, 403);
  }
  const m = request.method;
  const p = path.startsWith("/api/stocks/") ? path.slice("/api/stocks/".length) : null;
  try {
    // 唯讀的共用資料：直接交給原本的路由（只放行 GET）
    if (m === "GET" && (p === "market/meta" || p === "market" || /^chart\/\d{1,2}$/.test(p || ""))) {
      return await handleStocks(request, env, url, json);
    }
    if (m === "GET" && p === "user") {
      const [u, quotes, alerts, signals] = await Promise.all([user.loadUser(env, who.uid), data.loadQuotes(env),
        data.loadAlerts(env, who.uid), data.loadSignals(env, who.uid)]);
      return json({ ok: true, family: true, ...u, quotes: pickQuotes(quotes, u), alerts, signals });
    }
    if (m === "PUT" && (p === "presets" || p === "holdings" || p === "watch")) {
      const text = await request.text();
      if (text.length > 200_000) throw new Error("資料太大");
      let body;
      try { body = JSON.parse(text); } catch { throw new Error("不是 JSON"); }
      const save = { presets: user.savePresets, holdings: user.saveHoldings, watch: user.saveWatch }[p];
      return json({ ok: true, [p]: await save(env, body, who.uid) });
    }
    return json({ ok: false, error: "找不到這個路徑" }, 404);
  } catch (e) {
    return json({ ok: false, error: e.message }, 400);
  }
}
