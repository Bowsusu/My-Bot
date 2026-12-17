// 家人版「螢幕恆亮」開關（Bow 12-17）：開著時這頁在前面就不會自動暗掉（瀏覽器 Screen Wake Lock）。
// 切到別的 App 或鎖螢幕瀏覽器會自動放掉，回到這頁再自動打開；選擇記在這台手機（localStorage）。
// 舊手機不支援就整個開關不顯示；拿掉這支檔案頁面照常運作。
(function () {
  "use strict";
  var KEY = "fam-wake", lock = null;
  var box = document.getElementById("famWake");
  if (!box || !("wakeLock" in navigator)) return;
  var on = localStorage.getItem(KEY) === "1";
  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "fam-wake";
  box.appendChild(btn);
  box.hidden = false;

  function paint(note) {
    btn.setAttribute("aria-pressed", String(on));
    btn.textContent = on ? "☀️ 螢幕恆亮：開" : "🌙 螢幕恆亮：關";
    var s = box.querySelector("small") || box.appendChild(document.createElement("small"));
    s.textContent = note || (on ? "這頁開著時螢幕不會暗掉，比較耗電" : "開了之後看盤時螢幕不會自己暗掉");
  }
  function grab() {
    if (!on || lock || document.visibilityState !== "visible") return;
    navigator.wakeLock.request("screen").then(function (l) {
      lock = l;
      l.addEventListener("release", function () { lock = null; });
      paint();
    }).catch(function () { paint("這支手機暫時不能恆亮（可能是省電模式），等一下再試"); });
  }
  function drop() { if (lock) { lock.release().catch(function () {}); lock = null; } }
  btn.addEventListener("click", function () {
    on = !on;
    localStorage.setItem(KEY, on ? "1" : "0");
    if (on) grab(); else drop();
    paint();
  });
  document.addEventListener("visibilitychange", grab);
  paint();
  grab();
})();
