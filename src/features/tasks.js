// 排程任務清單：私人電腦（BotHealth）上傳工作排程器的唯讀快照，「排程任務」頁讀取顯示。
// 只有 GET（讀）給網頁；PUT 只收私人電腦的上傳（要上傳權杖）。網頁不能改排程。
const KEY = "tasks:status";
const LEVELS = ["ok", "warn", "bad", "unknown"];
const clean = (v, n) => String(v ?? "").slice(0, n);

export async function loadTasks(env) {
  const raw = await env.PUNCH_KV.get(KEY);
  return raw ? JSON.parse(raw) : null;
}

export function validateTasks(body, now = new Date()) {
  if (!body || !Array.isArray(body.tasks)) throw new Error("缺少 tasks 陣列");
  const tasks = body.tasks.slice(0, 30).map((t) => ({
    name: clean(t && t.name, 60),
    desc: clean(t && t.desc, 120),
    enabled: t && typeof t.enabled === "boolean" ? t.enabled : null,
    state: clean(t && t.state, 20),
    logon: clean(t && t.logon, 40),
    schedule: clean(t && t.schedule, 200),
    last_run: clean(t && t.last_run, 25),
    next_run: clean(t && t.next_run, 25),
    result: clean(t && t.result, 12),
    level: LEVELS.includes(t && t.level) ? t.level : "unknown",
    detail: clean(t && t.detail, 200),
  })).filter((t) => t.name);
  return { updated_at: clean(body.updated_at, 25), received_at: now.toISOString(), tasks };
}

export async function saveTasks(env, body) {
  const status = validateTasks(body);
  await env.PUNCH_KV.put(KEY, JSON.stringify(status));
  return { count: status.tasks.length };
}
