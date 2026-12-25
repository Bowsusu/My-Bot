// 虛擬辦公室（site/office/）：天氣窗寬螢幕裁切與城市選單定位。全部離線、假資料。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const sandbox = { window: {}, Intl, Date };
vm.runInNewContext(read("site/office/office-state.js"), sandbox);
const S = sandbox.window.OfficeState;

test("天氣窗：寬螢幕不裁切太陽／月亮／雲／閃電，城市選單置於按鈕下方不遮擋", () => {
  const css = read("site/office/office.css");
  assert.match(css, /#office \.wctrl\{position:absolute;left:8px;top:8px/);
  assert.match(css, /#office \.wlbl\{position:relative;/);
  assert.match(css, /#office \.cities\{position:absolute;left:0;top:calc\(100% \+ 4px\)/);

  const src = read("site/office/office.js");
  const winHead = src.slice(src.indexOf("function windowSvg"), src.indexOf("function panels")) + "\nglobalThis.out={windowSvg,windowHtml}";
  const sb = {
    S,
    W: { city: () => ["台北", 25, 121], CITIES: [["台北"], ["新北"]] },
    wx: { temp: 21, code: 95 },
    cityOpen: true,
    esc: (s) => String(s),
    Intl, Date,
  };
  vm.runInNewContext(winHead, sb);
  const svg = sb.out.windowSvg("day", "storm");
  assert.doesNotMatch(svg, /<svg viewBox="0 0 300 120" preserveAspectRatio="xMidYMax slice"/);
  assert.match(svg, /viewBox="0 0 1200 120" preserveAspectRatio="xMinYMax slice"/);
  assert.match(svg, /viewBox="0 0 120 120" preserveAspectRatio="xMaxYMid meet"/);
  assert.match(svg, /viewBox="0 0 300 120" preserveAspectRatio="xMidYMid meet"/);
  assert.match(svg, /<pattern id="ofWinPat"/);
  const html = sb.out.windowHtml();
  assert.match(html, /<div class="wctrl"><button[^>]*id="ofCity"[^>]*>[\s\S]*<\/button><div class="cities"/);
});
