// Only the build-time list of application files may enter Cache Storage.
const version='1.19.0';
const prefix='pakcheck-assets-v';
const build='source';
const paths=["academic.mjs?v=1.19.0","ai.mjs?v=1.19.0","article-search.mjs?v=1.19.0","audit.mjs?v=1.19.0","background.mjs?v=1.19.0","check-submission.mjs?v=1.19.0","discovery.mjs?v=1.19.0","download-pdf.mjs?v=1.19.0","engine.mjs?v=1.19.0","exports.mjs?v=1.19.0","extract.mjs?v=1.19.0","full-text.mjs?v=1.19.0","instructor-engine.mjs?v=1.19.0","instructor-worker.mjs?v=1.19.0","instructor.mjs?v=1.19.0","markings.mjs?v=1.19.0","office-pages.mjs?v=1.19.0","pdf-layout.mjs?v=1.19.0","pdf-markup.mjs?v=1.19.0","portal.mjs?v=1.19.0","post-input.mjs?v=1.19.0","press-list.mjs?v=1.19.0","press-search.mjs?v=1.19.0","public-web.mjs?v=1.19.0","reader.mjs?v=1.19.0","report.mjs?v=1.19.0","review.mjs?v=1.19.0","screening-view.mjs?v=1.19.0","sources.mjs?v=1.19.0","urdu-match.mjs?v=1.19.0","vault.mjs?v=1.19.0","word-export.mjs?v=1.19.0","world.mjs?v=1.19.0","index.html","instructor.css?v=1.19.0","manifest.webmanifest?v=1.19.0","assets/ai-model.json?v=1.19.0","assets/corpus.json","assets/icon192.png?v=1.19.0","assets/icon512.png?v=1.19.0","assets/ocr/eng.traineddata","assets/ocr/tesseract-core-lstm.wasm.js","assets/ocr/urd.traineddata","assets/ocr/worker.min.js","assets/pdf-arabic.ttf","assets/pdf-latin.ttf","assets/pk-en.bin?v=1.19.0","assets/pk-press.bin?v=1.19.0","assets/pk-ur.bin?v=1.19.0","assets/urdu-open.bin","assets/urdu-stories.bin","assets/urdu.ttf","assets/vendor/docx-parser.bin","assets/vendor/fflate.mjs","assets/vendor/ocr.mjs","assets/vendor/pdf-export.mjs","assets/vendor/pdf.mjs","assets/vendor/pdf.worker.mjs","assets/vendor/qr.mjs","assets/vendor/word-layout.mjs"];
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
