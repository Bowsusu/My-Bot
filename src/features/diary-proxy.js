// 行程頁掛在工作艙網域底下：https://bowsuuse.com/diary/* 轉給 diary-bot Worker（Cloudflare 內部服務綁定 DIARY_WEB，不經過網路）。
// 這樣行程頁、加班頁和工作艙同一個網域，從主畫面 App 點過去不會跳出 App。
// worker.js 先驗證 Access 再呼叫這裡；diary-bot 那邊會再驗一次（要設 ACCESS_AUD_COCKPIT），並自己處理 /diary 前綴。
export function isDiaryPath(pathname) {
  return pathname === "/diary" || pathname.startsWith("/diary/");
}

export async function proxyDiary(request, env) {
  if (!env.DIARY_WEB) {
    return new Response("行程頁還沒接上（DIARY_WEB 服務綁定沒有設定）", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  return env.DIARY_WEB.fetch(request);
}
