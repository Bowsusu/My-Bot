// CI：首頁磚塊資料（site/tiles.js）檢查：id 不重複、網址格式、顏色格式、狀態值、圖示名稱、隱藏與狀態圓點欄位。
// 用法：node scripts/ci/check-tiles.mjs
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const STATES = ["ok", "build"];

/** 從 portal.js 的 ICONS 物件讀出可用圖示名稱，避免兩邊清單不一致 */
export function iconNames(portalSrc) {
  const m = portalSrc.match(/const ICONS=\{([\s\S]*?)\n\};?/);
  if (!m) return [];
  return [...m[1].matchAll(/^\s*([a-z]+):'/gm)].map((x) => x[1]);
}

/** 執行 tiles.js（只給它一個假的 window），取出 PORTAL_TILES */
export function loadTiles(tilesSrc) {
  const sandbox = { window: {} };
  vm.runInNewContext(tilesSrc, sandbox, { timeout: 1000 });
  return sandbox.window.PORTAL_TILES;
}

/** 回傳問題清單（空陣列＝全部正確） */
export function validateTiles(tiles, icons) {
  const errs = [];
  if (!Array.isArray(tiles) || !tiles.length) return ["tiles.js 沒有設定 window.PORTAL_TILES 陣列"];
  const seen = new Set();
  tiles.forEach((t, i) => {
    const who = `第 ${i + 1} 個磚塊（${t && t.name ? t.name : "沒有名稱"}）`;
    if (!t || typeof t !== "object") return errs.push(`${who}不是物件`);
    if (!t.id || typeof t.id !== "string") errs.push(`${who}缺少 id`);
    else if (seen.has(t.id)) errs.push(`${who}的 id「${t.id}」重複了，每個磚塊的 id 要不一樣`);
    else seen.add(t.id);
    if (!t.name || typeof t.name !== "string") errs.push(`${who}缺少 name（名稱）`);
    if (!t.grp || typeof t.grp !== "string") errs.push(`${who}缺少 grp（分類）`);
    if (t.url !== "" && !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s"'<>]*)?$/i.test(String(t.url ?? "")))
      errs.push(`${who}的網址「${t.url}」格式不對：要是 https:// 開頭的完整網址，或留空字串表示尚未設定`);
    if (!/^#[0-9a-f]{6}$/i.test(String(t.c ?? ""))) errs.push(`${who}的顏色「${t.c}」格式不對：要像 #2563eb`);
    if (!STATES.includes(t.st)) errs.push(`${who}的狀態「${t.st}」不合法：只能是 ${STATES.join(" 或 ")}`);
    if (icons.length && !icons.includes(t.icon)) errs.push(`${who}的圖示「${t.icon}」不存在，可用：${icons.join(" ")}`);
    if ("nt" in t && typeof t.nt !== "boolean") errs.push(`${who}的 nt 只能是 true 或 false`);
    if ("hide" in t && typeof t.hide !== "boolean") errs.push(`${who}的 hide 只能是 true 或 false`);
    // 首頁只顯示真的能用的入口：沒有網址的預設磚塊必須標 hide:true
    if (t.url === "" && t.hide !== true) errs.push(`${who}沒有網址卻會顯示在首頁：接上網址，或加 hide:true 先隱藏`);
    if ("hk" in t && !(t.hk === "*" || t.hk === "tasks" || (Array.isArray(t.hk) && t.hk.length && t.hk.every((k) => typeof k === "string" && /^[a-z0-9_]{1,30}$/.test(k)))))
      errs.push(`${who}的 hk 只能是 '*'、'tasks' 或服務狀態代號陣列（例如 ['diary']）`);
    if ("emo" in t && (typeof t.emo !== "string" || [...t.emo].length > 8)) errs.push(`${who}的 emo 要是一個 emoji`);
  });
  return errs;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const icons = iconNames(readFileSync(ROOT + "site/portal.js", "utf8"));
  let errs;
  try {
    errs = validateTiles(loadTiles(readFileSync(ROOT + "site/tiles.js", "utf8")), icons);
  } catch (e) {
    errs = ["tiles.js 無法執行：" + e.message];
  }
  if (errs.length) {
    for (const e of errs) console.log(`::error file=site/tiles.js::【磚塊資料】${e}`);
    console.log(`\n❌ 磚塊資料檢查：${errs.length} 個問題`);
    process.exit(1);
  }
  console.log("✅ 磚塊資料檢查：全部正確");
}
