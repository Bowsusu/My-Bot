// 台股 API 路由（/api/stocks/*）。worker.js 驗過 Access 後交給這裡；台股功能的路由都在這個檔，改它不影響其他功能。
//   GET  /api/stocks/market/meta   快照日期與檔數（頁面先看這個，日期沒變就用手機上存的快照）
//   GET  /api/stocks/market        全市場快照
//   PUT  /api/stocks/market        私人電腦上傳快照（要上傳權杖）
//   GET  /api/stocks/user          設定組、持股、關注清單、盤中價格、提醒狀態
//                                  （私人電腦的服務權杖另外多 family：每位家人的持股、關注、提醒，用來抓價與檢查）
//   PUT  /api/stocks/presets | holdings | watch   頁面存設定
//   PUT  /api/stocks/quotes | alerts               私人電腦上傳盤中價格、提醒狀態（要上傳權杖；alerts?u=家人代號 寫家人的）
//   PUT  /api/stocks/signals?u=家人代號             私人電腦上傳家人關注股票的止跌／轉強訊號（要上傳權杖）
//   GET  /api/stocks/chart/N        K 線圖資料第 N 份（0～31，原文）
//   PUT  /api/stocks/chart/N        私人電腦上傳 K 線圖資料（要上傳權杖）
import { checkUploadToken } from "../lib/upload-auth.js";
import * as data from "./stocks-data.js";
import * as user from "./stocks-user.js";
import * as chart from "./stocks-chart-store.js";

export function isStocksPath(pathname) {
  return pathname.startsWith("/api/stocks/");
}

/** 回傳 Response；json(obj, status) 由 worker.js 傳入，格式與其他 API 一致 */
export async function handleStocks(request, env, url, json, who = null) {
  const p = url.pathname.slice("/api/stocks/".length);
  const m = request.method;
  if (p === "market/meta" && m === "GET") return json({ ok: true, meta: await data.loadMarketMeta(env) });
  if (p === "market" && m === "GET") {
    const raw = await data.loadMarketRaw(env);
    if (!raw) return json({ ok: false, error: "還沒有股票資料（私人電腦收盤後會上傳）" }, 404);
    return new Response(raw, {
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" },
    });
  }
  if (p === "market" && m === "PUT") {
    checkUploadToken(request, env);
    return json({ ok: true, meta: await data.saveMarket(env, await request.text()) });
  }
  if (p === "user" && m === "GET") {
    const [u, quotes, alerts] = await Promise.all([user.loadUser(env), data.loadQuotes(env), data.loadAlerts(env)]);
    const out = { ok: true, ...u, quotes, alerts };
    if (who === "") out.family = await loadFamilyAll(env);   // 只有服務權杖（沒有 email）拿得到，Bow 的瀏覽器也看不到家人資料
    return json(out);
  }
  if (m === "PUT" && (p === "presets" || p === "holdings" || p === "watch")) {
    const body = await readJson(request);
    const save = { presets: user.savePresets, holdings: user.saveHoldings, watch: user.saveWatch }[p];
    return json({ ok: true, [p]: await save(env, body) });
  }
  if (m === "PUT" && (p === "quotes" || p === "alerts")) {
    checkUploadToken(request, env);
    const body = await readJson(request);
    if (p === "quotes") return json({ ok: true, ...(await data.saveQuotes(env, body)) });
    const uid = url.searchParams.get("u") || null;
    if (uid && !(await user.familyUids(env)).includes(uid)) throw new Error("沒有這位家人");
    return json({ ok: true, ...(await data.saveAlerts(env, body, uid)) });
  }
  if (m === "PUT" && p === "signals") {
    checkUploadToken(request, env);
    const body = await readJson(request);
    const uid = url.searchParams.get("u") || null;
    if (uid && !(await user.familyUids(env)).includes(uid)) throw new Error("沒有這位家人");
    return json({ ok: true, ...(await data.saveSignals(env, body, uid)) });
  }
  if (p.startsWith("chart/")) {
    const n = p.slice("chart/".length);
    if (m === "GET") {
      const raw = await chart.loadShard(env, n);
      if (!raw) return json({ ok: false, error: "還沒有 K 線圖資料（私人電腦收盤後會上傳）" }, 404);
      return new Response(raw, {
        headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, max-age=600", "x-content-type-options": "nosniff" },
      });
    }
    if (m === "PUT") {
      checkUploadToken(request, env);
      return json({ ok: true, ...(await chart.saveShard(env, n, await request.text())) });
    }
  }
  return json({ ok: false, error: "找不到這個路徑" }, 404);
}

async function loadFamilyAll(env) {
  const uids = await user.familyUids(env);
  return Promise.all(uids.map(async (id) => {
    const [u, alerts] = await Promise.all([user.loadUser(env, id), data.loadAlerts(env, id)]);
    return { id, holdings: u.holdings, watch: u.watch, alerts };
  }));
}

async function readJson(request) {
  const text = await request.text();
  if (text.length > 200_000) throw new Error("資料太大");
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("不是 JSON");
  }
}
