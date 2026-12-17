// 台股頁共用的「讀寫資料」：全市場快照（手機上快取，日期沒變不重抓）、個人設定（設定組、持股、關注）。
// 全部走同網域 /api/stocks/*（Cloudflare Access 保護）。
(function (root) {
  "use strict";
  var CACHE = "stocks-market", KEY = "/apps/stocks/cache/market.json";   // 快照約 3 MB，存在瀏覽器的 Cache Storage（localStorage 放不下）

  function api(path, opts) {
    opts = opts || {};
    return fetch("/api/stocks/" + path, {
      method: opts.method || "GET",
      credentials: "same-origin",
      headers: opts.body ? { "content-type": "application/json" } : {},
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: "HTTP " + r.status }; }).then(function (j) {
        if (!r.ok || !j || j.ok === false) throw new Error((j && j.error) || "HTTP " + r.status);
        return j;
      });
    });
  }

  function readCache() {
    if (!root.caches) return Promise.resolve(null);
    return caches.open(CACHE).then(function (c) { return c.match(KEY); })
      .then(function (r) { return r ? r.json() : null; }).catch(function () { return null; });
  }
  function writeCache(m) {
    if (!root.caches) return;
    caches.open(CACHE).then(function (c) {
      return c.put(KEY, new Response(JSON.stringify(m), { headers: { "content-type": "application/json" } }));
    }).catch(function () { /* 手機空間不夠就不快取 */ });
  }

  /** 全市場快照：先問日期，跟手機上存的一樣就直接用；連不到時用手機上的舊資料並標 stale */
  function market() {
    return readCache().then(marketWith).then(function (r) { root.StocksLastMarket = r.market; return r; });   // 詳細頁拿快照日期（例如 chip_date）用
  }
  function marketWith(cached) {
    return api("market/meta").then(function (j) {
      var meta = j.meta;
      if (!meta) {
        if (cached) return { market: cached, stale: true };
        throw new Error("還沒有股票資料：私人電腦每個交易日收盤後會上傳");
      }
      if (cached && cached.date === meta.date && cached.generated_at === meta.generated_at) return { market: cached, stale: false };
      return api("market").then(function (m) { writeCache(m); return { market: m, stale: false }; });
    }).catch(function (e) {
      if (cached) return { market: cached, stale: true, error: e.message };
      throw e;
    });
  }

  function user() { return api("user"); }
  function save(kind, body) { return api(kind, { method: "PUT", body: body }); }

  root.StocksData = { api: api, market: market, user: user, save: save };
})(typeof window !== "undefined" ? window : globalThis);
