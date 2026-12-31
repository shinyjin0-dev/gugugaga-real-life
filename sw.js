/* 리얼 3D 구구가가 라이프 – PWA 서비스 워커
 * - HTML/내비게이션: network-first (최신 버전 우선, 오프라인 시 캐시 폴백)
 *   · v3: HTTP 캐시(max-age=600)를 건너뛰고 매번 서버에 재확인(cache: 'no-cache')해서
 *     새 버전이 올라오면 다음 실행에 바로 반영
 * - 정적 에셋: stale-while-revalidate (캐시 먼저 응답 후 백그라운드 갱신)
 * - 외부 origin 요청: 건드리지 않음
 */
const CACHE = 'gugugaga-life-v5-3';
const SCOPE = self.registration.scope;
const CORE = [
  SCOPE,
  SCOPE + 'index.html',
  SCOPE + 'manifest.json',
  SCOPE + 'icons/icon-192.png',
  SCOPE + 'icons/icon-512.png',
  SCOPE + 'icons/icon-maskable-512.png',
  SCOPE + 'icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      /* v3: 설치 캐시도 HTTP 캐시를 건너뛰고 새로 받아요 */
      .then((cache) => cache.addAll(CORE.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isHtmlRequest(request, url) {
  if (request.mode === 'navigate') return true;
  const scopePath = new URL(SCOPE).pathname;
  return url.pathname === scopePath || url.pathname === scopePath + 'index.html';
}

function putInCache(request, response) {
  if (!response || !response.ok) return;
  const copy = response.clone();
  caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // 외부 origin 요청은 브라우저에 그대로 맡김

  // 1) HTML / 내비게이션: network-first, 오프라인일 때 캐시 폴백
  if (isHtmlRequest(request, url)) {
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((response) => {
          putInCache(request, response);
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE);
          return (
            (await cache.match(request, { ignoreSearch: true })) ||
            (await cache.match(SCOPE)) ||
            (await cache.match(SCOPE + 'index.html')) ||
            Response.error()
          );
        })
    );
    return;
  }

  // 2) 정적 에셋: stale-while-revalidate
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      const network = fetch(request, { cache: 'no-cache' })
        .then((response) => {
          putInCache(request, response);
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
