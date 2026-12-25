// 股票總覽（Bow 版）：漲跌來源、配息欄、「今天要注意」、分頁與舊網址轉址、個股頁家人版收起。全部離線、假資料。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";

const site = new URL("../site/apps/stocks/", import.meta.url);
const read = (p) => readFileSync(new URL(p, site), "utf8");
const sb = { window: {} };
for (const f of ["stocks-exdiv.js", "stocks-divhist.js", "holdings-core.js"]) vm.runInNewContext(read("common/" + f), sb);
const H = sb.window.HoldingsCore;
const plain = (x) => JSON.parse(JSON.stringify(x));

test("漲跌：盤中比快照新用盤中，沒有漲跌元就由百分比回推；否則用收盤", () => {
  const s = { close: 88.5, chg: 1.5, chg_pct: 1.72 };
  assert.deepEqual(plain(H.change("9901", s, null, "2026-12-24")), { chg: 1.5, pct: 1.72 });
  const q = (it, d) => ({ at: d + "T10:00:00", items: { 9901: it } });
  assert.deepEqual(plain(H.change("9901", s, q({ p: 90, pct: -1 }, "2026-12-24"), "2026-12-24")), { chg: 1.5, pct: 1.72 }, "同一天用收盤");
  assert.deepEqual(plain(H.change("9901", s, q({ p: 99, pct: -1 }, "2026-12-25"), "2026-12-24")), { chg: -1, pct: -1 });
  assert.deepEqual(plain(H.change("9999", undefined, null, "2026-12-24")), { chg: null, pct: null });
});

test("配息欄：30 天內除息優先，過期或太遠就用上次配息，都沒有是 null", () => {
  const divh = { d: "2026-08-20", k: "息", c: 3, v: 3 }, ex = (d) => ({ exdiv: { d, k: "息", cash: 1.9 }, divh });
  assert.deepEqual(plain(H.dividend(ex("2026-12-30"), "2026-12-24")), { kind: "soon", text: "12/30 除息 1.9 元" });
  assert.equal(H.dividend(ex("2026-12-24"), "2026-12-24").kind, "soon", "當天也算");
  assert.deepEqual(plain(H.dividend(ex("2026-12-23"), "2026-12-24")), { kind: "last", text: "上次 8/20 配 3 元" });
  assert.equal(H.dividend(ex("2027-01-24"), "2026-12-24").kind, "last", "31 天後");
  assert.equal(H.dividend({ divh: { d: "2026-08-20", k: "權", v: 1 } }, "2026-12-24").text, "上次 8/20 配股");
  assert.equal(H.dividend({}, "2026-12-24"), null);
  assert.equal(H.dividend(undefined, "2026-12-24"), null);
});

test("今天要注意：已觸發依種類計數、改過規則就不算、同一檔除息只算一次", () => {
  const h = (id, code, rules) => ({ id, code, price: 80, shares: 1000, rules });
  const a = h("a", "9901", { tp: 90, sl: null, ma: null }), b = h("b", "9903", { tp: null, sl: 70, ma: null }), c = h("c", "9902", { tp: null, sl: null, ma: 60 });
  const alerts = { items: { a: { kind: "tp", sig: H.ruleSig(a) }, b: { kind: "sl", sig: "舊規則" }, c: { kind: "ma", sig: H.ruleSig(c) } } };
  const by = { 9901: { exdiv: { d: "2026-12-30", k: "息", cash: 1.9 } } };
  assert.deepEqual(plain(H.attention([a, b, c], alerts, ["9901", "9902"], by, "2026-12-24")).map((x) => x.text), ["已觸發停利 1", "已觸發跌破均線 1", "30 天內除息 1"]);
  assert.equal(H.firedText(a, alerts.items.a), "已觸發停利 90");
  assert.equal(H.firedText(c, alerts.items.c), "已觸發跌破季線");
  assert.equal(H.attention([], null, [], {}, "2026-12-24").length, 0);
});

test("分頁是總覽／長線選股／短線選股；舊持股、關注網址轉到總覽並帶著 ?add=", () => {
  const nav = read("common/nav.js");
  assert.match(nav, /\["overview", "總覽", "\/apps\/stocks\/"\]/);
  assert.doesNotMatch(nav, /stocks\/(holdings|watch)\//);
  for (const [f, from, want] of [["holdings", { search: "?add=9901&h=short", hash: "" }, "/apps/stocks/?add=9901&h=short"], ["watch", { search: "", hash: "" }, "/apps/stocks/#watch"]]) {
    let to = "";
    vm.runInNewContext(read(f + "/index.html").match(/<script[^>]*>([^<]+)<\/script[^>]*>/i)[1], { location: { ...from, replace: (u) => { to = u; } } });
    assert.equal(to, want);
  }
  for (const m of read("index.html").matchAll(/(?:src|href)="(\/apps\/stocks\/[^"]+\.(?:js|css))"/g)) assert.ok(existsSync(new URL(".." + m[1].slice(5), site)), m[1]);
});

test("總覽持股空狀態說明、按鈕加大與大盤/長頸鹿預載、文案銜接", () => {
  const html = read("index.html");
  assert.match(html, /id="addBtn"[^>]*>＋ 記錄持股</);
  assert.match(html, /\/office\/chars\/gf-/);
  assert.match(html, /\/office\/chars\/anim\/gf-/);
  const longHtml = read("long/index.html");
  assert.match(longHtml, /\/office\/chars\/gf-/);
  assert.match(longHtml, /\/office\/chars\/anim\/gf-/);
  const ov = read("overview.js");
  assert.match(ov, /持股需手動記錄，不會自動同步券商/);
  assert.match(ov, /ov-empty-cta/);
  assert.match(ov, /A\.summary\(s,\s*"long",\s*np && np\.p,\s*c &&/);
});

test("個股詳細頁收到 dayChg 後，盤中翻紅與總覽文案一致", () => {
  const mkNode = (tag) => {
    const kids = [];
    return {
      tagName: tag, className: "", id: "", hidden: false, type: "", href: "", textContent: "",
      style: {}, children: kids, childNodes: kids,
      setAttribute() {}, addEventListener() {}, focus() {}, remove() {},
      appendChild(c) { if (c) kids.push(c); return c; },
      insertBefore(c) { kids.unshift(c); return c; },
    };
  };
  const textOf = (n) => (n.textContent || "") + (n.children || []).map(textOf).join("");
  const findAll = (n, cls, out = []) => {
    if (String(n.className || "").split(/\s+/).includes(cls)) out.push(n);
    for (const c of n.children || []) findAll(c, cls, out);
    return out;
  };
  const body = [];
  const doc = {
    createElement: mkNode,
    createTextNode: (t) => ({ textContent: String(t), children: [] }),
    documentElement: { hasAttribute: () => false, classList: { add() {}, remove() {} } },
    body: { appendChild: (n) => body.push(n) },
    activeElement: null,
    addEventListener() {},
  };
  const ds = {
    window: undefined, document: doc,
    history: { pushState() {}, back() {}, state: null },
    addEventListener() {}, removeEventListener() {},
  };
  ds.window = ds;
  vm.runInNewContext(read("common/stocks-core.js"), ds);
  vm.runInNewContext(read("common/stocks-advice.js"), ds);
  ds.StocksUI = {
    el: (tag, cls, txt) => { const e = mkNode(tag); if (cls) e.className = cls; if (txt != null) e.textContent = String(txt); return e; },
    add: (p, ...args) => { for (const a of args) if (a) p.appendChild(a); return p; },
    help: () => mkNode("span"), chg: () => mkNode("div"), label: () => mkNode("span"),
    trendBox: () => mkNode("div"), levelBox: () => mkNode("div"), scoreBox: () => mkNode("div"), stat: () => mkNode("div"),
  };
  vm.runInNewContext(read("common/stocks-detail.js"), ds);

  const s = {
    code: "1234", name: "測試股", mkt: "上市", close: 100, chg: -1, chg_pct: -1,
    ma20: 105, ma60: 110, r5: -1, trend: "下跌",
    lv_long: { kind: "長線", entry: [90, 95], tp: 120, sl: 85, gap: 5 },
  };
  ds.StocksDetail.open({ r: { s }, side: "long", px: 102, dayChg: 2.5 });
  const wrap = body[body.length - 1];
  assert.match(textOf(findAll(wrap, "sd-sum")[0]), /今天有漲，但長線趨勢還沒轉強/);
  assert.match(textOf(findAll(wrap, "hold")[0]), /今天雖然有漲.*長線趨勢還沒轉強/);

  ds.StocksDetail.open({ r: { s }, side: "long", px: 100 });
  const wrap2 = body[body.length - 1];
  assert.match(textOf(findAll(wrap2, "sd-sum")[0]), /目前偏弱，先觀察/);

  const ov = read("overview.js");
  assert.match(ov, /openDetail[\s\S]*H\.change\(s\.code,\s*s,\s*S\.quotes,\s*mdate\(\)\)/);
  assert.match(ov, /StocksDetail\.open\(\{[\s\S]*dayChg:/);
});

test("資料時間：用共用的 timeText，只看自己的持股＋關注；後半句寫交易日才更新", () => {
  const ov = read("overview.js");
  assert.match(ov, /S\.items\.map\(function \(h\) \{ return h\.code; \}\)\.concat\(S\.codes\)/);
  assert.match(ov, /H\.timeText\(S\.quotes, mdate\(\), S\.byCode, own\);/);
  assert.match(ov, /add\(\$\("when"\), el\("br"\), document\.createTextNode\("交易日盤中每 " \+ S\.every \+ " 分鐘更新"\)\)/);
});

test("股票看盤長頸鹿：預設用透明動畫版，減少動態改靜態，載不到自動隱藏", () => {
  const mk = (tag) => {
    let tc = "";
    const n = { tagName: tag, className: "", hidden: false, children: [], attrs: {}, listeners: {},
      get textContent() { return tc; },
      set textContent(v) { tc = String(v); if (!tc) n.children.length = 0; },
      setAttribute(k, v) { n.attrs[k] = String(v); },
      getAttribute(k) { return n.attrs[k] ?? null; },
      appendChild(c) { if (c) n.children.push(c); return c; },
      addEventListener(ev, fn) { (n.listeners[ev] ||= []).push(fn); } };
    return n;
  };
  const host = mk("div"); host.id = "stGiraffe";
  const doc = { readyState: "complete", createElement: mk, createTextNode: (t) => ({ textContent: String(t) }), getElementById: (id) => (id === "stGiraffe" ? host : null), addEventListener() {} };
  const nsb = { window: undefined, document: doc, Intl, Date };
  nsb.window = nsb;
  vm.runInNewContext(read("common/nav.js"), nsb);
  nsb.window.StocksMascot.set("work");
  const pic = host.children[0].children[0];
  assert.equal(pic.tagName, "picture");
  assert.equal(pic.children[0].media, "(prefers-reduced-motion: reduce)");
  assert.equal(pic.children[0].srcset, "/office/chars/gf-work.webp");
  assert.equal(pic.children[1].src, "/office/chars/anim/gf-work.webp");
  assert.equal(host.hidden, false);
  pic.children[1].listeners.error[0]();
  assert.equal(host.hidden, true);
});
