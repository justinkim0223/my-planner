/* 2027 내 속도 플래너 — 서비스 워커
   1) 홈 화면에 추가(설치) 요건 충족
   2) 한 번 열어 둔 화면은 인터넷이 끊겨도 열림
   화면(index.html)은 네트워크 우선 → 새 버전이 바로 반영되고,
   나머지 파일은 캐시 우선으로 빠르게 뜹니다. */

var CACHE_PREFIX = 'naesokdo-v2:' + self.registration.scope + ':';
var CACHE = CACHE_PREFIX + '1';
var ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './favicon-32.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) { return c.addAll(ASSETS); })
      .then(function () { return self.skipWaiting(); })
      .catch(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.map(function (k) {
          if (k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE) return caches.delete(k);
          return null;
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin || url.href.indexOf(self.registration.scope) !== 0) return;

  /* 화면 이동: 네트워크 우선, 실패하면 저장된 화면 */
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(function (res) {
          if (res.ok && (url.pathname === new URL('./', self.registration.scope).pathname || url.pathname === new URL('./index.html', self.registration.scope).pathname)) {
            var copy = res.clone();
            caches.open(CACHE).then(function (c) { c.put('./index.html', copy); });
          }
          return res;
        })
        .catch(function () {
          return caches.open(CACHE).then(function(c){
            return c.match('./index.html').then(function(hit){ return hit || c.match('./'); });
          });
        })
    );
    return;
  }

  /* 그 밖의 파일: 캐시 우선 */
  e.respondWith(
    caches.open(CACHE).then(function(c){ return c.match(req); }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.status === 200 && res.type === 'basic') {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      });
    })
  );
});
