// オフライン用のキャッシュ。ファイルを更新したら VERSION を上げる。
const VERSION = 'v2';
const CACHE = `gap-${VERSION}`;
const FILES = [
  './',
  'index.html',
  'manifest.json',
  'css/style.css',
  'js/app.js',
  'js/store.js',
  'js/quiz.js',
  'js/timer.js',
  'js/views/home.js',
  'js/views/practice.js',
  'js/views/review.js',
  'js/views/mock.js',
  'js/views/text.js',
  'js/views/log.js',
  'data/chapters.json',
  'data/questions.json',
  'icons/icon-192.png',
  'icons/icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// データ（JSON）はネットワーク優先で最新を取り、つながらなければキャッシュ。
// それ以外はキャッシュ優先。
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;

  if (url.pathname.endsWith('.json')) {
    e.respondWith(
      fetch(e.request)
        .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res; })
        .catch(() => caches.match(e.request))
    );
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
