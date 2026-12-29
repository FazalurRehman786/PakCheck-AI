// Updated installations fetch the member entry page over the network.
// Do not change local documents, reports or account storage.
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 if(event.request.mode==='navigate'&&new URL(event.request.url).pathname.startsWith(new URL(self.registration.scope).pathname)){
   event.respondWith(fetch(event.request,{cache:'no-store'}).catch(()=>new Response('Connect to the internet to verify your PakCheck Pro membership.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})));
 }
});
