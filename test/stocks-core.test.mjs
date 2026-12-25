// 台股頁共用計算（site/apps/stocks/common/stocks-core.js）：預算可買、篩選與符合度、白話文字不寫成預測。全部離線、假資料。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const sb = { window: {} };
vm.runInNewContext(read("site/apps/stocks/common/stocks-core.js"), sb);
const C = sb.window.StocksCore;

const base = { close: 100, chg: 1, chg_pct: 1, etf: false, dy: 6, pe: 12, pb: 1.2, volat: 1.2, vol5: 5_000_000, lots: 5000, ma20: 98, ma60: 97, r20: 2, r5: 1, vr: 1.0, trend: "上升" };
const mk = (o) => ({ code: "1234", name: "測試", ...base, ...o });

test("預算可買：整張、零股、買不起", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(C.affordable(100000, 36.2))), { lots: 2, odd: 0, cost: 72400, left: 27600 });
  const z = C.affordable(100000, 118.5);
  assert.equal(z.lots, 0);
  assert.equal(z.odd, 843);
  assert.equal(C.affordable(50, 100), null);
  assert.match(C.buyText(z), /零股/);
  assert.match(C.buyText(C.affordable(100000, 36.2)), /2 張/);
});

test("價格範圍與預算是硬條件；ETF 要勾「含 ETF」才列", () => {
  const stocks = [mk({ code: "A", close: 10 }), mk({ code: "B", close: 200 }), mk({ code: "C", close: 100 }), mk({ code: "0056", etf: true, close: 40 })];
  const p = { budget: 100000, pmin: 20, pmax: 150, chips: ["dividend"] };
  assert.deepEqual([...C.screen(stocks, p, "long").map((r) => r.s.code)], ["C"]);
  const withEtf = C.screen(stocks, { ...p, chips: ["dividend", "etf"] }, "long").map((r) => r.s.code);
  assert.ok(withEtf.includes("0056"));
  assert.deepEqual([...C.screen(stocks, { ...p, budget: 50 }, "long")], []);
});

test("符合度：條件達成比例；低於 60% 不列；有警示不給滿分", () => {
  const p = { budget: 1_000_000, chips: ["dividend", "cheap"] };
  const good = C.screen([mk({})], p, "long")[0];
  assert.equal(good.score, 100);
  const half = C.screen([mk({ pe: 40, pb: 3 })], p, "long");
  assert.deepEqual([...half], []);
  const odd = C.screen([mk({})], { ...p, budget: 50000 }, "long")[0];
  assert.equal(odd.score, 90);
  assert.ok(odd.checks.some((c) => c.label === "買不到整張"));
});

test("進階條件可以改門檻", () => {
  const s = [mk({ dy: 4.5 })];
  assert.equal(C.screen(s, { budget: 1e6, chips: ["dividend"] }, "long").length, 0);
  assert.equal(C.screen(s, { budget: 1e6, chips: ["dividend"], adv: { dy_min: 4 } }, "long").length, 1);
});

test("短線：熱門、站上月線、5 天漲太多要警示；不含 ETF", () => {
  const s = [mk({ code: "X", vr: 2.3, cross20: true, r5: 9 }), mk({ code: "0050", etf: true, vr: 3, cross20: true })];
  const r = C.screen(s, { budget: 1e6, chips: ["hot", "cross"] }, "short");
  assert.deepEqual([...r.map((x) => x.s.code)], ["X"]);
  assert.ok(r[0].checks.some((c) => c.warn && /5 天已漲/.test(c.label)));
  assert.equal(r[0].score, 90);
});

test("白話文字：不出現保證、一定、預測會漲這類字", () => {
  const s = mk({ tend: { bias: "偏多", n: 21, up: 13, few: false } });
  const all = [C.statusText(s, "long"), C.tendText(s.tend), C.whyText(s, "long", [{ label: "配息穩", ok: true }]), C.riskText(s, "short"),
    ...Object.values(C.GLOSSARY)].join("\n");
  assert.doesNotMatch(all, /(?<!不)保證(會|獲利|賺)|(?<!不)一定會|穩賺|必漲/);
  assert.match(C.tendText(s.tend), /21 次.*13 次（62%）/);
  assert.match(C.tendText({ n: 0 }), /不判斷/);
  assert.match(C.GLOSSARY["符合度"], /不是會漲的機率/);
});

test("參考價位說明：在區間上方／下方／內", () => {
  assert.match(C.levelNote({ kind: "長線", gap: 3 }), /上方 \+3/);
  assert.match(C.levelNote({ kind: "短線", gap: -2.5 }), /下方 -2.5/);
  assert.match(C.levelNote({ kind: "長線", gap: 0 }), /區間內/);
});

test("台股頁畫面不用 innerHTML", () => {
  for (const f of ["stocks-ui.js", "screen-page.js", "nav.js", "stocks-data.js"]) assert.doesNotMatch(read("site/apps/stocks/common/" + f), /innerHTML/);
});

test("短線頁：檔案存在、載入共用程式、有短線風險提醒", async () => {
  const fs = await import("node:fs");
  const html = fs.readFileSync(new URL("../site/apps/stocks/short/index.html", import.meta.url), "utf8");
  assert.match(html, /data-tab="stock"/);
  assert.match(html, /短線風險高/);
  assert.match(html, /screen-page\.js/);
  const js = fs.readFileSync(new URL("../site/apps/stocks/short/short.js", import.meta.url), "utf8");
  assert.match(js, /side: "short"/);
});

test("查個股 evaluate：不在清單也算出卡片，並列出白話原因", () => {
  const preset = { budget: 100000, pmin: 20, pmax: 150, chips: ["dividend"] };
  const r = C.evaluate(mk({ close: 2020 }), preset, "long");
  assert.ok(r);
  assert.ok(r.outside.some((t) => /高於你設的最高股價 150/.test(t)));
  const etf = C.evaluate(mk({ etf: true }), preset, "long");
  assert.ok(etf.outside.some((t) => /含 ETF/.test(t)));
  assert.ok(C.evaluate(mk({ etf: true }), preset, "short").outside.some((t) => /只列個股/.test(t)));
  assert.ok(C.evaluate(mk({ close: 999999 }), { budget: 100 }, "long").outside.some((t) => /1 股都買不到/.test(t)));
  assert.equal(C.evaluate(mk({ close: 0 }), preset, "long"), null);
  assert.match(C.whyText(mk({}), "long", [], ["x"]), /都還沒達到/);
});

test("查個股 find：代號完全相同優先，名稱開頭依成交量排序，最多 8 檔", () => {
  const list = [mk({ code: "0050", name: "元大台灣50", lots: 10 }), mk({ code: "2330", name: "台積電", lots: 900 }),
    mk({ code: "2308", name: "台達電", lots: 50 }), mk({ code: "1101", name: "台泥", lots: 300 }), mk({ code: "9999", name: "新台幣", lots: 1 })];
  assert.equal(C.find(list, "2330")[0].name, "台積電");
  assert.equal(C.find(list, " 台積電 ").length, 1);
  assert.deepEqual(C.find(list, "台").map((s) => s.code), ["2330", "1101", "2308", "0050", "9999"]);
  assert.deepEqual(C.find(list, "23").map((s) => s.code), ["2330", "2308"]);
  assert.equal(C.find(list, "").length, 0);
  assert.equal(C.find(Array.from({ length: 20 }, (_, i) => mk({ code: "1" + i, name: "台" + i })), "台").length, 8);
});

test("本益比／殖利率資料日期不同時顯示小字，相同或缺漏時不顯示", () => {
  assert.equal(C.valuationNote(null), "");
  assert.equal(C.valuationNote({ date: "2026-12-25" }), "");
  assert.equal(C.valuationNote({ date: "2026-12-25", valuation_date: { 上市: "2026-12-25", 上櫃: "2026-12-25" } }), "");
  assert.equal(C.valuationNote({ date: "2026-12-25", valuation_date: { 上市: "2026-12-24", 上櫃: "2026-12-24" } }), "本益比、殖利率為 12/24 資料");
  const mixed = { date: "2026-12-25", valuation_date: { 上市: "2026-12-24", 上櫃: "2026-12-25" } };
  assert.equal(C.valuationNote(mixed), "本益比、殖利率為 上市 12/24 資料");
  assert.equal(C.valuationNote(mixed, "上市"), "本益比、殖利率為 12/24 資料");
  assert.equal(C.valuationNote(mixed, "上櫃"), "");
  assert.equal(C.valuationNote({ date: "2026-12-25", valuation_date: "2026-12-24" }), "本益比、殖利率為 12/24 資料");
  assert.equal(C.valuationNote({ date: "2026-12-25", valuation_date: "2026-12-25" }), "");
});

test("長線頁 long.js：valuation_date 與快照日不同時，設定區與個股統計皆加上資料日期小字", () => {
  const mkEl = (tag, cls, txt) => {
    const kids = [];
    const node = {
      tagName: tag, className: cls || "", textContent: txt == null ? "" : String(txt),
      children: kids, parentNode: null, nextSibling: null,
      appendChild(c) {
        c.parentNode = node;
        if (kids.length) kids[kids.length - 1].nextSibling = c;
        c.nextSibling = null;
        kids.push(c);
        return c;
      },
      insertBefore(c, ref) {
        c.parentNode = node;
        const i = ref ? kids.indexOf(ref) : -1;
        if (i >= 0) kids.splice(i, 0, c); else kids.push(c);
        kids.forEach((k, idx) => { k.nextSibling = kids[idx + 1] || null; });
        return c;
      },
      remove() {
        if (!node.parentNode) return;
        const arr = node.parentNode.children;
        const i = arr.indexOf(node);
        if (i >= 0) arr.splice(i, 1);
        arr.forEach((k, idx) => { k.nextSibling = arr[idx + 1] || null; });
        node.parentNode = null;
      },
      querySelector(sel) {
        const clsName = sel.replace(/^\./, "");
        return kids.find((k) => String(k.className).split(/\s+/).includes(clsName)) || null;
      },
    };
    return node;
  };

  let curGrid = null;
  const ctx = {
    window: undefined,
    document: { querySelector: (sel) => (sel === ".sd-wrap .sd-more .st-stats" ? curGrid : null) },
    StocksUI: {
      el: mkEl,
      settings(host) { host.children.length = 0; host.appendChild(mkEl("details", "st-adv")); },
    },
    StocksDetail: {
      open() {
        const more = mkEl("section", "sd-more");
        curGrid = mkEl("div", "st-stats");
        more.appendChild(curGrid);
        more.appendChild(mkEl("p", "st-p"));
      },
    },
    StocksScreenPage: { start() {} },
    StocksLastMarket: { date: "2026-12-25", valuation_date: { 上市: "2026-12-24", 上櫃: "2026-12-24" } },
  };
  ctx.window = ctx;
  vm.runInNewContext(read("site/apps/stocks/common/stocks-core.js"), ctx);
  vm.runInNewContext(read("site/apps/stocks/long/long.js"), ctx);

  const host = mkEl("section");
  ctx.StocksUI.settings(host);
  assert.equal(host.children.length, 2);
  assert.equal(host.children[1].className, "st-note st-valdate");
  assert.equal(host.children[1].textContent, "本益比、殖利率為 12/24 資料");

  ctx.StocksDetail.open({ r: { s: { code: "2330", mkt: "上市", etf: false } } });
  assert.equal(curGrid.nextSibling.className, "st-note st-valdate");
  assert.equal(curGrid.nextSibling.textContent, "本益比、殖利率為 12/24 資料");

  ctx.StocksDetail.open({ r: { s: { code: "0050", mkt: "上市", etf: true } } });
  assert.equal(curGrid.nextSibling.className, "st-p");

  ctx.StocksLastMarket = { date: "2026-12-25", valuation_date: { 上市: "2026-12-25", 上櫃: "2026-12-25" } };
  ctx.StocksUI.settings(host);
  assert.equal(host.children.length, 1);
  ctx.StocksDetail.open({ r: { s: { code: "2330", mkt: "上市", etf: false } } });
  assert.equal(curGrid.nextSibling.className, "st-p");
});
