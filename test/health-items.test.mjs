// 服務狀態上傳的細項（例如「開機檢查」的每一項）：選填、會清理長度與燈號。
import { test } from "node:test";
import assert from "node:assert/strict";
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
