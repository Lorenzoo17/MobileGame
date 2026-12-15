// Service worker: mostra le notifiche push e, quando le tocchi, apre la pagina giusta dell'app.
// Non mette niente in cache: l'app funziona come sempre.

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

/** Solo percorsi della nostra app: un indirizzo esterno in una notifica non si apre. */
const safePath = (value) => (typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : '/')
const text = (value, fallback) => (typeof value === 'string' ? value.slice(0, 200) : fallback)

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = {}
  }
  const tag = text(data.tag, '')
  event.waitUntil(
    self.registration.showNotification(text(data.title, 'Tocca a te'), {
      body: text(data.body, ''),
      icon: '/icon.svg',
      lang: 'it',
      // Una nuova notifica dello stesso gruppo sostituisce la precedente.
      ...(tag && { tag, renotify: true }),
      data: { url: safePath(data.url) },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(safePath(event.notification.data?.url), self.location.origin).href
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin)
      if (open) {
        await open.focus()
        try {
          await open.navigate(url)
          return
        } catch {
          // Pagina non controllata da questo service worker: se ne apre una nuova.
        }
      }
      await self.clients.openWindow(url)
    })(),
  )
})
