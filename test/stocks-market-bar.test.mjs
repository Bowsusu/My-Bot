// 大盤濾網文字（site/apps/stocks/common/stocks-market-bar.js）。全部離線、假資料。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const sb = { window: {} };
vm.runInNewContext(readFileSync(new URL("../site/apps/stocks/common/stocks-market-bar.js", import.meta.url), "utf8"), sb);
const M = sb.window.StocksMarketBar;

test("季線上、剛站回、跌破", () => {
  const up = M.describe({ close: 41540, chg: 250, chg_pct: 0.61, ma60: 39800, above: true, cross: null, below_days: 0 });
  assert.equal(up.tone, "up");
  assert.match(up.head, /大盤 41,540 ▲0\.6%/);
  assert.match(up.text, /季線（季線值 39,800）之上/);
  assert.match(M.describe({ close: 1, chg: 1, chg_pct: 1, ma60: 1, above: true, cross: "up" }).text, /剛站回/);
  const dn = M.describe({ close: 38267, chg: -500, chg_pct: -1.3, ma60: 39800, above: false, cross: null, below_days: 4 });
  assert.equal(dn.tone, "down");
  assert.match(dn.head, /▼1\.3%/);
  assert.match(dn.text, /已 4 天.*守好停損/);
  assert.doesNotMatch(dn.text + up.text, /可以考慮進場|建議買/);
  assert.equal(M.describe(null), null);
});

test("標明資料日期，數字寫清楚是季線值", () => {
  const x = { d: "2026-12-24", close: 38040.02, chg: 768.89, chg_pct: 2.06, ma60: 42644.99, above: false, cross: null, below_days: 39 };
  const r = M.describe(x);
  assert.equal(r.head, "大盤 38,040 ▲2.1%");
  assert.match(r.text, /^12\/24 收盤，大盤低於季線（季線值 42,645）已 39 天，/);
  assert.match(M.describe({ ...x, above: true }).text, /^12\/24 收盤，大盤在季線（季線值 42,645）之上/);
});
