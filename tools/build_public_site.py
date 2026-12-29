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

assets=sorted(str(f.relative_to(src)) for f in (src/'assets').rglob('*') if f.is_file() and f.suffix!='.txt' and (f.suffix!='.mjs' or f.name=='word-layout.mjs'))
files=['index.html','instructor.css','manifest.webmanifest',entry,'pkc21-instructor-worker.js','pkc21-pdf-worker.js',*assets]
paths=[x+'?v=1.19.0' if x.split('/')[-1] in ('pk-press.bin','pk-en.bin','pk-ur.bin','ai-model.json','instructor.css','icon192.png','icon512.png','manifest.webmanifest') else x for x in files]
fingerprint=hashlib.sha256(b''.join((dst/f).read_bytes() for f in files)).hexdigest()[:12]
sw=(src/'sw.js').read_text().replace("const build='source';","const build='"+fingerprint+"';")
sw=re.sub(r'^const paths=.*$',"const paths="+json.dumps(paths)+";",sw,flags=re.M)
(dst/'sw.js').write_text(sw)
print('Hosted entry',entry)
