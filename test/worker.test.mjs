// Worker 路由（src/worker.js）：未授權回 403、/api/today、/api/health、/api/punch-status 的正常與錯誤回應格式。
import { test } from "node:test";
import assert from "node:assert/strict";
import { UPLOAD_TOKEN, makeToken, makeEnv, req, fakeKV } from "./helpers.mjs";
import worker from "../src/worker.js";

const call = async (env, path, opts = {}) => {
  const res = await worker.fetch(req(path, { token: await makeToken(), ...opts }), env);
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = text; }
  return { res, body };
};

const isJson = (res) => {
  assert.match(res.headers.get("content-type"), /application\/json/);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
};

test("非 /api/ 路徑交給靜態網站，不檢查 Access", async () => {
  const res = await worker.fetch(req("/index.html"), makeEnv());
  assert.equal(await res.text(), "static");
});

test("/api/* 沒有或錯誤的 Access 權杖回 403", async () => {
  const env = makeEnv();
  for (const path of ["/api/today", "/api/health", "/api/punch-status"]) {
    const res = await worker.fetch(req(path), env);
    assert.equal(res.status, 403);
    isJson(res);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.match(body.error, /^未授權/);
  }
  const bad = await worker.fetch(req("/api/today", { token: await makeToken({ aud: ["x"] }) }), env);
  assert.equal(bad.status, 403);
});

test("未知路徑回 404", async () => {
  const { res, body } = await call(makeEnv(), "/api/nope");
  assert.equal(res.status, 404);
  isJson(res);
  assert.deepEqual(body, { ok: false, error: "找不到這個路徑" });
});

test("/api/punch-status：GET 沒資料回 null；PUT 需上傳權杖並清理欄位", async () => {
  const env = makeEnv();
  let r = await call(env, "/api/punch-status");
  assert.equal(r.res.status, 200);
  assert.deepEqual(r.body, { ok: true, status: null });

  r = await call(env, "/api/punch-status", { method: "PUT", body: { date: "2026-12-12", in: "08:31" } });
  assert.equal(r.res.status, 401);
  assert.match(r.body.error, /權杖/);

  r = await call(env, "/api/punch-status", {
    method: "PUT", upload: UPLOAD_TOKEN,
    body: { date: "2026-12-12", need: true, in: "08:31", out: "bad", reason: "x".repeat(500) },
  });
  assert.equal(r.res.status, 200);
  assert.equal(r.body.status.in, "08:31");
  assert.equal(r.body.status.out, "");
  assert.equal(r.body.status.reason.length, 120);

  r = await call(env, "/api/punch-status", { method: "PUT", upload: UPLOAD_TOKEN, body: { date: "12/12" } });
  assert.equal(r.res.status, 400);
  assert.match(r.body.error, /date/);

  r = await call(env, "/api/punch-status");
  assert.equal(r.body.status.date, "2026-12-12");
});

test("/api/health：PUT 驗證格式、GET 回傳 health 與 now", async () => {
  const env = makeEnv();
  let r = await call(env, "/api/health", { method: "PUT", upload: UPLOAD_TOKEN, body: { nope: 1 } });
  assert.equal(r.res.status, 400);
  assert.match(r.body.error, /checks/);

  r = await call(env, "/api/health", { method: "PUT", upload: "wrong-token-wrong-token-wrong", body: { checks: [] } });
  assert.equal(r.res.status, 401);

  r = await call(env, "/api/health", {
    method: "PUT", upload: UPLOAD_TOKEN,
    body: { updated_at: "2026-12-12T08:00", checks: [{ key: "tg", name: "Telegram", level: "weird" }, { key: "", name: "x" }] },
  });
  assert.equal(r.res.status, 200);
  assert.deepEqual(r.body, { ok: true, count: 1 });

  r = await call(env, "/api/health");
  assert.equal(r.res.status, 200);
  isJson(r.res);
  assert.equal(r.body.ok, true);
  assert.equal(r.body.health.checks[0].level, "unknown");
  assert.ok(!Number.isNaN(Date.parse(r.body.now)));
});

test("/api/health：PUT 不是 JSON 回 400", async () => {
  const r = await call(makeEnv(), "/api/health", { method: "PUT", upload: UPLOAD_TOKEN, body: "{oops" });
  assert.equal(r.res.status, 400);
  assert.equal(r.body.ok, false);
});

test("/api/today：合併打卡、服務狀態與行程（diary-bot service binding）", async () => {
  const env = makeEnv({
    PUNCH_KV: fakeKV({
      "punch:status": JSON.stringify({ date: "2026-12-12", in: "08:30" }),
      "health:status": JSON.stringify({ checks: [] }),
    }),
    DIARY: { today: async (d) => ({ date: d, jobs: [{ code: "J1" }] }) },
  });
  const r = await call(env, "/api/today?date=2026-12-12");
  assert.equal(r.res.status, 200);
  isJson(r.res);
  assert.equal(r.body.ok, true);
  assert.equal(r.body.date, "2026-12-12");
  assert.equal(r.body.punch.in, "08:30");
  assert.deepEqual(r.body.health, { checks: [] });
  assert.equal(r.body.diary.jobs[0].code, "J1");
  assert.equal(r.body.diary_error, "");
});

test("/api/today：打卡資料不是今天就不顯示；日期參數不合法改用台灣今天", async () => {
  const env = makeEnv({ PUNCH_KV: fakeKV({ "punch:status": JSON.stringify({ date: "2000-01-01" }) }) });
  const r = await call(env, "/api/today?date=bad");
  assert.match(r.body.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(r.body.punch, null);
});

test("/api/today：diary-bot 沒接或出錯時其他部分照常回傳", async () => {
  let r = await call(makeEnv(), "/api/today?date=2026-12-12");
  assert.equal(r.res.status, 200);
  assert.equal(r.body.diary, null);
  assert.match(r.body.diary_error, /尚未連接/);

  r = await call(makeEnv({ DIARY: { today: async () => { throw new Error("boom"); } } }), "/api/today?date=2026-12-12");
  assert.equal(r.res.status, 200);
  assert.match(r.body.diary_error, /讀取失敗：boom/);
});

test("/diary/* 先驗證 Access 再轉給行程頁 Worker（DIARY_WEB）", async () => {
  const seen = [];
  const env = { ...makeEnv(), DIARY_WEB: { fetch: async (r) => { seen.push(r.url); return new Response("diary page", { headers: { "content-type": "text/html" } }); } } };
  const no = await worker.fetch(req("/diary/"), env);
  assert.equal(no.status, 403);
  assert.equal(seen.length, 0);
  const { res, body } = await call(env, "/diary/overtime");
  assert.equal(res.status, 200);
  assert.equal(body, "diary page");
  assert.match(seen[0], /\/diary\/overtime$/);
  const { res: r2 } = await call(env, "/diary");
  assert.equal(r2.status, 200);
  const { res: r3 } = await call(makeEnv(), "/diary/");
  assert.equal(r3.status, 503); // 綁定沒設定
  const { res: r4 } = await call(env, "/diaryx");
  assert.notEqual(r4.status, 403); // 不是 /diary 底下，照舊交給靜態網站
});
