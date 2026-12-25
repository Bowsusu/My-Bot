// 大盤濾網（Bow 12-17）：股票四頁最上面一行「大盤在季線上／下」。資料是快照最上層 index（私人電腦收盤後算好）。
// 頁面放 <div id="stMkt"></div> 就好；這支獨立，拿掉不影響其他功能。只描述過去到今天，不是預測、不是買賣建議。
(function (root) {
  "use strict";
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function fmt(v, d) { return Number(v).toLocaleString("zh-TW", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }

  /** 資料時間：「12/24 收盤，」；沒有日期就不寫 */
  function dayText(x) { var m = /^\d{4}-(\d\d)-(\d\d)/.exec(x.d || ""); return m ? m[1] + "/" + m[2] + " 收盤，" : ""; }

  /** 純函式：回傳 {tone, head, text} 給畫面用；沒有資料回 null。季線後面的數字一律寫「季線值」，才不會看成大盤值 */
  function describe(x) {
    if (!x || typeof x.close !== "number" || typeof x.ma60 !== "number") return null;
    var arrow = x.chg > 0 ? "▲" : x.chg < 0 ? "▼" : "";
    var head = "大盤 " + fmt(x.close) + " " + arrow + fmt(Math.abs(x.chg_pct), 1) + "%";
    if (x.above) {
      return { tone: x.cross === "up" ? "up new" : "up", head: head,
        text: dayText(x) + (x.cross === "up" ? "大盤剛站回季線（季線值 " : "大盤在季線（季線值 ") + fmt(x.ma60) + "）之上，整體環境偏多" + (x.cross === "up" ? "；剛站回常會來回，仍要守好停損。" : "。") };
    }
    return { tone: "down", head: head,
      text: dayText(x) + "大盤低於季線（季線值 " + fmt(x.ma60) + "）" + (x.below_days > 1 ? "已 " + x.below_days + " 天" : "") +
        "，整體偏弱。這時多數股票容易跟著跌，常見做法是放慢腳步、少量分批、守好停損。" };
  }

  function mount() {
    var host = document.getElementById("stMkt");
    if (!host || !root.StocksData) return;
    root.StocksData.market().then(function (m) {
      var x = m.market && m.market.index, d = describe(x);
      if (!d) return;
      host.className = "st-mkt " + d.tone;
      host.setAttribute("role", "status");
      var dot = el("i");
      var b = el("b", null, d.head);
      var t = el("span", null, d.text + (m.stale ? "（離線，舊資料）" : ""));
      var q = el("button", "st-q", "?");
      q.type = "button";
      q.setAttribute("aria-label", "大盤濾網是什麼");
      var tip = el("p", "st-mkt-tip", "大盤＝加權指數，代表整個股市。季線＝最近 60 個交易日的平均。大盤在季線下，代表這三個月進場的人平均在賠，多數股票比較難漲。這只是看大環境，不代表個股一定跟著走，也不是買賣建議。");
      tip.hidden = true;
      q.addEventListener("click", function () { tip.hidden = !tip.hidden; });
      host.textContent = "";
      host.appendChild(dot); host.appendChild(b); host.appendChild(q); host.appendChild(t); host.appendChild(tip);
    }).catch(function () { /* 沒資料就不顯示 */ });
  }
  root.StocksMarketBar = { describe: describe };
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  }
})(typeof window !== "undefined" ? window : globalThis);
