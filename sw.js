// Rubik's Cube · byarcy — keeps the app so it can be used offline
// When publishing a new version, change the CACHE number: that deletes what was saved for the previous one.
// (The prefix "cubo-rubik-" is kept on purpose so older caches get cleaned up too.)
// Every file of the app must be in FILES; tests/i18n.test.js checks that every language in locales/ is listed.
const CACHE = 'cubo-rubik-v0.59';
const FILES = [
  './', './index.html', './styles.css',
  './graphics_engine.js', './cube_logic.js', './algorithms.js', './methods.js', './search.js', './coach.js', './diagrams.js', './game_controller.js', './v.js',
  './i18n.js', './locales/languages.json', './locales/en.json', './locales/es.json',
  './orbitron.woff', './icon.svg',
  './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('cubo-rubik-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// How long opening the app waits for the network before opening what was saved. A connection that exists but doesn't
// answer (a Wi-Fi without internet) would otherwise keep the app waiting for a long time.
const WAIT = 3000;
// When the page comes from the cache, the rest of that load (scripts, styles, languages…) comes from the cache too, for
// this long: one load never mixes files of two versions, and a network that doesn't answer isn't waited for again file
// by file. A page that comes from the network ends it.
const CACHE_FOR = 15000;
let cacheUntil = 0;

// Network first (to receive new versions, and so that all files come from the same one); the saved copy when there is
// no network, when it answers with an error, or when the page takes longer than WAIT.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') e.respondWith(openPage(req));
  else if (Date.now() < cacheUntil) e.respondWith(saved(req).then(hit => hit || fetch(req).then(r => keep(req, r))));
  else e.respondWith(fetch(req).then(r => r.ok ? keep(req, r) : saved(req).then(hit => hit || r),
                                     () => saved(req).then(hit => hit || Response.error())));
});

const saved = req => caches.match(req, { ignoreSearch: true });
// A right answer that is used is also kept, for offline use
function keep(req, r) {
  if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
  return r;
}

// The page: the network's, if it answers in time and without an error; otherwise the saved one (and with nothing saved,
// whatever the network gives). An answer that arrives after the saved page was given is dropped, so the cache never
// holds a page newer than the files it was given with.
function openPage(req) {
  return new Promise((resolve, reject) => {
    let done = false;
    const fromCache = orElse => saved(req).then(hit => hit || caches.match('./index.html')).then(hit => {
      if (done) return;
      if (hit) { done = true; cacheUntil = Date.now() + CACHE_FOR; resolve(hit); }
      else if (orElse) { done = true; orElse(); }
    });
    const timer = setTimeout(() => fromCache(null), WAIT);
    fetch(req).then(r => {
      if (done) return;
      if (r.ok) { done = true; clearTimeout(timer); cacheUntil = 0; resolve(keep(req, r)); }
      else fromCache(() => resolve(r));
    }, err => { if (!done) fromCache(() => reject(err)); });
  });
}
