'use strict';
const CACHE='zwaya-print-v4.3.0', VERSION='0430';
const SCOPE=new URL(self.registration.scope);
const ASSETS=['batch.js','recovery.js','perspective.js','update.js','vendor/qrcode.js','customer-qr.js','vendor/pdfjs/pdf.min.mjs','vendor/pdfjs/pdf.worker.min.mjs','pdf-import.js','zip.js','zip-print.js','order.js','page-fill.js','manifest.webmanifest'].map(s=>s+'?v='+VERSION);
const FILES=['index.html',...ASSETS,'icon-192.png','icon-512.png'];
const page=new URL('index.html',SCOPE).href;
const known=new Set(FILES.map(f=>new URL(f,SCOPE).href));
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 await cache.addAll(FILES.map(f=>new Request(new URL(f,SCOPE),{cache:'reload'})));
})()));
self.addEventListener('message',e=>{if(e.data?.type==='SKIP_WAITING')e.waitUntil(self.skipWaiting())});
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 // Avoid mixing versions: all active-version script URLs include their release identifier.
 // Keep previous caches for old open pages; recovery can clear them after the user finishes orders.
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==SCOPE.origin)return;
 // Recovery is intentionally never cached. Customer files, OAuth and arbitrary URLs are never cached.
 if(e.request.mode==='navigate'&&(u.pathname===SCOPE.pathname||u.pathname===new URL('index.html',SCOPE).pathname)){
  e.respondWith((async()=>{
   const cache=await caches.open(CACHE);
   return await cache.match(page)||fetch(e.request);
  })());return;
 }
 if(!known.has(u.href))return;
 e.respondWith((async()=>{const c=await caches.open(CACHE);return await c.match(e.request)||fetch(e.request)})());
});
