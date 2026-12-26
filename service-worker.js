// Service Worker cho Sổ Tay Chi Tiêu Gia Đình
const CACHE_NAME = 'chitieu-v2.6';
const urlsToCache = [
    './',
    './index.html',
    './style.css?v=2.6',
    './themes.css?v=2.6',
    './seasons.css?v=2.6',
    './seasons.js?v=2.6',
    './script.js?v=2.6',
    './wallets.js?v=2.6',
    './reports.js?v=2.6',
    './manifest.json',
    './icons/icon.svg',
    './icons/icon-180x180.png',
    './icons/icon-192x192.png'
];

self.addEventListener('install', function(event) {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(function(cache) {
                return cache.addAll(urlsToCache);
            })
            .then(function() {
                return self.skipWaiting();
            })
            .catch(function(error) {
                console.log('[Service Worker] Cache error:', error);
            })
    );
});

self.addEventListener('activate', function(event) {
    event.waitUntil(
        caches.keys().then(function(cacheNames) {
            return Promise.all(
                cacheNames.map(function(cacheName) {
                    if (cacheName !== CACHE_NAME) {
                        return caches.delete(cacheName);
                    }
                })
            );
        }).then(function() {
            return self.clients.claim();
        })
    );
});

self.addEventListener('message', function(event) {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});

// Network First (bypassing stale HTTP disk cache for app assets) with safe offline fallback
self.addEventListener('fetch', function(event) {
    var request = event.request;
    if (request.method !== 'GET') return;
    if (!request.url.startsWith('http://') && !request.url.startsWith('https://')) return;
    if (request.url.includes('firebaseio.com') ||
        request.url.includes('googleapis.com') ||
        request.url.includes('gstatic.com') ||
        request.url.includes('firebaseapp.com')) {
        return;
    }

    var isSameOrigin = request.url.startsWith(self.location.origin);
    var networkRequest = isSameOrigin ? new Request(request, { cache: 'no-cache' }) : request;

    event.respondWith(
        fetch(networkRequest)
            .then(function(response) {
                if (response && response.status === 200 && response.type === 'basic') {
                    var responseToCache = response.clone();
                    caches.open(CACHE_NAME).then(function(cache) {
                        cache.put(request, responseToCache);
                    });
                }
                return response;
            })
            .catch(function() {
                return caches.match(request).then(function(response) {
                    if (response) return response;
                    return caches.match(request, { ignoreSearch: true }).then(function(fallback) {
                        if (fallback) return fallback;
                        if (request.mode === 'navigate') {
                            return caches.match('./index.html') || caches.match('/index.html');
                        }
                    });
                });
            })
    );
});

self.addEventListener('push', function(event) {
    var options = {
        body: event.data ? event.data.text() : 'Bạn có thông báo mới!',
        icon: './icons/icon-192x192.png',
        badge: './icons/icon-96x96.png',
        vibrate: [100, 50, 100],
        data: { dateOfArrival: Date.now() }
    };
    event.waitUntil(
        self.registration.showNotification('Sổ Tay Chi Tiêu', options)
    );
});
