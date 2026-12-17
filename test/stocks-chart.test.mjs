// K 線圖：API（src/features/stocks-chart-store.js）只收上傳權杖、原文存原文回、擋怪字元；
// 頁面（site/apps/stocks/common/stocks-chart.js）分片算法與私人電腦一致、均線布林刻度。全部離線、假資料。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { UPLOAD_TOKEN, makeToken, makeEnv, req } from "./helpers.mjs";
import worker from "../src/worker.js";

const call = async (env, path, opts = {}) => {
  const res = await worker.fetch(req(path, { token: await makeToken(), ...opts }), env);
  return { res, text: await res.text() };
};
const shard = JSON.stringify({ d: ["2026-12-15", "2026-12-16"], s: { "2330": [null, [2000, 2020, 1990, 2010, 30000]] } });

test("上傳要權杖；GET 回原文；編號與內容檢查", async () => {
  const env = makeEnv();
  assert.equal((await call(env, "/api/stocks/chart/8")).res.status, 404);
  assert.equal((await call(env, "/api/stocks/chart/8", { method: "PUT", body: shard })).res.status, 401);
  let r = await call(env, "/api/stocks/chart/8", { method: "PUT", upload: UPLOAD_TOKEN, body: shard });
  assert.equal(r.res.status, 200);
  r = await call(env, "/api/stocks/chart/8");
  assert.equal(r.res.status, 200);
  assert.equal(r.text, shard);
  for (const [path, body] of [["/api/stocks/chart/32", shard], ["/api/stocks/chart/x", shard],
    ["/api/stocks/chart/1", '{"d":["<script>"]}'], ["/api/stocks/chart/1", "[]"]]) {
    r = await call(env, path, { method: "PUT", upload: UPLOAD_TOKEN, body });
    assert.notEqual(r.res.status, 200, path + " " + body);
  }
});

const sb = { window: {} };
vm.runInNewContext(readFileSync(new URL("../site/apps/stocks/common/stocks-chart.js", import.meta.url), "utf8"), sb);
const K = sb.window.StocksChart;

test("分片算法與私人電腦一樣；挑出一檔", () => {
  assert.equal(K.shardOf("2330"), (50 + 51 + 51 + 48) % 32);
  const one = K.pick(JSON.parse(shard), "2330");
  assert.deepEqual(JSON.parse(JSON.stringify(one)), { d: ["2026-12-16"], o: [2000], h: [2020], l: [1990], c: [2010], v: [30000] });
  assert.equal(K.pick(JSON.parse(shard), "1101"), null);
  // 沒有開高低的舊日子用收盤補，畫成一條橫線
  const old = K.pick({ d: ["a"], s: { X: [[null, null, null, 10, 5]] } }, "X");
  assert.equal(old.o[0], 10);
});

test("均線、布林、刻度", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(K.ma([1, 2, 3, 4], 2))), [null, 1.5, 2.5, 3.5]);
  const b = K.boll([1, 1, 1, 1], 2, 2);
  assert.equal(b.up[3], 1);
  assert.deepEqual(JSON.parse(JSON.stringify(K.ticks(48, 56, 4))), [48, 50, 52, 54, 56]);
});

test("放大縮小檔位：按鈕跳 20/60/120，雙指停在中間也能接著按", () => {
  assert.equal(K.step(60, -1), 20);
  assert.equal(K.step(60, 1), 120);
  assert.equal(K.step(20, -1), 20);
  assert.equal(K.step(120, 1), 120);
  assert.equal(K.step(45, -1), 20);
  assert.equal(K.step(45, 1), 60);
  assert.equal(K.zoomOf(undefined), 60);
  assert.equal(K.zoomOf(500), 60);
  assert.equal(K.zoomOf(33), 33);
});

test("KD：9 日、起始 50、交叉標記", () => {
  const up = Array.from({ length: 12 }, (_, i) => 10 + i);           // 一路漲
  const c = up.concat([18, 16, 14, 12]);                              // 再一路跌
  const h = c.map(v => v + 0.5), l = c.map(v => v - 0.5);
  const r = K.kd(h, l, c, 9);
  assert.equal(r.k[7], null);
  assert.ok(r.k[8] > 50 && r.k[8] > r.d[8]);                          // 漲勢 K 在 D 上面
  assert.equal(r.x[8], 0);                                            // 第一天沒有前一天可比，不標
  assert.ok(r.x.indexOf(-1) > 11);                                    // 轉跌後出現死亡交叉
  assert.equal(r.x.filter(v => v === -1).length, 1);
});
