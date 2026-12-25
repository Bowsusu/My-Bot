// 手機底部分頁列（site/tabbar.js）與「今天」頁的掛載。全部離線、假資料。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const sandbox = { window: {} };
vm.runInNewContext(read("site/tabbar.js"), sandbox);
const { current, badgeText, TABS } = sandbox.window.CockpitTabbar;

test("七個分頁，順序固定，連結只用 https，股票連到總覽", () => {
  assert.deepEqual([...TABS.map((t) => t.label)], ["今天", "行程", "加班", "報帳", "股票", "辦公室", "更多"]);
  for (const t of TABS) assert.match(t.href, /^https:\/\//);
  assert.equal(TABS.find((t) => t.id === "stock")?.href, "https://bowsuuse.com/apps/stocks/");
});

test("目前分頁：data-tab 優先，否則看網址", () => {
  assert.equal(current("ot", "bowsuuse.com", "/apps/today/"), "ot");
  assert.equal(current("", "bowsuuse.com", "/apps/today/"), "today");
  assert.equal(current(null, "diary-bot.n91207.workers.dev", "/"), "diary");
  assert.equal(current(null, "diary-bot.n91207.workers.dev", "/overtime"), "ot");
  assert.equal(current(null, "bowsuuse.com", "/diary/"), "diary");
  assert.equal(current(null, "bowsuuse.com", "/diary/overtime"), "ot");
  assert.equal(current(null, "diary-bot.n91207.workers.dev", "/expense"), "expense");
  assert.equal(current(null, "bowsuuse.com", "/diary/expense"), "expense");
  assert.equal(current(null, "bowsuuse.com", "/"), "office");
  assert.equal(current(null, "bowsuuse.com", "/apps/health/"), "more");
  assert.equal(current(null, "bowsuuse.com", "/apps/more/"), "more");
  assert.equal(current(null, "bowsuuse.com", "/apps/stocks/"), "stock");
  assert.equal(current(null, "bowsuuse.com", "/apps/stocks/long/"), "stock");
  assert.equal(current("亂寫", "bowsuuse.com", "/apps/other/"), "");
});

test("角標：只有正整數才顯示，超過 9 顯示 9+", () => {
  assert.equal(badgeText(0), "");
  assert.equal(badgeText(-2), "");
  assert.equal(badgeText("abc"), "");
  assert.equal(badgeText(3), "3");
  assert.equal(badgeText(12), "9+");
});

test("分頁列只寫 textContent，不用 innerHTML", () => {
  assert.doesNotMatch(read("site/tabbar.js"), /innerHTML/);
});

test("今天、首頁、服務狀態、排程頁都有載入分頁列；離線外殼也快取它", () => {
  for (const p of ["site/apps/today/index.html", "site/index.html", "site/apps/health/index.html", "site/apps/tasks/index.html"]) {
    const h = read(p);
    assert.match(h, /href="\/tabbar\.css"/, p);
    assert.match(h, /src="\/tabbar\.js" defer/, p);
  }
  assert.match(read("site/apps/today/index.html"), /data-tab="today"/);
  assert.match(read("site/apps/today/index.html"), /id="otCard"/);
  const sw = read("site/apps/today/sw.js");
  assert.match(sw, /'\/tabbar\.js'/);
  assert.match(sw, /today-shell-v5/);
  assert.match(sw, /CHARS\.includes\(key\)/);
});

test("今天頁手機版：問候、服務膠囊、明天摘要", () => {
  const sb = { window: {} };
  vm.runInNewContext(read("site/apps/today/phone.js"), sb);
  const P = sb.window.TodayPhone;
  assert.equal(P.greet(8), "早安");
  assert.equal(P.greet(21), "晚安");
  const now = "2026-12-14T13:00:00Z";
  assert.equal(P.healthPill({ now, health: null }).text, "沒有回報");
  const h = { received_at: "2026-12-14T12:55:00Z", checks: [{ level: "ok" }, { level: "warn" }, { level: "ok" }] };
  assert.equal(P.healthPill({ now, health: h }).text, "服務 2/3");
  assert.equal(P.healthPill({ now, health: h }).cls, "warn");
  assert.equal(P.healthPill({ now, health: { ...h, received_at: "2026-12-14T12:00:00Z" } }).cls, "bad");
  const d = { date: "2026-12-14", diary: { upcoming: [{ date: "2026-12-14", items: [{ type: "project", client: "A" }] }, { date: "2026-12-15", items: [{ type: "project", client: "B", client_zh: "乙" }] }] } };
  assert.equal(P.nextDay(d).when, "明天");
  assert.equal(P.nextDay(d).text, "乙");
  assert.match(read("site/apps/today/index.html"), /id="phone"/);
});
