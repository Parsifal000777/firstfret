// Офлайн-режим: приложение сохраняется на телефоне и открывается без интернета.
// При каждом обновлении приложения меняй VERSION — тогда телефоны скачают новую версию.
const VERSION = 'firstfret-v8';
const FILES = [
  './',
  './index.html',
  './style.css',
  './songs.js',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

self.addEventListener('install', e => {
  // cache: 'reload' — берём файлы прямо с сервера, мимо временного кэша браузера
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== 'firstfret-fonts').map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Сначала отдаём сохранённое (мгновенно и без сети), в фоне проверяем обновление
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // шрифты Google: сохраняем при первом открытии, дальше работают без интернета
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open('firstfret-fonts').then(c => c.match(req).then(hit => hit ||
      fetch(req).then(res => { c.put(req, res.clone()); return res; }))));
    return;
  }
  if (url.origin !== location.origin) return;
  e.respondWith(
    caches.open(VERSION).then(cache =>
      cache.match(req, { ignoreSearch: true }).then(cached => {
        const fresh = fetch(req, { cache: 'no-cache' })
          .then(res => { if (res && res.ok) cache.put(req, res.clone()); return res; })
          .catch(() => cached || (req.mode === 'navigate' ? cache.match('./index.html') : undefined));
        return cached || fresh;
      })
    )
  );
});
