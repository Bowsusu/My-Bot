// 關注股價小工具（src/features/stocks-widget.js）：只回最少資料、已觸發只認同一個簽章、更新時間文字。
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildStocksWidget, loadStocksWidget, quoteLabel } from "../src/features/stocks-widget.js";
import { closeLite, saveMarket, validateQuotes } from "../src/features/stocks-data.js";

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

test("還沒有盤中價格：用精簡收盤價補名稱與價格，標「收盤資料」", async () => {
  const snap = { date: "2026-12-16", stocks: [{ code: "2387", name: "精元", close: 45.2, chg_pct: 1.3 }, { code: "6477", name: "安集", close: 60, chg_pct: -2 }, { code: "2330", name: "台積電", close: 2020, chg_pct: 1.6 }] };
  const market = closeLite(snap, ["2387", "6477"]);
  assert.equal(Object.keys(market.items).length, 2);
  const w = buildStocksWidget({ watch: { codes: ["2387", "6477"] }, quotes: null, holdings: null, alerts: null, market, now: Date.parse("2026-12-17T08:50:00+08:00") });
  assert.deepEqual(w.items[0], { code: "2387", name: "精元", p: 45.2, pct: 1.3 });
  assert.equal(w.label, "12/16 收盤資料");
  const w2 = buildStocksWidget({ watch: { codes: ["2387"] }, quotes: { at: "2026-12-17T10:30:00", items: { 2387: { p: 46, pct: 1.8, t: "10:30", n: "精元" } } }, market });
  assert.equal(w2.items[0].p, 46);
  assert.equal(w2.label, "盤中 10:30 更新");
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

// ---- 精簡收盤價：真的跑 saveMarket 存、loadStocksWidget 讀 ----
const SNAP = { date: "2026-12-24", stocks: [{ code: "9901", name: "測試甲", close: 88, chg: 1.5, chg_pct: 1.7 }, { code: "9902", name: "測試乙", close: 42 }, { code: "9999", name: "沒關注", close: 5 }] };
const LITE = "stocks:close-lite";
/** init＝KV 內容（物件）；failPut／failGet＝這個 key 會丟錯 */
function fakeEnv(init, { failPut, failGet } = {}) {
  const kv = Object.fromEntries(Object.entries(init).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)])), reads = [];
  return { kv, reads, PUNCH_KV: {
    get: async (k) => { reads.push(k); if (k === failGet) throw new Error("讀不到"); return kv[k] ?? null; },
    put: async (k, v) => { if (k === failPut) throw new Error("寫不進去"); kv[k] = v; },
  } };
}
const USER = { "stocks:watch": { codes: ["9901", "9903"] }, "stocks:holdings": { items: [{ id: "a", code: "9902", name: "測試乙", price: 40, shares: 1000, rules: {} }] } };

test("快照上傳時存精簡版：只有自己的關注＋持股，不含成本張數", async () => {
  const env = fakeEnv({ ...USER, "stocks:u:0123456789abcdef:watch": { codes: ["9999"] } });
  const meta = await saveMarket(env, JSON.stringify(SNAP));
  assert.deepEqual(Object.keys(meta), ["date", "count", "generated_at", "received_at"]);
  assert.deepEqual(JSON.parse(env.kv[LITE]), { date: "2026-12-24", items: { 9901: { n: "測試甲", p: 88, chg: 1.5, pct: 1.7 }, 9902: { n: "測試乙", p: 42, chg: null, pct: null } } });
});

test("精簡版最多 40 檔、關注優先、最長也不到 5 KB", () => {
  const codes = Array.from({ length: 60 }, (_, i) => String(110000 + i));
  const lite = closeLite({ date: "2026-12-24", stocks: codes.map((code) => ({ code, name: "測".repeat(30), close: 12345.67, chg: -1234.56, chg_pct: -10.01 })).reverse() }, [codes[0], ...codes]);
  assert.deepEqual(Object.keys(lite.items).sort(), codes.slice(0, 40));
  assert.ok(Buffer.byteLength(JSON.stringify(lite)) < 5120, String(Buffer.byteLength(JSON.stringify(lite))));
});

test("精簡版失敗（寫不進去、清單讀不到、清單壞掉）：快照照樣存好、回傳值不變、log 不帶清單內容", async (t) => {
  const logs = [];
  t.mock.method(console, "log", (...a) => logs.push(a.join(" ")));
  const text = JSON.stringify(SNAP);
  for (const [init, fail] of [[USER, { failPut: LITE }], [USER, { failGet: "stocks:watch" }], [{ ...USER, "stocks:holdings": "9902 壞掉" }, {}]]) {
    const env = fakeEnv(init, fail);
    const { received_at, ...meta } = await saveMarket(env, text);
    assert.deepEqual(meta, { date: "2026-12-24", count: 3, generated_at: "" });
    assert.equal(env.kv["stocks:market"], text);
    assert.deepEqual(JSON.parse(env.kv["stocks:meta"]), { ...meta, received_at });
    assert.equal(env.kv[LITE], undefined);
  }
  assert.equal(logs.length, 3);
  assert.doesNotMatch(logs.join(), /990\d/);
  await assert.rejects(saveMarket(fakeEnv(USER, { failPut: "stocks:market" }), text), /寫不進去/);   // 快照本身失敗仍要報錯
});

test("小工具任何情況都不讀 3 MB 快照：缺報價讀精簡版，沒有該檔、日期不同、壞掉都顯示「—」", async () => {
  const quote = { 9901: { p: 90, chg: 2, pct: 2.27, n: "測試甲" } }, lite = { date: "2026-12-24", items: { 9901: { n: "測試甲", p: 88, chg: 1.5, pct: 1.7 } } };
  const run = async (codes, at, items, liteKv) => {
    const env = fakeEnv({ "stocks:watch": { codes }, "stocks:quotes": { at, items }, "stocks:meta": { date: "2026-12-24" }, "stocks:market": SNAP, ...(liteKv && { [LITE]: liteKv }) });
    const w = await loadStocksWidget(env);
    assert.deepEqual(Object.keys(w), ["label", "at", "items", "fired"]);
    assert.ok(!env.reads.includes("stocks:market"));
    return { w, lite: env.reads.includes(LITE), p: w.items.map((x) => x.p) };
  };
  const NOW = "2026-12-28T10:30:00";
  let r = await run(["9901"], NOW, {}, lite);
  assert.deepEqual(r.w.items[0], { code: "9901", name: "測試甲", p: 88, pct: 1.7, chg: 1.5 });
  assert.match(r.w.label, /^12\/24 收盤資料/);
  r = await run(["9901", "9903"], NOW, quote, lite);
  assert.deepEqual(r.p, [90, null], "盤中價優先，精簡版沒有的顯示「—」");
  assert.deepEqual(r.w.items[1], { code: "9903", name: "", p: null, pct: null });
  assert.equal(r.w.label, "盤中 10:30 更新");
  for (const [bad, why] of [[null, "還沒有精簡版"], [{ ...lite, date: "2026-12-23" }, "日期和快照不同"], ["壞掉", "不是 JSON"], [{ date: "2026-12-24" }, "沒有 items"]]) {
    r = await run(["9901"], NOW, {}, bad);
    assert.deepEqual(r.p, [null], why);
    assert.match(r.w.label, /^12\/24 收盤資料/, why);
  }
  for (const [codes, at, items, why] of [[["9901"], NOW, quote, "都有報價"], [["9901"], "2026-12-24T13:30:00", quote, "同一天"], [["9901"], "2026-12-26T09:00:00", quote, "週末"], [[], NOW, quote, "空清單"]]) {
    r = await run(codes, at, items, lite);
    assert.equal(r.lite, false, why);
    assert.match(r.w.label, why === "都有報價" ? /^盤中 10:30 更新$/ : /^12\/24 收盤資料/, why);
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
