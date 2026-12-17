// 台股 K 線圖資料（Bow 12-17，第 E 項）：私人電腦收盤後把最近 200 天開高低收量分 32 份上傳，每份存一個 KV。
// 工作艙不解析內容（省 CPU）：只檢查分片編號、大小、字元白名單，原文存、原文回；頁面自己挑出那一檔。
// KV 用量：每天 32 次寫入。只是過去的價格，不是預測。
export const SHARDS = 32;
const MAX_SHARD_BYTES = 2_000_000;
const SAFE = /^[\[\]{}":,\-.0-9A-Za-z]*$/;        // 只有數字、代號、日期、null、JSON 符號
const key = (n) => "stocks:chart:" + n;

export function shardNo(s) {
  if (!/^\d{1,2}$/.test(String(s))) throw new Error("分片編號不正確");
  const n = Number(s);
  if (n >= SHARDS) throw new Error("分片編號不正確");
  return n;
}

export function validateShard(text) {
  if (typeof text !== "string" || !text.startsWith('{"d":[')) throw new Error("K 線圖資料格式不正確");
  if (text.length > MAX_SHARD_BYTES) throw new Error("K 線圖資料太大");
  if (!SAFE.test(text)) throw new Error("K 線圖資料有不允許的字元");
  return text;
}

export async function loadShard(env, n) {
  return env.PUNCH_KV.get(key(shardNo(n)));
}

export async function saveShard(env, n, text) {
  const no = shardNo(n);
  await env.PUNCH_KV.put(key(no), validateShard(text));
  return { shard: no, bytes: text.length };
}
