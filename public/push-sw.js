const STATIC_CACHE = 'karma-loop-static-v1'
const META_CACHE = 'karma-loop-meta-v1'
const ACTIVE_CACHES = new Set([STATIC_CACHE, META_CACHE])
const MAX_STATIC_ENTRIES = 180
const MEDIA_EXT_RE = /\.(webp|png|svg|ico|woff2?|jpg|jpeg|gif)$/i

function isStaticAssetPath(pathname) {
  return (
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/art-packs/') && pathname.includes('/assets/') ||
    pathname.startsWith('/karma-assets/') ||
    MEDIA_EXT_RE.test(pathname)
  )
}

function isManifestPath(pathname) {
  return (
    pathname === '/manifest.webmanifest' ||
    (pathname.startsWith('/art-packs/') && pathname.endsWith('/manifest.json'))
  )
}

async function trimCache(cache, maxEntries) {
  const keys = await cache.keys()
  if (keys.length <= maxEntries) return
  const overflow = keys.length - maxEntries
  for (let i = 0; i < overflow; i += 1) {
    await cache.delete(keys[i])
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(
        names
          .filter((name) => name.startsWith('karma-loop-') && !ACTIVE_CACHES.has(name))
          .map((name) => caches.delete(name)),
      )
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname === '/push-sw.js') return

  if (isStaticAssetPath(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC_CACHE)
        const cached = await cache.match(request)
        if (cached) return cached
        const response = await fetch(request)
        if (response.ok) {
          await cache.put(request, response.clone())
          void trimCache(cache, MAX_STATIC_ENTRIES)
        }
        return response
      })(),
    )
    return
  }

  if (isManifestPath(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(META_CACHE)
        const cached = await cache.match(request)
        const networkPromise = fetch(request)
          .then(async (response) => {
            if (response.ok) {
              await cache.put(request, response.clone())
            }
            return response
          })
          .catch(() => cached)
        return cached || (await networkPromise)
      })(),
    )
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(META_CACHE)
        try {
          const response = await fetch(request)
          if (response.ok) {
            await cache.put('/', response.clone())
          }
          return response
        } catch {
          return (await cache.match('/')) || Response.error()
        }
      })(),
    )
  }
})

self.addEventListener('push', (event) => {
  const data = event.data?.json() ?? {}
  event.waitUntil(
    self.registration.showNotification(data.title || 'Karma Loop', {
      body: data.body || '自动结束时间已到',
      icon: '/icon-192.png',
      tag: `timer-${data.timerId || ''}`,
      data: { url: '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      })
      const existing = windows.find(
        (client) => new URL(client.url).origin === self.location.origin,
      )
      if (existing) return existing.focus()
      return self.clients.openWindow('/')
    })(),
  )
})
