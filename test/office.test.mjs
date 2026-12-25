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

test("角色圖：沒對應圖的 kind 用豆子人，只收 #rrggbb、狀態對應泡泡與眼睛", () => {
  const bad = A.bot("xx", "bad", "#0d9488");
  assert.match(bad, /ob-bad/);
  assert.match(bad, />!!</);
  assert.doesNotMatch(A.bot("xx", "work", 'red" onload="x'), /onload/);
  assert.match(A.bot("xx", "unknown", "#2563eb"), /#a1a1aa/);
  assert.match(A.bot("xx", "work", "#db2777"), /fill="#db2777"/);
});

test("角色圖：六個角色用圖片，狀態換對應的圖", async () => {
  const { existsSync } = await import("node:fs");
  for (const k of Object.values(A.SPRITE)) for (const p of k === "me" ? ["work"] : ["work", "sleep", "bad"]) for (const d of ["", "anim/"]) assert.ok(existsSync(new URL("../site/office/chars/" + d + k + "-" + p + ".webp", import.meta.url)), d + k + "-" + p);
  assert.match(A.bot("punch", "work", "#2563eb"), /prefers-reduced-motion[\s\S]*src="office\/chars\/anim\/pa-work\.webp"/);
  assert.match(A.bot("punch", "work", "#2563eb"), /srcset="office\/chars\/pa-work\.webp"/);
  assert.match(A.bot("diary", "sleep", "#0d9488"), /pb-sleep\.webp/);
  assert.match(A.bot("overtime", "bad", "#ea580c"), /wa-bad\.webp/);
  assert.match(A.bot("monitor", "warn", "#7c3aed"), /wb-work\.webp[\s\S]*>!</);
  assert.match(A.bot("sec", "unknown", "#db2777"), /ob-gray[\s\S]*sa-work\.webp/);
  assert.match(A.bot("me", "work", "#334155"), /ob-card[\s\S]*anim\/me-work\.webp/);
  assert.match(A.bot("me", "sleep", "#334155"), /me-work\.webp/);
  assert.match(A.bot("punch", "nonsense", "#2563eb"), /pa-work\.webp/);
  assert.doesNotMatch(A.bot("toString", "work", "#2563eb"), /<img/);
});

test("看盤長頸鹿：照「股票資料」燈號，收盤後和週末睡覺", () => {
  const ok = [...ALL_OK, ck("stocks", "ok", "盤中 14:00 更新 2 檔")];
  assert.equal(byId(S.staff(D(ok), NOW)).stocks.state, "work");                    // 週一 14:20
  assert.equal(byId(S.staff(D([...ALL_OK, ck("stocks", "warn", "盤中價格 50 分鐘沒更新")]), NOW)).stocks.state, "warn");
  const eve = new Date("2026-12-14T11:30:00Z");                                       // 週一 19:30
  const d = D(ok, 3, { now: eve.toISOString() }); d.health.received_at = new Date(eve - 120000).toISOString();
  const s = byId(S.staff(d, eve)).stocks;
  assert.equal(s.state, "sleep");
  assert.match(s.detail, /收盤了/);
  const sun = new Date("2026-12-13T03:00:00Z");                                       // 週日 11:00
  const d2 = D(ok, 3, { now: sun.toISOString() }); d2.health.received_at = new Date(sun - 120000).toISOString();
  assert.match(byId(S.staff(d2, sun)).stocks.detail, /週末休市/);
  assert.equal(byId(S.staff(D(ALL_OK), NOW)).stocks.state, "unknown");               // 私人電腦還沒有這一項
});

test("天氣窗：寬螢幕不裁切太陽／月亮／雲／閃電，城市選單置於按鈕下方不遮擋", () => {
  const css = read("site/office/office.css");
  assert.match(css, /#office \.wctrl\{position:absolute;left:8px;top:8px/);
  assert.match(css, /#office \.wlbl\{position:relative;/);
  assert.match(css, /#office \.cities\{position:absolute;left:0;top:calc\(100% \+ 4px\)/);

  const src = read("site/office/office.js");
  const winHead = src.slice(src.indexOf("function windowSvg"), src.indexOf("function panels")) + "\nglobalThis.out={windowSvg,windowHtml}";
  const sb = {
    S,
    W: { city: () => ["台北", 25, 121], CITIES: [["台北"], ["新北"]] },
    wx: { temp: 21, code: 95 },
    cityOpen: true,
    esc: (s) => String(s),
    Intl, Date,
  };
  vm.runInNewContext(winHead, sb);
  const svg = sb.out.windowSvg("day", "storm");
  assert.doesNotMatch(svg, /<svg viewBox="0 0 300 120" preserveAspectRatio="xMidYMax slice"/);
  assert.match(svg, /viewBox="0 0 1200 120" preserveAspectRatio="xMinYMax slice"/);
  assert.match(svg, /viewBox="0 0 120 120" preserveAspectRatio="xMaxYMid meet"/);
  assert.match(svg, /viewBox="0 0 300 120" preserveAspectRatio="xMidYMid meet"/);
  assert.match(svg, /<pattern id="ofWinPat"/);
  const html = sb.out.windowHtml();
  assert.match(html, /<div class="wctrl"><button[^>]*id="ofCity"[^>]*>[\s\S]*<\/button><div class="cities"/);
});
