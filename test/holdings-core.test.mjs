// 我的持股純計算（site/apps/stocks/common/holdings-core.js）：規則簽章要和工作艙、私人電腦一致；現價、損益、已觸發判斷。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { ruleSig } from "../src/features/stocks-user.js";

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
