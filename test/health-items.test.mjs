// 服務狀態上傳的細項（例如「開機檢查」的每一項）：選填、會清理長度與燈號。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { validateHealth } from "../src/features/health.js";

test("items 選填：沒有就不出現", () => {
  const h = validateHealth({ checks: [{ key: "tg", name: "Telegram", level: "ok" }] });
  assert.equal("items" in h.checks[0], false);
});

test("items 清理：最多 20 項、名稱 40 字、燈號不合法改 unknown、沒名稱的丟掉", () => {
  const items = [
    { name: "排程 BotHelpers", level: "ok", detail: "執行中" },
    { name: "x".repeat(100), level: "weird", detail: "y".repeat(500) },
    { level: "bad" },
    ...Array.from({ length: 30 }, (_, i) => ({ name: "n" + i, level: "ok" })),
  ];
  const h = validateHealth({ checks: [{ key: "boot", name: "開機檢查", level: "bad", items }] });
  const got = h.checks[0].items;
  assert.equal(got.length, 19); // 前 20 項裡有 1 項沒名稱
  assert.deepEqual(got[0], { name: "排程 BotHelpers", level: "ok", detail: "執行中" });
  assert.equal(got[1].name.length, 40);
  assert.equal(got[1].detail.length, 200);
  assert.equal(got[1].level, "unknown");
});

// ---- 服務狀態頁的白話說明（site/apps/health/health.js） ----
const el = { addEventListener() {} };
const sb = { window: {}, document: { getElementById: () => el }, fetch: () => new Promise(() => {}), setInterval() {}, Date };
vm.runInNewContext(readFileSync(new URL("../site/apps/health/health.js", import.meta.url), "utf8"), sb);
const N = sb.window.HealthNotes;
const FAIL = "登入失敗：登入失敗： 帳號 或 密碼 有誤，請重新輸入！";
const login = (level, since) => ({ key: "login", name: "考勤系統登入", level, since, detail: level === "ok" ? "登入成功" : FAIL });
const bad = (at) => ({ at, name: "考勤系統登入", level: "bad", detail: FAIL });

test("清晨登入失敗：已恢復或 09:30 前才說明，白天仍失敗不掩蓋", () => {
  const NOON = "2026-12-25T04:00:00Z", DAWN = "2026-12-24T20:20:00Z"; // 台北 12:00、04:20
  assert.match(N.loginNote({ checks: [login("ok", "")], history: [bad("2026-12-25T04:00:02")] }, NOON), /不是密碼錯/);
  assert.match(N.loginNote({ checks: [login("bad", "2026-12-25T04:00:02")], history: [] }, DAWN), /9:30/);
  assert.equal(N.loginNote({ checks: [login("bad", "2026-12-25T04:00:02")], history: [bad("2026-12-25T04:00:02")] }, NOON), "");
  assert.equal(N.loginNote({ checks: [login("ok", "")], history: [bad("2026-12-25T14:00:02")] }, NOON), ""); // 白天的失敗不算
  assert.equal(N.loginNote({ checks: [login("ok", "")], history: [] }, NOON), "");
});

test("行程抓取：上次成功不是今天時說明原因", () => {
  const c = { key: "diary", level: "ok", detail: "上次成功 12/24 19:33" };
  assert.match(N.diaryNote(c, "2026-12-25T06:00:00Z"), /18:00～22:30 才會再抓，先用 12\/24 的資料/);
  assert.match(N.diaryNote(c, "2026-12-26T06:00:00Z"), /週末不抓行程/);
  assert.equal(N.diaryNote(c, "2026-12-24T14:00:00Z"), "");
  assert.equal(N.diaryNote({ ...c, level: "bad" }, "2026-12-25T06:00:00Z"), "");
});

test("沒有歷史紀錄時，清晨登入失敗說明仍會顯示在最近變化列表", async () => {
  async function renderHist(health) {
    const els = {};
    const get = (id) => (els[id] ||= { addEventListener() {}, innerHTML: "", textContent: "", hidden: false });
    const ctx = {
      window: {},
      document: { getElementById: get, title: "" },
      fetch: async () => ({ json: async () => ({ ok: true, now: "2026-12-24T20:20:00Z", health }) }),
      setInterval() {},
      Date,
    };
    vm.runInNewContext(readFileSync(new URL("../site/apps/health/health.js", import.meta.url), "utf8"), ctx);
    await new Promise((r) => setImmediate(r));
    return els.hist.innerHTML;
  }

  const dawnHtml = await renderHist({
    received_at: "2026-12-24T20:20:00Z",
    updated_at: "2026-12-24T20:20:00Z",
    checks: [login("bad", "2026-12-25T04:00:02")],
    history: [],
  });
  assert.match(dawnHtml, /不是密碼錯/);
  assert.match(dawnHtml, /沒有紀錄/);

  const okHtml = await renderHist({
    received_at: "2026-12-24T20:20:00Z",
    updated_at: "2026-12-24T20:20:00Z",
    checks: [login("ok", "")],
    history: [],
  });
  assert.equal(okHtml, "<li>沒有紀錄</li>");
});
