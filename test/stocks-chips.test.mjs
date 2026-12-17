// 籌碼文字（site/apps/stocks/common/stocks-chips.js）。全部離線、假資料。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const sb = { window: {} };
vm.runInNewContext(readFileSync(new URL("../site/apps/stocks/common/stocks-chips.js", import.meta.url), "utf8"), sb);
const K = sb.window.StocksChips;

test("卡片一行：連買、賣超、融資增減、語氣", () => {
  const a = K.line({ f: 1200, t: 300, d: 0, fs: 3, ts: 1, m: 10200, mc: 200, s: 0, sc: 0 });
  assert.equal(a.text, "外資連 3 天買超、投信買超、融資增 2.0%");
  assert.equal(a.tone, "up");
  assert.equal(K.line({ f: -50, t: -10, fs: -2, ts: -1 }).tone, "down");
  assert.equal(K.line({ f: 0, t: 0 }).text, "法人沒有明顯買賣");
  assert.equal(K.line(null), null);
});

test("詳細頁：張數、萬張、提醒不代表漲跌", () => {
  const t = K.lines({ f: 25000, t: -300, d: 12, fs: 2, ts: -1, f5: 41000, m: 10300, mc: 300, s: 50, sc: -5 }).join("");
  assert.match(t, /外資買超 2.5 萬張，已連 2 天買；近 5 天合計買超 4.1 萬張/);
  assert.match(t, /投信賣超 300 張/);
  assert.match(t, /融資餘額 1.0 萬張，比前一天增加 300 張（3.0%）；借錢買的人變多/);
  assert.match(t, /不代表一定會漲/);
});
