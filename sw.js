// Retire free app caches on update. Do not erase IndexedDB papers or reports.
const scope=new URL(self.registration.scope);
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 const keys=await caches.keys();
 await Promise.all(keys.filter(k=>k.startsWith('pakcheck-pages-v')).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const u=new URL(event.request.url);
 if(u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname))return;
 if(event.request.mode==='navigate'){
  event.respondWith(fetch(event.request,{cache:'no-store'}).catch(()=>new Response('Connect to verify your PakCheck Pro membership. If you prepared offline access, open the member site from this browser.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})));
 }
});
