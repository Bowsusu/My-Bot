// 手機小工具 /api/widget（src/features/widget.js、lib/access.js verifyWidget）：
// 只收小工具權杖或本人登入、只能 GET、資料只含小工具要顯示的欄位；小工具權杖不能用在其他路由。
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeToken, makeEnv, req, fakeKV } from "./helpers.mjs";
import worker from "../src/worker.js";
import { buildWidget, shortDate } from "../src/features/widget.js";

const WAUD = "widget-aud-5678";
const WID = "abc123.access";
const taipei = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);

const diary = (date) => ({
  date,
  today: [
    { date, type: "other", activity: "Training" },
    { date, type: "project", job_no: "J-1", job_url: "https://secret.example/job/1", client: "Acme Ltd", client_zh: "愛克米", address: "桃園市龜山區一路 1 號",
      activity: "Surveillance", role: "TL", team_size: 3, ot: { text: "未申請" }, warnings: ["x"] },
  ],
  upcoming: [{ date: "2099-01-02", items: [{ type: "other", activity: "Leave" }] }, { date: "2099-01-05", items: [{ type: "project", client: "Beta", client_zh: "" }] }],
  overtime: { pending: [{ job_no: "J-0" }], recent: [] },
});

const env = (extra = {}) => makeEnv({
  ACCESS_AUD_WIDGET: WAUD,
  WIDGET_CLIENT_IDS: WID + ", other.access",
  DIARY: { today: async (d) => diary(d) },
  PUNCH_KV: fakeKV({ "punch:status": JSON.stringify({ date: taipei(), need: true, in: "08:33", out: "", reason: "秘密原因" }) }),
  ...extra,
});
const widgetToken = (p = {}) => makeToken({ aud: [WAUD], email: undefined, common_name: WID, ...p });

test("小工具權杖可以讀 /api/widget，資料只含必要欄位", async () => {
  const res = await worker.fetch(req("/api/widget", { token: await widgetToken() }), env());
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  const b = await res.json();
  assert.equal(b.ok, true);
  assert.equal(b.today_count, 2);
  assert.deepEqual(b.today[0], { type: "project", client: "愛克米", address: "桃園市龜山區一路 1 號", activity: "Surveillance", role: "組長", team_size: 3 });
  assert.deepEqual(b.today[1], { type: "other", title: "Training" });
  assert.deepEqual(b.punch, { need: true, skipped: false, in: "08:33", out: "" });
  assert.equal(b.next.client, "Beta");
  assert.equal(b.diary_ok, true);
  const text = JSON.stringify(b);
  for (const leak of ["J-1", "J-0", "secret.example", "未申請", "秘密原因", "warnings", "overtime", "health"]) assert.ok(!text.includes(leak), "不該出現：" + leak);
});

test("本人瀏覽器登入（工作艙 AUD、有 email）也能看", async () => {
  const res = await worker.fetch(req("/api/widget", { token: await makeToken() }), env());
  assert.equal(res.status, 200);
});

test("/api/widget 只能 GET", async () => {
  for (const method of ["PUT", "POST", "DELETE"]) {
    const res = await worker.fetch(req("/api/widget", { method, token: await widgetToken(), body: {} }), env());
    assert.equal(res.status, 405);
  }
});

test("/api/widget 拒絕：沒權杖、錯 AUD、不在名單的服務權杖、沒設 WIDGET_CLIENT_IDS", async () => {
  const cases = [
    [null, env()],
    [await widgetToken({ aud: ["x"] }), env()],
    [await widgetToken({ common_name: "pc.access" }), env()],
    [await widgetToken(), env({ WIDGET_CLIENT_IDS: undefined })],
    [await widgetToken({}, ), env({ ACCESS_AUD_WIDGET: undefined })],
    [await makeToken({ aud: [WAUD], email: undefined, common_name: WID }, {}, { signWith: "other" }), env()],
  ];
  for (const [token, e] of cases) {
    const res = await worker.fetch(req("/api/widget", token ? { token } : {}), e);
    assert.equal(res.status, 403);
  }
});

test("小工具權杖不能用在其他路由（就算 Access 放行、AUD 是工作艙的）", async () => {
  const t = await makeToken({ email: undefined, common_name: WID });
  for (const [path, method] of [["/api/today", "GET"], ["/api/health", "GET"], ["/api/punch-status", "GET"], ["/api/punch-status", "PUT"], ["/diary/", "GET"]]) {
    const res = await worker.fetch(req(path, { method, token: t, body: method === "PUT" ? {} : undefined }), env({ DIARY_WEB: { fetch: async () => new Response("page") } }));
    assert.equal(res.status, 403, path);
  }
  // 小工具 Access 應用的 AUD 也不能拿去用其他路由
  const res = await worker.fetch(req("/api/today", { token: await makeToken({ aud: [WAUD] }) }), env());
  assert.equal(res.status, 403);
});

test("私人電腦的服務權杖照舊可以讀持股與關注（其他路由見 owner.test.mjs）", async () => {
  const res = await worker.fetch(req("/api/stocks/user", { token: await makeToken({ email: undefined, common_name: "pc.access" }) }), env());
  assert.equal(res.status, 200);
});

test("buildWidget：沒打卡資料、行程讀不到、沒有專案", () => {
  const w = buildWidget({ date: "2026-12-19", now: "x", punch: null, diary: null, diary_error: "boom" });
  assert.deepEqual(w.today, []);
  assert.equal(w.punch, null);
  assert.equal(w.next, null);
  assert.equal(w.diary_ok, false);
  assert.equal(w.label, "12/19（六）");
  assert.equal(shortDate("2026-12-15"), "12/15（二）");
});
