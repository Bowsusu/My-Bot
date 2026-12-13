// 虛擬辦公室（site/office/）：狀態判斷與角色圖。全部離線、假資料。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const sandbox = { window: {}, Intl, Date };
vm.runInNewContext(read("site/office/office-state.js"), sandbox);
vm.runInNewContext(read("site/office/office-art.js"), sandbox);
const S = sandbox.window.OfficeState, A = sandbox.window.OfficeArt;

// 台北 14:20 ＝ UTC 06:20
const NOW = new Date("2026-12-14T06:20:00Z"), NIGHT = new Date("2026-12-14T17:10:00Z"); // 01:10
const ck = (key, level, detail = "") => ({ key, name: key, level, detail });
const D = (checks, mins = 3, extra = {}) => ({
  date: "2026-12-14", now: NOW.toISOString(),
  health: { received_at: new Date(NOW - mins * 60000).toISOString(), checks }, punch: null, diary: null, ...extra,
});
const ALL_OK = ["diary_web", "punch_bot", "overtime_bot", "diary"].map((k) => ck(k, "ok"));
const byId = (list) => Object.fromEntries(list.map((p) => [p.id, p]));

test("時段：清晨、白天、黃昏、夜晚與夜間勿擾", () => {
  const m = (h, mi = 0) => h * 60 + mi;
  assert.equal(S.dayPart(m(7)), "dawn");
  assert.equal(S.dayPart(m(13, 20)), "day");
  assert.equal(S.dayPart(m(18)), "dusk");
  assert.equal(S.dayPart(m(23, 40)), "night");
  assert.equal(S.dayPart(m(3)), "night");
  assert.equal(S.taipeiMinutes(NOW), m(14, 20));
  assert.equal(S.isNight(m(23)), true);
  assert.equal(S.isNight(m(7)), false);
});

test("天氣代碼：晴、多雲、雨、雷雨", () => {
  assert.equal(S.weatherKind(0), "clear");
  assert.equal(S.weatherKind(2), "clear");
  assert.equal(S.weatherKind(3), "cloudy");
  assert.equal(S.weatherKind(45), "cloudy");
  assert.equal(S.weatherKind(61), "rain");
  assert.equal(S.weatherKind(81), "rain");
  assert.equal(S.weatherKind(95), "storm");
  assert.equal(S.weatherKind(null), "clear");
});

test("員工：正常＝工作中，bad／warn 照服務狀態，巡查員彙總", () => {
  const checks = ALL_OK.map((c) => (c.key === "diary" ? ck("diary", "bad", "微軟登入過期") : c.key === "punch_bot" ? ck("punch_bot", "warn", "log 有錯誤") : c));
  const s = byId(S.staff(D(checks), NOW));
  assert.equal(s.sec.state, "work");
  assert.equal(s.diary.state, "bad");
  assert.equal(s.diary.detail, "微軟登入過期");
  assert.equal(s.punch.state, "warn");
  assert.equal(s.monitor.state, "work");
  assert.match(s.monitor.detail, /1 項異常、1 項注意/);
});

test("員工：夜間睡覺，加班小幫手與巡查員照常值班", () => {
  const d = D(ALL_OK, 3, { now: NIGHT.toISOString() });
  d.health.received_at = new Date(NIGHT - 180000).toISOString();
  const s = byId(S.staff(d, NIGHT));
  assert.equal(s.punch.state, "sleep");
  assert.equal(s.diary.state, "sleep");
  assert.equal(s.ot.state, "work");
  assert.equal(s.monitor.state, "work");
});

test("員工：超過 25 分鐘沒回報或沒有資料＝全員沒回報", () => {
  for (const d of [D(ALL_OK, 47), { date: "2026-12-14", now: NOW.toISOString(), health: null }]) {
    const s = S.staff(d, NOW);
    assert.ok(s.every((p) => p.state === "unknown"));
  }
  assert.match(S.staff(D(ALL_OK, 47), NOW)[0].detail, /47 分鐘/);
});

test("我的座位：依打卡判斷上班中、已下班、還沒到、休假", () => {
  const P = (o) => ({ punch: { date: "2026-12-14", need: true, in: "", out: "", ...o } });
  assert.equal(S.me(P({ in: "08:33" })).state, "in");
  assert.equal(S.me(P({ in: "08:33", out: "17:52" })).state, "out");
  assert.match(S.me(P({ in: "08:33", out: "17:52" })).sign, /已下班 17:52/);
  assert.equal(S.me(P({})).state, "none");
  assert.equal(S.me(P({ need: false, reason: "Holiday" })).state, "off");
  assert.equal(S.me({ punch: null }).state, "unknown");
});

test("牆上面板燈號：取最差、過期為 unknown、沒設定不顯示", () => {
  const d = D([ck("tunnel", "ok"), ck("telegram", "warn"), ck("diary", "bad")]);
  assert.equal(S.tileLevel(d, ["tunnel"]), "ok");
  assert.equal(S.tileLevel(d, ["tunnel", "telegram"]), "warn");
  assert.equal(S.tileLevel(d, "*"), "bad");
  assert.equal(S.tileLevel(d, undefined), "");
  assert.equal(S.tileLevel(d, "tasks"), "");
  assert.equal(S.tileLevel(D([ck("tunnel", "ok")], 60), ["tunnel"]), "unknown");
});

test("角色圖：只收 #rrggbb、狀態對應泡泡與眼睛", () => {
  const bad = A.bot("diary", "bad", "#0d9488");
  assert.match(bad, /ob-bad/);
  assert.match(bad, />!!</);
  assert.doesNotMatch(A.bot("punch", "work", 'red" onload="x'), /onload/);
  assert.match(A.bot("punch", "unknown", "#2563eb"), /#a1a1aa/);
  assert.match(A.bot("sec", "work", "#db2777"), /fill="#db2777"/);
});
