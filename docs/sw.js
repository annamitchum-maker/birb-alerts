importScripts('store.js');

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

async function tellPages(message) {
  for (const page of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) page.postMessage(message);
}

async function receive(message) {
  if (message.type !== 'post') {
    await self.registration.showNotification(message.title, { body: message.body, tag: 'status' });
    return;
  }
  try {
    await addBirb(message);
  } finally {
    // iOS turns alerts off for apps that receive a push without showing something.
    await self.registration.showNotification(message.test ? 'Test birb 🐣' : 'New birb 🐣', {
      body: 'Tap to see the photo',
      tag: message.id,
      icon: 'icon.png',
      data: { id: message.id },
    });
  }
  await loadPhoto(message).catch(() => {}); // The page tries again when opened.
  await tellPages({ show: message.id });
}

self.addEventListener('push', (event) => event.waitUntil(receive(event.data.json())));

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const id = event.notification.data?.id;
  event.waitUntil((async () => {
    const [page] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (!page) return self.clients.openWindow(id ? `./#${id}` : './');
    await page.focus();
    if (id) page.postMessage({ show: id });
  })());
});
