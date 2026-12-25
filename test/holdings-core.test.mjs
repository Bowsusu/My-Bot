// 我的持股純計算（site/apps/stocks/common/holdings-core.js）：規則簽章要和工作艙、私人電腦一致；現價、損益、已觸發判斷。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { ruleSig } from "../src/features/stocks-user.js";
import { closeLite } from "../src/features/stocks-data.js";
import { buildStocksWidget } from "../src/features/stocks-widget.js";

const ctx = {};
vm.runInNewContext(readFileSync(new URL("../site/apps/stocks/common/holdings-core.js", import.meta.url), "utf8"), ctx);
const H = ctx.HoldingsCore;
const h = { id: "h1", code: "2412", price: 118.5, shares: 2000, rules: { tp: 130, sl: 104, ma: 60 } };

test("規則簽章和工作艙 ruleSig、私人電腦 alerts.rule_sig 一樣", () => {
  assert.equal(H.ruleSig(h), ruleSig(h));
  assert.equal(H.ruleSig(h), "130|104|60|118.5|2000");
  const h2 = { price: 51, shares: 1000, rules: { tp: null, sl: 46.9, ma: null } };
  assert.equal(H.ruleSig(h2), ruleSig(h2));
  assert.equal(H.ruleSig(h2), "|46.9||51|1000");
});

test("現價：盤中比收盤新才用盤中", () => {
  const s = { close: 120 };
  assert.equal(H.nowPrice("2412", s, { at: "2026-12-17T10:30:00", items: { 2412: { p: 121, t: "10:30" } } }, "2026-12-16").p, 121);
  assert.equal(H.nowPrice("2412", s, { at: "2026-12-16T13:30:00", items: { 2412: { p: 121 } } }, "2026-12-16").p, 120);
  assert.equal(H.nowPrice("9999", null, null, "2026-12-16"), null);
});

test("損益、張數文字、已觸發只認同一個簽章", () => {
  const pl = H.pl(h, 130);
  assert.equal(pl.amt, 23000);
  assert.equal(pl.pct, 9.7);
  assert.equal(H.qtyText(2000), "2 張");
  assert.equal(H.qtyText(500), "500 股");
  assert.equal(H.qtyText(1500), "1 張 500 股");
  const alerts = { items: { h1: { kind: "tp", sig: "130|104|60|118.5|2000" } } };
  assert.ok(H.fired(h, alerts));
  assert.equal(H.fired({ ...h, rules: { ...h.rules, tp: 140 } }, alerts), null);
  const t = H.total([{ pl: H.pl(h, 130) }, { pl: H.pl({ price: 10, shares: 1000 }, 9) }]);
  assert.equal(t.amt, 22000);
  assert.match(H.statusText(h, 120, { ma60: 115 }), /還沒觸發.*離停利還差 8\.3%.*季線 115/);
  assert.doesNotMatch(H.statusText(h, 120, {}), /保證|一定/);
});

// ---- 資料時間：總覽、家人首頁、手機小工具真的跑一次，同一份假資料字樣要一致 ----
const DAY = "2026-12-24";   // 週四；12/25（五）當作休市日
const STOCKS = [{ code: "9901", name: "測試甲", close: 88, chg: 1.5, chg_pct: 1.73 }, { code: "9902", name: "測試乙", close: 42, chg: -0.5, chg_pct: -1.18 },
  { code: "9903", name: "測試丙", close: 60, chg: 2, chg_pct: 3.45 }, { code: "9904", name: "冷門股", close: 15, chg: 0.1, chg_pct: 0.67 }, { code: "9905", name: "平盤股", close: 30, chg: 0, chg_pct: 0 }];
const USER = { holdings: { items: [{ id: "a", code: "9901", name: "測試甲", price: 80, shares: 1000, rules: {} }] }, watch: { codes: ["9902", "9903", "9904", "9905"], quote_every: 30 }, alerts: { items: {} } };
const SAME = Object.fromEntries(STOCKS.map((s) => [s.code, { p: s.close, chg: s.chg, pct: s.chg_pct, t: "09:00", n: s.name }]));
const COLD = { ...SAME, 9904: { ...SAME[9904], p: 14.95, chg: 0.05 } };
const NEW = { ...SAME, 9901: { p: 90, chg: 2, pct: 2.27 }, 9902: { p: 41, chg: -1, pct: -2.38 }, 9903: { p: 61, chg: 1, pct: 1.67 } };

/** 什麼都能點的假節點：只留 textContent，其他屬性與方法都回傳自己 */
function node() {
  const own = { textContent: "", hidden: false, value: "", childNodes: [], classList: { add() {}, remove() {}, toggle() {} } };
  const p = new Proxy(function () {}, { get: (_, k) => (k in own ? own[k] : k === Symbol.toPrimitive ? () => "" : p), set: (_, k, v) => { own[k] = v; return true; }, apply: () => p });
  return p;
}
async function pageText(file, { quotes, market, now }) {
  const nodes = {}, D = class extends Date { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return now; } };
  const errors = [], sb = { Date: D, URLSearchParams, location: { search: "", hash: "" }, console, setTimeout, setInterval() {}, addEventListener() {} };
  sb.window = sb;
  sb.document = { readyState: "complete", getElementById: (id) => (nodes[id] ||= node()), createElement: node, createElementNS: node, createTextNode: node, addEventListener() {}, querySelector: node, querySelectorAll: () => [], body: node(), documentElement: node() };
  const load = (p) => vm.runInNewContext(readFileSync(new URL("../site/" + p, import.meta.url), "utf8"), sb);
  for (const f of ["stocks-core", "stocks-exdiv", "stocks-divhist", "stocks-advice", "holdings-core"]) load(`apps/stocks/common/${f}.js`);
  sb.StocksUI = { el: (t, c, x) => { if (/讀取失敗/.test(x)) errors.push(x); return node(); }, add: (p) => p, spark: node, TONE_COLOR: {}, label: node, help: node };
  sb.StocksMarketBar = { describe: () => null };
  sb.StocksHoldSheet = { init() {}, open() {} };
  sb.StocksData = { market: async () => { if (!market) throw new Error("沒有快照"); return { market }; }, user: async () => ({ ...USER, quotes }) };
  load(file);
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(errors, [], file);
  return String(nodes.when.textContent);
}
/** widget：小工具不比價格，只有休市日誤傳舊價格時會和網頁不同，才需要另外給 */
async function three(at, items, when, market = { date: DAY, stocks: STOCKS }, widget) {
  const quotes = at ? { at: at.length > 10 ? at + ":00" : at, items } : null, now = Date.parse(when + ":00+08:00");
  const [ov, fam] = await Promise.all(["apps/stocks/overview.js", "family/stocks/family.js"].map((f) => pageText(f, { quotes, market, now })));
  const w = buildStocksWidget({ ...USER, quotes, now, market: market && closeLite(market, STOCKS.map((s) => s.code)) }).label;
  assert.deepEqual([ov, w], [fam, widget || fam], when);
  return fam;
}

const OFF = "12/24 收盤資料（今天休市或還沒公布）", WEEKEND = "12/24 收盤資料（週末休市）", PLAIN = "12/24 收盤資料";
for (const [name, items, reupload] of [["清單沒有報價", { 8801: { p: 10, chg: 1, pct: 11 } }], ["全部相同", SAME, true], ["混一檔冷門股", COLD, true]]) {
  test("資料時間三處一致：" + name + "，休市日、週末、週一開盤前都寫收盤日", async () => {
    const at = "2026-12-24T13:30";   // 休市日不上傳，報價停在上個交易日
    assert.equal(await three(at, items, "2026-12-25T10:00"), PLAIN);
    assert.equal(await three(at, items, "2026-12-25T15:59"), PLAIN);
    assert.equal(await three(at, items, "2026-12-25T16:00"), OFF);
    assert.equal(await three(at, items, "2026-12-25T21:00"), OFF);
    assert.equal(await three(at, items, "2026-12-26T10:00"), WEEKEND);
    assert.equal(await three(at, items, "2026-12-27T21:00"), WEEKEND);
    assert.equal(await three(at, items, "2026-12-28T08:50"), PLAIN);
    // 休市日誤傳舊價格：網頁比價格認得出來；小工具只看日期，會寫盤中（QA 方案 A 的已知差異）
    const bad = "2026-12-25T09:00", w = reupload && "盤中 09:00 更新";
    for (const [when, want] of [["2026-12-25T10:00", PLAIN], ["2026-12-25T21:00", OFF], ["2026-12-26T10:00", WEEKEND], ["2026-12-28T08:50", PLAIN]])
      assert.equal(await three(bad, items, when, undefined, w), want);
  });
}

test("資料時間三處一致：真的有新成交寫盤中；報價日期是週末、當天快照到了都寫收盤日", async () => {
  assert.equal(await three("2026-12-28T09:05", NEW, "2026-12-28T09:05"), "盤中 09:05 更新");
  assert.equal(await three("2026-12-28T13:30", NEW, "2026-12-28T13:30"), "盤中 13:30 更新");
  assert.equal(await three("2026-12-28T13:30", NEW, "2026-12-28T16:00"), "盤中 13:30 更新", "快照還沒到");
  assert.equal(await three("2026-12-28T13:30", NEW, "2026-12-28T16:00", { date: "2026-12-28", stocks: STOCKS }), "12/28 收盤資料");
  assert.equal(await three("2026-12-26T10:00", NEW, "2026-12-26T10:00"), WEEKEND);
  assert.equal(await three("2026-12-28T09:05", { 9905: SAME[9905] }, "2026-12-28T09:05"), "盤中 09:05 更新", "只有平盤股分不出來");
  assert.equal(await three("2026-12-28T09:05", { 9901: SAME[9901], 9902: NEW[9902] }, "2026-12-28T09:05"), "盤中 09:05 更新", "剛好一半不算過半");
});

test("資料時間三處一致：快照沒載入", async () => {
  assert.equal(await three("2026-12-28T13:30", NEW, "2026-12-28T13:30", null), "盤中 13:30 更新");
  assert.equal(await three("2026-12-26T10:00", SAME, "2026-12-26T10:00", null), "還沒有收盤資料");
  assert.equal(await three("2026-12-28T13:30", {}, "2026-12-28T13:30", null), "還沒有收盤資料");
  assert.equal(await three("2026-12-28", NEW, "2026-12-28T13:30", null), "還沒有收盤資料", "報價沒有時間");
  assert.equal(await three("", null, "2026-12-28T13:30", null), "還沒有收盤資料");
});
