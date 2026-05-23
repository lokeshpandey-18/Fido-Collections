const CACHE_NAME = 'fido-cache-v5'; // Incremented version to force refresh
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

  // 1. Stale-While-Revalidate for API requests
  if (isApiRequest) {
    event.respondWith(
      caches.open(CACHE_NAME).then(cache => {
        return cache.match(event.request).then(cachedResponse => {
          const fetchPromise = fetch(event.request).then(networkResponse => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(event.request, networkResponse.clone());
            }
            return networkResponse;
          }).catch(() => cachedResponse);
          return cachedResponse || fetchPromise;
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
          return cache.match(OFFLINE_URL);
        }
        
        return null;
      })
  );
});
