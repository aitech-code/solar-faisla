/*
  Solar Faisla service worker: lets the app open and work WITHOUT a signal.
  All calculations run on the phone, so once the app has been opened online,
  the calculator, quotations, savings, guide and report all work offline.

  - Page visits: network first (so updates arrive), saved copy when offline.
  - App files (/assets/*, icons, logo): saved after the first download. Their
    names change with every release, so an old copy is never served by mistake.
  - Requests to other websites (Supabase tariff updates, admin login) are never
    touched: offline, the app simply uses its built-in verified tariff.
*/
const VERSION = 'solar-faisla-v1'
const APP_SHELL = ['/', '/manifest.webmanifest', '/logo.svg', '/icons/icon-192.png']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(APP_SHELL)))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return // never touch Supabase or other sites

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone()
          if (response.ok) caches.open(VERSION).then((cache) => cache.put('/', copy))
          return response
        })
        .catch(() => caches.match('/').then((cached) => cached || Response.error())),
    )
    return
  }

  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/') || url.pathname === '/logo.svg') {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone()
              caches.open(VERSION).then((cache) => cache.put(request, copy))
            }
            return response
          }),
      ),
    )
  }
})
