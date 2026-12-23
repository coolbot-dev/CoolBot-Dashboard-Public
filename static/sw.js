// Service Worker for mobile dashboard PWA
const CACHE_VERSION = 'v10';
const CACHE_NAME = `dashboard-mobile-${CACHE_VERSION}`;
const API_CACHE_NAME = `dashboard-api-${CACHE_VERSION}`;
const IMAGE_CACHE_NAME = `dashboard-images-${CACHE_VERSION}`;

// Assets to cache immediately on install
// NOTE: All icon files and manifest are excluded so iOS can fetch them directly
const STATIC_ASSETS = [
  '/m/',
  '/m/select-server',
  '/coolbot.png'
];

// API endpoints to cache (with TTL)
const API_CACHE_CONFIG = {
  '/api/roster-list-simple': 60 * 1000, // 1 minute
  '/api/roster-list-archive': 60 * 1000, // 1 minute
  '/api/roster-full': 30 * 1000, // 30 seconds
  '/api/roster-archive': 5 * 60 * 1000, // 5 minutes (archived rosters change less)
};

// Max cache sizes
const MAX_API_CACHE_SIZE = 100; // Max 100 API responses
const MAX_IMAGE_CACHE_SIZE = 200; // Max 200 images

// Install event - cache static assets
self.addEventListener('install', (event) => {
  console.log('[Service Worker] Installing...');
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[Service Worker] Caching static assets');
      return cache.addAll(STATIC_ASSETS);
    }).then(() => {
      console.log('[Service Worker] Skip waiting');
      return self.skipWaiting();
    })
  );
});

// Activate event - cleanup old caches
self.addEventListener('activate', (event) => {
  console.log('[Service Worker] Activating...');
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => 
            (name.startsWith('dashboard-mobile-') && name !== CACHE_NAME) ||
            (name.startsWith('dashboard-api-') && name !== API_CACHE_NAME) ||
            (name.startsWith('dashboard-images-') && name !== IMAGE_CACHE_NAME) ||
            (name.startsWith('coolbot-mobile-')) ||
            (name.startsWith('coolbot-api-')) ||
            (name.startsWith('coolbot-images-'))
          )
          .map((name) => {
            console.log('[Service Worker] Deleting old cache:', name);
            return caches.delete(name);
          })
      );
    }).then(() => {
      console.log('[Service Worker] Claiming clients');
      return self.clients.claim();
    })
  );
});

// Helper: Check if API response is still fresh
function isResponseFresh(response, maxAge) {
  if (!response) return false;
  
  const cachedTime = response.headers.get('sw-cached-time');
  if (!cachedTime) return false;
  
  const age = Date.now() - parseInt(cachedTime);
  return age < maxAge;
}

// Helper: Add timestamp to response
async function addTimestampToResponse(response) {
  const clonedResponse = response.clone();
  const blob = await clonedResponse.blob();
  const headers = new Headers(response.headers);
  headers.set('sw-cached-time', Date.now().toString());
  
  return new Response(blob, {
    status: response.status,
    statusText: response.statusText,
    headers: headers
  });
}

// Helper: Trim cache to max size
async function trimCache(cacheName, maxSize) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  
  if (keys.length > maxSize) {
    // Delete oldest entries
    const toDelete = keys.slice(0, keys.length - maxSize);
    await Promise.all(toDelete.map(key => cache.delete(key)));
  }
}

// Fetch event - smart caching strategy
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (url.pathname === '/icon.png' || url.pathname === '/favicon.ico') return;

  // ONLY handle /m/ routes - let everything else (desktop /u/ routes) pass through
  // This prevents the service worker from interfering with desktop navigation
  if (!url.pathname.startsWith('/m/') && !url.pathname.startsWith('/api/') && !url.pathname.match(/\.(jpg|jpeg|png|gif|webp|svg|avif)$/i)) {
    return; // Let browser handle desktop routes normally
  }

  // Skip non-GET requests
  if (request.method !== 'GET') {
    return;
  }

  // Skip cross-origin requests
  if (url.origin !== location.origin) {
    return;
  }

  // Handle API requests with stale-while-revalidate
  if (url.pathname.startsWith('/api/')) {
    // Determine cache duration based on endpoint
    let maxAge = 30 * 1000; // Default 30 seconds
    for (const [endpoint, ttl] of Object.entries(API_CACHE_CONFIG)) {
      if (url.pathname.includes(endpoint)) {
        maxAge = ttl;
        break;
      }
    }

    event.respondWith(
      caches.open(API_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        
        // Check if cached response is still fresh
        if (cached && isResponseFresh(cached, maxAge)) {
          // Return cached and update in background
          fetch(request)
            .then(async (response) => {
              if (response.ok) {
                const timestampedResponse = await addTimestampToResponse(response);
                cache.put(request, timestampedResponse);
                trimCache(API_CACHE_NAME, MAX_API_CACHE_SIZE);
              }
            })
            .catch(() => {});
          
          return cached;
        }

        // Fetch fresh data
        try {
          const response = await fetch(request);
          if (response.ok) {
            const timestampedResponse = await addTimestampToResponse(response.clone());
            cache.put(request, timestampedResponse);
            trimCache(API_CACHE_NAME, MAX_API_CACHE_SIZE);
          }
          return response;
        } catch (error) {
          // Return stale cache if network fails
          if (cached) {
            console.log('[Service Worker] Returning stale cache due to network error');
            return cached;
          }
          throw error;
        }
      })
    );
    return;
  }

  // Cache images (avatars, icons) with longer TTL
  if (request.destination === 'image' || url.pathname.match(/\.(jpg|jpeg|png|gif|webp|svg|avif)$/i)) {
    event.respondWith(
      caches.open(IMAGE_CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request);
        
        if (cached) {
          // Return cached image immediately, update in background
          fetch(request)
            .then((response) => {
              if (response.ok) {
                cache.put(request, response);
                trimCache(IMAGE_CACHE_NAME, MAX_IMAGE_CACHE_SIZE);
              }
            })
            .catch(() => {});
          
          return cached;
        }

        // Not cached, fetch and cache
        try {
          const response = await fetch(request);
          if (response.ok) {
            cache.put(request, response.clone());
            trimCache(IMAGE_CACHE_NAME, MAX_IMAGE_CACHE_SIZE);
          }
          return response;
        } catch (error) {
          console.error('[Service Worker] Image fetch failed:', error);
          throw error;
        }
      })
    );
    return;
  }

  // Network-first strategy for HTML pages
  if (request.headers.get('accept')?.includes('text/html')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Clone and cache the response
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, responseClone);
          });
          return response;
        })
        .catch(() => {
          // Fallback to cache
          return caches.match(request).then((cached) => {
            return cached || caches.match('/m/');
          });
        })
    );
    return;
  }

  // Cache-first strategy for static assets (JS, CSS, fonts)
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        // Return cached version and update in background
        fetch(request).then((response) => {
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, response);
          });
        }).catch(() => {
          // Ignore network errors
        });
        return cached;
      }

      // Not in cache, fetch from network
      return fetch(request).then((response) => {
        // Cache the fetched response
        const responseClone = response.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(request, responseClone);
        });
        return response;
      });
    })
  );
});

// Handle messages from clients
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  if (event.data && event.data.type === 'GET_VERSION') {
    const port = event.ports && event.ports[0];
    if (port) {
      port.postMessage({
        cacheVersion: CACHE_VERSION,
        cacheNames: [CACHE_NAME, API_CACHE_NAME, IMAGE_CACHE_NAME]
      });
    }
  }
  
  if (event.data && event.data.type === 'CLEAR_CACHE') {
    event.waitUntil(
      caches.keys().then((cacheNames) => {
        return Promise.all(
          cacheNames.map((name) => caches.delete(name))
        );
      })
    );
  }

  if (event.data && event.data.type === 'CLEAR_API_CACHE') {
    event.waitUntil(caches.delete(API_CACHE_NAME));
  }

  if (event.data && event.data.type === 'CLEAR_IMAGE_CACHE') {
    event.waitUntil(caches.delete(IMAGE_CACHE_NAME));
  }

  // Manual cache trigger for specific data
  if (event.data && event.data.type === 'CACHE_ROSTER_DATA') {
    const { url, data } = event.data;
    event.waitUntil(
      caches.open(API_CACHE_NAME).then(async (cache) => {
        const response = new Response(JSON.stringify(data), {
          headers: {
            'Content-Type': 'application/json',
            'sw-cached-time': Date.now().toString()
          }
        });
        await cache.put(url, response);
      })
    );
  }
});

// Push notification handler (for future use)
self.addEventListener('push', (event) => {
  if (!event.data) return;

  const data = event.data.json();
  const options = {
    body: data.body || 'New notification',
    icon: '/icon.png',
    badge: '/icon.png',
    vibrate: [200, 100, 200],
    data: data.data || {},
    actions: data.actions || []
  };

  event.waitUntil(
    self.registration.showNotification(data.title || 'Dashboard', options)
  );
});

// Notification click handler
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // If a window is already open, focus it
      for (const client of clientList) {
        if (client.url.includes('/m/') && 'focus' in client) {
          return client.focus();
        }
      }
      // Otherwise, open a new window
      if (clients.openWindow) {
        return clients.openWindow(event.notification.data.url || '/m/');
      }
    })
  );
});
