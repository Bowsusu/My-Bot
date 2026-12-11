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

/** 回傳登入者 email；不通過時丟出例外 */
export async function verifyAccess(request, env) {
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
  if (!aud.includes(env.ACCESS_AUD)) throw new Error("Access AUD 不符");
  // 沒有 exp 的權杖不收（以前 exp 缺漏時 NaN 比較會被當成沒過期）
  const now = Date.now() / 1000;
  if (typeof payload.exp !== "number" || payload.exp < now) throw new Error("Access 驗證已過期");
  if (typeof payload.nbf === "number" && payload.nbf > now + 60) throw new Error("Access 驗證尚未生效");
  // 簽發者要完全等於自己的團隊網域（以前用 endsWith，像 evil-myteam... 這類網域也會過）
  if (String(payload.iss || "").replace(/\/+$/, "").toLowerCase() !== "https://" + team) throw new Error("Access 簽發者不符");
  return payload.email || "";
}
