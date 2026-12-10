// 打卡狀態：私人電腦的打卡機器人上傳今天的上／下班打卡時間，首頁讀取顯示。
const KEY = "punch:status";
const clean = (v, n = 80) => String(v ?? "").slice(0, n);

export async function loadPunchStatus(env) {
  const raw = await env.PUNCH_KV.get(KEY);
  return raw ? JSON.parse(raw) : null;
}

export async function savePunchStatus(env, body) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(body.date || ""))) throw new Error("date 格式不正確");
  const hhmm = (v) => (/^\d{2}:\d{2}$/.test(String(v || "")) ? String(v) : "");
  const status = {
    date: body.date,
    need: body.need === true ? true : body.need === false ? false : null,
    skipped: body.skipped === true,
    reason: clean(body.reason, 120),
    in: hhmm(body.in),
    out: hhmm(body.out),
    updated_at: clean(body.updated_at, 25),
    received_at: new Date().toISOString(),
  };
  await env.PUNCH_KV.put(KEY, JSON.stringify(status));
  return status;
}
