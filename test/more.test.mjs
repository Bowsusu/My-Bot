// 「更多」頁（site/apps/more/）：服務狀態整理、功能清單、網址檢查。全部離線、假資料。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const sb = { window: { PORTAL_TILES: [{ id: "rdp", url: "https://rdp.example.com/" }, { id: "s10", url: "javascript:alert(1)" }] } };
vm.runInNewContext(read("site/apps/more/more.js"), sb);
const M = sb.window.CockpitMore;

test("服務狀態：燈號顏色與文字", () => {
  const d = { now: "2026-12-14T13:00:00Z", health: { received_at: "2026-12-14T12:58:00Z", checks: [
    { name: "打卡小幫手", level: "ok" }, { name: "行程抓取", level: "warn" }, { name: "Telegram", level: "bad" }, { name: "X", level: "怪" }] } };
  const s = M.services(d);
  assert.deepEqual(s.map((x) => x.t), ["正常", "注意", "異常", "無法判斷"]);
  assert.equal(s[0].c, "#34d399");
  assert.equal(M.when(d).t, "2 分鐘前回報");
  assert.equal(M.when(d).stale, false);
  assert.equal(M.services({}).length, 0);
});

test("太久沒回報要標紅", () => {
  const w = M.when({ now: "2026-12-14T13:00:00Z", health: { received_at: "2026-12-14T10:00:00Z", checks: [] } });
  assert.equal(w.t, "3 小時前回報");
  assert.equal(w.stale, true);
  assert.equal(M.when({}).stale, true);
});

test("功能清單照設計稿：9 格、順序固定、網址安全", () => {
  const a = M.apps();
  assert.deepEqual([...a.map((x) => x.n)], ["加班月報", "客戶名稱", "派案匯入", "遠端桌面", "行事曆", "郵件", "操作手冊", "風格顏色", "編輯捷徑"]);
  assert.equal(a[3].href, "https://rdp.example.com/"); // 用磚塊清單的網址
  assert.equal(a[5].href, "https://mail.google.com"); // 不安全的網址改回預設
  assert.equal(a[7].act, "style");
  assert.equal(a[8].href, "/#edit");
  assert.equal(M.safeUrl("javascript:alert(1)"), "");
  assert.equal(M.safeUrl("/apps/health/"), "/apps/health/");
});

test("頁面：深色網格、分頁列、只用 textContent", () => {
  const h = read("site/apps/more/index.html");
  assert.match(h, /data-tech data-tab="more"/);
  assert.match(h, /src="\/tabbar\.js" defer/);
  assert.match(h, /src="\/cockpit-nav\.js"/); // 風格按鈕
  assert.doesNotMatch(read("site/apps/more/more.js"), /innerHTML/);
  assert.match(read("site/office/office.js"), /location\.hash === '#edit'/);
});

test("PWA：同一份 manifest，scope 是整個工作艙，各頁都連到它", () => {
  const m = JSON.parse(read("site/apps/today/manifest.webmanifest"));
  assert.equal(m.scope, "/");
  assert.equal(m.id, "/apps/today/"); // id 不變，已經加到主畫面的不用重裝
  assert.equal(m.start_url, "/apps/today/");
  for (const p of ["site/index.html", "site/apps/today/index.html", "site/apps/more/index.html", "site/apps/health/index.html", "site/apps/tasks/index.html"])
    assert.match(read(p), /rel="manifest" href="(\/apps\/today\/)?manifest\.webmanifest"/, p);
});
