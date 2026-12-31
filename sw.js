/* Abre o app sem internet. A página vem da rede quando há conexão; os dados ficam a cargo do Firestore. */
const CACHE = 'muscle-tracker-v2';
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
const BASE = ['./', 'manifest.webmanifest', 'titulos.woff2', 'icone-192.png', 'icone-512.png'];
const LIBS = ['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map(f => SDK + f);

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll([...BASE, ...LIBS])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('muscle-tracker-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(resp => {
      if (resp.ok) { const copia = resp.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put('./', copia))); }
      return resp;
    }).catch(() => caches.match('./')));
  } else if (r.url.startsWith(SDK) || new URL(r.url).origin === location.origin) {
    e.respondWith(caches.match(r).then(m => m || fetch(r)));
  }
});
