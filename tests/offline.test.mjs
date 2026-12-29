import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
import {compare} from '../web/instructor-engine.mjs';
import {evidenceRows} from '../web/article-search.mjs';
import {limitedScope} from '../web/markings.mjs';

const ur='جامعہ کے طلبہ نے اپنی تحقیق کے دوران مقامی ذرائع سے معلومات حاصل کیں اور تمام حوالوں کی تصدیق کی۔';
const en='The writer collected evidence from three original letters preserved in the college library during a visit in June.';
const partial=en+' Later interviews brought unexpected questions about the historian.';
function two(text,reference){
 const rows=evidenceRows([{provider:'Comparison document',provided:true,local:true,fileComparison:true,state:'local comparison',
  sources:[{id:'provided:reference',provided:true,fileComparison:true,provider:'Comparison document',authors:[],category:'Supplied document',title:'Reference',text:reference}]}]);
 return compare(text,[],rows);
}
test('two-file Urdu exact duplicate counts all 20 words once',()=>{
 const x=two(ur,ur);
 assert.equal(x.exactWords,20);assert.equal(x.similarity,100);assert.equal(x.sources.length,1);
 assert.equal(x.sources[0].url,undefined);
});
test('two-file English partial passage counts only matching words',()=>{
 const x=two(partial,en);
 assert.equal(x.exactWords,18);assert.equal(x.considered,26);assert.equal(x.similarity,1800/26);
});
test('a completed pair comparison with no match can report zero',()=>{
 const x=two(ur,en);
 assert.equal(x.similarity,0);assert.equal(x.searched,1);assert.equal(limitedScope(x),null);
});

// Execute the actual worker script with a file-backed transport. The test
// deliberately disconnects that transport and checks every offline resource.
const root=process.env.PAKCHECK_BUILD?resolve(process.env.PAKCHECK_BUILD):fileURLToPath(new URL('../web',import.meta.url));
const file=join(root,'sw.js'),base='https://example.org/PakCheck-AI/';
const source=readFileSync(file,'utf8');
const paths=JSON.parse(source.match(/^const paths=(.+);$/m)[1]);
test('offline manifest includes every editor, recognition language, report resource and entry point',()=>{
 const list=paths.join('\n');
 for(const key of ['pdf-latin.ttf','pdf-arabic.ttf','icon192.png?v=','urdu.ttf','word-layout.','docx-parser.bin','worker.min.js','tesseract-core-lstm.wasm.js','eng.traineddata','urd.traineddata','pk-en.bin','pk-ur.bin','pk-press.bin','ai-model.json','manifest.webmanifest','index.html','instructor.css'])assert.ok(list.includes(key),key);
 assert.equal(new Set(paths).size,paths.length);
 for(const k of paths)assert.ok(existsSync(join(root,k.split('?')[0])),k);
 const html=readFileSync(join(root,'index.html'),'utf8');
 for(const [,p] of html.matchAll(/(?:href|src)="\.\/([^"]+)"/g))assert.ok(paths.includes(p),p);
 assert.ok(paths.every(p=>!p.includes('api/')&&!p.includes('signin')&&!p.endsWith('.pdf')));
});
test('partial download, repair, offline launch, privacy and all cached responses',async()=>{
 const handlers={},content=new Map();
 let network=true,omit=true;
 const self={registration:{scope:base},clients:{claim:async()=>{}},skipWaiting:async()=>{},addEventListener:(name,fn)=>{handlers[name]=fn;}};
 const cache={match:async u=>content.get(u),put:async(u,r)=>content.set(u,r)};
 const caches={keys:async()=>[],open:async()=>cache};
 const fetch=async raw=>{
  if(!network)throw Error('Offline');
  const path=new URL(raw).pathname.split('/PakCheck-AI/')[1]||'index.html';
  if(omit&&path.endsWith('urd.traineddata'))return new Response('<html>unavailable</html>',{headers:{'content-type':'text/html'}});
  return new Response(readFileSync(join(root,path)),{headers:{'content-type':path==='index.html'?'text/html':'application/octet-stream'}});
 };
 runInNewContext(source,{self,caches,URL,Response,fetch});
 async function dispatch(type,event={}){
  let result;
  handlers[type]({...event,waitUntil:p=>{result=p;},respondWith:p=>{result=p;}});
  return result;
 }
 async function tell(action){
  let msg;
  await dispatch('message',{data:{action},ports:[{postMessage:x=>{msg=x;}}]});
  return msg;
 }
 await dispatch('install');await dispatch('activate');
 assert.equal((await tell('status')).missing,1);
 omit=false;assert.equal((await tell('prepare')).missing,0);
 network=false;
 const ask=(path,mode='cors',method='GET')=>dispatch('fetch',{request:{url:new URL(path,base).href,mode,method}});
 for(const k of paths){
  const result=await ask(k,k==='index.html'?'navigate':'cors');
  assert.ok(result?.ok,k);
  assert.deepEqual(Buffer.from(await result.clone().arrayBuffer()),readFileSync(join(root,k.split('?')[0])));
 }
 assert.equal((await ask('?panel=signup','navigate')).status,200);
 for(const k of ['api/pakcheck/account','api/pakcheck/offer','signin-with-chatgpt','callback','document.pdf','https://outside.example.org/'])assert.equal(await ask(k,'navigate'),undefined);
 assert.equal(await ask('api/pakcheck/account','cors','POST'),undefined);
 assert.equal(content.size,paths.length);
});
