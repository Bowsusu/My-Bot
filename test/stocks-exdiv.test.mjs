// 除權息文字（site/apps/stocks/common/stocks-exdiv.js）：卡片標籤、詳細頁說明、前一個交易日。全部離線、假資料。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const sb = { window: {} };
vm.runInNewContext(readFileSync(new URL("../site/apps/stocks/common/stocks-exdiv.js", import.meta.url), "utf8"), sb);
const X = sb.window.StocksExdiv;

test("卡片標籤", () => {
  assert.equal(X.tag({ d: "2026-12-30", k: "息", cash: 1.9 }), "12/30 除息 1.9 元");
  assert.equal(X.tag({ d: "2026-12-22", k: "權", sub: true }), "12/22 除權");
  assert.equal(X.tag(null), "");
});

test("前一個交易日跳過週末", () => {
  assert.equal(X.prevWeekday("2026-12-21"), "2026-12-18");
  assert.equal(X.prevWeekday("2026-12-30"), "2026-12-29");
});

test("說明：不是真的跌、可領金額、何時要持有、待公告、現增", () => {
  const t = X.lines({ d: "2026-12-21", k: "息", cash: 1.8 }, 2000).join("");
  assert.match(t, /不是真的跌/);
  assert.match(t, /約可領 3,600 元/);
  assert.match(t, /12\/18（五）收盤時還持有/);
  assert.match(X.lines({ d: "2027-01-04", k: "息" }).join(""), /還沒公告/);
  const s = X.lines({ d: "2026-12-22", k: "權", sub: true }).join("");
  assert.match(s, /現金增資/);
  assert.doesNotMatch(s, /還沒公告/);
});
