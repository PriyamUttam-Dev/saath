// Runs in the background so alerts arrive while Saath is closed.
self.addEventListener('push', (event) => {
  const { text, url } = event.data.json()
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then((pages) => {
    // Someone looking at Saath can already see the change. Safari stops alerts if one isn't shown.
    const canSkip = /Chrome|Firefox/.test(navigator.userAgent)
    if (canSkip && pages.some((page) => page.focused)) return
    return self.registration.showNotification('Saath', { body: text, tag: url, data: url })
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(self.clients.openWindow(event.notification.data))
})
