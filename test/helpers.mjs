// 測試共用：產生假的 Cloudflare Access 金鑰與 JWT、假的 KV、擋掉所有對外連線。全部離線、假資料。
export const TEAM = "myteam.cloudflareaccess.com";
export const AUD = "test-aud-1234";
export const UPLOAD_TOKEN = "u".repeat(32);

const enc = new TextEncoder();
const b64url = (bytes) =>
  Buffer.from(bytes).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64json = (o) => b64url(enc.encode(JSON.stringify(o)));

const pair = await crypto.subtle.generateKey(
  { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
  true,
  ["sign", "verify"],
);
const other = await crypto.subtle.generateKey(
  { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
  true,
  ["sign", "verify"],
);
const jwk = { ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "k1", alg: "RS256", use: "sig" };

// 只允許 Access 公鑰網址回假資料；其他任何對外連線都直接失敗（測試不可連網）
export const fetchLog = [];
globalThis.fetch = async (url) => {
  fetchLog.push(String(url));
  if (String(url) === `https://${TEAM}/cdn-cgi/access/certs`) {
    return new Response(JSON.stringify({ keys: [jwk] }), { headers: { "content-type": "application/json" } });
  }
  throw new Error("測試不可連網：" + url);
};

/** 產生 JWT。payload／header 可覆寫；signWith: "other" 用錯的金鑰簽 */
export async function makeToken(payload = {}, header = {}, { signWith } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const h = b64json({ alg: "RS256", kid: "k1", typ: "JWT", ...header });
  const p = b64json({ iss: `https://${TEAM}`, aud: [AUD], email: "owner@example.com", iat: now, nbf: now - 5, exp: now + 600, ...payload });
  const key = signWith === "other" ? other.privateKey : pair.privateKey;
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(`${h}.${p}`));
  return `${h}.${p}.${b64url(new Uint8Array(sig))}`;
}

export function fakeKV(init = {}) {
  const m = new Map(Object.entries(init));
  return { m, get: async (k) => (m.has(k) ? m.get(k) : null), put: async (k, v) => void m.set(k, v) };
}

export function makeEnv(extra = {}) {
  return {
    ACCESS_TEAM_DOMAIN: TEAM,
    ACCESS_AUD: AUD,
    PUNCH_UPLOAD_TOKEN: UPLOAD_TOKEN,
    PUNCH_KV: fakeKV(),
    ASSETS: { fetch: async () => new Response("static", { status: 200 }) },
    ...extra,
  };
}

export function req(path, { method = "GET", token, upload, body } = {}) {
  const headers = {};
  if (token) headers["Cf-Access-Jwt-Assertion"] = token;
  if (upload) headers["Authorization"] = "Bearer " + upload;
  if (body !== undefined) headers["content-type"] = "application/json";
  return new Request("https://bowsuuse.example" + path, {
    method,
    headers,
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}
