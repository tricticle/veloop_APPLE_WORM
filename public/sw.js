const CACHE_NAME = 'apple-worm-shell-v1'
const PRECACHE_URLS = [
  '/',
  '/levels',
  '/help',
  '/manifest.webmanifest',
  '/icon.svg',
  '/icon-192x192.png',
  '/icon-512x512.png',
  '/apple-icon.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).catch(() => {}),
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
      ),
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  // Never cache API calls, reward verifications, or auth traffic
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/_next/webpack')) {
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const clone = response.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => {})
          return response
        })
        .catch(() => caches.match(request).then((res) => res || caches.match('/'))),
    )
    return
  }

  if (
    url.origin === self.location.origin &&
    /\.(?:png|svg|ico|webp|woff2|css|js|webmanifest)$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const fetched = fetch(request)
          .then((response) => {
            if (response.ok) {
              const clone = response.clone()
              caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => {})
            }
            return response
          })
          .catch(() => cached)
        return cached || fetched
      }),
    )
  }
})
