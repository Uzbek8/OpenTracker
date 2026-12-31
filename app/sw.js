const scope = new URL(self.registration.scope);
const prefix = 'opentracker-shell:' + scope.pathname + ':';
const version = prefix + '5';
const shell = [
  './index.html', './style.css', './model.mjs', './app.mjs', './manifest.webmanifest',
  './fonts/Manrope.ttf', './fonts/SpaceGrotesk.ttf',
  './icons/app-192.png', './icons/app-512.png', './icons/maskable-512.png', './icons/apple-touch.png',
].map(path => new URL(path, scope).href);
const entry = shell[0];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(version);
    await cache.addAll(shell.map(url => new Request(url, { cache:'reload' })));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== version).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin) return;
  if (request.mode === 'navigate' && (url.pathname === scope.pathname || url.pathname === new URL(entry).pathname)) {
    event.respondWith(caches.open(version).then(async cache => (await cache.match(entry)) ?? fetch(request)));
  } else if (shell.includes(url.href)) {
    event.respondWith(caches.open(version).then(async cache => (await cache.match(request)) ?? fetch(request)));
  }
});

