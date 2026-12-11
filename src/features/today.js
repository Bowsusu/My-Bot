// 「今天」儀表板：把今日打卡、服務狀態（本 Worker 的 KV）和行程、加班（diary-bot，透過 Service Binding）合成一份。
// diary-bot 連不到時其他部分照常回傳，只在 diary_error 說明原因。
import { loadPunchStatus } from "./punch-status.js";
import { loadHealth } from "./health.js";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 台灣日期（YYYY-MM-DD） */
export function taipeiToday(now = new Date()) {
  return new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 10);
}

export async function loadToday(env, date, now = new Date()) {
  const today = DATE_RE.test(String(date || "")) ? date : taipeiToday(now);
  const [punch, health, diary] = await Promise.all([
    loadPunchStatus(env).catch(() => null),
    loadHealth(env).catch(() => null),
    env.DIARY && typeof env.DIARY.today === "function"
      ? env.DIARY.today(today).then((d) => ({ d }), (e) => ({ error: "行程資料讀取失敗：" + String((e && e.message) || e).slice(0, 200) }))
      : Promise.resolve({ error: "尚未連接行程資料（diary-bot）" }),
  ]);
  return {
    date: today,
    now: now.toISOString(),
    punch: punch && punch.date === today ? punch : null,
    health,
    diary: diary.d || null,
    diary_error: diary.error || "",
  };
}
