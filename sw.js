// Only the build-time list of application files may enter Cache Storage.
const version='1.19.0';
const prefix='pakcheck-pages-v';
const build='3171050b8e46';
const paths=["THIRD_PARTY_NOTICES.txt", "ai-model.json?v=1.19.0", "corpus.json", "docx-parser.bin", "eng.traineddata", "icon192.png?v=1.19.0", "icon512.png?v=1.19.0", "index.html", "instructor.css?v=1.19.0", "manifest.webmanifest?v=1.19.0", "pakcheck-4a1ae46b8ed4.js", "pdf-arabic.ttf", "pdf-latin.ttf", "pk-en.bin?v=1.19.0", "pk-press.bin?v=1.19.0", "pk-ur.bin?v=1.19.0", "pkc21-pdf-worker.js", "pkc29-instructor-worker.js", "tesseract-core-lstm.wasm.js", "urd.traineddata", "urdu-pages.bin", "urdu-stories.bin", "urdu.ttf", "word-layout.js", "worker.min.js"];
const root=new URL(self.registration.scope);
const cacheName=prefix+version+'-'+build;
const approved=new Set(paths.map(x=>new URL(x,root).href));
const index=new URL('index.html',root).href;
const allowedPage=new Set(['','index.html','check.html','instructor.html','worldwide.html','full-text.html','reports.html','instructor-review.html','english-reports.html','preserve-layout.html']);
function valid(response,href){
 if(!response?.ok||response.redirected||response.status!==200||response.headers.get('Content-Length')==='0')return false;
 const html=(response.headers.get('Content-Type')||'').includes('text/html');
 return html===(href===index);
}
async function check(download,send=()=>{}){
 const cache=await caches.open(cacheName);
 const queue=Array.from(approved),total=queue.length;
 let done=0;
 async function next(){
  while(queue.length){
   const href=queue.shift();
   try{
    let stored=await cache.match(href,{ignoreVary:true});
    if(!valid(stored,href)&&download){
     const r=await fetch(href===index?root.href:href,{cache:'reload',credentials:'omit',redirect:'error'});
     if(!valid(r,href))continue;
     await cache.put(href,r);
     stored=await cache.match(href,{ignoreVary:true});
    }
    if(valid(stored,href)){++done;send({progress:true,total,done});}
   }catch{}
  }
 }
 await Promise.all([next(),next(),next()]);
 return {version,total,done,missing:total-done};
}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 await check(true);
 const cache=await caches.open(cacheName);
 for(const href of approved){
  if(href===index||/instructor[.]css|[.]js$/.test(href)&&!/tesseract|worker.min/.test(href)){
    if(!valid(await cache.match(href,{ignoreVary:true}),href))throw Error('Core files missing');
  }
 }
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==cacheName)await caches.delete(k);
 await self.clients.claim();
})()));
self.addEventListener('message',e=>{
 const port=e.ports[0],action=e.data?.action;
 if(!port||!['prepare','status'].includes(action))return;
 const send=data=>port.postMessage(data);
 e.waitUntil(check(action==='prepare',action==='prepare'?send:undefined).then(send,()=>send({error:true})));
});
self.addEventListener('fetch',e=>{
 const req=e.request,u=new URL(req.url);
 if(req.method!=='GET'||u.origin!==root.origin||!u.pathname.startsWith(root.pathname))return;
 if(req.mode==='navigate'){
  if(approved.has(u.href)&&u.href.endsWith('THIRD_PARTY_NOTICES.txt')){
   e.respondWith((async()=>await (await caches.open(cacheName)).match(u.href,{ignoreVary:true})||fetch(req))());
   return;
  }
  if(!allowedPage.has(u.pathname.slice(root.pathname.length)))return;
  e.respondWith((async()=>{
   try{const r=await fetch(req);if(r.status<500)return r;}catch{}
   return await (await caches.open(cacheName)).match(index,{ignoreVary:true})||Response.error();
  })());
 }else if(approved.has(u.href)&&u.href!==index){
  e.respondWith((async()=>{
   const cache=await caches.open(cacheName),hit=await cache.match(u.href,{ignoreVary:true});
   if(valid(hit,u.href))return hit;
   const r=await fetch(req);
   if(valid(r,u.href))try{await cache.put(u.href,r.clone());}catch{}
   return r;
  })());
 }
});
