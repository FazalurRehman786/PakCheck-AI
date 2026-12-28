"""Package the browser interface for static hosts. Run with esbuild (0.28.2) on PATH.
Usage: python tools/build_public_site.py /absolute/path/to/dist
An existing dist is updated in place. Blobs and test exports remain local to the browser.
"""
import hashlib, re, json, sys, shutil, tempfile, subprocess
from pathlib import Path

src=Path(__file__).resolve().parents[1]/'web'
dst=Path(sys.argv[1]).resolve()
assert dst!=src and src not in dst.parents
dst.mkdir(parents=True,exist_ok=True)
for f in [*dst.glob('pkc14-*.js'),*dst.glob('pkc15-*.js'),*dst.glob('pkc16-*.js'),*dst.glob('pkc17-*.js'),*dst.glob('pkc18-*.js'),*dst.glob('pkc19-*.js'),*dst.glob('pkc20-*.js'),*dst.glob('pkc21-*.js')]:
 f.unlink()
(dst/'assets/layout-reference.png').unlink(missing_ok=True)
shutil.copytree(src,dst,dirs_exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
 root=Path(tmp)/'web'
 shutil.copytree(src,root)
 # Bundle application code so a partially cached module graph cannot mix releases.
 for f in root.glob('*.mjs'):
  text=f.read_text()
  text=re.sub(r"(\.mjs)\?v=[0-9.\-r]+",r"\1",text)
  text=text.replace('./assets/vendor/pdf.worker.mjs','./pkc21-pdf-worker.js')
  text=text.replace('./instructor-worker.mjs','./pkc21-instructor-worker.js')
  f.write_text(text)
 subprocess.run(['esbuild','instructor.mjs','instructor-worker.mjs','--bundle','--format=esm','--target=es2022',
    '--entry-names=pkc21-[name]','--legal-comments=inline','--minify','--outdir='+str(dst)],cwd=root,check=True)
shutil.copyfile(src/'assets/vendor/pdf.worker.mjs',dst/'pkc21-pdf-worker.js')
stamp=hashlib.sha256((dst/'pkc21-instructor.js').read_bytes()+(dst/'pkc21-instructor-worker.js').read_bytes()).hexdigest()[:10]
entry='pkc21-instructor-'+stamp+'.js'
(dst/'pkc21-instructor.js').rename(dst/entry)
html=(src/'index.html').read_text()
html=re.sub(r'src="\./instructor\.mjs\?v=[^"]+"','src="./'+entry+'"',html)
for name in ['index.html','check.html','instructor.html','worldwide.html','full-text.html','reports.html','instructor-review.html','english-reports.html','preserve-layout.html']:
 (dst/name).write_text(html)
sw=(src/'sw.js').read_text()
sw=sw.replace("const VERSION = 'pakcheck-assets-v' + RELEASE;","const VERSION = 'pakcheck-assets-v' + RELEASE + '-"+stamp+"';")
sw=re.sub(r'const VERSIONED = \[.*?\];',"const VERSIONED = ['./instructor.css','./assets/ai-model.json'];",sw,flags=re.S)
sw=sw.replace("const HOME = [","const HOME = [\n  './"+entry+"','./pkc21-instructor-worker.js','./pkc21-pdf-worker.js','./instructor.html','./check.html','./worldwide.html','./full-text.html','./reports.html','./instructor-review.html','./english-reports.html','./preserve-layout.html',")
sw=sw.replace("'./assets/vendor/pdf.mjs','./assets/vendor/pdf.worker.mjs',","")
sw=sw.replace("    .then(()=>self.skipWaiting())","""    .then(async()=>{
      const cache=await caches.open(VERSION);
      for(const url of HOME){
        const response=await cache.match(url);
        const type=response?.headers.get('Content-Type')||'';
        if(!response||(!url.endsWith('.html')&&url!=='./'&&type.includes('text/html'))){
          await caches.delete(VERSION);throw new Error('Release unavailable');
        }
      }
      return self.skipWaiting();
    })""")
(dst/'sw.js').write_text(sw)
print('Hosted entry',entry)
