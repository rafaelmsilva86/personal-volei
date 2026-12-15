'use strict';
// Change version on each app release. Keep data in IndexedDB, never delete it here.
const PREFIX='personal-volei-shell-',CACHE=PREFIX+'9-pwa-1-mobile';
const ROOT=new URL('./',self.location.href).href;
const FILES=['index.html','app.js','storage.js','pwa.js','manifest.webmanifest','icon-192.png','icon-512.png','maskable-512.png'].map(x=>new URL(x,ROOT).href);
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)))});
self.addEventListener('activate',event=>{event.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith(PREFIX)&&k!==CACHE)await caches.delete(k);await self.clients.claim()})())});
self.addEventListener('fetch',event=>{const r=event.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==self.location.origin||!u.href.startsWith(ROOT))return;const canonical=new URL(u.pathname,u.origin).href;
 if(r.mode==='navigate'&&(canonical===ROOT||canonical===new URL('index.html',ROOT).href)){event.respondWith(caches.open(CACHE).then(async c=>(await c.match(FILES[0]))||fetch(r)));return}
 if(FILES.includes(canonical))event.respondWith(caches.open(CACHE).then(async c=>(await c.match(canonical))||fetch(r)));
});
