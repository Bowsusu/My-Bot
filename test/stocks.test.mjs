// 台股 API（src/features/stocks-api.js、stocks-data.js、stocks-user.js）：
// 快照與盤中價格只有私人電腦（上傳權杖）能寫、內容沒變不寫 KV、個人資料欄位清理、小工具權杖不能用。
import { test } from "node:test";
import assert from "node:assert/strict";
import { UPLOAD_TOKEN, makeToken, makeEnv, req, fakeKV } from "./helpers.mjs";
import worker from "../src/worker.js";
import { ruleSig, validateHoldings, validatePresets, validateWatch } from "../src/features/stocks-user.js";

const call = async (env, path, opts = {}) => {
  const res = await worker.fetch(req(path, { token: await makeToken(), ...opts }), env);
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = text; }
  return { res, body };
};
const market = { date: "2026-12-16", generated_at: "2026-12-16T15:40:00", stocks: [{ code: "2330", name: "台積電", close: 2020 }, { code: "00400A", name: "ETF", close: 10.1 }] };

function countingKV() {
  const kv = fakeKV();
  kv.puts = 0;
  const put = kv.put;
  kv.put = async (k, v) => { kv.puts++; return put(k, v); };
  return kv;
}

test("沒有 Access 權杖：/api/stocks/* 一律 403", async () => {
  for (const p of ["/api/stocks/market", "/api/stocks/user", "/api/stocks/market/meta"]) {
    const res = await worker.fetch(req(p), makeEnv());
    assert.equal(res.status, 403);
  }
});

test("小工具權杖不能讀股票 API", async () => {
  const env = makeEnv({ WIDGET_CLIENT_IDS: "w1.access" });
  const t = await makeToken({ email: undefined, common_name: "w1.access" });
  const res = await worker.fetch(req("/api/stocks/user", { token: t }), env);
  assert.equal(res.status, 403);
});

test("快照：要上傳權杖才能寫；GET meta 與全文", async () => {
  const env = makeEnv();
  let r = await call(env, "/api/stocks/market");
  assert.equal(r.res.status, 404);
  r = await call(env, "/api/stocks/market", { method: "PUT", body: market });
  assert.equal(r.res.status, 401);
  r = await call(env, "/api/stocks/market", { method: "PUT", upload: UPLOAD_TOKEN, body: market });
  assert.equal(r.res.status, 200);
  assert.equal(r.body.meta.count, 2);
  r = await call(env, "/api/stocks/market/meta");
  assert.equal(r.body.meta.date, "2026-12-16");
  r = await call(env, "/api/stocks/market");
  assert.equal(r.res.status, 200);
  assert.equal(r.res.headers.get("cache-control"), "no-store");
  assert.equal(r.body.stocks[0].code, "2330");
});

test("快照格式錯誤要拒絕", async () => {
  const env = makeEnv();
  for (const bad of [{ ...market, date: "12/16" }, { ...market, stocks: [] }, { ...market, stocks: [{ code: "<x>", close: 1 }] },
    { ...market, stocks: [{ code: "2330", close: -1 }] }, "not json"]) {
    const r = await call(env, "/api/stocks/market", { method: "PUT", upload: UPLOAD_TOKEN, body: bad });
    assert.equal(r.res.status, 400, JSON.stringify(bad));
  }
});

test("盤中價格與提醒狀態：內容沒變不寫 KV", async () => {
  const kv = countingKV();
  const env = makeEnv({ PUNCH_KV: kv });
  const q = { at: "2026-12-17T10:30:00+08:00", items: { 2330: { p: 2030, chg: 10, pct: 0.5, t: "10:30" }, "<bad>": { p: 1 }, 2412: { p: -1 } } };
  let r = await call(env, "/api/stocks/quotes", { method: "PUT", upload: UPLOAD_TOKEN, body: q });
  assert.deepEqual([r.res.status, r.body.written, r.body.count], [200, true, 1]);
  r = await call(env, "/api/stocks/quotes", { method: "PUT", upload: UPLOAD_TOKEN, body: { ...q, at: "2026-12-17T11:00:00+08:00" } });
  assert.equal(r.body.written, false);
  assert.equal(kv.puts, 1);
  const a = { items: { h1: { kind: "sl", sig: "132|104||118.5|2000", at: "x", price: 103, msg: "跌到停損" }, h2: { kind: "boom" } } };
  r = await call(env, "/api/stocks/alerts", { method: "PUT", upload: UPLOAD_TOKEN, body: a });
  assert.equal(r.body.count, 1);
  r = await call(env, "/api/stocks/alerts", { method: "PUT", upload: UPLOAD_TOKEN, body: a });
  assert.equal(r.body.written, false);
  r = await call(env, "/api/stocks/quotes", { method: "PUT", body: q });
  assert.equal(r.res.status, 401);
  r = await call(env, "/api/stocks/user");
  assert.equal(r.body.quotes.items["2330"].p, 2030);
  assert.equal(r.body.alerts.items.h1.kind, "sl");
});

test("個人資料：沒存過有預設值；存了讀得回來", async () => {
  const env = makeEnv();
  let r = await call(env, "/api/stocks/user");
  assert.deepEqual(r.body.holdings, { items: [] });
  assert.deepEqual(r.body.watch, { codes: [], quote_every: 30 });
  r = await call(env, "/api/stocks/watch", { method: "PUT", body: { codes: ["2330", "0056", "2330", "x"], quote_every: 15 } });
  assert.deepEqual(r.body.watch.codes, ["2330", "0056"]);
  r = await call(env, "/api/stocks/holdings", { method: "PUT", body: { items: [{ code: "2412", name: "中華電", price: 118.5, shares: 2000, date: "2026-12-16", rules: { tp: 132, sl: 104, ma: 60 } }] } });
  assert.equal(r.res.status, 200);
  r = await call(env, "/api/stocks/user");
  assert.equal(r.body.watch.quote_every, 15);
  assert.equal(r.body.holdings.items[0].rules.ma, 60);
  r = await call(env, "/api/stocks/holdings", { method: "PUT", body: { items: [{ code: "2412", price: 0, shares: 1 }] } });
  assert.equal(r.res.status, 400);
  assert.match(r.body.error, /買進價格/);
});

test("欄位清理：長度、數字範圍、未知欄位", () => {
  const h = validateHoldings({ items: [{ code: "2330", name: "x".repeat(50), price: 100, shares: 1000, rules: { tp: "120", sl: 90, ma: 7 }, extra: "<script>" }] }).items[0];
  assert.equal(h.name.length, 20);
  assert.deepEqual(h.rules, { tp: null, sl: 90, ma: null });
  assert.equal("extra" in h, false);
  assert.equal(h.horizon, "long");
  assert.throws(() => validateHoldings({ items: [{ code: "2330", price: 1, shares: 1.5 }] }), /股數/);
  assert.throws(() => validateHoldings({ items: Array(101).fill({ code: "2330", price: 1, shares: 1 }) }), /100/);
  const p = validatePresets({ long: [{ name: "保守存股", budget: 100000, pmin: 20, pmax: 150, chips: ["穩穩配息"], adv: { dy_min: 5, "Bad Key": 1, pe_max: "15" } }, { name: "保守存股" }], active: { long: "沒有這組" } });
  assert.equal(p.long.length, 1);
  assert.deepEqual(p.long[0].adv, { dy_min: 5 });
  assert.equal(p.active.long, "保守存股");
  assert.equal(validateWatch({ codes: [], quote_every: 7 }).quote_every, 30);
  assert.throws(() => validateWatch({ codes: Array.from({ length: 51 }, (_, i) => String(1000 + i)) }), /50/);
  assert.equal(ruleSig({ price: 118.5, shares: 2000, rules: { tp: 132, sl: 104, ma: null } }), "132|104||118.5|2000");
});
