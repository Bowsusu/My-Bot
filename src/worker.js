// 首頁 Worker：靜態網站照舊由 site/ 提供；/api/* 由這裡處理，/diary/* 轉給行程頁 Worker（features/diary-proxy.js）。
// 每個功能獨立：features/punch-status.js 打卡狀態、features/health.js 服務狀態、features/today.js 今天儀表板、features/tasks.js 排程任務清單、features/widget.js 手機小工具、features/stocks-*.js 台股、lib/ 驗證。
import { verifyAccess, verifyWidget } from "./lib/access.js";
import { checkOwner, checkRoute } from "./lib/owner.js";  // 本人名單、服務權杖能用的路由
import { checkUploadToken } from "./lib/upload-auth.js";
import { loadPunchStatus, savePunchStatus } from "./features/punch-status.js";
import { loadHealth, saveHealth } from "./features/health.js";
import { loadToday } from "./features/today.js";
import { loadTasks, saveTasks } from "./features/tasks.js";
import { isDiaryPath, proxyDiary } from "./features/diary-proxy.js";
import { loadWidget } from "./features/widget.js";  // 手機主畫面小工具（唯讀）
import { loadStocksWidget } from "./features/stocks-widget.js";  // 關注股價小工具（唯讀）
import { isStocksPath, handleStocks } from "./features/stocks-api.js";  // 台股（路由都在 stocks-api.js）
import { isFamilyHost } from "./lib/family.js";
import { handleFamily } from "./features/stocks-family.js";  // 家人網址：只有股票（媽媽，12-17）

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // 家人網址（FAMILY_HOST）完全分開處理，不會走到下面任何 Bow 的路由
    if (isFamilyHost(url, env)) return handleFamily(request, env, url, json);
    // 行程頁（diary-bot）掛在 /diary/*：先驗證 Access，再轉過去（features/diary-proxy.js）
    if (isDiaryPath(url.pathname)) {
      try {
        // 服務權杖（沒有 email）照舊轉過去，能用哪些路由由 diary-bot 自己判斷
        const email = await verifyAccess(request, env);
        if (email) checkOwner(email, env);
      } catch (e) {
        return json({ ok: false, error: "未授權：" + e.message }, 403);
      }
      return proxyDiary(request, env);
    }
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    // 手機小工具：自己一套驗證（只收小工具權杖或本人登入），只能 GET（features/widget.js）
    if (url.pathname === "/api/widget" || url.pathname === "/api/widget/stocks") {
      if (request.method !== "GET") return json({ ok: false, error: "小工具只能讀取" }, 405);
      try {
        const { email } = await verifyWidget(request, env);
        if (email) checkOwner(email, env);
      } catch (e) {
        return json({ ok: false, error: "未授權：" + e.message }, 403);
      }
      try {
        const load = url.pathname === "/api/widget/stocks" ? loadStocksWidget : loadWidget;
        return json({ ok: true, ...(await load(env)) });
      } catch (e) {
        return json({ ok: false, error: "讀取失敗" }, 500);
      }
    }

    let who;
    try {
      who = await verifyAccess(request, env);
      checkRoute(who, env, request.method, url.pathname);
    } catch (e) {
      return json({ ok: false, error: "未授權：" + e.message }, 403);
    }
    try {
      if (url.pathname === "/api/punch-status" && request.method === "GET") {
        return json({ ok: true, status: await loadPunchStatus(env) });
      }
      if (url.pathname === "/api/punch-status" && request.method === "PUT") {
        checkUploadToken(request, env);
        return json({ ok: true, status: await savePunchStatus(env, await request.json()) });
      }
      if (url.pathname === "/api/health" && request.method === "GET") {
        return json({ ok: true, health: await loadHealth(env), now: new Date().toISOString() });
      }
      if (url.pathname === "/api/health" && request.method === "PUT") {
        checkUploadToken(request, env);
        return json({ ok: true, ...(await saveHealth(env, await request.json())) });
      }
      if (url.pathname === "/api/tasks" && request.method === "GET") {
        return json({ ok: true, tasks: await loadTasks(env), now: new Date().toISOString() });
      }
      if (url.pathname === "/api/tasks" && request.method === "PUT") {
        checkUploadToken(request, env);
        return json({ ok: true, ...(await saveTasks(env, await request.json())) });
      }
      if (isStocksPath(url.pathname)) return await handleStocks(request, env, url, json, who);
      if (url.pathname === "/api/today" && request.method === "GET") {
        return json({ ok: true, ...(await loadToday(env, url.searchParams.get("date"))) });
      }
      return json({ ok: false, error: "找不到這個路徑" }, 404);
    } catch (e) {
      const code = /權杖/.test(e.message) ? 401 : 400;
      return json({ ok: false, error: e.message }, code);
    }
  },
};
