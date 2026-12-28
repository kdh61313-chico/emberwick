// Fresh files first; the saved copy only when the network fails or is very slow.
const CACHE = 'emberwick-4', FILES = ['./', 'style.css', 'game.js', 'terrain.js', 'look.js', 'assets.js', 'net.js', 'sound.js', 'manifest.webmanifest', 'icon-192.png', 'lib/three.module.min.js', 'lib/peerjs.min.js', 'lib/jsm/loaders/GLTFLoader.js', 'lib/jsm/utils/BufferGeometryUtils.js', 'models/props.glb', 'models/food.glb', 'models/rogue_hooded.glb', 'models/mage.glb', 'models/knight.glb', 'models/barbarian.glb'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('emberwick-') && k != CACHE) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method != 'GET' || u.origin != location.origin || !u.href.startsWith(self.registration.scope)) return;
  const key = u.origin + u.pathname;
  e.respondWith((async () => { const c = await caches.open(CACHE);
    try { const r = await fetch(e.request); if (r.ok && r.status == 200) e.waitUntil(c.put(key, r.clone())); return r; } catch (err) { const old = await c.match(key); if (old) return old; throw err; } })());
});
