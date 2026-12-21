// Shared by the page and the service worker. Everything is kept on the phone.
const CACHE = 'birbs';
const KEEP = 20;
const path = (name) => new URL(`./stored/${name}`, self.registration?.scope || location.href).href;

async function readJson(name, fallback) {
  const hit = await (await caches.open(CACHE)).match(path(name));
  return hit ? hit.json() : fallback;
}
async function writeJson(name, value) {
  await (await caches.open(CACHE)).put(path(name), new Response(JSON.stringify(value)));
}

const listBirbs = () => readJson('list', []);

async function addBirb({ id, time, url, key }) {
  const all = [{ id, time, url, key }, ...(await listBirbs()).filter((b) => b.id !== id)].sort((a, b) => b.time - a.time);
  await writeJson('list', all.slice(0, KEEP));
  const cache = await caches.open(CACHE);
  await Promise.all(all.slice(KEEP).map((b) => cache.delete(path(`photo-${b.id}`))));
}

// Returns the photo, downloading and decrypting it the first time.
async function loadPhoto(birb) {
  const cache = await caches.open(CACHE);
  const name = path(`photo-${birb.id}`);
  const hit = await cache.match(name);
  if (hit) return hit.blob();
  if (!birb.url) throw new Error('No photo was sent');
  const response = await fetch(birb.url);
  if (!response.ok) throw new Error(`Photo download failed (${response.status})`);
  const data = new Uint8Array(await response.arrayBuffer());
  const rawKey = Uint8Array.from(atob(birb.key), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt']);
  const photo = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, key, data.slice(12));
  const blob = new Blob([photo], { type: 'image/jpeg' });
  await cache.put(name, new Response(blob));
  return blob;
}
