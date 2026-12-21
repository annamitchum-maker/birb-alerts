importScripts('store.js');

// The app's own files, saved so it opens without waiting for a signal.
// Change this name whenever any of them changes, or phones keep the old ones.
const LOOK = 'look-yarn-1';
const FILES = ['./', 'style.css', 'app.js', 'store.js'];
const ART = [
  'sky', 'pigeon', 'dove', 'hat', 'peach', 'butter', 'cherry', 'table', 'crochet', 'ball', 'granny', 'frame',
  'title-connect', 'title-off', 'title-stopped', 'title-start', 'title-unavailable',
  'button-on', 'button-copy', 'button-copied', 'button-again',
].map((name) => `art/${name}.webp`);

self.addEventListener('install', (event) => {
  self.skipWaiting();
  // Alerts matter more than artwork, so a failed download here never blocks them.
  event.waitUntil((async () => {
    const look = await caches.open(LOOK);
    await look.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })));
  })().catch(() => {}));
});

self.addEventListener('activate', (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('look-') && name !== LOOK) await caches.delete(name);
  await self.clients.claim();
})()));

async function saveArt() {
  const look = await caches.open(LOOK);
  await Promise.all(ART.map(async (file) => {
    if (!(await look.match(file))) await look.add(file).catch(() => {});
  }));
}
self.addEventListener('message', (event) => {
  if (event.data === 'save-art') event.waitUntil(saveArt());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const saved = await (await caches.open(LOOK)).match(request, { ignoreSearch: true }).catch(() => null);
    return saved || fetch(request);
  })());
});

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
    await self.registration.showNotification(message.test ? 'Test birb!' : 'New birb!', {
      body: "Tap to see where it's hiding",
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
