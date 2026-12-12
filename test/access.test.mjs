// Access JWT 驗證（src/lib/access.js）：簽發者、exp、nbf、演算法、AUD、簽章。
import { test } from "node:test";
import assert from "node:assert/strict";
import { TEAM, AUD, makeToken, makeEnv, req } from "./helpers.mjs";
import { verifyAccess } from "../src/lib/access.js";

const env = makeEnv();
const check = async (token, e = env) => verifyAccess(req("/api/x", { token }), e);
const rejects = async (token, msg, e) => assert.rejects(check(token, e), (err) => (assert.match(err.message, msg), true));

test("正確的權杖通過並回傳 email", async () => {
  assert.equal(await check(await makeToken()), "owner@example.com");
});

test("團隊網域多打 https:// 或結尾斜線也能用", async () => {
  assert.equal(await check(await makeToken(), makeEnv({ ACCESS_TEAM_DOMAIN: `https://${TEAM}/` })), "owner@example.com");
});

test("沒設定 ACCESS_TEAM_DOMAIN / ACCESS_AUD 一律拒絕", async () => {
  await rejects(await makeToken(), /尚未設定/, makeEnv({ ACCESS_AUD: "" }));
  await rejects(await makeToken(), /尚未設定/, makeEnv({ ACCESS_TEAM_DOMAIN: undefined }));
});

test("沒有權杖或格式錯誤", async () => {
  await rejects(undefined, /缺少/);
  await rejects("abc.def", /格式/);
  await rejects("a.b.c", /格式/);
});

test("演算法只收 RS256（none、HS256 都拒絕）", async () => {
  await rejects(await makeToken({}, { alg: "none" }), /演算法/);
  await rejects(await makeToken({}, { alg: "HS256" }), /演算法/);
});

test("簽章錯誤或金鑰不存在", async () => {
  await rejects(await makeToken({}, {}, { signWith: "other" }), /簽章/);
  await rejects(await makeToken({}, { kid: "nope" }), /金鑰/);
  const t = await makeToken();
  const [h, , s] = t.split(".");
  const forged = Buffer.from(JSON.stringify({ iss: `https://${TEAM}`, aud: [AUD], exp: 9e9, email: "evil@example.com" })).toString("base64url");
  await rejects(`${h}.${forged}.${s}`, /簽章/);
});

test("AUD 不符", async () => {
  await rejects(await makeToken({ aud: ["someone-else"] }), /AUD/);
  assert.equal(await check(await makeToken({ aud: AUD })), "owner@example.com"); // 字串形式也可以
});

test("exp：過期、缺少都拒絕", async () => {
  await rejects(await makeToken({ exp: Math.floor(Date.now() / 1000) - 10 }), /過期/);
  await rejects(await makeToken({ exp: undefined }), /過期/);
  await rejects(await makeToken({ exp: "9999999999" }), /過期/);
});

test("nbf：尚未生效拒絕（容許 60 秒時差）", async () => {
  const now = Math.floor(Date.now() / 1000);
  await rejects(await makeToken({ nbf: now + 600 }), /尚未生效/);
  assert.equal(await check(await makeToken({ nbf: now + 30 })), "owner@example.com");
});

test("簽發者必須完全等於自己的團隊網域", async () => {
  await rejects(await makeToken({ iss: "https://evil-" + TEAM }), /簽發者/);
  await rejects(await makeToken({ iss: `https://${TEAM}.evil.com` }), /簽發者/);
  await rejects(await makeToken({ iss: undefined }), /簽發者/);
  assert.equal(await check(await makeToken({ iss: `https://${TEAM}/` })), "owner@example.com");
});
