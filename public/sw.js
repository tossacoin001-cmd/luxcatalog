// ALLIO service worker: makes the site installable and shows a calm offline
// page instead of the browser's error. It keeps a small copy of public pages
// and the site's own files so a dropped connection is less disruptive.
// It never stores anything private, never handles anything but GET (payments,
// forms and sign-in always go to the server), and clears old copies on update.
const CACHE = 'allio-v1'
const OFFLINE = '/offline'
const PRECACHE = [OFFLINE, '/icons/icon-192.png', '/icon.svg']
const PRIVATE = ['/api/', '/admin', '/account', '/checkout', '/sign-in', '/sign-up', '/dashboard', '/bookings', '/cart', '/saved', '/two-factor', '/reset-password', '/forgot-password', '/invite']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (PRIVATE.some((p) => url.pathname === p || url.pathname.startsWith(p.endsWith('/') ? p : p + '/') || url.pathname.startsWith(p + '?'))) return

  // Pages: always the network first (prices and dates must be current), the
  // offline page when there is no connection.
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE)))
    return
  }
  // The site's own built files never change once published: keep a copy.
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)) }
        return res
      })),
    )
  }
})
