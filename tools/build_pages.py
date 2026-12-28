from pathlib import Path
from hashlib import sha256
import json, shutil,subprocess,re,os
import gzip,sys,tempfile
app=Path(__file__).resolve().parents[1]
root=Path(sys.argv[1]).resolve()
if root.exists() and any(root.iterdir()):raise ValueError("Choose an empty destination outside the web directory.")
root.mkdir(parents=True,exist_ok=True)
tmpdir=tempfile.TemporaryDirectory()
dist=Path(tmpdir.name)/'dist'
subprocess.run([sys.executable,str(app/'tools/build_public_site.py'),str(dist)],check=True)
for f in (app/'web').rglob('*'):
 if f.is_file() and f.name not in ('index.html','sw.js'):
  assert (dist/f.relative_to(app/'web')).read_bytes()==f.read_bytes(),f.name
home='https://fazalurrehman786.github.io/PakCheck-AI/'
gh='https://github.com/FazalurRehman786/PakCheck-AI'
apk=gh+'/releases/download/v1.11.0/PakCheck_AI_Android_v1.11.0.apk'
def put(name,s):
 (root/name).write_text(s,encoding='utf-8')
def asset(path,name=None):
 f=dist/path
 shutil.copyfile(f,root/(name or f.name))
for x in ['pk-press.bin','pk-en.bin','pk-ur.bin','ai-model.json','corpus.json','icon192.png','icon512.png','pdf-arabic.ttf','pdf-latin.ttf','urdu-stories.bin','urdu.ttf','vendor/docx-parser.bin','ocr/eng.traineddata','ocr/urd.traineddata','ocr/worker.min.js','ocr/tesseract-core-lstm.wasm.js']:asset('assets/'+x)
# Keep Urdu encyclopedia pages, omit all legacy abstract data from the web distribution.
urdu=json.loads(gzip.decompress((dist/'assets/urdu-open.bin').read_bytes()))
urdu['records']=[r for r in urdu['records'] if not r.get('abstractOnly') and r['provider']=='Urdu Wikipedia']
(root/'urdu-pages.bin').write_bytes(gzip.compress(json.dumps(urdu,separators=(',',':'),ensure_ascii=False).encode(),mtime=0))
asset('assets/vendor/word-layout.mjs','word-layout.js')
asset('pkc21-pdf-worker.js')
asset('pkc21-instructor-worker.js','pkc28-instructor-worker.js')
entry=next(dist.glob('pkc21-instructor-??????????.js'))
js=entry.read_text()
assert js.count('./assets/')==5, js.count('./assets/')
js=js.replace('pkc21-instructor-worker.js','pkc28-instructor-worker.js').replace('urdu-open.bin','urdu-pages.bin')
js=js.replace('./assets/vendor/word-layout.mjs','./word-layout.js').replace('./assets/vendor/docx-parser.bin','./docx-parser.bin').replace('./assets/ocr/','./').replace('./assets/','./')
bundle='pakcheck-'+sha256(js.encode()).hexdigest()[:12]+'.js'
put(bundle,js)
css=(dist/'instructor.css').read_text().replace('./assets/','./')+'\nfooter a{color:#00684e;display:inline-block;padding:7px 2px;font-weight:600;text-underline-offset:3px}footer a:hover{color:#163451}footer nav{display:flex;flex-wrap:wrap;justify-content:center;gap:0 18px;margin-bottom:5px}\n'
put('instructor.css',css)
html=(dist/'index.html').read_text().replace('./assets/','./').replace(entry.name,bundle).replace('PakCheck AI academic integrity workspace. Compare sources, screen English text and verify references.','Check English and Urdu documents for matching passages. Download separate similarity and English AI writing reports.')
html=html.replace('<footer>Powered','<footer><nav aria-label="Downloads and credits"><a href="'+apk+'">Download Android APK</a><a href="'+gh+'/releases">Release notes</a><a href="./THIRD_PARTY_NOTICES.txt">Credits</a></nav>Powered')
html=html.replace('<title>PakCheck','<link rel="canonical" href="'+home+'">\n  <title>PakCheck')
put('index.html',html)
put('manifest.webmanifest',(dist/'manifest.webmanifest').read_text().replace('./assets/','./'))
assert all('chatgpt.site' not in f.read_text(errors='ignore').lower().replace('https://pakcheck-ai.fazal-ur-reh-4234.chatgpt.site','') for f in root.iterdir() if f.is_file() and f.suffix in {'.html','.js','.css','.webmanifest'})
swsrc="""const CACHE='pakcheck-pages-v1.18.0-'+STAMP;
const paths=FILES;
const root=new URL(self.registration.scope);
const approved=new Set(paths.map(p=>new URL(p,root).href));
const first=paths.filter(p=>!/traineddata|tesseract-core|worker.min.js|word-layout|docx-parser|\\.ttf/.test(p));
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
"""
files=sorted(f.name for f in root.iterdir() if f.is_file() and f.name!='sw.js')
paths=[x if x not in ('pk-press.bin','pk-en.bin','pk-ur.bin','ai-model.json','instructor.css','icon192.png','icon512.png','manifest.webmanifest') else x+'?v=1.18.0' for x in files]
stamp=sha256(b''.join((root/f).read_bytes() for f in files)).hexdigest()[:12]
put('sw.js',swsrc.replace('STAMP',repr(stamp)).replace('FILES',json.dumps(paths)))
assert len(files)==24,len(files)
assert (root/bundle).is_file() and bundle in html and "chatgpt.com" not in html
assert [x for x in root.iterdir() if x.suffix.lower() in ['.pem','.apk','.zip','.docx','.pdf','.aab','.env']]==[]
for f in root.glob('*.js'):
 subprocess.run(['node','--input-type=module','--check'],stdin=f.open('rb'),stderr=subprocess.PIPE,check=True)
print('Checked',len(files)+1,'public app files,',sum(f.stat().st_size for f in root.iterdir()),'bytes. Entry point',bundle)
print(sorted(f.name for f in root.iterdir()))

notices=[p for p in sorted((app/'licenses').glob('*')) if p.is_file()]
(root/'THIRD_PARTY_NOTICES.txt').write_text(''.join(p.name+'\n\n'+p.read_text(encoding='utf-8')+'\n\n' for p in notices),encoding='utf-8')
