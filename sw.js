// Туристик: офлайн. Отдаём из кэша сразу, кэш обновляем в фоне.
// При выпуске новой версии поменяй номер — удалятся только старые кэши Туристика.
// Данные человека (IndexedDB) service worker не трогает никогда.
var CACHE = 'turistik-v20';
// Фото примера (primer/) — отдельный кэш: кладём при первом открытии примера, версия приложения его не сбрасывает.
var PRIMER = 'turistik-primer-1';
var FILES = ['./', './index.html', './manifest.webmanifest',
  './icon-180.png', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES.map(function (u) { return new Request(u, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('turistik-') === 0 && k !== CACHE && k !== PRIMER; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  // Чужие адреса (в том числе поиск фото в Wikimedia Commons) не трогаем и не кэшируем.
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (/\/(?:primer|istanbul)\/[^\/]+\.jpg$/.test(new URL(req.url).pathname)) {
    // фото примера не меняются: из кэша, а если нет — из сети и в кэш
    e.respondWith(caches.open(PRIMER).then(function (c) {
      return c.match(req, { ignoreSearch: true }).then(function (h) {
        return h || fetch(req.url, { credentials: 'same-origin' }).then(function (res) {
          if (res && res.ok && res.type === 'basic') { var copy = res.clone(); return c.put(req.url, copy).then(function () { return res; }, function () { return res; }); }
          return res;
        });
      });
    }));
    return;
  }
  // Сеть — в фоне: свежая версия попадёт в кэш и откроется при следующем запуске.
  var net = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (res) {
    if (!res || !res.ok || res.type !== 'basic') return res;
    var copy = res.clone();
    return caches.open(CACHE).then(function (c) { return c.put(req, copy); }).then(function () { return res; }, function () { return res; });
  });
  var hit = caches.open(CACHE).then(function (c) { return c.match(req, { ignoreSearch: true }); });
  e.respondWith(hit.then(function (h) {
    return h || net.catch(function () {
      return req.mode === 'navigate' ? caches.match('./index.html', { ignoreSearch: true }).then(function (r) { return r || Response.error(); }) : Response.error();
    });
  }));
  // waitUntil — синхронно в обработчике (иначе Safari может оборвать ответ из кэша)
  try { e.waitUntil(net.then(function () {}, function () {})); } catch (err) {}
});
