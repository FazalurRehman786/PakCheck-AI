const RELEASE = '1.18.0';
const VERSION = 'pakcheck-assets-v' + RELEASE;
const QUERY = '?v=' + RELEASE;
const VERSIONED = [
  './instructor.mjs','./reader.mjs','./vault.mjs','./background.mjs','./press-list.mjs','./press-search.mjs','./article-search.mjs','./review.mjs','./post-input.mjs','./instructor-engine.mjs','./instructor-worker.mjs','./instructor.css','./academic.mjs','./world.mjs','./full-text.mjs','./audit.mjs',
  './sources.mjs','./extract.mjs','./markings.mjs','./exports.mjs','./pdf-layout.mjs',
  './word-export.mjs','./office-pages.mjs','./pdf-markup.mjs','./ai.mjs','./report.mjs','./public-web.mjs','./engine.mjs','./urdu-match.mjs',
  './download-pdf.mjs','./screening-view.mjs','./check-submission.mjs','./discovery.mjs','./assets/ai-model.json'
];
const HOME = [
  './','./index.html','./assets/pk-press.bin?v=1.18.0','./assets/pk-en.bin?v=1.18.0','./assets/pk-ur.bin?v=1.18.0','./assets/urdu-stories.bin','./assets/ai-model.json','./assets/vendor/pdf.mjs','./assets/vendor/pdf.worker.mjs',
  './manifest.webmanifest?v=1.18.0','./assets/icon192.png?v=1.18.0','./assets/urdu-open.bin','./assets/icon512.png?v=1.18.0','./assets/urdu.ttf',
  './assets/corpus.json','./assets/vendor/fflate.mjs','./assets/vendor/qr.mjs',
  './assets/vendor/word-layout.mjs','./assets/vendor/docx-parser.bin','./assets/vendor/pdf-export.mjs','./assets/pdf-latin.ttf','./assets/pdf-arabic.ttf',
  ...VERSIONED.map(path=>path+QUERY)
];
const PRECACHED = new Set(HOME.map(path=>new URL(path,self.registration.scope).href));
self.addEventListener('install', event => event.waitUntil(
  caches.open(VERSION).then(cache=>cache.addAll(HOME.map(path=>new Request(path,{cache:'reload'}))))
    .then(()=>self.skipWaiting())
));
self.addEventListener('activate', event => event.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('pakcheck-assets-') && key !== VERSION).map(key => caches.delete(key))))
    .then(() => self.clients.claim())
));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin ||
      url.pathname.includes('/api/') || url.pathname.endsWith('/verify') || url.pathname.endsWith('/admin')) return;
  const allowed = PRECACHED.has(url.href) || (!url.search && url.pathname.includes('/assets/')) || event.request.mode === 'navigate';
  if (!allowed) return;
  event.respondWith(caches.open(VERSION).then(async cache => {
    if (event.request.mode === 'navigate') {
      try { return await fetch(event.request); }
      catch { return await cache.match('./index.html') || Response.error(); }
    }
    const existing = await cache.match(event.request);
    if (existing) return existing;
    const response = await fetch(event.request);
    if (response.ok && url.pathname.includes('/assets/')) await cache.put(event.request,response.clone());
    return response;
  }));
});
