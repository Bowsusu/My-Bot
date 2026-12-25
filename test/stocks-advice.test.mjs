// 台股「現在該怎麼辦」白話說明（site/apps/stocks/common/stocks-advice.js）：一句話總結、三情境、常見錯誤、價格尺。全部離線、假資料。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const sb = { window: {} };
vm.runInNewContext(read("site/apps/stocks/common/stocks-core.js"), sb);
vm.runInNewContext(read("site/apps/stocks/common/stocks-advice.js"), sb);
const C = sb.window.StocksCore, A = sb.window.StocksAdvice;

const lv = (o) => ({ kind: "長線", entry: [95, 100], tp: 120, sl: 88, gap: 0, basis: { entry: "", tp: "", sl: "" }, ...o });
const mk = (o) => ({ code: "1234", name: "測試", close: 98, ma20: 97, ma60: 96, r5: 1, trend: "上升", lv_long: lv(), lv_short: lv({ kind: "短線" }), ...o });
const allText = (sc) => [sc.hold, sc.enter, sc.exit].flatMap((x) => x.lines).join("");

// 不可以有像叫人買的話（Bow 12-17）
const BANNED = /可以考慮進場|建議買|建議進場|買進訊號|現在買|值得買|會上漲|保證/;

test("一句話總結：偏弱、跌破停損、追高、區間內", () => {
  assert.equal(A.summary(mk({ trend: "下跌" }), "long").text, "目前偏弱，先觀察");
  assert.equal(A.summary(mk({ trend: "下跌" }), "long").tone, "down");
  assert.match(A.summary(mk({ close: 85 }), "long").text, /跌破參考停損/);
  assert.match(A.summary(mk({ r5: 9 }), "long").text, /小心追高/);
  assert.match(A.summary(mk({ trend: "盤整" }), "long").text, /參考區間內/);
  assert.match(A.summary(mk({ lv_long: lv({ gap: 8 }) }), "long").text, /別追高/);
  assert.match(A.summary(mk({ lv_long: null, trend: null }), "long").text, /資料還不夠/);
});

test("三情境：每段都有內容，沒有叫人買的字眼", () => {
  for (const t of ["上升", "盤整", "下跌", "剛轉強", "剛轉弱", null]) {
    for (const g of [-6, 0, 8]) {
      for (const side of ["long", "short"]) {
        const s = mk({ trend: t, lv_long: lv({ gap: g }), lv_short: lv({ gap: g, kind: "短線" }), r5: g });
        const sc = A.scenarios(s, side, null);
        for (const k of ["hold", "enter", "exit"]) assert.ok(sc[k].lines.length >= 1, k);
        assert.doesNotMatch(allText(sc), BANNED);
        assert.doesNotMatch(A.summary(s, side).text, BANNED);
      }
    }
  }
});

test("持有中：用自己設的停損停利，並算出賺賠", () => {
  const sc = A.scenarios(mk({ trend: "下跌", close: 92 }), "long", { price: 100, shares: 1000, rules: { sl: 90, tp: 130 } });
  assert.equal(sc.held, true);
  assert.equal(sc.ref.sl, 90);
  assert.equal(sc.ref.slMine, true);
  assert.match(allText(sc), /你設的停損 90/);
  assert.match(allText(sc), /你設的停利 130/);
  assert.match(sc.hold.lines.join(""), /賠約 8/);
  assert.doesNotMatch(sc.hold.lines.join(""), /如果現在有賺/);   // 已知在賠就不說「如果有賺」
});

test("跌破停損：持股中提醒別凹單，想進倉要等止跌", () => {
  const sc = A.scenarios(mk({ close: 85 }), "long", null);
  assert.match(sc.hold.lines[0], /凹單/);
  assert.match(sc.enter.lines[0], /不再創新低/);
  assert.deepEqual([...A.mistakes(mk({ close: 85 }), "long").map((m) => m.id)], ["catch", "hold", "one"]);
});

test("想進倉：在區間內提到分批、不要一次買滿；區間上方提醒別追高", () => {
  assert.match(A.scenarios(mk({}), "long").enter.lines[0], /分批.*不要一次買滿/);
  assert.match(A.scenarios(mk({ lv_long: lv({ gap: 6 }) }), "long").enter.lines[0], /高約 6/);
  assert.match(A.scenarios(mk({ lv_long: null }), "long").enter.lines[0], /資料還不夠/);
});

test("價格尺：位置都在 0～100% 且順序正確", () => {
  const l = A.ladder(mk({}), "long");
  for (const v of Object.values(l.pos)) assert.ok(v >= 0 && v <= 100);
  assert.ok(l.pos.sl < l.pos.e0 && l.pos.e0 < l.pos.e1 && l.pos.e1 < l.pos.tp);
  assert.equal(A.ladder(mk({ lv_long: null }), "long"), null);
});

test("每個「?」名詞都有生活化例子；導覽 3 步", () => {
  for (const k of Object.keys(C.GLOSSARY)) assert.ok(A.EXAMPLES[k], "缺例子：" + k);
  for (const k of Object.keys(A.EXTRA_GLOSSARY)) assert.ok(A.EXAMPLES[k], "缺例子：" + k);
  assert.equal(A.TOUR.length, 3);
});

test("S13 短線漲／長線弱白話銜接：當日上漲但趨勢偏弱時說清楚不矛盾", () => {
  const upWeak = mk({ trend: "下跌", chg_pct: 2.7 });
  assert.equal(A.summary(upWeak, "long").text, "今天有漲，但長線趨勢還沒轉強");
  assert.equal(A.summary(upWeak, "short").text, "今天有漲，但短線趨勢還沒轉強");
  assert.equal(A.summary(mk({ trend: "剛轉弱", chg_pct: 1.5 }), "long").text, "今天有漲，但剛跌破季線，長線趨勢還沒轉強");
  // 盤中反彈（第 4 參數）優先於昨日收盤漲跌
  assert.equal(A.summary(mk({ trend: "下跌", chg_pct: -1 }), "long", null, 2.7).text, "今天有漲，但長線趨勢還沒轉強");
  assert.doesNotMatch(A.summary(upWeak, "long").text, BANNED);
  const sc = A.scenarios(upWeak, "long", null);
  assert.match(sc.hold.lines[0], /今天雖然有漲.*長線趨勢還沒轉強/);
  assert.doesNotMatch(allText(sc), BANNED);
});

test("S14 家人版新手導覽改用頁面內提示，不建遮罩蓋住清單", () => {
  const tourSrc = read("site/apps/stocks/common/stocks-tour.js");
  assert.match(tourSrc, /hasAttribute\("data-tech"\)/);
  assert.match(tourSrc, /showInline/);
  assert.match(tourSrc, /stocksTourInline/);
});
