// 唯讀服務權杖（READONLY_CLIENT_IDS）：只能讀指定的 API，寫入、行程頁、小工具、家人網址都擋。全部假資料、離線。
import { test } from "node:test";
import assert from "node:assert/strict";
import { UPLOAD_TOKEN, makeToken, makeEnv, fakeKV, req } from "./helpers.mjs";
import worker from "../src/worker.js";
import { checkRoute } from "../src/lib/owner.js";

const RO = "readonly-id.access";
const WIDGET = "widget-id.access";
const PC = "pc-id.access";
const service = (id) => makeToken({ email: undefined, common_name: id });

function setup(extra = {}) {
  const kv = fakeKV({
    "punch:status": JSON.stringify({ date: "2026-12-25" }),
    "stocks:market": JSON.stringify({ date: "2026-12-24", stocks: [] }),
    "stocks:chart:0": "{}",
    "stocks:users": JSON.stringify(["abcdef0123456789"]),
  });
  const writes = [], diary = [];
  const put = kv.put;
  kv.put = async (k, v) => (writes.push(k), put(k, v));
  const env = makeEnv({
    PUNCH_KV: kv, READONLY_CLIENT_IDS: `other.access, ${RO}`, WIDGET_CLIENT_IDS: WIDGET,
    DIARY: { today: async () => ({ items: [] }) },
    DIARY_WEB: { fetch: async (r) => (diary.push(r.method), new Response("diary")) },
    ...extra,
  });
  const call = (path, opt) => worker.fetch(req(path, opt), env);
  return { call, writes, diary };
}

const READ = ["/api/punch-status", "/api/health", "/api/tasks", "/api/today", "/api/today?date=2026-12-24",
  "/api/stocks/market/meta", "/api/stocks/market", "/api/stocks/user"];

test("唯讀權杖讀得到頁面和頁面要用的 API，而且不會寫入任何資料", async () => {
  const { call, writes } = setup();
  const token = await service(RO);
  for (const p of ["/", ...READ]) assert.equal((await call(p, { token })).status, 200, p);
  assert.notEqual((await call("/api/stocks/chart/0", { token })).status, 403);
  assert.deepEqual(writes, []);
});

test("唯讀權杖拿不到家人的持股", async () => {
  const { call } = setup();
  assert.equal("family" in (await (await call("/api/stocks/user", { token: await service(RO) })).json()), false);
  assert.equal("family" in (await (await call("/api/stocks/user", { token: await service(PC) })).json()), true);   // 私人電腦照舊
});

test("唯讀權杖的寫入一律 403，就算帶了正確的上傳權杖", async () => {
  const { call, writes } = setup();
  const token = await service(RO);
  const paths = [...READ, "/api/stocks/presets", "/api/stocks/holdings", "/api/stocks/watch", "/api/stocks/quotes",
    "/api/stocks/alerts", "/api/stocks/signals", "/api/stocks/chart/0", "/diary/api/overtime"];
  for (const p of paths)
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const r = await call(p, { method, token, upload: UPLOAD_TOKEN, body: {} });
      assert.equal(r.status, 403, method + " " + p);
      assert.match((await r.json()).error, /唯讀權杖/);
    }
  assert.deepEqual(writes, []);
});

test("沒列在名單的 GET 都擋：行程、加班、報帳、小工具、不認識的路徑", async () => {
  const { call, diary } = setup();
  const token = await service(RO);
  for (const p of ["/diary", "/diary/", "/diary/overtime", "/diary/expense", "/diary/api/items", "/api/widget", "/api/widget/stocks",
    "/api/new", "/api/stocks/holdings", "/api/stocks/chart/999", "/api/health/", "/api/../diary/"])
    for (const method of ["GET", "HEAD"]) {
      if (p.startsWith("/api/widget") && method === "HEAD") continue;   // 小工具本來就只收 GET，HEAD 照舊是 405
      assert.equal((await call(p, { method, token })).status, 403, method + " " + p);
    }
  assert.deepEqual(diary, []);   // 沒有轉給行程頁
});

test("家人網址不收唯讀權杖", async () => {
  const { call } = setup({ FAMILY_HOST: "bowsuuse.example", ACCESS_AUD_FAMILY: "test-aud-1234", FAMILY_EMAILS: "mom@example.com" });
  assert.equal((await call("/api/stocks/user", { token: await service(RO) })).status, 403);
});

test("名單沒設、空的、或不在名單：和沒有這個功能時一樣", async () => {
  for (const ids of [undefined, "", " , "]) {
    const { call } = setup({ READONLY_CLIENT_IDS: ids });
    for (const p of READ.filter((p) => p !== "/api/stocks/user")) assert.equal((await call(p, { token: await service(RO) })).status, 403, p);
  }
  const { call } = setup();
  assert.equal((await call("/api/health", { token: await service("someone.access") })).status, 403);
  assert.equal((await call("/api/health", { token: await service(RO + "x") })).status, 403);
  assert.equal((await call("/api/health", { token: await makeToken({ email: undefined }) })).status, 403);
});

test("設了本人名單：唯讀權杖照樣能讀，寫入和行程頁仍是 403，其他人的結果不變", async () => {
  const { call, writes, diary } = setup({ OWNER_EMAILS: "owner@example.com" });
  const token = await service(RO);
  for (const p of READ) assert.equal((await call(p, { token })).status, 200, p);
  for (const method of ["POST", "PUT", "PATCH", "DELETE"])
    for (const p of ["/api/health", "/api/stocks/holdings"])
      assert.equal((await call(p, { method, token, upload: UPLOAD_TOKEN, body: {} })).status, 403, method + " " + p);
  assert.equal((await call("/diary/", { token })).status, 403);
  assert.equal((await call("/api/health", { token: await makeToken() })).status, 200);
  assert.equal((await call("/api/health", { token: await makeToken({ email: "x@example.com" }) })).status, 403);
  assert.deepEqual([writes, diary], [[], []]);
});

test("不在名單的服務權杖：有沒有設唯讀名單、本人名單，結果都一樣", async () => {
  const token = await service(PC);
  const cases = [...READ, "/api/new", "/diary/", "/api/widget"].map((p) => [p, "GET"]).concat([["/api/health", "PUT"], ["/api/stocks/watch", "PUT"]]);
  const run = async (extra) => {
    const { call } = setup(extra), out = [];
    for (const [p, method] of cases)
      out.push((await call(p, { method, token, ...(method === "PUT" ? { upload: UPLOAD_TOKEN, body: { checks: [] } } : {}) })).status);
    return out;
  };
  const before = await run({ READONLY_CLIENT_IDS: undefined });
  assert.deepEqual(before, [403, 403, 403, 403, 403, 403, 403, 200, 403, 200, 403, 200, 403]);
  assert.deepEqual(await run(), before);
  assert.deepEqual(await run({ OWNER_EMAILS: "owner@example.com" }), before);
});

test("路由檢查自己也會擋唯讀身分的寫入和沒列到的路徑（第二道）", () => {
  assert.doesNotThrow(() => checkRoute("readonly", {}, "GET", "/api/health"));
  assert.throws(() => checkRoute("readonly", {}, "PUT", "/api/health"), /唯讀權杖不能寫入/);
  assert.throws(() => checkRoute("readonly", {}, "GET", "/api/new"), /唯讀權杖不能使用/);
});

test("本人、小工具、私人電腦的行為不變", async () => {
  const { call, diary } = setup();
  const owner = await makeToken();
  for (const p of READ) assert.equal((await call(p, { token: owner })).status, 200, p);
  assert.equal((await call("/api/stocks/watch", { method: "PUT", token: owner, body: { codes: ["2330"] } })).status, 200);
  assert.equal((await call("/diary/", { token: owner })).status, 200);
  assert.equal((await call("/api/health", { token: await makeToken({ common_name: RO }) })).status, 200);   // 有 email 就是本人
  const widget = await service(WIDGET);
  assert.equal((await call("/api/widget", { token: widget })).status, 200);
  assert.equal((await call("/api/health", { token: widget })).status, 403);
  const pc = await service(PC);
  assert.equal((await call("/api/health", { method: "PUT", token: pc, upload: UPLOAD_TOKEN, body: { checks: [] } })).status, 200);
  assert.equal((await call("/api/health", { token: pc })).status, 403);
  assert.equal((await call("/diary/api/items", { token: pc })).status, 200);
  assert.deepEqual(diary, ["GET", "GET"]);
});

test("同時列在小工具和唯讀名單時，照小工具的規則（權限較小）", async () => {
  const { call } = setup({ WIDGET_CLIENT_IDS: RO });
  assert.equal((await call("/api/health", { token: await service(RO) })).status, 403);
});
