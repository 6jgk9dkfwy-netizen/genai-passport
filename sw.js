// オフライン用のキャッシュ。ファイルを更新したら VERSION を上げる。
const VERSION = 'v4';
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

// 電波があるときは常に最新のファイルを取りに行き、保存し直す。
// つながらないとき（電車のトンネルなど）だけ、保存した版を使う。
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
