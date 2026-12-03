// 크롬 PWA 설치용 Service Worker (HTML/JS 캐시 불일치 방지: 항상 최신 네트워크 응답 사용)
const CACHE_NAME = "game-sarangbang-v25";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(fetch(event.request));
});
