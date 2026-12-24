// Bump VERSION when changing the offline files.
const PREFIX = 'play-garden-v';
const VERSION = PREFIX + '2.4';
const HOME = new URL(self.registration.scope);
const INDEX = new URL('index.html', HOME).pathname;
const ASSETS = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png',
  'garden.js', 'garden.css', 'garden.svg', 'activities.js', 'activities.css']
  .map(file => new URL(file, HOME).pathname);

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(cache => cache.addAll([INDEX, ...ASSETS])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// A failed cache write (e.g. low storage) must not block a working network response.
async function save(key, response) {
  try {
    const cache = await caches.open(VERSION);
    await cache.put(key, response.clone());
  } catch (_) {}
}

async function loadPage(request) {
  const response = await fetch(request).catch(() => Response.error());
  // Both the home URL and index.html share one last good offline copy.
  if (response.status === 200 && !response.redirected && /^text\/html\b/i.test(response.headers.get('Content-Type'))) {
    await save(INDEX, response);
    return response;
  }
  return (await caches.match(INDEX, {cacheName: VERSION})) || response;
}

async function loadAsset(request) {
  const hit = await caches.match(request, {cacheName: VERSION});
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok || response.type === 'opaque') await save(request, response);
  return response;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameSite = url.origin === HOME.origin;
  if (req.mode === 'navigate') {
    if (sameSite && (url.pathname === HOME.pathname || url.pathname === INDEX)) {
      e.respondWith(loadPage(req));
    }
    return;
  }

  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if ((sameSite && ASSETS.includes(url.pathname)) || isFont) e.respondWith(loadAsset(req));
});
