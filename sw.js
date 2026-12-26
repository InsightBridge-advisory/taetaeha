// 태태하 노래방 — 앱 파일을 폰에 담아 두어 빨리 열리게 함(영상은 담지 않음)
const V = "tth-v1";
const SHELL = ["./", "index.html", "style.css", "app.js", "songs.js", "manifest.webmanifest",
  "fonts/Jalnan.woff", "img/taeo.jpg", "img/taei.jpg", "img/hajun.jpg", "img/family.jpg", "img/three.jpg",
  "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return; // 유튜브·글꼴 CDN은 그대로
  // 새 판을 먼저 받고, 안 되면 담아 둔 것
  e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(V).then(c => c.put(e.request, cp)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
