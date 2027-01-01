const CACHE_NAME = 'fido-cache-v7'; // Incremented version to force refresh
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
  './offline.html',
  './assets/app_icon.png'
];

const OFFLINE_URL = './offline.html';

// Install Event
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return Promise.allSettled(
        ASSETS_TO_CACHE.map(url => cache.add(url))
      );
    })
  );
  self.skipWaiting();
});

// Activate Event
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
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  const isApiRequest = url.pathname.includes('/api/');
  const isImageRequest = url.hostname.includes('res.cloudinary.com') || 
                        url.pathname.match(/\.(png|jpg|jpeg|gif|webp|svg)$/);

  // 1. Network-First for API requests (always fresh data, offline fallback to cache)
  if (isApiRequest) {
    event.respondWith(
      fetch(event.request)
        .then(networkResponse => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, responseClone));
          }
          return networkResponse;
        })
        .catch(() => {
          return caches.match(event.request).then(cachedResponse => {
            return cachedResponse || new Response(
              JSON.stringify({ error: "Offline" }),
              { status: 503, headers: { 'Content-Type': 'application/json' } }
            );
          });
        })
    );
    return;
  }

  // 2. Cache-First for Images (Critical for offline viewing)
  if (isImageRequest) {
    event.respondWith(
      caches.match(event.request).then(cachedResponse => {
        if (cachedResponse) return cachedResponse;
        return fetch(event.request).then(networkResponse => {
          if (networkResponse && networkResponse.status === 200) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, responseToCache));
          }
          return networkResponse;
        }).catch(() => {
            // Fallback for failed image fetch
            return new Response(
              '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="#eee"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="20" fill="#aaa">Offline Image</text></svg>',
              { headers: { 'Content-Type': 'image/svg+xml' } }
            );
        });
      })
    );
    return;
  }

  // 3. Default: Network First, then Cache (for HTML/JS/CSS)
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
      .catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        const cachedResponse = await cache.match(event.request);
        if (cachedResponse) return cachedResponse;

        // Navigation fallback to offline.html
        if (event.request.mode === 'navigate') {
          return cache.match(OFFLINE_URL) || new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
        }
        
        return new Response('', { status: 503, statusText: 'Service Unavailable' });
      })
  );
});
