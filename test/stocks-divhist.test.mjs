// 過去配息紀錄文字（site/apps/stocks/common/stocks-divhist.js）：卡片一小行、詳細頁說明。全部離線、假資料。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const sb = { window: {} };
vm.runInNewContext(readFileSync(new URL("../site/apps/stocks/common/stocks-divhist.js", import.meta.url), "utf8"), sb);
const X = sb.window.StocksDivhist;

test("卡片一小行：上一次、填息、近一年合計", () => {
  assert.equal(X.line({ d: "2026-06-03", k: "息", c: 2.5, v: 2.5, pre: 100, f: 4, y: 2.5, n: 1 }), "💵 上次 6/3 配 2.5 元・第 4 個交易日填息");
  assert.equal(X.line({ d: "2026-11-18", k: "息", c: 0.8, v: 0.8, pre: 20, f: null, y: 3.2, n: 4 }),
    "💵 上次 11/18 配 0.8 元・還沒填息・近一年 4 次共約 3.2 元");
  assert.equal(X.line({ d: "2026-06-04", k: "權息", c: null, v: 0.536107, f: 1, y: 0.536107, n: 1 }), "💵 上次 6/4 配 現金＋配股（約 0.536 元）・當天就填權息");
  assert.equal(X.line(null), "");
});

test("詳細頁：殖利率、持股可領、不是預測", () => {
  const t = X.lines({ d: "2026-06-03", k: "息", c: 2.5, v: 2.5, pre: 100, f: null, y: 5, n: 2 }, 100, 2000).join("\n");
  assert.match(t, /2026\/6\/3/);
  assert.match(t, /還沒填息/);
  assert.match(t, /大約是 5%/);
  assert.match(t, /10,000 元/);
  assert.match(t, /不一定/);
  for (const bad of ["建議買進", "可以考慮進場", "一定會填息"]) assert.ok(!t.includes(bad));
});
