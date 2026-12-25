// 首頁磚塊刪除後不補回、今天頁離線角色圖、頂欄行程連結。全部離線、假資料。
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const KEY = "portal.tiles.v1", SEEN = "portal.tiles.seen";
const tile = (id) => ({ id, name: id, desc: "", url: "https://example.com/", grp: "測試", icon: "link", c: "#2563eb" });

// 只跑 portal.js 從開頭到「讀取磚塊」為止（後面是畫面互動，需要瀏覽器）
const src = read("site/portal.js");
const head = src.slice(0, src.indexOf("function save()")) + "\nglobalThis.out=tiles.map(t=>t.id)}";
function open(store, defaults) {
  const sb = {
    window: { PORTAL_TILES: defaults.map(tile) },
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } },
  };
  vm.runInNewContext(head, sb);
  return [...sb.out];
}

test("磚塊：舊清單第一次補記時不補回已刪的，之後重新整理也不補回，順序保留", () => {
  const store = { [KEY]: JSON.stringify(["c", "a"].map(tile)) };
  assert.deepEqual(open(store, ["a", "b", "c"]), ["c", "a"]);
  assert.deepEqual(JSON.parse(store[SEEN]), ["a", "b", "c"]);
  assert.deepEqual(open(store, ["a", "b", "c"]), ["c", "a"]);
});

test("磚塊：有紀錄之後，真正新增的預設磚塊仍會補一次，刪掉就不再回來", () => {
  const store = { [KEY]: JSON.stringify(["c", "a"].map(tile)), [SEEN]: JSON.stringify(["a", "b", "c"]) };
  assert.deepEqual(open(store, ["a", "b", "c", "d"]), ["c", "a", "d"]);
  store[KEY] = JSON.stringify(["c", "a"].map(tile));
  assert.deepEqual(open(store, ["a", "b", "c", "d"]), ["c", "a"]);
});

test("磚塊：沒有自訂清單的新使用者照舊看到全部預設；之後刪掉的不補回", () => {
  const store = {};
  assert.deepEqual(open(store, ["a", "b"]), ["a", "b"]);
  assert.equal(store[KEY], undefined);
  store[KEY] = JSON.stringify([tile("b")]);
  assert.deepEqual(open(store, ["a", "b"]), ["b"]);
});

test("今天頁離線：會用到的角色圖都在快取清單裡，檔案也都存在", () => {
  const sb = { window: {} };
  vm.runInNewContext(read("site/apps/today/now-card.js"), sb);
  const { captain, lemon } = sb.window.TodayNow;
  const html = captain({}) + captain({ health: { checks: [{ level: "bad" }] } }) + lemon(0) + lemon(1);
  const used = [...new Set(html.match(/\/office\/chars\/[\w/-]+\.webp/g))].sort();
  assert.equal(used.length, 8);
  const sw = { self: { addEventListener() {} } };
  vm.runInNewContext(read("site/apps/today/sw.js") + "\nglobalThis.shell=SHELL", sw);
  assert.deepEqual([...sw.shell].filter((u) => u.startsWith("/office/")).sort(), used);
  for (const u of used) assert.ok(existsSync(new URL("../site" + u, import.meta.url)), u);
});

test("頂欄：行程、報帳等連到同網域的 /diary，不再跳到 workers.dev；股票入口改連總覽", () => {
  const nav = read("site/cockpit-nav.js");
  assert.doesNotMatch(nav, /workers\.dev/);
  assert.match(nav, /HOME = "https:\/\/bowsuuse\.com", DIARY = HOME \+ "\/diary"/);
  assert.match(nav, /\["股票",\s*HOME \+ "\/apps\/stocks\/"\]/);
  const tiles = read("site/tiles.js");
  assert.match(tiles, /id:'stocks'[^}]*url:'https:\/\/bowsuuse\.com\/apps\/stocks\/'/);
});
