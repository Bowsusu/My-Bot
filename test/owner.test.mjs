// 首頁 API 第二道把關：本人名單（OWNER_EMAILS）、服務權杖只能用小幫手需要的路由。全部離線、假資料。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { makeToken, makeEnv, req, UPLOAD_TOKEN } from "./helpers.mjs";
import worker from "../src/worker.js";

const OWN = { OWNER_EMAILS: " Owner@example.com , second@example.com" };
const DIARY = { DIARY_WEB: { fetch: async () => new Response("diary") } };
const svc = () => makeToken({ email: undefined, common_name: "pc.access" });
const status = async (path, opt, env = {}) => (await worker.fetch(req(path, opt), makeEnv(env))).status;
const READS = ["/api/punch-status", "/api/health", "/api/tasks", "/api/stocks/user", "/api/today", "/api/widget", "/diary/"];

test("設了本人名單：本人照常，其他通過 Access 的人全部 403", async () => {
  const me = await makeToken(), other = await makeToken({ email: "stranger@example.com" });
  for (const p of READS) {
    assert.equal(await status(p, { token: me }, { ...OWN, ...DIARY }), 200, p);
    assert.equal(await status(p, { token: other }, { ...OWN, ...DIARY }), 403, p);
  }
  assert.equal(await status("/api/stocks/holdings", { method: "PUT", token: other, body: { items: [] } }, OWN), 403);
});

test("還沒設本人名單：和以前一樣只看 Access，不會把本人擋在外面", async () => {
  const me = await makeToken();
  for (const p of READS) assert.equal(await status(p, { token: me }, DIARY), 200, p);
});

test("服務權杖不能改本人的設定，也不能讀小幫手用不到的資料", async () => {
  const token = await svc();
  for (const env of [{}, OWN]) {
    for (const k of ["holdings", "watch", "presets"]) {
      assert.equal(await status("/api/stocks/" + k, { method: "PUT", token, upload: UPLOAD_TOKEN, body: { items: [], codes: [] } }, env), 403, k);
    }
    for (const p of ["/api/today", "/api/punch-status", "/api/health", "/api/tasks", "/api/stocks/market", "/api/stocks/chart/0"]) {
      assert.equal(await status(p, { token }, env), 403, p);
    }
  }
});

test("小幫手實際用到的路由都放行，寫入仍要上傳權杖", async () => {
  const token = await svc();
  assert.equal(await status("/api/stocks/user", { token }, OWN), 200);
  assert.equal(await status("/diary/", { token }, { ...OWN, ...DIARY }), 200);
  for (const p of ["punch-status", "health", "tasks", "stocks/market", "stocks/quotes", "stocks/alerts", "stocks/signals", "stocks/chart/31"]) {
    assert.equal(await status("/api/" + p, { method: "PUT", token, body: {} }, OWN), 401, p + " 沒帶上傳權杖");
    const s = await status("/api/" + p, { method: "PUT", token, upload: UPLOAD_TOKEN, body: {} }, OWN);
    assert.ok(s === 200 || s === 400, p + " 帶了權杖就進得去（400 是假資料格式不對），實際 " + s);
  }
});

test("首頁打卡時間放進畫面前要跳脫", () => {
  const src = readFileSync(new URL("../site/punch-status.js", import.meta.url), "utf8");
  assert.ok(src.includes("esc(t)") && !/' \+ t \+ '/.test(src));
});
