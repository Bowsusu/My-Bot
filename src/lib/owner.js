// 首頁 API 的第二道把關（弱點掃描 12-25）：Access 之後，再核對「是不是本人」和「服務權杖能用哪些路由」。
// OWNER_EMAILS（Workers 密碼，逗號分隔，和 diary-bot 的同名設定一樣）：設了就只有名單裡的 email 能用；
// 還沒設時和以前一樣只靠 Access 政策，避免部署當下把本人擋在外面。
import { READONLY, checkReadonly } from "./access.js";

export function ownerEmails(env) {
  return String(env.OWNER_EMAILS || "").split(/[,;\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
}

// 私人電腦的服務權杖用得到的路由（PUT 另外還要上傳權杖）。小幫手要呼叫新的路由時，這裡要一起加，否則會收到 403。
const SERVICE_ALLOWED = new Set([
  "GET /api/stocks/user",       // 讀持股、關注清單（盤中價格與提醒）
  "PUT /api/punch-status",
  "PUT /api/health",
  "PUT /api/tasks",
  "PUT /api/stocks/market",
  "PUT /api/stocks/quotes",
  "PUT /api/stocks/alerts",
  "PUT /api/stocks/signals",
]);
const SERVICE_CHART = /^PUT \/api\/stocks\/chart\/\d{1,2}$/;

/** 登入的人是不是本人；不是就丟出例外 */
export function checkOwner(email, env) {
  const owners = ownerEmails(env);
  if (owners.length && !owners.includes(String(email || "").trim().toLowerCase())) throw new Error("這個帳號不能使用工作艙");
}

/** who：verifyAccess 回傳的 email；空字串＝服務權杖；"readonly"＝唯讀權杖（不核對本人名單，但只能讀指定的 API）。不能用這條路由就丟出例外 */
export function checkRoute(who, env, method, pathname) {
  if (who === READONLY) return checkReadonly(method.toUpperCase(), pathname);
  if (who) return checkOwner(who, env);
  const k = method.toUpperCase() + " " + pathname;
  if (!SERVICE_ALLOWED.has(k) && !SERVICE_CHART.test(k)) throw new Error("服務權杖不能使用這個路徑");
}
