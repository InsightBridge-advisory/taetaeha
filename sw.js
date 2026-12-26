// 태태하 노래방 — 앱 파일을 폰에 담아 두고 거기서 바로 연다(영상은 담지 않음)
// 담아 둔 것을 먼저 보여 주고, 뒤에서 새 판을 받아 다음에 열 때 쓴다.
const V = "tth-v7";
const SHELL = ["./", "index.html", "style.css", "app.js", "songs.js", "manifest.webmanifest",
  "fonts/Jalnan.woff", "img/taeo.jpg", "img/taei.jpg", "img/hajun.jpg", "img/family.jpg", "img/three.jpg",
  "icons/icon-192.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return; // 유튜브는 그대로
  e.respondWith(caches.open(V).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
