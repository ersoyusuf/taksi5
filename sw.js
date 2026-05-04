const CACHE_NAME = 'taksimetre-v1';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    }).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Web Share Target POST yakalama
  if (event.request.method === 'POST' && url.pathname === '/index.html') {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const text = formData.get('text') || '';
          const sharedUrl = formData.get('url') || '';
          const title = formData.get('title') || '';

          // Paylaşılan veriyi IndexedDB'ye kaydet
          const db = await openDB('share-data', 1);
          await db.put('shares', { text, url: sharedUrl, title, time: Date.now() }, 'last-share');

          // 303 redirect ile GET'e çevir
          return Response.redirect('/index.html?shared=1', 303);
        } catch (e) {
          return Response.redirect('/index.html?shared=1', 303);
        }
      })()
    );
    return;
  }

  // Normal cache-first stratejisi
  event.respondWith(
    caches.match(event.request).then((cached) => {
      return cached || fetch(event.request).then((response) => {
        if (response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      });
    }).catch(() => {
      // Offline fallback
      if (event.request.mode === 'navigate') {
        return caches.match('/index.html');
      }
    })
  );
});

// IndexedDB helper
function openDB(name, version) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, version);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('shares');
    };
  });
}
