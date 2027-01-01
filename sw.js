/* TANTAWE ERP service worker.
   القاعدة اللي بتحمي الأرقام: مفيش ملف بيتخزن قبل ما نتأكد إنه من نفس البناء
   اللي الـworker ده اتبنى له. لو الـstamp مش متطابق، التركيب بيفشل ومفيش
   نسخة قديمة بتتخدم مع نسخة جديدة. */
const STAMP = '20270101150000';
const CACHE = 'tantawe-' + STAMP;
const CORE = ['./index.html', './manifest.json', './assets/icons/icon-192.png', './assets/icons/icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const res = await fetch('./index.html', { cache: 'reload' });
    if (!res.ok) throw new Error('shell fetch failed');
    const html = await res.text();
    const found = html.match(/2026\d{10}/);
    if (!found || found[0] !== STAMP) throw new Error('stamp mismatch: page ' + (found && found[0]) + ' worker ' + STAMP);
    const urls = new Set(CORE);
    const re = /(?:src|href)="([^"]+[?]v=\d{14})"/g;
    let m;
    while ((m = re.exec(html))) urls.add(m[1]);
    const cache = await caches.open(CACHE);
    await cache.addAll([...urls]);
    /* النسخة الجديدة بتاخد المكان فورًا: كانت بتستنى لحد ما المستخدم يقفل
       كل التابات، فالناس كانت بتفضل على كود قديم أيام. اللي بيحمي الشغل
       المكتوب هو الحفظ المحلي، مش الاحتفاظ بكود قديم. */
    await self.skipWaiting();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.clients.claim();
    /* كل كاش مش بتاع الـstamp الحالي بيتمسح */
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;          /* supabase / fonts / analytics: مش بتتخزن */
  if (!url.pathname.startsWith(self.registration.scope ? new URL(self.registration.scope).pathname : '/')) return;

  /* index.html: الشبكة الأول، والكاش لو مفيش شبكة. الـHTML هو الملف الوحيد
     اللي عنوانه مش بيتغير مع البناء، فمينفعش يتخدم من الكاش قبل الشبكة. */
  if (req.mode === 'navigate' || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/')) {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(CACHE);
        cache.put('./index.html', fresh.clone());
        return fresh;
      } catch (e) {
        const cache = await caches.open(CACHE);
        const hit = await cache.match('./index.html');
        return hit || Response.error();
      }
    })());
    return;
  }

  /* كل ملف عليه ?v=stamp: الكاش الأول، لأن العنوان نفسه بيتغير مع كل بناء. */
  if (/[?&]v=\d{14}/.test(url.search) || /\.(js|css)$/.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(req, { cache: 'no-store' });
        if (res && res.ok) { cache.put(req, res.clone()); }
        return res;
      } catch (e) {
        const hit = await cache.match(req);
        return hit || Response.error();
      }
    })());
  }
});
