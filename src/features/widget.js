// 手機主畫面小工具（Scriptable）：只回傳小工具要顯示的最少資料——今天的專案（客戶、地址、稽核類型、角色、人數）、
// 下一個專案、今日打卡時間。不含專案編號、公司系統連結、加班、服務狀態。資料來源和「今天」儀表板相同（features/today.js）。
// 唯讀：這個功能只有讀取，沒有任何寫入。
import { loadToday } from "./today.js";

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
const cut = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const HHMM = /^\d{2}:\d{2}$/;

/** 12/15（二） */
export function shortDate(iso) {
  const d = new Date(iso + "T00:00:00Z");
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}（${WEEK[d.getUTCDay()]}）`;
}

function project(v) {
  if (v.type !== "project") return { type: "other", title: cut(v.activity, 40) };
  return {
    type: "project",
    client: cut(v.client_zh || v.client, 40),
    address: cut(v.address, 60),
    activity: cut(v.activity, 30),
    role: v.role === "TL" ? "組長" : v.role === "TM" ? "組員" : "",
    team_size: Number(v.team_size) || 0,
  };
}

/** 把 loadToday 的結果縮成小工具用的格式（純函式） */
export function buildWidget(t) {
  const d = t.diary || {};
  const today = (d.today || []).map(project);
  // 專案排前面，最多 3 筆（中尺寸小工具只放得下 1 筆＋「還有 N 個」）
  today.sort((a, b) => (a.type === b.type ? 0 : a.type === "project" ? -1 : 1));
  let next = null;
  for (const day of d.upcoming || []) {
    const p = (day.items || []).find((x) => x.type === "project");
    if (p) { next = { date: day.date, label: shortDate(day.date), client: cut(p.client_zh || p.client, 40) }; break; }
  }
  const p = t.punch;
  return {
    date: t.date,
    label: shortDate(t.date),
    now: t.now,
    today: today.slice(0, 3),
    today_count: today.length,
    next,
    punch: p
      ? { need: p.need === true ? true : p.need === false ? false : null, skipped: p.skipped === true,
          in: HHMM.test(p.in || "") ? p.in : "", out: HHMM.test(p.out || "") ? p.out : "" }
      : null,
    diary_ok: !t.diary_error,
  };
}

export async function loadWidget(env, now = new Date()) {
  return buildWidget(await loadToday(env, null, now));
}
