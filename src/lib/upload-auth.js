// 上傳用權杖檢查（常數時間比對）。Access 之外的第二道保護，只有私人電腦知道。
export function checkUploadToken(request, env) {
  const expected = env.PUNCH_UPLOAD_TOKEN || "";
  if (expected.length < 24) throw new Error("尚未設定足夠長度的 PUNCH_UPLOAD_TOKEN");
  const got = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const a = new TextEncoder().encode(got);
  const b = new TextEncoder().encode(expected);
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) diff |= (a[i] ?? 0) ^ b[i];
  if (diff !== 0) throw new Error("上傳權杖不正確");
}
