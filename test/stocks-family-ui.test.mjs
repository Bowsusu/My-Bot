// 家人版股票頁 UI（S-家人：F1–F7、F9、B7）：三區重排、合併清單、統一訊號藍卡、最近配息、無外部字型、首頁不含成本賺賠。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

function loadFamilyCore() {
  const sb = { window: undefined, globalThis: {} };
  sb.globalThis = sb;
  vm.runInNewContext(read("site/apps/stocks/common/holdings-core.js"), sb);
  vm.runInNewContext(read("site/apps/stocks/common/stocks-exdiv.js"), sb);
  vm.runInNewContext(read("site/apps/stocks/common/stocks-core.js"), sb);
  vm.runInNewContext(read("site/family/stocks/family.js"), sb);
  return sb;
}

test("F9 與 CSP：家人版四個 HTML 與 CSS 不載入 Google Fonts 或外部資源", () => {
  for (const p of [
    "site/family/stocks/index.html",
    "site/family/stocks/long/index.html",
    "site/family/stocks/short/index.html",
    "site/family/stocks/help/index.html",
    "site/family/stocks/family.css",
  ]) {
    const txt = read(p);
    assert.doesNotMatch(txt, /fonts\.googleapis|fonts\.gstatic|https?:\/\//i, p);
  }
});

test("F1/F2/F7/B7：首頁結構有頂列、三區、更多選單與短提示字", () => {
  const html = read("site/family/stocks/index.html");
  assert.match(html, /id="btnSearch"/);
  assert.match(html, /id="btnMenu"/);
  assert.match(html, /id="famSearchWrap"[^>]*hidden/);
  assert.match(html, /id="secWatch"/);
  assert.match(html, /id="secStatus"/);
  assert.match(html, /id="secDiv"/);
  assert.match(html, /id="famMenuWrap"[^>]*hidden/);
  assert.match(html, /id="famMenuNav"/);
  assert.match(html, /id="famWake"/);
  assert.match(html, /id="freq"/);
  const ph = html.match(/id="famQ"[^>]*placeholder="([^"]+)"/);
  assert.ok(ph && ph[1].length <= 10, `首頁搜尋提示字應簡短：${ph?.[1]}`);
  assert.doesNotMatch(read("site/family/stocks/family.js"), /innerHTML/);
  assert.doesNotMatch(read("site/family/stocks/family-nav.js"), /innerHTML/);
});

test("B7：family-nav 在長線／短線頁把過長的查個股提示字縮短", () => {
  const input = { placeholder: "查個股：代號或名稱，如 2330、台積電" };
  const doc = {
    readyState: "complete",
    getElementById: () => null,
    querySelector: (sel) => (sel === "#lookup input[type='search']" ? input : null),
  };
  const sb = { window: {}, document: doc };
  sb.window = sb;
  vm.runInNewContext(read("site/family/stocks/family-nav.js"), sb);
  assert.ok(input.placeholder.length <= 12, input.placeholder);
});

test("F3：mergeStocks 合併持股與關注清單並去重", () => {
  const sb = loadFamilyCore();
  const merged = sb.FamilyStockCore.mergeStocks(
    [{ code: "9901", price: 80, shares: 2000 }, { code: "9905", price: 50, shares: 1000 }],
    ["9901", "9902", "9901", "9903"]
  );
  assert.deepEqual(
    Array.from(merged, (x) => x.code + ":" + (x.hold ? "1" : "0")),
    ["9901:1", "9902:0", "9903:0", "9905:1"]
  );
});

test("F4：buildStatusItems 合併到價提醒與訊號為統一白話項目，且不含成本／賺賠字樣", () => {
  const sb = loadFamilyCore();
  const H = sb.HoldingsCore;
  const holdings = [
    { id: "h1", code: "9901", name: "範例半導體", price: 80, shares: 2000, rules: { tp: 90, sl: 75, ma: null } },
  ];
  const watch = ["9901", "9902", "9903"];
  const alerts = { items: { h1: { kind: "tp", sig: H.ruleSig(holdings[0]), at: "2026-12-24T10:12:00", price: 90 } } };
  const signals = {
    items: [
      { code: "9902", kind: "rb", d: "2026-12-24", n: "範例金融", p: 42.2, down: 5 },
      { code: "9903", kind: "up", d: "2026-12-24", n: "範例食品", p: 76.0 },
      { code: "9999", kind: "up", d: "2026-12-24", n: "未關注", p: 10 },
    ],
  };
  const byCode = {
    9901: { name: "範例半導體" },
    9902: { name: "範例金融" },
    9903: { name: "範例食品" },
  };
  const list = sb.FamilyStockCore.buildStatusItems(holdings, watch, alerts, signals, byCode, H, sb.StocksCore.fmt);
  assert.equal(list.length, 3);
  assert.equal(list[0].label, "到價提醒");
  assert.match(list[0].title, /範例半導體漲到你設的 90 元了/);
  assert.equal(list[1].label, "可能止跌");
  assert.equal(list[2].label, "走勢轉強");
  const allText = JSON.stringify(list);
  assert.doesNotMatch(allText, /買在|成本|賺|賠|張/);
});

test("F5：buildExdivItems 依日期排序、算出最後買進持有日，並過濾已過期或超過 30 天的除息", () => {
  const sb = loadFamilyCore();
  const merged = [{ code: "9902" }, { code: "9901" }, { code: "9903" }, { code: "9904" }, { code: "9905" }];
  const byCode = {
    9901: { name: "範例半導體", exdiv: { d: "2026-12-30", k: "息", cash: 1.9 } },
    9902: { name: "範例金融", exdiv: { d: "2027-01-04", k: "息", cash: 1.2 } }, // 1/4 週一 -> 前一個交易日 1/1 週五
    9903: { name: "範例食品" },
    9904: { name: "已過期", exdiv: { d: "2026-12-10", k: "息", cash: 1.0 } },
    9905: { name: "太遠", exdiv: { d: "2027-02-15", k: "息", cash: 2.0 } },
  };
  const list = sb.FamilyStockCore.buildExdivItems(merged, byCode, sb.StocksExdiv, "2026-12-25");
  assert.equal(list.length, 2);
  assert.equal(list[0].code, "9901");
  assert.match(list[0].main, /範例半導體 12\/30 配息，每股 1\.9 元/);
  assert.match(list[0].sub, /12\/29 收盤時還持有才領得到/);
  assert.equal(list[1].code, "9902");
  assert.match(list[1].sub, /1\/1 收盤時還持有才領得到/);
});

test("QA 修正：跳空觸發顯示設定的停利停損價、個股頁改傳 onEdit 不重插持股卡、頁尾 box-sizing 與 .fam-more 44px", () => {
  const sb = loadFamilyCore();
  const H = sb.HoldingsCore;
  const h1 = { id: "h1", code: "9901", name: "範例半導體", price: 80, shares: 2000, rules: { tp: 90, sl: 75, ma: null } };
  const h2 = { id: "h2", code: "9902", name: "範例金融", price: 45, shares: 1000, rules: { tp: 50, sl: 40, ma: null } };
  const alerts = {
    items: {
      h1: { kind: "tp", sig: H.ruleSig(h1), at: "2026-12-24T10:12:00", price: 90.5 },
      h2: { kind: "sl", sig: H.ruleSig(h2), at: "2026-12-24T10:15:00", price: 39.4 },
    },
  };
  const list = sb.FamilyStockCore.buildStatusItems([h1, h2], ["9901", "9902"], alerts, { items: [] }, {}, H, sb.StocksCore.fmt);
  assert.match(list[0].title, /漲到 90\.5 元了（已達停利價 90 元）/);
  assert.match(list[1].title, /跌到 39\.4 元了（已達停損價 40 元）/);

  const js = read("site/family/stocks/family.js");
  assert.match(js, /onEdit:\s*holds\.length\s*>\s*1/);
  assert.doesNotMatch(js, /fam-detail-hold/);
  assert.doesNotMatch(js, /\balert:\s*H\.fired/);

  const css = read("site/family/stocks/family.css");
  assert.match(css, /\.fam-disc\s*\{[^}]*box-sizing:\s*border-box/);
  assert.doesNotMatch(css, /\.fam-detail-hold/);
  assert.doesNotMatch(css, /\.fam-more\s*\{[^}]*min-height:\s*36px/);
});

test("S-小修：只有漲跌幅時由 HoldingsCore.change 補算漲跌元，兩者都沒有才 null；同代號兩筆買進合併總張數與成本", () => {
  const sb = loadFamilyCore();
  const H = sb.HoldingsCore;
  const quotes = { at: "2026-12-25T10:15:00", items: { 9901: { p: 90, pct: 2.27 } } };
  const c1 = sb.FamilyStockCore.rowChange("9901", { close: 88, chg: 0, chg_pct: 0 }, quotes, "2026-12-24", H);
  assert.equal(c1.pct, 2.27);
  assert.equal(c1.chg, 2);
  const c2 = sb.FamilyStockCore.rowChange("9903", { close: 76, chg: null, chg_pct: -1.5 }, quotes, "2026-12-24", H);
  assert.equal(c2.chg, null);
  assert.equal(c2.pct, -1.5);
  const c3 = sb.FamilyStockCore.rowChange("9904", { close: 50, chg: null, chg_pct: null }, quotes, "2026-12-24", H);
  assert.deepEqual({ chg: c3.chg, pct: c3.pct }, { chg: null, pct: null });

  const lots = [
    { id: "h1", code: "9901", price: 80, shares: 2000 },
    { id: "h1b", code: "9901", price: 85, shares: 1000 },
  ];
  const merged = sb.FamilyStockCore.mergeStocks(lots, ["9901"]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].holds.length, 2);
  const agg = sb.FamilyStockCore.combineHoldings(merged[0].holds);
  assert.equal(agg.shares, 3000);
  const pl = H.pl(agg, 90);
  assert.equal(pl.cost, 245000);
  assert.equal(pl.amt, 25000);
});

test("資料時間：休市日抓到的還是上個交易日的價格，要寫收盤日不寫盤中", () => {
  const f = loadFamilyCore().FamilyStockCore.headerTimeText;
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const by = { 9901: { close: 88, chg: 1.5 }, 9902: { close: 42, chg: 0 } };
  const same = { 9901: { p: 88, chg: 1.5 }, 9902: { p: 42, chg: 0 } };
  assert.equal(f({ at: today + "T13:30:00", items: same }, "2020-12-24", by), "12/24 收盤（今天休市）");
  assert.equal(f({ at: today + "T09:05:00", items: same }, "2020-12-24", by), "12/24 收盤");
  assert.equal(f({ at: "2020-12-25T13:30:00", items: same }, "2020-12-24", by), "12/24 收盤"); // 不是今天就不說今天
  assert.equal(f({ at: today + "T10:15:00", items: { ...same, 9901: { p: 90, chg: 2 } } }, "2020-12-24", by), "盤中 10:15 更新");
  assert.equal(f({ at: today + "T10:15:00", items: { 9902: { p: 42, chg: 0 } } }, "2020-12-24", by), "盤中 10:15 更新");
  assert.equal(f({ at: "2020-12-24T13:30:00", items: same }, "2020-12-24", by), "12/24 收盤");
});

test("家人版開個股詳細頁時傳入 dayChg，與盤中漲跌一致", () => {
  const js = read("site/family/stocks/family.js");
  assert.match(js, /function openStock[\s\S]*rowChange\(code,\s*s,\s*S\.user\.quotes,\s*md\(\),\s*H\)/);
  assert.match(js, /StocksDetail\.open\(\{[\s\S]*dayChg:\s*c && \(c\.pct != null \? c\.pct : c\.chg\)/);
});
