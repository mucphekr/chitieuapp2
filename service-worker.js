// Service Worker cho Sổ Tay Chi Tiêu Gia Đình
const CACHE_NAME = 'chitieu-v2.1';
const urlsToCache = [
    '/',
    '/index.html',
    '/style.css',
    '/themes.css',
    '/script.js',
    '/wallets.js',
    '/reports.js',
    '/manifest.json',
    '/icons/icon.svg'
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

// Network First with safe GET & same-origin/http(s) guards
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

    event.respondWith(
        fetch(request)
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
                    if (request.mode === 'navigate') {
                        return caches.match('/index.html');
                    }
                });
            })
    );
});

self.addEventListener('push', function(event) {
    var options = {
        body: event.data ? event.data.text() : 'Bạn có thông báo mới!',
        icon: '/icons/icon.svg',
        vibrate: [100, 50, 100],
        data: { dateOfArrival: Date.now() }
    };
    event.waitUntil(
        self.registration.showNotification('Sổ Tay Chi Tiêu', options)
    );
});
