// 關注股價小工具（src/features/stocks-widget.js）：只回最少資料、已觸發只認同一個簽章、更新時間文字。
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildStocksWidget, quoteLabel } from "../src/features/stocks-widget.js";
import { validateQuotes } from "../src/features/stocks-data.js";

const holdings = { items: [
  { id: "h1", code: "2412", name: "中華電", price: 118.5, shares: 2000, rules: { tp: 130, sl: 104, ma: 60 } },
  { id: "h2", code: "3008", name: "大立光", price: 2000, shares: 10, rules: { tp: null, sl: 1900, ma: null } },
] };

test("前 6 檔、名稱從盤中價格或持股來、不含成本張數", () => {
  const w = buildStocksWidget({
    watch: { codes: ["2330", "2412", "0056", "2881", "2603", "2454", "1101"] },
    quotes: { at: "2026-12-17T10:30:00", items: { 2330: { p: 1050, pct: 0.96, t: "10:30", n: "台積電" }, 2412: { p: 120, pct: -0.4, t: "10:30" } } },
    holdings,
    alerts: { items: { h1: { kind: "tp", sig: "130|104|60|118.5|2000" }, h2: { kind: "sl", sig: "舊的" } } },
  });
  assert.equal(w.items.length, 6);
  assert.deepEqual(w.items[0], { code: "2330", name: "台積電", p: 1050, pct: 0.96 });
  assert.deepEqual(w.items[1], { code: "2412", name: "中華電", p: 120, pct: -0.4 });
  assert.equal(w.items[2].p, null);
  assert.deepEqual(w.fired, [{ name: "中華電", kind: "停利" }]);   // h2 規則改過，不算
  assert.equal(w.label, "盤中 10:30");
  assert.doesNotMatch(JSON.stringify(w), /price|shares|118\.5/);
});

test("收盤後顯示「12/16 收盤」；沒有資料也不壞", () => {
  assert.equal(quoteLabel({ at: "2026-12-16T13:30:00", items: { 2330: { p: 1, t: "收盤" } } }), "12/16 收盤");
  assert.equal(quoteLabel(null), "");
  const w = buildStocksWidget({ watch: null, quotes: null, holdings: null, alerts: null });
  assert.deepEqual(w, { label: "", at: "", items: [], fired: [] });
});

test("盤中價格可以帶名稱（12 字內）", () => {
  const q = validateQuotes({ at: "2026-12-17T10:30:00", items: { 2330: { p: 1050, chg: 10, pct: 0.96, t: "10:30", n: "台積電" } } });
  assert.equal(q.items["2330"].n, "台積電");
});
