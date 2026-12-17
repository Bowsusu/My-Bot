// 家人（Bow 12-17：媽媽）用的獨立網址與驗證。家人「不」加進 bowsuuse.com 的 Access 應用（那裡有打卡、加班、
// 今天、遠端桌面），而是走另一個網址 FAMILY_HOST（例如 stock.bowsuuse.com），有自己的 Access 應用與 AUD。
// 三道關：① Access 應用只放家人 email 進來（一次性驗證碼）② 這裡驗 JWT 的 AUD＝ACCESS_AUD_FAMILY
// ③ email 要在 FAMILY_EMAILS 名單裡。任一個沒設定就全部拒絕（fail closed）。
import { verifyClaims } from "./access.js";

/** 這個請求是不是家人網址（FAMILY_HOST 沒設＝沒有家人網址） */
export function isFamilyHost(url, env) {
  const h = String(env.FAMILY_HOST || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  return !!h && url.hostname.toLowerCase() === h;
}

export function familyEmails(env) {
  return String(env.FAMILY_EMAILS || "").split(/[,;\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
}

/** email → 16 碼代號（SHA-256 前 16 碼），KV key 用它，不把 email 寫進 key */
export async function uidOf(email) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(email).trim().toLowerCase()));
  return [...new Uint8Array(d)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** 回傳 { email, uid }；不通過丟出例外 */
export async function verifyFamily(request, env) {
  if (!env.ACCESS_AUD_FAMILY) throw new Error("家人網址還沒設定 ACCESS_AUD_FAMILY");
  const payload = await verifyClaims(request, env, [env.ACCESS_AUD_FAMILY]);
  const email = String(payload.email || "").trim().toLowerCase();
  if (!email) throw new Error("家人頁只接受個人登入");
  if (!familyEmails(env).includes(email)) throw new Error("這個 email 沒有開放");
  return { email, uid: await uidOf(email) };
}
