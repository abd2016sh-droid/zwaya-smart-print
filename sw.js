const CACHE='zwaya-print-v4.1';
const FILES=['./','./index.html','./batch.js','./recovery.js','./perspective.js','./update.js','./vendor/qrcode.js','./customer-qr.js','./zip.js','./zip-print.js','./order.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
const urls=new Set(FILES.map(f=>new URL(f,self.registration.scope).href));
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(new URL(f,self.registration.scope),{cache:'reload'}))))));
self.addEventListener('message',e=>{if(e.data?.type==='SKIP_WAITING')e.waitUntil(self.skipWaiting())});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('zwaya-print-')&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!urls.has(e.request.url))return;e.respondWith(caches.open(CACHE).then(async c=>await c.match(e.request)||fetch(e.request)))});
