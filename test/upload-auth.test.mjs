// 上傳權杖（src/lib/upload-auth.js）
import { test } from "node:test";
import assert from "node:assert/strict";
import { UPLOAD_TOKEN, makeEnv, req } from "./helpers.mjs";
import { checkUploadToken } from "../src/lib/upload-auth.js";

test("正確權杖通過", () => {
  checkUploadToken(req("/", { upload: UPLOAD_TOKEN }), makeEnv());
});

test("錯誤、缺少、長度不同的權杖都拒絕", () => {
  for (const t of [undefined, "x", UPLOAD_TOKEN + "x", UPLOAD_TOKEN.slice(1), "v".repeat(32)]) {
    assert.throws(() => checkUploadToken(req("/", { upload: t }), makeEnv()), /權杖/);
  }
});

test("伺服器端權杖沒設定或太短（< 24 字）時一律拒絕", () => {
  assert.throws(() => checkUploadToken(req("/", { upload: "short" }), makeEnv({ PUNCH_UPLOAD_TOKEN: "short" })), /足夠長度/);
  assert.throws(() => checkUploadToken(req("/", { upload: "" }), makeEnv({ PUNCH_UPLOAD_TOKEN: undefined })), /足夠長度/);
});
