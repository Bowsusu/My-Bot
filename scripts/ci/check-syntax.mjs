// CI：JS 語法檢查。site/ 與 src/ 底下每個 .js / .mjs 都用 `node --check` 檢查，只檢查不執行。
// 用法：node scripts/ci/check-syntax.mjs
import { execFileSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(m?js)$/.test(name)) out.push(p);
  }
  return out;
}

const files = ["site", "src"].flatMap((d) => walk(join(ROOT, d)));
const bad = [];
for (const f of files) {
  try {
    execFileSync(process.execPath, ["--check", f], { stdio: "pipe" });
  } catch (e) {
    const rel = relative(ROOT, f);
    const msg = String(e.stderr || e.message).trim().split("\n").slice(0, 5).join("\n");
    bad.push(rel);
    console.log(`::error file=${rel}::【語法錯誤】${rel} 有 JavaScript 語法錯誤，網頁或 Worker 會整個壞掉`);
    console.log(msg);
  }
}
if (bad.length) {
  console.log(`\n❌ 語法檢查：${bad.length} 個檔案有語法錯誤（共檢查 ${files.length} 個）`);
  process.exit(1);
}
console.log(`✅ 語法檢查：${files.length} 個檔案全部正常`);
