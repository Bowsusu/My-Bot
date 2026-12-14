// 手機底部分頁列（site/tabbar.js）與「今天」頁的掛載。全部離線、假資料。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const sandbox = { window: {} };
vm.runInNewContext(read("site/tabbar.js"), sandbox);
const { current, badgeText, TABS } = sandbox.window.CockpitTabbar;

test("五個分頁，順序固定，連結只用 https", () => {
  assert.deepEqual([...TABS.map((t) => t.label)], ["今天", "行程", "加班", "辦公室", "更多"]);
  for (const t of TABS) assert.match(t.href, /^https:\/\//);
});

test("目前分頁：data-tab 優先，否則看網址", () => {
  assert.equal(current("ot", "bowsuuse.com", "/apps/today/"), "ot");
  assert.equal(current("", "bowsuuse.com", "/apps/today/"), "today");
  assert.equal(current(null, "diary-bot.n91207.workers.dev", "/"), "diary");
  assert.equal(current(null, "bowsuuse.com", "/"), "office");
  assert.equal(current(null, "bowsuuse.com", "/apps/health/"), "more");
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
  assert.match(sw, /today-shell-v2/);
});
