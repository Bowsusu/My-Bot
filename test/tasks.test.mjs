// 排程任務清單（src/features/tasks.js、/api/tasks）＋首頁狀態小圓點的判斷（site/tile-badges.js）。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { UPLOAD_TOKEN, makeToken, makeEnv, req } from "./helpers.mjs";
import { validateTasks } from "../src/features/tasks.js";
import worker from "../src/worker.js";

const call = async (env, path, opts = {}) => {
  const res = await worker.fetch(req(path, { token: await makeToken(), ...opts }), env);
  return { res, body: JSON.parse(await res.text()) };
};

test("validateTasks：清理長度、燈號、enabled 型別，沒名稱的丟掉，最多 30 個", () => {
  const s = validateTasks({
    updated_at: "2026-12-12T13:00:00",
    tasks: [
      { name: "BotHealth", enabled: true, state: "待命", schedule: "00:00 起，之後每 10 分鐘", last_run: "2026-12-12T12:50:00", result: "0x0", level: "ok", detail: "正常" },
      { name: "x".repeat(100), enabled: "yes", level: "weird", detail: "d".repeat(500), password: "nope" },
      { level: "bad" },
      ...Array.from({ length: 40 }, (_, i) => ({ name: "t" + i })),
    ],
  }, new Date("2026-12-12T05:00:00Z"));
  assert.equal(s.tasks.length, 29);
  assert.equal(s.received_at, "2026-12-12T05:00:00.000Z");
  assert.equal(s.tasks[0].schedule, "00:00 起，之後每 10 分鐘");
  assert.equal(s.tasks[1].name.length, 60);
  assert.equal(s.tasks[1].enabled, null);
  assert.equal(s.tasks[1].level, "unknown");
  assert.equal(s.tasks[1].detail.length, 200);
  assert.equal("password" in s.tasks[1], false); // 只收白名單欄位
  assert.throws(() => validateTasks({}), /tasks/);
});

test("/api/tasks：PUT 要上傳權杖、GET 回傳清單與 now、其他方法 404", async () => {
  const env = makeEnv();
  let r = await call(env, "/api/tasks");
  assert.equal(r.res.status, 200);
  assert.equal(r.body.tasks, null);

  r = await call(env, "/api/tasks", { method: "PUT", upload: "wrong-token-wrong-token-wrong", body: { tasks: [] } });
  assert.equal(r.res.status, 401);
  r = await call(env, "/api/tasks", { method: "PUT", body: { tasks: [] } });
  assert.equal(r.res.status, 401);
  r = await call(env, "/api/tasks", { method: "PUT", upload: UPLOAD_TOKEN, body: { nope: 1 } });
  assert.equal(r.res.status, 400);

  r = await call(env, "/api/tasks", { method: "PUT", upload: UPLOAD_TOKEN, body: { updated_at: "2026-12-12T13:00:00", tasks: [{ name: "BotHealth", level: "ok" }] } });
  assert.deepEqual(r.body, { ok: true, count: 1 });
  r = await call(env, "/api/tasks");
  assert.equal(r.body.tasks.tasks[0].name, "BotHealth");
  assert.ok(!Number.isNaN(Date.parse(r.body.now)));

  // 網頁不能改排程：沒有 POST／DELETE
  for (const method of ["POST", "DELETE"]) {
    r = await call(env, "/api/tasks", { method, upload: UPLOAD_TOKEN, body: {} });
    assert.equal(r.res.status, 404);
  }
});

test("/api/tasks 沒有 Access 權杖回 403", async () => {
  const res = await worker.fetch(req("/api/tasks"), makeEnv());
  assert.equal(res.status, 403);
});

// ---- 狀態小圓點 ----
const sandbox = { window: {} };
vm.runInNewContext(readFileSync(new URL("../site/tile-badges.js", import.meta.url), "utf8"), sandbox);
const { levelFor } = sandbox.window.TileBadges;
const NOW = "2026-12-12T05:00:00.000Z";
const health = (checks, ago = 5) => ({ now: NOW, health: { received_at: new Date(Date.parse(NOW) - ago * 60000).toISOString(), checks } });
const tasks = (rows, ago = 5) => ({ now: NOW, tasks: { received_at: new Date(Date.parse(NOW) - ago * 60000).toISOString(), tasks: rows } });
const C = [{ key: "diary", name: "行程抓取", level: "ok" }, { key: "diary_web", name: "行程表網頁", level: "warn" }, { key: "tunnel", name: "Tunnel", level: "bad" }];

test("小圓點：取最差燈號、只看指定代號、* 看全部", () => {
  assert.equal(levelFor(["diary"], health(C)).level, "ok");
  const r = levelFor(["diary", "diary_web"], health(C));
  assert.equal(r.level, "warn");
  assert.deepEqual([...r.probs], ["行程表網頁"]);
  assert.equal(levelFor("*", health(C)).level, "bad");
  assert.equal(levelFor(["nothing"], health(C)), null); // 找不到對應項目不顯示
  assert.equal(levelFor(undefined, health(C)), null);
  assert.equal(levelFor(["diary"], null), null); // 讀不到資料不顯示
  assert.equal(levelFor(["diary"], health([{ key: "diary", name: "x", level: "unknown" }])).level, "warn");
});

test("小圓點：資料過期（服務狀態 25 分、排程 45 分）顯示灰色，不假裝正常", () => {
  assert.equal(levelFor(["diary"], health(C, 26)).level, "stale");
  assert.equal(levelFor(["diary"], health(C, 24)).level, "ok");
  assert.equal(levelFor("tasks", null, tasks([{ name: "BotHealth", level: "ok" }], 40)).level, "ok");
  assert.equal(levelFor("tasks", null, tasks([{ name: "BotHealth", level: "ok" }], 50)).level, "stale");
  assert.equal(levelFor("tasks", null, tasks([{ name: "A", level: "ok" }, { name: "B", level: "bad" }])).level, "bad");
});
