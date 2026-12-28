/* 앱 화면을 폰에 저장해 두고 바로 연다. 자산 내역(POST)은 건드리지 않는다.
   VERSION은 화면 파일의 지문이다. 파일을 고치고 테스트를 돌리면 바꿀 값을 알려 준다 (tests/sw.test.js) */
const VERSION = '5d6f93bffe';
const FILES = ['./', 'app.js', 'calc.js', 'style.css', 'manifest.json', 'icon-192.png'];
// 같은 주소에 있는 다른 앱(부부 가계부)의 저장 화면은 건드리지 않는다
const CACHE = 'asset-' + VERSION, FONT = 'font', CDN = 'https://cdn.jsdelivr.net';

// 새 버전은 모든 파일을 받은 뒤에만 쓴다. ?v=는 중간 서버에 남은 예전 파일을 피하려는 것
self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await Promise.all(FILES.map(async f => {
    const r = await fetch(`${f}?v=${VERSION}`, {cache: 'reload'});
    if (!r.ok) throw Error(f);
    await cache.put(f, r);
  }));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('asset-') && k !== CACHE).map(k => caches.delete(k))))));
self.addEventListener('fetch', e => {
  const {request} = e, {origin} = new URL(request.url);
  if (request.method !== 'GET') return;
  if (origin === location.origin) e.respondWith(caches.open(CACHE).then(c => c.match(request.mode === 'navigate' ? './' : request)).then(r => r || fetch(request)));
  else if (origin === CDN) e.respondWith(caches.open(FONT).then(async c => {
    const old = await c.match(request);
    if (old) return old;
    const r = await fetch(request);
    if (r.ok) e.waitUntil(c.put(request, r.clone()));
    return r;
  }));
});
