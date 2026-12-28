const CACHE='pakcheck-pages-v1.18.0-'+'a72e6b1df182';
const paths=["ai-model.json?v=1.18.0", "corpus.json", "docx-parser.bin", "eng.traineddata", "icon192.png?v=1.18.0", "icon512.png?v=1.18.0", "index.html", "instructor.css?v=1.18.0", "manifest.webmanifest?v=1.18.0", "pakcheck-a7657512f524.js", "pdf-arabic.ttf", "pdf-latin.ttf", "pk-en.bin?v=1.18.0", "pk-press.bin?v=1.18.0", "pk-ur.bin?v=1.18.0", "pkc21-pdf-worker.js", "pkc28-instructor-worker.js", "tesseract-core-lstm.wasm.js", "urd.traineddata", "urdu-pages.bin", "urdu-stories.bin", "urdu.ttf", "word-layout.js", "worker.min.js"];
const root=new URL(self.registration.scope);
const approved=new Set(paths.map(p=>new URL(p,root).href));
const first=paths.filter(p=>!/traineddata|tesseract-core|worker.min.js|word-layout|docx-parser|\.ttf/.test(p));
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 for(let i=0;i<first.length;i+=3)await Promise.allSettled(first.slice(i,i+3).map(async name=>{
   const file=new URL(name,root);
   const res=await fetch(file,{cache:'no-cache'});
   if(res.ok&&res.type==='basic')await cache.put(file,res);
 }));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('pakcheck-pages-v')&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const r=event.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==root.origin||!u.pathname.startsWith(root.pathname))return;
 if(r.mode==='navigate'){
  if(![root.pathname,root.pathname+'index.html'].includes(u.pathname))return;
  event.respondWith(fetch(r).catch(async()=>await (await caches.open(CACHE)).match(new URL('index.html',root))||Response.error()));
  return;
 }
 if(!approved.has(u.href))return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE),hit=await cache.match(r);
  if(hit)return hit;
  const res=await fetch(r);
  if(res.ok&&res.type==='basic')try{await cache.put(r,res.clone());}catch{}
  return res;
 })());
});
