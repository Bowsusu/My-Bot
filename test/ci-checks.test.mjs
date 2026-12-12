// CI 檢查腳本本身的測試：磚塊驗證與敏感內容掃描要能真的抓到問題。
// 假的權杖都在執行時才拼出來，所以這個檔案本身不會被掃描擋下。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { validateTiles, loadTiles, iconNames } from "../scripts/ci/check-tiles.mjs";
import { scanText, forbiddenPath } from "../scripts/ci/scan-sensitive.mjs";

const icons = iconNames(readFileSync(new URL("../site/portal.js", import.meta.url), "utf8"));
const ok = { id: "a", name: "A", grp: "G", url: "https://example.com/x", icon: "link", c: "#2563eb", st: "ok" };

test("目前的 tiles.js 全部合法", () => {
  const tiles = loadTiles(readFileSync(new URL("../site/tiles.js", import.meta.url), "utf8"));
  assert.ok(icons.length >= 10);
  assert.deepEqual(validateTiles(tiles, icons), []);
});

test("磚塊驗證抓得到：id 重複、網址、顏色、狀態、圖示", () => {
  const errs = validateTiles([
    ok, { ...ok }, { ...ok, id: "b", url: "javascript:alert(1)" }, { ...ok, id: "c", c: "blue" },
    { ...ok, id: "d", st: "done" }, { ...ok, id: "e", icon: "rocket" }, { ...ok, id: "f", url: "/apps/x/" },
  ], icons);
  const all = errs.join("\n");
  assert.match(all, /重複/);
  assert.match(all, /javascript:alert/);
  assert.match(all, /顏色「blue」/);
  assert.match(all, /狀態「done」/);
  assert.match(all, /圖示「rocket」/);
  assert.match(all, /\/apps\/x\//);
  assert.deepEqual(validateTiles([{ ...ok, url: "", hide: true }], icons), []);
});

test("磚塊檢查：沒網址又沒隱藏、hide／hk 格式不對都要擋", () => {
  const all = validateTiles([
    { ...ok, url: "" }, { ...ok, id: "b", hide: "yes" }, { ...ok, id: "c", hk: "diary" }, { ...ok, id: "d", hk: ["Bad Key"] },
  ], icons).join("\n");
  assert.match(all, /沒有網址卻會顯示/);
  assert.match(all, /hide 只能是/);
  assert.equal((all.match(/hk 只能是/g) || []).length, 2);
  assert.deepEqual(validateTiles([{ ...ok, hk: "*" }, { ...ok, id: "e", hk: "tasks" }, { ...ok, id: "f", hk: ["diary", "diary_web"] }], icons), []);
});

const fake = {
  github: "gh" + "p_" + "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8",
  telegram: "123456789:" + "AA" + "Hk3jd8sKs92kdLs0d9fK3kdl29dkKs0a",
  jwt: "ey" + "JhbGciOiJSUzI1NiJ9." + "ey" + "JzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijklmnop",
  key: "-----" + "BEGIN RSA PRIVATE KEY-----",
  pwd: 'password = "' + "S3cretPassw0rd!" + '"',
  path: "D:" + "\\BOT\\python\\.env",
  mail: "someone" + "@gmail.com",
  ip: "203.0." + "113.25", // 文件專用的範例 IP
  company: "https://portal.fake-corp.example/login",
};
// 公司關鍵字用假的「fake-corp.example」測試，不把真的公司名稱寫進公開 repo
const FAKE_HASHES = new Set([createHash("sha256").update("fake-corp.example").digest("hex")]);

test("敏感內容掃描抓得到各類假資料", () => {
  const expect = {
    github: /GitHub/, telegram: /Telegram/, jwt: /JWT/, key: /私鑰/, pwd: /密碼/,
    path: /私人電腦路徑/, mail: /Email/, ip: /IP/, company: /公司/,
  };
  for (const [k, re] of Object.entries(expect)) {
    const hits = scanText("ok line\n" + fake[k], FAKE_HASHES);
    assert.ok(hits.some((h) => h.line === 2 && re.test(h.kind)), `${k} 沒被抓到：${JSON.stringify(hits)}`);
  }
});

test("一般內容不誤報", () => {
  const text = [
    "const token = request.headers.get(\"Cf-Access-Jwt-Assertion\");",
    "fetch('https://diary-bot.n91207.workers.dev/')",
    "listen 127.0.0.1 and 192.168.1.10, version 1.2.3",
    "owner@example.com",
    "#2563eb",
  ].join("\n");
  assert.deepEqual(scanText(text), []);
});

test("不該進 repo 的檔案路徑", () => {
  for (const p of [".env", "python/.env.local", "state/health.json", "logs/run.log", "x/key.pem", "credentials.json"])
    assert.ok(forbiddenPath(p), p);
  for (const p of [".env.example", "site/index.html", "src/features/health.js"]) assert.equal(forbiddenPath(p), null, p);
});
