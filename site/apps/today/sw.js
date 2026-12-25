// 「今天」頁的 Service Worker：只快取頁面外殼（HTML、CSS、JS、圖示、角色圖），讓手機離線開啟不會白畫面。
// 不快取 /api/*（資料由 today.js 自己存最後一次，並標示時間）；有網路時一律先抓最新版，抓不到才用快取。
const CACHE = 'today-shell-v5';
// 今天頁會用到的角色圖（跟 now-card.js 的 captain、lemon 一致）：anim/ 是動畫版，另一份是系統設定「減少動態」時用的靜態圖
const CHARS = ['pa-work', 'pa-bad', 'wa-work', 'wa-sleep'].flatMap((n) => ['/office/chars/anim/' + n + '.webp', '/office/chars/' + n + '.webp']);
const SHELL = ['/apps/today/', '/apps/today/today.css', '/apps/today/today.js', '/apps/today/now-card.js', '/apps/today/phone.js', '/apps/today/phone.css',
  '/apps/today/manifest.webmanifest', '/cockpit.css', '/cockpit-nav.js', '/tabbar.css', '/tabbar.js', '/icons/cockpit-192.png', ...CHARS];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) =>
    fetch(u, { credentials: 'same-origin', cache: 'no-store' }).then((r) => (r.ok && !r.redirected ? c.put(u, r) : null)).catch(() => null)))));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('today-shell-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  const key = e.request.mode === 'navigate' ? '/apps/today/' : u.pathname;
  if (e.request.mode !== 'navigate' && !SHELL.includes(key)) return;
  if (CHARS.includes(key)) {
    e.respondWith(caches.match(key).then((cached) => {
      const net = fetch(e.request).then((r) => {
        if (r.ok && !r.redirected && r.type === 'basic') { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); }
        return r;
      }).catch(() => cached || Response.error());
      return cached || net;
    }));
    return;
  }
  e.respondWith(fetch(e.request).then((r) => {
    // 只存真正的頁面（Access 登入頁會是轉址，不存）
    if (r.ok && !r.redirected && r.type === 'basic') { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); }
    return r;
  }).catch(() => caches.match(key).then((m) => m || Response.error())));
});
