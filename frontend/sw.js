const CACHE_NAME = 'fido-cache-v2';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './shop.html',
  './product-view.html',
  './checkout.html',
  './login.html',
  './orders.html',
  './admin.html',
  './css/tailwind.css',
  './toast.js',
  './manifest.json',
  './assets/icon.png'
];

// Install Event - Cache Core Assets
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      // Use map to cache individually so one failure doesn't kill the whole install
      return Promise.allSettled(
        ASSETS_TO_CACHE.map(url => cache.add(url))
      );
    })
  );
  self.skipWaiting();
});

// Activate Event - Clean up old caches
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

// Fetch Event
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // 1. Stale-While-Revalidate for API requests
  if (event.request.method === 'GET' && url.pathname.includes('/api/')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(cache => {
        return cache.match(event.request).then(cachedResponse => {
          const fetchPromise = fetch(event.request).then(networkResponse => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(event.request, networkResponse.clone());
            }
            return networkResponse;
          }).catch(err => {
            console.error("SW API Fetch failed:", err);
          });
          
          // Return cached response immediately, or wait for fetch if no cache
          return cachedResponse || fetchPromise;
        });
      })
    );
    return;
  }

  // 2. Network First for other assets (HTML, CSS, JS, Images)
  if (event.request.method !== 'GET') return;
  
  event.respondWith(
    fetch(event.request)
      .then(response => {
        if (response && response.status === 200 && response.type === 'basic') {
          const responseToCache = response.clone();
          caches.open(CACHE_NAME).then(cache => {
            cache.put(event.request, responseToCache);
          });
        }
        return response;
      })
      .catch(() => {
        return caches.match(event.request);
      })
  );
});
