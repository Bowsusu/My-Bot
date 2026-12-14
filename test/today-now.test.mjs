// 「今天」頁的「現在」卡判斷（site/apps/today/now-card.js）與 PWA 設定檔。全部離線、假資料。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const sandbox = { window: {} };
vm.runInNewContext(read("site/apps/today/now-card.js"), sandbox);
const { punchPhase, nextProject } = sandbox.window.TodayNow;
const at = (hm) => +hm.slice(0, 2) * 60 + +hm.slice(3, 5);
const P = (o) => ({ date: "2026-12-14", need: true, in: "", out: "", ...o });

test("打卡：上班前倒數、時段中剩餘、錯過", () => {
  let r = punchPhase(P({}), at("07:50"));
  assert.equal(r.state, "before-in");
  assert.match(r.sub, /08:20 開始，還有 30 分/);
  r = punchPhase(P({}), at("08:38"));
  assert.equal(r.state, "in-window");
  assert.equal(r.urgent, true);
  assert.match(r.sub, /08:50 截止，剩 12 分/);
  r = punchPhase(P({}), at("10:00"));
  assert.equal(r.state, "missed-in");
  assert.equal(r.cls, "bad");
});

test("打卡：上班已打 → 下班倒數、下班時段、完成", () => {
  let r = punchPhase(P({ in: "08:31" }), at("15:00"));
  assert.equal(r.state, "before-out");
  assert.match(r.text, /上班已打 08:31/);
  assert.match(r.sub, /還有 1 小時 45 分/);
  r = punchPhase(P({ in: "08:31" }), at("17:30"));
  assert.equal(r.state, "out-window");
  assert.match(r.sub, /剩 30 分/);
  r = punchPhase(P({ in: "08:31" }), at("18:30"));
  assert.equal(r.state, "missed-out");
  r = punchPhase(P({ in: "08:31", out: "17:05" }), at("18:30"));
  assert.equal(r.state, "done");
  assert.equal(r.cls, "ok");
});

test("打卡：今天不用打、還沒回報、不知道", () => {
  assert.equal(punchPhase(P({ need: false, reason: "週六" }), at("09:00")).text, "今日不用打卡");
  assert.equal(punchPhase(null, at("09:00")).state, "unknown");
  assert.equal(punchPhase(P({ need: null }), at("09:00")).state, "unknown");
});

test("下一場專案：今天優先，否則接下來第一個專案（跳過非專案）", () => {
  const diary = {
    today: [{ type: "other", activity: "Office" }],
    upcoming: [
      { date: "2026-12-14", items: [{ type: "other", activity: "Office" }] },
      { date: "2026-12-15", items: [{ type: "other", activity: "Leave" }] },
      { date: "2026-12-17", items: [{ type: "project", client: "ACME", job_no: "J1" }] },
    ],
  };
  let r = nextProject(diary, "2026-12-14");
  assert.equal(r.date, "2026-12-17");
  assert.equal(r.when, "3 天後");
  r = nextProject({ ...diary, upcoming: [{ date: "2026-12-15", items: [{ type: "project", client: "B" }] }] }, "2026-12-14");
  assert.equal(r.when, "明天");
  r = nextProject({ today: [{ type: "project", client: "T" }], upcoming: [] }, "2026-12-14");
  assert.equal(r.when, "今天");
  assert.equal(nextProject({ today: [], upcoming: [] }, "2026-12-14"), null);
  assert.equal(nextProject(null, "2026-12-14"), null);
});

test("PWA：manifest 欄位、圖示存在、Service Worker 不快取 /api/", () => {
  const m = JSON.parse(read("site/apps/today/manifest.webmanifest"));
  assert.equal(m.start_url, "/apps/today/");
  assert.equal(m.scope, "/"); // 12-14 改成整個工作艙（點到首頁、更多不會跳出 App）
  assert.equal(m.display, "standalone");
  assert.ok(m.short_name && m.name);
  assert.ok(m.icons.some((i) => i.sizes === "512x512" && i.purpose === "maskable"));
  for (const i of m.icons) assert.ok(readFileSync(new URL("../site" + i.src, import.meta.url)).length > 100, i.src);
  const sw = read("site/apps/today/sw.js");
  assert.match(sw, /startsWith\('\/api\/'\)\) return/);
  const html = read("site/apps/today/index.html");
  assert.match(html, /rel="manifest" href="manifest.webmanifest" crossorigin="use-credentials"/); // 整站在 Access 後面，要帶 cookie
});
