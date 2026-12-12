// CI：敏感內容掃描。這是公開 repo，任何人都看得到，所以每次 PR／推送都檢查所有檔案：
//   疑似 Token／金鑰、寫死的密碼、私人電腦路徑、Email、IP 位址、公司相關關鍵字。
// 命中就讓 CI 失敗，並說明是哪個檔案、第幾行、哪一類問題（不會把命中的內容完整印出來）。
// 公司關鍵字只存 SHA-256 雜湊，避免「為了擋公司名稱，反而把公司名稱寫進公開 repo」。
// 用法：node scripts/ci/scan-sensitive.mjs            掃 git 追蹤的全部檔案
//       node scripts/ci/scan-sensitive.mjs 檔案1 檔案2  只掃指定檔案
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

// 公司相關關鍵字（網域、名稱）的 SHA-256（IP 位址不放這裡：IP 很容易用雜湊反推，已由「公開 IP」規則擋），比對時把文字切成詞再算雜湊。
// 要新增：在私人電腦算 `node -e "console.log(require('crypto').createHash('sha256').update('關鍵字'.toLowerCase()).digest('hex'))"`，把結果加在下面。
export const COMPANY_HASHES = new Set([
  "4338f785815bc91e5dda2701f7fc3ada89d513bf78846edacb2b339efb5fd008",
  "91dfe4be7624050c4d910927ac8f610dab2b7d88fb830b1ca3eaac4f756f83fb",
]);

const BEGIN = "-----BEGIN";
export const RULES = [
  { kind: "私鑰", re: new RegExp(BEGIN + " (RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----") },
  { kind: "GitHub Token", re: /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/ },
  { kind: "Telegram Bot Token", re: /\b\d{8,10}:AA[A-Za-z0-9_-]{30,}\b/ },
  { kind: "AWS 金鑰", re: /\b(AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { kind: "Slack Token", re: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/ },
  { kind: "Google API 金鑰", re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { kind: "OpenAI／Anthropic 金鑰", re: /\bsk-(ant-)?[A-Za-z0-9_-]{24,}\b/ },
  { kind: "JWT 權杖", re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
  {
    kind: "寫死的密碼或權杖",
    re: /\b(password|passwd|pwd|secret|token|api[_-]?key|client[_-]?secret)\b["']?\s*[:=]\s*["'][^"'\s]{12,}["']/i,
  },
  { kind: "私人電腦路徑", re: /\b[A-Za-z]:\\(BOT|Users)\\/i },
  { kind: "Email 地址", re: /\b[A-Za-z0-9._%+-]+@(?!example\.(com|org|net)\b)(?!users\.noreply\.github\.com\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/ },
];

const IPV4 = /\b(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\b/g;
function isPublicIp(a, b, c, d) {
  const n = [a, b, c, d].map(Number);
  if (n.some((x) => x > 255)) return false;
  if (n[0] === 10 || n[0] === 127 || n[0] === 0) return false;
  if (n[0] === 192 && n[1] === 168) return false;
  if (n[0] === 172 && n[1] >= 16 && n[1] <= 31) return false;
  if (n[0] === 169 && n[1] === 254) return false;
  return true;
}

const sha = (s) => createHash("sha256").update(s).digest("hex");

/** 把一行切成詞，連同網域的每一段後綴（a.b.c → a.b.c、b.c、a、b、c）一起比對雜湊 */
function companyHit(line, hashes) {
  for (const raw of line.toLowerCase().split(/[^a-z0-9.-]+/)) {
    const w = raw.replace(/^[.-]+|[.-]+$/g, "");
    if (w.length < 3) continue;
    const parts = w.split(".");
    const cands = new Set([w, ...parts]);
    for (let i = 1; i < parts.length - 1; i++) cands.add(parts.slice(i).join("."));
    for (const c of cands) if (c.length >= 3 && hashes.has(sha(c))) return true;
  }
  return false;
}

/** 掃一段文字，回傳 [{line, kind}]。hashes 可換成測試用的假關鍵字雜湊 */
export function scanText(text, hashes = COMPANY_HASHES) {
  const hits = [];
  text.split(/\r?\n/).forEach((line, i) => {
    for (const r of RULES) if (r.re.test(line)) hits.push({ line: i + 1, kind: r.kind });
    for (const m of line.matchAll(IPV4)) {
      if (isPublicIp(m[1], m[2], m[3], m[4])) {
        hits.push({ line: i + 1, kind: "公開 IP 位址（可能是公司或家裡的位址）" });
        break;
      }
    }
    if (companyHit(line, hashes)) hits.push({ line: i + 1, kind: "公司相關關鍵字（公司網域、名稱或內部位址）" });
  });
  return hits;
}

/** 這些路徑本來就不該進 repo，出現就直接算命中 */
export function forbiddenPath(path) {
  const p = path.replace(/\\/g, "/");
  if (/(^|\/)\.env(\.|$)/.test(p) && !p.endsWith(".env.example")) return ".env 帳密設定檔";
  if (/\.(pem|key|p12|pfx)$/i.test(p)) return "金鑰或憑證檔";
  if (/(^|\/)(state|output|logs|secrets)\//i.test(p)) return "私人電腦的執行資料（state／output／logs）";
  if (/(^|\/)credentials[^/]*\.json$/i.test(p)) return "帳號憑證檔";
  return null;
}

function trackedFiles() {
  return execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" }).split("\0").filter(Boolean);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const files = process.argv.length > 2 ? process.argv.slice(2) : trackedFiles();
  let count = 0;
  for (const f of files) {
    const why = forbiddenPath(f);
    if (why) {
      count++;
      console.log(`::error file=${f}::【敏感內容】${f} 是${why}，不可以放進公開 repo`);
      continue;
    }
    let buf;
    try {
      buf = readFileSync(ROOT + f);
    } catch {
      continue;
    }
    if (buf.includes(0)) continue; // 二進位檔（圖片等）略過
    for (const h of scanText(buf.toString("utf8"))) {
      count++;
      console.log(`::error file=${f},line=${h.line}::【敏感內容】${f} 第 ${h.line} 行疑似「${h.kind}」`);
    }
  }
  if (count) {
    console.log(`\n❌ 敏感內容掃描：${count} 處命中。這是公開 repo，請把帳密、公司資料、私人路徑移除（放 .env 或 Cloudflare secret），`);
    console.log("   如果已經推上 GitHub，就算刪掉也還留在歷史紀錄裡：權杖要立刻作廢換新。");
    process.exit(1);
  }
  console.log(`✅ 敏感內容掃描：${files.length} 個檔案沒有發現敏感內容`);
}
