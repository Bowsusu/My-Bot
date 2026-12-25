// 首頁磚塊刪除後不補回、今天頁離線角色圖、頂欄行程連結。全部離線、假資料。
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const KEY = "portal.tiles.v1", SEEN = "portal.tiles.seen", MIG = "portal.tiles.migrated";
const tile = (id, url = "https://example.com/") => ({ id, name: id, desc: "", url, grp: "測試", icon: "link", c: "#2563eb" });

// 只跑 portal.js 從開頭到「讀取磚塊」為止（後面是畫面互動，需要瀏覽器）
const src = read("site/portal.js");
const head = src.slice(0, src.indexOf("function save()")) + "\nglobalThis.out=tiles}";
function openTiles(store, defaults) {
  const sb = {
    window: { PORTAL_TILES: defaults.map((d) => (typeof d === "string" ? tile(d) : d)) },
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } },
  };
  vm.runInNewContext(head, sb);
  return JSON.parse(JSON.stringify(sb.out));
}
const open = (store, defaults) => openTiles(store, defaults).map((t) => t.id);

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

test("磚塊升級：舊存檔股票磚塊從 /apps/stocks/long/ 改為總覽，順序與其他/已刪磚塊不變", () => {
  const defaults = [tile("a"), tile("b"), tile("stocks", "https://bowsuuse.com/apps/stocks/")];
  const saved = [
    tile("stocks", "https://bowsuuse.com/apps/stocks/long/"),
    tile("custom", "https://bowsuuse.com/apps/stocks/long/"),
    tile("a", "https://example.com/a"),
  ];
  const store = { [KEY]: JSON.stringify(saved) };
  const got = openTiles(store, defaults);
  assert.deepEqual(got.map((t) => t.id), ["stocks", "custom", "a"]);
  assert.equal(got[0].url, "https://bowsuuse.com/apps/stocks/");
  assert.equal(got[1].url, "https://bowsuuse.com/apps/stocks/long/");
  assert.equal(JSON.parse(store[KEY])[0].url, "https://bowsuuse.com/apps/stocks/");
  assert.ok(JSON.parse(store[MIG]).includes("stocks-overview"));
  // 重新載入仍保留原樣，已刪除的 b 不會被補回
  assert.deepEqual(open(store, defaults), ["stocks", "custom", "a"]);
});

test("磚塊升級：只改一次，使用者之後自訂或改回的連結不會再被覆寫", () => {
  const defaults = [tile("stocks", "https://bowsuuse.com/apps/stocks/")];
  const store = {
    [KEY]: JSON.stringify([tile("stocks", "https://bowsuuse.com/apps/stocks/long/")]),
    [SEEN]: JSON.stringify(["stocks"]),
  };
  assert.equal(openTiles(store, defaults)[0].url, "https://bowsuuse.com/apps/stocks/");
  // 模擬使用者在編輯版面改回長線或自訂連結
  store[KEY] = JSON.stringify([tile("stocks", "https://bowsuuse.com/apps/stocks/long/")]);
  assert.equal(openTiles(store, defaults)[0].url, "https://bowsuuse.com/apps/stocks/long/");
  assert.equal(JSON.parse(store[KEY])[0].url, "https://bowsuuse.com/apps/stocks/long/");
});

test("磚塊升級：已刪除股票磚塊的舊裝置不會被補回", () => {
  const defaults = [tile("a"), tile("stocks", "https://bowsuuse.com/apps/stocks/")];
  const store = { [KEY]: JSON.stringify([tile("a")]), [SEEN]: JSON.stringify(["a", "stocks"]) };
  assert.deepEqual(open(store, defaults), ["a"]);
  assert.deepEqual(open(store, defaults), ["a"]);
});

test("角色小圖：熊貓與兔子靜態與動畫版皆為透明底 WebP；今天頁預載、固定尺寸與文字不截斷", () => {
  for (const name of ["pd-work.webp", "pd-sleep.webp", "rb-work.webp"]) {
    const buf = readFileSync(new URL("../site/office/chars/" + name, import.meta.url));
    assert.equal(buf.slice(12, 16).toString(), "VP8X", name + " 應為 VP8X");
    assert.ok((buf[20] & 16) !== 0, name + " 應含透明通道");
  }
  for (const k of ["pd", "rb"]) for (const p of ["work", "sleep", "bad"]) {
    const name = "anim/" + k + "-" + p + ".webp";
    const buf = readFileSync(new URL("../site/office/chars/" + name, import.meta.url));
    assert.equal(buf.slice(12, 16).toString(), "VP8X", name + " 應為 VP8X");
    assert.ok((buf[20] & 16) !== 0, name + " 應含透明通道");
    assert.ok((buf[20] & 2) !== 0, name + " 應為動畫 WebP");
  }
  const tdHtml = read("site/apps/today/index.html");
  assert.match(tdHtml, /rel="preload" as="image" href="\/office\/chars\/anim\/pa-work\.webp"/);
  assert.match(tdHtml, /rel="preload" as="image" href="\/office\/chars\/anim\/wa-sleep\.webp"/);
  const nowJs = read("site/apps/today/now-card.js");
  assert.match(nowJs, /width="56" height="56" decoding="sync" fetchpriority="high"/);
  const tdJs = read("site/apps/today/today.js");
  assert.match(tdJs, /<\/b> 筆待申請/);
  const tdCss = read("site/apps/today/today.css");
  assert.doesNotMatch(tdCss, /\.rows \.tx\{[^}]*text-overflow:ellipsis/);
  assert.doesNotMatch(tdCss, /\.checks \.d\{[^}]*text-overflow:ellipsis/);
});
