// 關注股價小工具（src/features/stocks-widget.js）：只回最少資料、已觸發只認同一個簽章、更新時間文字。
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildStocksWidget, loadStocksWidget, quoteLabel } from "../src/features/stocks-widget.js";
import { validateQuotes } from "../src/features/stocks-data.js";

const holdings = { items: [
  { id: "h1", code: "2412", name: "中華電", price: 118.5, shares: 2000, rules: { tp: 130, sl: 104, ma: 60 } },
  { id: "h2", code: "3008", name: "大立光", price: 2000, shares: 10, rules: { tp: null, sl: 1900, ma: null } },
] };

test("最多 10 檔、名稱從盤中價格或持股來、不含成本張數", () => {
  const w = buildStocksWidget({
    watch: { codes: ["2330", "2412", "0056", "2881", "2603", "2454", "1101"] },
    quotes: { at: "2026-12-17T10:30:00", items: { 2330: { p: 1050, pct: 0.96, t: "10:30", n: "台積電" }, 2412: { p: 120, pct: -0.4, t: "10:30" } } },
    holdings,
    alerts: { items: { h1: { kind: "tp", sig: "130|104|60|118.5|2000" }, h2: { kind: "sl", sig: "舊的" } } },
  });
  assert.equal(w.items.length, 7);
  assert.deepEqual(w.items[0], { code: "2330", name: "台積電", p: 1050, pct: 0.96 });
  assert.deepEqual(w.items[1], { code: "2412", name: "中華電", p: 120, pct: -0.4, held: true });   // 只標有持有
  assert.equal(w.items[2].p, null);
  assert.deepEqual(w.fired, [{ name: "中華電", kind: "停利" }]);   // h2 規則改過，不算
  assert.equal(w.label, "盤中 10:30 更新");
  assert.doesNotMatch(JSON.stringify(w), /price|shares|118\.5/);
});

test("收盤後顯示「12/16 收盤資料」；沒有資料也不壞", () => {
  const q = { at: "2026-12-16T13:30:00", items: { 2330: { p: 1, t: "收盤" } } };
  assert.equal(quoteLabel(q, "2026-12-16", ["2330"], Date.parse("2026-12-16T18:00:00+08:00")), "12/16 收盤資料");
  assert.equal(quoteLabel(null, "", []), "還沒有收盤資料");
  const w = buildStocksWidget({ watch: null, quotes: null, holdings: null, alerts: null });
  assert.deepEqual(w, { label: "還沒有收盤資料", at: "", items: [], fired: [] });
});

test("盤中價格可以帶名稱（12 字內）", () => {
  const q = validateQuotes({ at: "2026-12-17T10:30:00", items: { 2330: { p: 1050, chg: 10, pct: 0.96, t: "10:30", n: "台積電" } } });
  assert.equal(q.items["2330"].n, "台積電");
});

test("還沒有盤中價格：用收盤快照補名稱與價格，標「收盤資料」", async () => {
  const { pickMarket } = await import("../src/features/stocks-widget.js");
  const raw = JSON.stringify({ date: "2026-12-16", stocks: [{ code: "2387", name: "精元", close: 45.2, chg_pct: 1.3 }, { code: "6477", name: "安集", close: 60, chg_pct: -2 }, { code: "2330", name: "台積電", close: 2020, chg_pct: 1.6 }] });
  const market = pickMarket(raw, ["2387", "6477"]);
  assert.equal(Object.keys(market.items).length, 2);
  const w = buildStocksWidget({ watch: { codes: ["2387", "6477"] }, quotes: null, holdings: null, alerts: null, market, now: Date.parse("2026-12-17T08:50:00+08:00") });
  assert.deepEqual(w.items[0], { code: "2387", name: "精元", p: 45.2, pct: 1.3 });
  assert.equal(w.label, "12/16 收盤資料");
  const w2 = buildStocksWidget({ watch: { codes: ["2387"] }, quotes: { at: "2026-12-17T10:30:00", items: { 2387: { p: 46, pct: 1.8, t: "10:30", n: "精元" } } }, market });
  assert.equal(w2.items[0].p, 46);
  assert.equal(w2.label, "盤中 10:30 更新");
  assert.equal(pickMarket("壞掉", ["2387"]), null);
});

test("大尺寸用的欄位：漲跌金額、今天高低；最多 10 檔", () => {
  const codes = Array.from({ length: 12 }, (_, i) => String(1100 + i));
  const w = buildStocksWidget({ watch: { codes }, quotes: { at: "2026-12-17T10:30:00", items: { 1100: { p: 50, chg: 1, pct: 2.04, h: 51, l: 49, t: "10:30", n: "測試" } } } });
  assert.equal(w.items.length, 10);
  assert.deepEqual(w.items[0], { code: "1100", name: "測試", p: 50, pct: 2.04, chg: 1, h: 51, l: 49 });
  const v = validateQuotes({ at: "x", items: { 2330: { p: 10, h: 11, l: 9 }, 2412: { p: 10, h: 8, l: 9 } } });
  assert.equal(v.items[2330].h, 11);
  assert.equal(v.items[2412].h, undefined);   // 高比低還低＝資料怪，不放
});

test("3 MB 快照只在缺報價時才讀：盤中有報價、空清單都只讀日期；欄位不變", async () => {
  const run = async (at, items, codes = ["9901"]) => {
    const reads = [], kv = {
      "stocks:watch": { codes }, "stocks:quotes": { at, items }, "stocks:meta": { date: "2026-12-24" },
      "stocks:market": { date: "2026-12-24", stocks: [{ code: "9901", name: "測試甲", close: 88, chg: 1.5, chg_pct: 1.7 }] },
    };
    const w = await loadStocksWidget({ PUNCH_KV: { get: async (k) => { reads.push(k); return kv[k] ? JSON.stringify(kv[k]) : null; } } });
    assert.deepEqual(Object.keys(w), ["label", "at", "items", "fired"]);
    if (codes.length) assert.equal(w.items[0].p, 88);
    return { label: w.label, big: reads.includes("stocks:market") };
  };
  const quote = { 9901: { p: 88, chg: 1.5, pct: 1.7 } };
  assert.deepEqual(await run("2026-12-28T10:30:00", quote), { label: "盤中 10:30 更新", big: false });
  for (const [at, items, codes, big, why] of [["2026-12-24T13:30:00", quote, ["9901"], false, "同一天"], ["2026-12-26T09:00:00", quote, ["9901"], false, "報價日期是週末"],
    ["2026-12-28T10:30:00", quote, [], false, "空清單"], ["2026-12-28T10:30:00", {}, ["9901"], true, "缺報價"]]) {
    const r = await run(at, items, codes);
    assert.equal(r.big, big, why);
    assert.match(r.label, /^12\/24 收盤資料/, why);
  }
});

test("小工具字樣：週末、休市日、報價沒有時間", () => {
  const items = { 9901: { p: 88 } }, f = (at, when) => quoteLabel({ at, items }, "2026-12-24", ["9901"], Date.parse(when + ":00+08:00"));
  const old = "2026-12-24T13:30:00";   // 休市日私人電腦不上傳，報價停在上個交易日
  assert.equal(f(old, "2026-12-25T10:00"), "12/24 收盤資料");
  assert.equal(f(old, "2026-12-25T21:00"), "12/24 收盤資料（今天休市或還沒公布）");
  assert.equal(f(old, "2026-12-26T10:00"), "12/24 收盤資料（週末休市）");
  assert.equal(f("2026-12-26T09:00:00", "2026-12-26T10:00"), "12/24 收盤資料（週末休市）");
  assert.equal(f("2026-12-28", "2026-12-28T10:00"), "12/24 收盤資料");
});
