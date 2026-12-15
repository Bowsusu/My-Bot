// 驗證 Cloudflare Access 簽發的 JWT。沒設定或驗證失敗一律拒絕（fail closed）。
let jwksCache = { at: 0, keys: [] };

function b64urlToBytes(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

// 團隊網域統一成「myteam.cloudflareaccess.com」（設定時多打了 https:// 或結尾斜線也能用）
function teamHost(d) {
  return String(d).trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "").toLowerCase();
}

async function getKeys(teamDomain) {
  if (Date.now() - jwksCache.at < 3600_000 && jwksCache.keys.length) return jwksCache.keys;
  const res = await fetch(`https://${teamDomain}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error("讀不到 Access 公鑰（HTTP " + res.status + "）");
  const { keys } = await res.json();
  if (!Array.isArray(keys) || !keys.length) throw new Error("Access 公鑰是空的");
  jwksCache = { at: Date.now(), keys };
  return keys;
}

/** 驗證 JWT，回傳內容（payload）。auds：這條路徑接受的 Access 應用 AUD；不通過時丟出例外 */
export async function verifyClaims(request, env, auds = [env.ACCESS_AUD]) {
  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) throw new Error("尚未設定 ACCESS_TEAM_DOMAIN / ACCESS_AUD");
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) throw new Error("缺少 Cloudflare Access 驗證");
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Access 驗證格式不正確");
  const [h, p, sig] = parts;
  let header, payload;
  try {
    header = JSON.parse(new TextDecoder().decode(b64urlToBytes(h)));
    payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(p)));
  } catch {
    throw new Error("Access 驗證格式不正確");
  }
  // 只接受 Cloudflare Access 用的 RS256，其他演算法（例如 none、HS256）一律拒絕
  if (header.alg !== "RS256") throw new Error("Access 演算法不符");
  const team = teamHost(env.ACCESS_TEAM_DOMAIN);
  const jwk = (await getKeys(team)).find((k) => k.kid === header.kid);
  if (!jwk) throw new Error("找不到對應的 Access 金鑰");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlToBytes(sig), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) throw new Error("Access 簽章不正確");
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  const okAud = auds.map((a) => String(a || "").trim()).filter(Boolean);
  if (!aud.some((a) => okAud.includes(String(a).trim()))) throw new Error("Access AUD 不符");
  // 沒有 exp 的權杖不收（以前 exp 缺漏時 NaN 比較會被當成沒過期）
  const now = Date.now() / 1000;
  if (typeof payload.exp !== "number" || payload.exp < now) throw new Error("Access 驗證已過期");
  if (typeof payload.nbf === "number" && payload.nbf > now + 60) throw new Error("Access 驗證尚未生效");
  // 簽發者要完全等於自己的團隊網域（以前用 endsWith，像 evil-myteam... 這類網域也會過）
  if (String(payload.iss || "").replace(/\/+$/, "").toLowerCase() !== "https://" + team) throw new Error("Access 簽發者不符");
  return payload;
}

// 手機小工具專用的服務權杖（Client ID，逗號分隔，Workers 秘密 WIDGET_CLIENT_IDS）
export function widgetClientIds(env) {
  return String(env.WIDGET_CLIENT_IDS || "").split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean);
}

/** 這個 JWT 是不是小工具的服務權杖（服務權杖沒有 email，只有 common_name＝Client ID） */
export function isWidgetClient(payload, env) {
  return !payload.email && !!payload.common_name && widgetClientIds(env).includes(String(payload.common_name));
}

/** 一般路由：回傳登入者 email；不通過時丟出例外。小工具權杖只能讀 /api/widget，其他一律拒絕。 */
export async function verifyAccess(request, env) {
  const payload = await verifyClaims(request, env);
  if (isWidgetClient(payload, env)) throw new Error("小工具權杖只能讀 /api/widget");
  return payload.email || "";
}

/**
 * /api/widget：接受工作艙本身（ACCESS_AUD）或小工具專用 Access 應用（ACCESS_AUD_WIDGET）的權杖。
 * 服務權杖一定要列在 WIDGET_CLIENT_IDS（沒設就不收），人用瀏覽器登入（有 email）可以直接看。
 */
export async function verifyWidget(request, env) {
  const payload = await verifyClaims(request, env, [env.ACCESS_AUD, env.ACCESS_AUD_WIDGET]);
  if (!payload.email && !isWidgetClient(payload, env)) throw new Error("這個服務權杖不是小工具權杖");
  return payload;
}
