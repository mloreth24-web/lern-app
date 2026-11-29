/* =========================================================
   Service Worker – sorgt dafür, dass die App auch offline läuft.
   Strategie "Netz zuerst": Mit Internet gibt es immer die neuesten
   Fragen, ohne Internet die zuletzt gespeicherte Version.
   ========================================================= */
const CACHE = 'lernapp-v1';
const GRUNDDATEIEN = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', ereignis => {
  ereignis.waitUntil(caches.open(CACHE).then(c => c.addAll(GRUNDDATEIEN)));
  self.skipWaiting();
});

self.addEventListener('activate', ereignis => {
  ereignis.waitUntil(
    caches.keys().then(namen => Promise.all(namen.filter(n => n !== CACHE).map(n => caches.delete(n))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', ereignis => {
  const anfrage = ereignis.request;
  if (anfrage.method !== 'GET' || new URL(anfrage.url).origin !== location.origin) return;

  ereignis.respondWith(
    fetch(anfrage)
      .then(antwort => {
        if (antwort.ok) {
          const kopie = antwort.clone();
          caches.open(CACHE).then(c => c.put(anfrage, kopie));
        }
        return antwort;
      })
      .catch(() => caches.match(anfrage, { ignoreSearch: true }))
  );
});
