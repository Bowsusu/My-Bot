// 家人網址（媽媽 12-17）：只有股票、資料跟 Bow 分開、伺服器端擋住其他功能。全部離線假資料。
import { test } from "node:test";
import assert from "node:assert/strict";
import { UPLOAD_TOKEN, makeToken, makeEnv, req } from "./helpers.mjs";
import worker from "../src/worker.js";
import { uidOf, isFamilyHost } from "../src/lib/family.js";
import { pickQuotes, familyMayRead } from "../src/features/stocks-family.js";
import { readFileSync, readdirSync, statSync } from "node:fs";

const FAUD = "family-aud-5678";
const MOM = "mom@example.com";
const HOST = "stock.bowsuuse.example";
const env = (extra = {}) => makeEnv({ FAMILY_HOST: HOST, ACCESS_AUD_FAMILY: FAUD, FAMILY_EMAILS: "MOM@example.com, other@example.com", ...extra });
const momToken = (p = {}) => makeToken({ aud: [FAUD], email: MOM, ...p });

function freq(path, { method = "GET", token, body, upload } = {}) {
  const headers = {};
  if (token) headers["Cf-Access-Jwt-Assertion"] = token;
  if (upload) headers["Authorization"] = "Bearer " + upload;
  if (body !== undefined) headers["content-type"] = "application/json";
  return new Request(`https://${HOST}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
}
const call = async (e, r) => { const res = await worker.fetch(r, e); return { status: res.status, body: await res.text(), res }; };

test("家人網址判斷：沒設 FAMILY_HOST 就沒有家人網址", () => {
  assert.equal(isFamilyHost(new URL(`https://${HOST}/`), env()), true);
  assert.equal(isFamilyHost(new URL("https://bowsuuse.example/"), env()), false);
  assert.equal(isFamilyHost(new URL(`https://${HOST}/`), makeEnv()), false);
});

test("家人網址：Bow 的路由（打卡、加班、今天、健康、行程、小工具、上傳）一律不存在", async () => {
  const e = env();
  const t = await momToken();
  for (const [m, p] of [["GET", "/api/punch-status"], ["GET", "/api/today"], ["GET", "/api/health"], ["GET", "/api/tasks"],
    ["GET", "/api/widget"], ["GET", "/api/widget/stocks"], ["PUT", "/api/stocks/market"], ["PUT", "/api/stocks/quotes"],
    ["PUT", "/api/stocks/alerts"], ["PUT", "/api/stocks/signals"], ["PUT", "/api/stocks/chart/1"], ["PUT", "/api/health"]]) {
    const r = await call(e, freq(p, { method: m, token: t, upload: UPLOAD_TOKEN, body: m === "PUT" ? {} : undefined }));
    assert.equal(r.status, 404, `${m} ${p}`);
  }
  const d = await call(e, freq("/diary/", { token: t }));
  assert.equal(d.status, 404);
});

test("家人網址：要家人 AUD、要有 email、email 要在名單裡", async () => {
  const e = env();
  assert.equal((await call(e, freq("/api/stocks/user"))).status, 403);
  assert.equal((await call(e, freq("/api/stocks/user", { token: await makeToken({ email: MOM }) }))).status, 403, "Bow 的 AUD 不收");
  assert.equal((await call(e, freq("/api/stocks/user", { token: await momToken({ email: "x@example.com" }) }))).status, 403);
  assert.equal((await call(e, freq("/api/stocks/user", { token: await momToken({ email: undefined, common_name: "svc" }) }))).status, 403);
  assert.equal((await call(e, freq("/api/stocks/user", { token: await momToken() }))).status, 200);
  assert.equal((await call(env({ ACCESS_AUD_FAMILY: "" }), freq("/api/stocks/user", { token: await momToken() }))).status, 403, "沒設 AUD 全拒");
});

test("家人的 AUD 不能用在 Bow 的網址", async () => {
  const e = env();
  const r = await call(e, req("/api/stocks/user", { token: await momToken() }));
  assert.equal(r.status, 403);
  const p = await call(e, req("/api/punch-status", { token: await momToken() }));
  assert.equal(p.status, 403);
});

test("資料分開：媽媽存的持股不會蓋到 Bow 的，也讀不到 Bow 的", async () => {
  const e = env();
  const bow = await makeToken();
  await call(e, req("/api/stocks/holdings", { method: "PUT", token: bow, body: { items: [{ code: "2330", price: 1000, shares: 1000 }] } }));
  await call(e, req("/api/stocks/watch", { method: "PUT", token: bow, body: { codes: ["2412"], quote_every: 30 } }));
  const t = await momToken();
  let r = await call(e, freq("/api/stocks/user", { token: t }));
  let j = JSON.parse(r.body);
  assert.deepEqual(j.holdings.items, []);
  assert.deepEqual(j.watch.codes, []);
  assert.equal(j.watch.quote_every, 15, "家人預設 15 分鐘");
  r = await call(e, freq("/api/stocks/holdings", { method: "PUT", token: t, body: { items: [{ code: "2603", price: 118, shares: 1000, rules: { tp: 130 } }] } }));
  assert.equal(r.status, 200);
  await call(e, freq("/api/stocks/watch", { method: "PUT", token: t, body: { codes: ["2330"], quote_every: 5 } }));
  j = JSON.parse((await call(e, freq("/api/stocks/user", { token: t }))).body);
  assert.equal(j.holdings.items[0].code, "2603");
  assert.equal(j.watch.quote_every, 5);
  const b = JSON.parse((await call(e, req("/api/stocks/user", { token: bow }))).body);
  assert.equal(b.holdings.items[0].code, "2330", "Bow 的持股沒被動到");
  assert.equal(b.family, undefined, "Bow 的瀏覽器看不到家人資料");
  const uid = await uidOf(MOM);
  assert.deepEqual(JSON.parse(e.PUNCH_KV.m.get("stocks:family:users")), [uid]);
  for (const k of e.PUNCH_KV.m.keys()) assert.ok(!k.includes("@"), "KV key 不放 email");
});

test("私人電腦的服務權杖：拿得到家人清單；可寫家人提醒狀態；沒有這位家人就拒絕", async () => {
  const e = env();
  const t = await momToken();
  await call(e, freq("/api/stocks/watch", { method: "PUT", token: t, body: { codes: ["2330"], quote_every: 15 } }));
  const uid = await uidOf(MOM);
  const svc = await makeToken({ email: undefined, common_name: "pc.access" });
  const j = JSON.parse((await call(e, req("/api/stocks/user", { token: svc }))).body);
  assert.equal(j.family.length, 1);
  assert.equal(j.family[0].id, uid);
  assert.deepEqual(j.family[0].watch.codes, ["2330"]);
  const a = { items: { h1: { kind: "tp", sig: "130|||118|1000", at: "2026-12-18T10:00:00", price: 130, msg: "盤中 130 停利" } } };
  let r = await call(e, req("/api/stocks/alerts?u=" + uid, { method: "PUT", token: svc, upload: UPLOAD_TOKEN, body: a }));
  assert.equal(r.status, 200);
  assert.ok(e.PUNCH_KV.m.has("stocks:alerts:u:" + uid));
  assert.ok(!e.PUNCH_KV.m.has("stocks:alerts"), "沒動到 Bow 的提醒");
  r = await call(e, req("/api/stocks/alerts?u=0123456789abcdef", { method: "PUT", token: svc, upload: UPLOAD_TOKEN, body: a }));
  assert.equal(r.status, 400);
  const mine = JSON.parse((await call(e, freq("/api/stocks/user", { token: t }))).body);
  assert.equal(mine.alerts.items.h1.kind, "tp");
});

test("盤中價格只回她自己的股票", () => {
  const q = { at: "2026-12-18T10:00:00", items: { 2330: { p: 1 }, 2412: { p: 2 }, 2603: { p: 3 } } };
  const out = pickQuotes(q, { watch: { codes: ["2330"] }, holdings: { items: [{ code: "2603" }] } });
  assert.deepEqual(Object.keys(out.items).sort(), ["2330", "2603"]);
});

test("家人網址首頁轉到股票頁；靜態檔照常", async () => {
  const e = env();
  const r = await call(e, freq("/"));
  assert.equal(r.status, 302);
  assert.equal(r.res.headers.get("location"), `https://${HOST}/family/stocks/`);
  const s = await call(e, freq("/family/stocks/"));
  assert.equal(s.status, 200);
  const main = await call(e, req("/"));
  assert.equal(main.body, "static", "Bow 的網址首頁不受影響");
});

test("盤中頻率可選 5 分鐘", async () => {
  const e = env();
  const r = await call(e, req("/api/stocks/watch", { method: "PUT", token: await makeToken(), body: { codes: [], quote_every: 5 } }));
  assert.equal(JSON.parse(r.body).watch.quote_every, 5);
});

test("止跌／轉強訊號：私人電腦寫家人的，只有她自己讀得到；格式不對的丟掉", async () => {
  const e = env();
  const t = await momToken();
  await call(e, freq("/api/stocks/watch", { method: "PUT", token: t, body: { codes: ["2330"], quote_every: 15 } }));
  const uid = await uidOf(MOM);
  const svc = await makeToken({ email: undefined, common_name: "pc.access" });
  const body = { items: [
    { code: "2330", kind: "rb", d: "2026-12-18", n: "台積電", p: 1050, ma: 1040, lo: 1030, hi: 1045, down: 4 },
    { code: "2330", kind: "buy", d: "2026-12-18", p: 1 },
    { code: "<b>", kind: "up", d: "2026-12-18", p: 1 },
    { code: "2603", kind: "up", d: "2026-12-18", p: 120, lo: 130, hi: 120 },
  ] };
  assert.equal((await call(e, req("/api/stocks/signals?u=" + uid, { method: "PUT", token: svc, body }))).status, 401, "要上傳權杖");
  let r = await call(e, req("/api/stocks/signals?u=" + uid, { method: "PUT", token: svc, upload: UPLOAD_TOKEN, body }));
  assert.equal(r.status, 200);
  assert.equal(JSON.parse(r.body).count, 2);
  r = await call(e, req("/api/stocks/signals?u=0123456789abcdef", { method: "PUT", token: svc, upload: UPLOAD_TOKEN, body }));
  assert.equal(r.status, 400);
  const mine = JSON.parse((await call(e, freq("/api/stocks/user", { token: t }))).body);
  assert.equal(mine.signals.items.length, 2);
  assert.equal(mine.signals.items[0].lo, 1030);
  assert.equal(mine.signals.items[1].lo, null, "進場區間上下顛倒就不收");
  const bow = JSON.parse((await call(e, req("/api/stocks/user", { token: await makeToken() }))).body);
  assert.equal(bow.signals, undefined);
});

test("家人網址只放行家人版檔案：Bow 的頁面、程式、角色圖、繞路寫法一律 404；Bow 的網址不受影響", async () => {
  const e = env();
  const bow = ["/apps/stocks/", "/apps/stocks/index.html", "/apps/stocks/overview.js", "/apps/stocks/hold-sheet.js", "/apps/stocks/long/", "/apps/stocks/short/",
    "/apps/stocks/holdings/", "/apps/stocks/watch/", "/apps/stocks/common/nav.js", "/apps/stocks/common/", "/apps/today/", "/apps/punch/", "/tiles.js",
    "/tabbar.js", "/cockpit.css", "/cockpit-nav.js", "/office/", "/office/chars/gf-work.webp", "/index.html", "/family/", "/diary/"];
  for (const p of bow) {
    assert.equal((await call(e, freq(p))).status, 404, p);
    if (p !== "/diary/") assert.equal((await call(e, req(p))).body, "static", "Bow 照常 " + p);
  }
  for (const p of ["/family/stocks/%2e%2e%2f%2e%2e%2ftiles.js", "/family/stocks/..%2f..%2findex.html", "/family/stocks/../../tiles.js", "/Family/stocks/"]) {
    assert.equal((await call(e, freq(p))).status, 404, p);
  }
});

test("家人版每一頁引用的檔案都在放行清單裡，而且檔案真的存在", () => {
  const site = new URL("../site/", import.meta.url), pages = [];
  const walk = (dir) => { for (const n of readdirSync(new URL(dir, site))) {
    const p = dir + n;
    if (statSync(new URL(p, site)).isDirectory()) walk(p + "/"); else if (p.endsWith(".html")) pages.push(p);
  } };
  walk("family/stocks/");
  assert.ok(pages.length >= 4);
  for (const pg of pages) {
    const html = readFileSync(new URL(pg, site), "utf8");
    assert.equal(familyMayRead("/" + pg.replace(/index\.html$/, "")), true, pg);
    for (const m of html.matchAll(/<(?:script|link|img)\b[^>]*?\b(?:src|href)="([^"]+)"/g)) {
      const u = new URL(m[1], "https://x.example/" + pg);
      if (u.host !== "x.example") continue;
      assert.equal(familyMayRead(u.pathname), true, `${pg} → ${u.pathname}`);
      assert.ok(statSync(new URL("." + u.pathname, site)).isFile(), u.pathname);
    }
  }
});
