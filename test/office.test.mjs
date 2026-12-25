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

test("角色圖：九個角色共 27 張透明動畫 WebP 齊備，狀態與減少動態切換正確", async () => {
  const { existsSync } = await import("node:fs");
  for (const k of Object.values(A.SPRITE)) for (const p of k === "me" ? ["work"] : ["work", "sleep", "bad"]) for (const d of ["", "anim/"]) assert.ok(existsSync(new URL("../site/office/chars/" + d + k + "-" + p + ".webp", import.meta.url)), d + k + "-" + p);
  for (const k of ["pa", "pb", "wa", "wb", "sa", "sb", "rb", "pd", "gf"]) {
    for (const p of ["work", "sleep", "bad"]) {
      const buf = readFileSync(new URL("../site/office/chars/anim/" + k + "-" + p + ".webp", import.meta.url));
      assert.equal(buf.slice(12, 16).toString(), "VP8X", "anim/" + k + "-" + p + " 應為 VP8X");
      assert.ok((buf[20] & 16) !== 0, "anim/" + k + "-" + p + " 應含透明通道");
      assert.ok((buf[20] & 2) !== 0, "anim/" + k + "-" + p + " 應為動畫 WebP");
    }
  }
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

test("行程抓取：上次成功不是今天時加註原因", () => {
  const run = (iso, detail, punch = null, level = "ok") => {
    const now = new Date(iso), d = D([ck("diary", level, detail)], 3, { now: iso, punch });
    d.health.received_at = iso;
    return byId(S.staff(d, now)).diary.detail;
  };
  const OLD = "上次成功 12/24 19:33";
  assert.equal(run("2026-12-25T06:00:00Z", OLD, { need: false, reason: "範例假日" }), OLD + "（今天放假，晚上 18:00～22:30 才會再抓，先用 12/24 的資料，不是過期）");
  assert.equal(run("2026-12-25T06:00:00Z", OLD), OLD + "（晚上 18:00～22:30 才會再抓，先用 12/24 的資料，不是過期）");
  assert.match(run("2026-12-26T06:00:00Z", "上次成功 12/25 19:33"), /今天週末不抓行程，先用 12\/25 的資料/);
  assert.equal(run("2026-12-24T12:00:00Z", OLD), OLD); // 今天抓過
  assert.equal(run("2026-12-25T06:00:00Z", OLD, null, "bad"), OLD); // 真的異常不加註
});

test("首頁破圖防呆：載圖失敗時設置 hidden 且 CSS 隱藏規則不被蓋過", () => {
  const css = read("site/office/office.css");
  const showIdx = css.indexOf("#office .who .ob-img{");
  const hideIdx = css.indexOf("#office .who .ob-img[hidden]{display:none}");
  assert.ok(showIdx >= 0, "應有 #office .who .ob-img 樣式");
  assert.ok(hideIdx > showIdx, "應在 display:block 之後定義 #office .who .ob-img[hidden]{display:none}");

  const listeners = [];
  const box = {
    hidden: false,
    innerHTML: "",
    addEventListener(ev, fn, cap) { listeners.push({ ev, fn, cap }); },
    querySelectorAll() { return []; },
  };
  const noop = () => {};
  const sb = {
    window: {
      OfficeState: S,
      OfficeArt: A,
      OfficeWeather: { city: () => ["台北", 25, 121], CITIES: [["台北"]], current: async () => null },
    },
    document: {
      getElementById: (id) => (id === "office" ? box : null),
      querySelector: () => null,
      body: { classList: { toggle: noop } },
      documentElement: { classList: { remove: noop } },
    },
    localStorage: { getItem: () => "list", setItem: noop },
    location: { hash: "", origin: "https://bowsuuse.com", pathname: "/", search: "" },
    fetch: async () => ({ json: async () => ({ ok: false }) }),
    setInterval: () => 0,
    Intl, Date,
  };
  vm.runInNewContext(read("site/office/office.js"), sb);
  const errHandler = listeners.find((l) => l.ev === "error");
  assert.ok(errHandler, "應註冊 error 事件監聽");
  assert.equal(errHandler.cap, true, "img error 不冒泡，須用 capture 階段監聽");

  const ob = { hidden: false };
  errHandler.fn({ target: { closest: (sel) => (sel === ".ob-img" ? ob : null) } });
  assert.equal(ob.hidden, true, "載圖失敗應將 .ob-img 設為 hidden");
});
