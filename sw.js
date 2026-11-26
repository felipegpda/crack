// Service worker: guarda el juego para que funcione sin internet.
const CACHE = 'crack-v2';
const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './css/style.css',
  './js/core/achievements.js',
  './js/core/attributes.js',
  './js/core/awards.js',
  './js/core/career.js',
  './js/core/development.js',
  './js/core/events.js',
  './js/core/market.js',
  './js/core/match.js',
  './js/core/player.js',
  './js/core/rng.js',
  './js/core/world.js',
  './js/data/leagues.js',
  './js/data/names.js',
  './js/main.js',
  './js/save.js',
  './js/ui/common.js',
  './js/ui/editor.js',
  './js/ui/matchview.js',
  './js/ui/menus.js',
  './js/ui/pitch2d.js',
  './js/ui/screens.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

// Red primero (para recibir actualizaciones), caché si no hay conexión.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
