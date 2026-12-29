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
asset('pkc21-instructor-worker.js','pkc29-instructor-worker.js')
entry=next(dist.glob('pkc21-instructor-??????????.js'))
js=entry.read_text()
assert js.count('./assets/')==5, js.count('./assets/')
js=js.replace('pkc21-instructor-worker.js','pkc29-instructor-worker.js').replace('urdu-open.bin','urdu-pages.bin')
js=js.replace('./assets/vendor/word-layout.mjs','./word-layout.js').replace('./assets/vendor/docx-parser.bin','./docx-parser.bin').replace('./assets/ocr/','./').replace('./assets/','./')
bundle='pakcheck-'+sha256(js.encode()).hexdigest()[:12]+'.js'
put(bundle,js)
css=(dist/'instructor.css').read_text().replace('./assets/','./')+'\nfooter a{color:#00684e;display:inline-block;padding:7px 2px;font-weight:600;text-underline-offset:3px}footer a:hover{color:#163451}footer nav{display:flex;flex-wrap:wrap;justify-content:center;gap:0 18px;margin-bottom:5px}\n'
put('instructor.css',css+'\n.other-members{max-width:580px;margin:0 auto 9px;font-size:.8rem}.other-members summary{cursor:pointer}.other-members a{font-size:.83rem}\n')
html=(dist/'index.html').read_text().replace('./assets/','./').replace(entry.name,bundle).replace('PakCheck AI academic integrity workspace. Compare sources, screen English text and verify references.','Check English and Urdu documents for matching passages. Download separate similarity and English AI writing reports.')
# Preserve the previously linked portal for its existing members. Its
# accounts and passes are separate and it cannot claim this site's owner.
existing='https://pakcheck.fazal-ur-reh-4234.chatgpt.site'
previous='<details class="other-members"><summary>Existing account on the separate PakCheck portal?</summary><p>Use the original portal for its accounts and codes. It has a separate subscription offer.</p><nav aria-label="Separate PakCheck portal"><a href="'+existing+'/membership#signup">Original signup</a><a href="'+existing+'/membership">Original sign-in and plan</a><a href="'+existing+'/redeem">Original code redemption</a></nav></details>'
html=html.replace('<footer>Powered','<footer>'+previous+'Powered')
html=html.replace('</details>Powered','</details><nav aria-label="Downloads and credits"><a href="'+apk+'">Download Android APK</a><a href="'+gh+'/releases">Release notes</a><a href="./THIRD_PARTY_NOTICES.txt">Credits</a></nav>Powered')
html=html.replace('<title>PakCheck','<link rel="canonical" href="'+home+'">\n  <title>PakCheck')
put('index.html',html)
put('manifest.webmanifest',(dist/'manifest.webmanifest').read_text().replace('./assets/','./'))
assert all('chatgpt.site' not in f.read_text(errors='ignore').lower().replace('https://pakcheck-ai.fazal-ur-reh-4234.chatgpt.site','').replace(existing,'') for f in root.iterdir() if f.is_file() and f.suffix in {'.html','.js','.css','.webmanifest'})
swsrc=(app/'web/sw.js').read_text().replace('pakcheck-assets-v','pakcheck-pages-v')
notices=[p for p in sorted((app/'licenses').glob('*')) if p.is_file()]
(root/'THIRD_PARTY_NOTICES.txt').write_text(''.join(p.name+'\n\n'+p.read_text(encoding='utf-8')+'\n\n' for p in notices),encoding='utf-8')
files=sorted(f.name for f in root.iterdir() if f.is_file() and f.name!='sw.js')
paths=[x if x not in ('pk-press.bin','pk-en.bin','pk-ur.bin','ai-model.json','instructor.css','icon192.png','icon512.png','manifest.webmanifest') else x+'?v=1.19.0' for x in files]
stamp=sha256(b''.join((root/f).read_bytes() for f in files)).hexdigest()[:12]
swsrc=swsrc.replace("const build='source';","const build='"+stamp+"';")
put('sw.js',re.sub(r'^const paths=.*$',"const paths="+json.dumps(paths)+";",swsrc,flags=re.M))
assert len(files)==25,len(files)
assert (root/bundle).is_file() and bundle in html and "chatgpt.com" not in html
assert [x for x in root.iterdir() if x.suffix.lower() in ['.pem','.apk','.zip','.docx','.pdf','.aab','.env']]==[]
for f in root.glob('*.js'):
 subprocess.run(['node','--input-type=module','--check'],stdin=f.open('rb'),stderr=subprocess.PIPE,check=True)
print('Checked',len(files)+1,'public app files,',sum(f.stat().st_size for f in root.iterdir()),'bytes. Entry point',bundle)
print(sorted(f.name for f in root.iterdir()))
