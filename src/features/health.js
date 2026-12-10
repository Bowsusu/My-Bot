// 服務健康狀態：私人電腦每 10 分鐘上傳各服務檢查結果，「服務狀態」頁與首頁讀取顯示。
const KEY = "health:status";
const LEVELS = ["ok", "warn", "bad", "unknown"];
const clean = (v, n) => String(v ?? "").slice(0, n);

export async function loadHealth(env) {
  const raw = await env.PUNCH_KV.get(KEY);
  return raw ? JSON.parse(raw) : null;
}

export function validateHealth(body, now = new Date()) {
  if (!body || !Array.isArray(body.checks)) throw new Error("缺少 checks 陣列");
  const checks = body.checks.slice(0, 30).map((c) => ({
    key: clean(c.key, 30), name: clean(c.name, 40),
    level: LEVELS.includes(c.level) ? c.level : "unknown",
    detail: clean(c.detail, 300), since: clean(c.since, 25), last_ok: clean(c.last_ok, 25),
  })).filter((c) => c.key && c.name);
  const history = (Array.isArray(body.history) ? body.history.slice(-30) : []).map((h) => ({
    at: clean(h.at, 25), name: clean(h.name, 40), level: LEVELS.includes(h.level) ? h.level : "unknown", detail: clean(h.detail, 200),
  }));
  return { updated_at: clean(body.updated_at, 25), received_at: now.toISOString(), checks, history };
}

export async function saveHealth(env, body) {
  const status = validateHealth(body);
  await env.PUNCH_KV.put(KEY, JSON.stringify(status));
  return { count: status.checks.length };
}
