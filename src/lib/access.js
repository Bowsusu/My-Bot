// 驗證 Cloudflare Access 簽發的 JWT。沒設定或驗證失敗一律拒絕（fail closed）。
let jwksCache = { at: 0, keys: [] };

function b64urlToBytes(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

async function getKeys(teamDomain) {
  if (Date.now() - jwksCache.at < 3600_000 && jwksCache.keys.length) return jwksCache.keys;
  const res = await fetch(`https://${teamDomain}/cdn-cgi/access/certs`);
  const { keys } = await res.json();
  jwksCache = { at: Date.now(), keys };
  return keys;
}

/** 回傳登入者 email；不通過時丟出例外 */
export async function verifyAccess(request, env) {
  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) throw new Error("尚未設定 ACCESS_TEAM_DOMAIN / ACCESS_AUD");
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) throw new Error("缺少 Cloudflare Access 驗證");
  const [h, p, sig] = token.split(".");
  const header = JSON.parse(new TextDecoder().decode(b64urlToBytes(h)));
  const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(p)));
  const jwk = (await getKeys(env.ACCESS_TEAM_DOMAIN)).find((k) => k.kid === header.kid);
  if (!jwk) throw new Error("找不到對應的 Access 金鑰");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlToBytes(sig), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) throw new Error("Access 簽章不正確");
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(env.ACCESS_AUD)) throw new Error("Access AUD 不符");
  if (payload.exp * 1000 < Date.now()) throw new Error("Access 驗證已過期");
  if (!String(payload.iss || "").endsWith(env.ACCESS_TEAM_DOMAIN)) throw new Error("Access 簽發者不符");
  return payload.email || "";
}
