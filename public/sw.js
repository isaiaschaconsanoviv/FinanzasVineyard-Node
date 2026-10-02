// Service worker de Finanzas La Viña: solo maneja notificaciones push.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let data;
  try {
    data = event.data.json();
  } catch {
    data = { title: 'Finanzas La Viña', body: event.data.text() };
  }

  event.waitUntil(
    self.registration.showNotification(data.title || 'Finanzas La Viña', {
      body: data.body,
      icon: '/logo_vina_png.png',
      badge: '/logo_blanco.png',
      tag: data.tag,
      vibrate: [100, 50, 100],
      data: { url: data.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
      // Reutiliza una pestaña abierta de la app si existe
      for (const ventana of ventanas) {
        if (new URL(ventana.url).origin === self.location.origin && 'focus' in ventana) {
          ventana.navigate(url);
          return ventana.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
