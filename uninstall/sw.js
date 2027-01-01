// Offline availability requires a prior successful visit; an initial offline
// Chrome uninstall cannot fetch a page that has never been cached.
const CACHE = 'pauseback-uninstall-v4';
const FILES = ['./', './index.html', './uninstall.js', '../brand.js', '../site.js', '../site.css', '../icons/256.png'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES))));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('pauseback-uninstall-') && key !== CACHE).map(key => caches.delete(key))))));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(event.request).catch(() => caches.match(event.request).then(cached => cached || (event.request.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});
