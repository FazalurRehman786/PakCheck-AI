import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import 'fake-indexeddb/auto';
import {PDFDocument,PDFName} from 'pdf-lib';
import {removeJob,cancelJob,resumeJob,exclusive,pulse,canRemove} from '../reports/guard.mjs';
import {createPDF,inspectPdf} from '../reports/pdf.mjs';
import {filename} from '../reports/schema.mjs';
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
async function history(){
 const open=indexedDB.open(crypto.randomUUID(),1);
 open.onupgradeneeded=()=>{open.result.createObjectStore('jobs',{keyPath:'id'});open.result.createObjectStore('parts')};
 const db=await req(open);
 const set=(id,state,expires=Date.now()+60000)=>req(db.transaction('jobs','readwrite').objectStore('jobs').put({id,state,created:Date.now(),expires}));
 const parts=()=>db.transaction('parts','readwrite').objectStore('parts');
 return {db,set,parts};
}
test('active checks reject deletion even from stale views, cancellation keeps the original and resume blocks deletion again',async()=>{
 const {db,set,parts}=await history();
 for(const state of ['pending','cloud']){
  const id=crypto.randomUUID();
  await set(id,state);await req(parts().put('original',[id,'file']));await req(parts().put('choices',[id,'settings']));
  assert.equal(canRemove(state),false);assert.equal(await removeJob(db,id),false);
  assert.equal(await cancelJob(db,id),true);assert.equal(await pulse(db,id),'cancelled');
  assert.equal(await req(parts().get([id,'file'])),'original');
  assert.equal(await req(parts().get([id,'settings'])),'choices');
  assert.equal(await resumeJob(db,id,'cancelled'),true);
  assert.equal(await removeJob(db,id),false);
  assert.equal(await cancelJob(db,id),true);assert.equal(await removeJob(db,id),true);
  assert.equal(await req(parts().get([id,'file'])),undefined);
 }
 await set('active','cloud',Date.now()-10);
 assert.equal(await removeJob(db,'active',true),false);
 await set('broken','unknown');assert.equal(await removeJob(db,'broken'),false);
 await set('done','ready');assert.equal(await cancelJob(db,'done'),false);assert.equal(await removeJob(db,'done'),true);
 assert.equal(await exclusive('locked',()=>assert.fail('held lock'),{request:(key,opts,cb)=>cb(null)}),false);
 db.close();
});
test('the editor appears on the owner page only and the checker has a separate cancel action',()=>{
 assert.match(readFileSync('public/admin.html','utf8'),/id="editorTab"/);
 for(const page of ['index','membership','redeem'])assert.doesNotMatch(readFileSync('public/'+page+'.html','utf8'),/id="editorTab"/);
 assert.match(readFileSync('private/check.html','utf8'),/id="pcCancel"/);
});
test('built checker exports both report types, re-editing replaces only the tagged design layer',async t=>{
 const folder=mkdtempSync(join(tmpdir(),'pc-report-'));
 t.after(()=>rmSync(folder,{force:true,recursive:true}));
 const modulePath=join(folder,'engine.mjs');
 const source=readFileSync('private/checker.js','utf8'),end=source.indexOf('H6();q6();var Zu=');
 assert.ok(end>0);
 writeFileSync(modulePath,source.slice(0,end)+'H6();q6();LD();export {RD};');
 const {RD}=await import(pathToFileURL(modulePath));
 t.mock.method(globalThis,'fetch',async url=>new Response(readFileSync('public'+url)));
 const assets={latin:readFileSync('orig/pdf-latin.ttf'),arabic:readFileSync('orig/pdf-arabic.ttf'),logo:readFileSync('orig/icon192.png'),pcStyle:{size:110,layout:'center',note:'First version',school:'Test school'}};
 const submission={instructor:true,id:'PKC-12345678-1234-1234-1234-123456789ABC',date:new Date().toISOString(),name:'sample.txt',details:{title:'Research paper',author:'Sample author'},words:220,characters:820,inputFormat:'txt',fileBytes:830,notes:[],coverage:[],digest:'a'.repeat(64),onlinePhrases:0,onlineLinks:0};
 const streams=async bytes=>{
  const doc=await PDFDocument.load(bytes);
  return doc.getPages().map(page=>{
   const entries=page.node.Contents().asArray().map(ref=>doc.context.lookup(ref));
   const tagged=entry=>entry.dict.get(PDFName.of('PakStyle'));
   assert.equal(entries.filter(tagged).length,1);
   return entries.filter(entry=>!tagged(entry)&&entry.contents.length>32).map(entry=>Buffer.from(entry.contents).toString('base64'));
  });
 };
 for(const mode of ['similarity','ai']){
  const results=mode==='ai'?{ai:{status:'screened',screenedWords:100,flaggedWords:25,passages:[{words:25,band:'ai_signal',start:1,end:4},{words:75,band:'low_signal',start:5,end:30}]}}:
  {similarity:{sources:[],exactWords:0,considered:220,similarity:0,searched:true,config:{minimum:8},spans:[],matches:[]}};
  const bytes=await RD({...submission,mode,...results},'en',assets,undefined,{text:'Example original document. This is preserved.'});
  const info=await inspectPdf(bytes);
  assert.equal(info.meta.mode,mode);assert.equal(info.style.size,110);assert.ok(info.meta.pages.length>=3);
  const style={...info.style,title:'Updated title',brand:'Faculty',size:50,headerSize:24,filePrefix:'Class'};
  const revised=await createPDF({...info,bytes},style);
  const changed=await inspectPdf(revised);
  assert.equal(changed.style.title,'Updated title');
  assert.deepEqual(changed.meta,info.meta);
  assert.equal(filename(changed.meta,style),'Class-'+submission.id+'-'+mode+'.pdf');
  assert.deepEqual(await streams(revised),await streams(bytes));
 }
});

import {parseHTML} from 'linkedom';
import {runInNewContext} from 'node:vm';
test('built checker hides Delete, ignores stale deletion and rejects late results after Cancel',async()=>{
 const {window,document}=parseHTML(readFileSync('private/check.html','utf8'));
 const src=readFileSync('private/checker.js','utf8');
 const context={window,document,location:{hash:'',href:'https://pakcheck.example/check'},navigator:{onLine:false},
  crypto,console,File,Blob,URL,TextEncoder,TextDecoder,Response,TextDecoderStream,DOMException,indexedDB,IDBKeyRange,atob,btoa,
  setTimeout,clearTimeout,setInterval:()=>1,clearInterval(){},confirm:()=>true,performance,AbortController,
  sessionStorage:{getItem(){},removeItem(){},setItem(){}}};
 const ui=runInNewContext(src.replaceAll('import.meta.url',JSON.stringify(context.location.href))+
  ';({create(){return mA(new File(["sample"],"sample.txt"),{days:7},7)},Ec,pcStop,gA,GD,start(id){qe=true;li=id;Un()},stop(){qe=false;li=null;Un()}})',context);
 const job=await ui.create();
 const rows=document.getElementById('saved-rows'),cancel=document.getElementById('pcCancel');
 await ui.Ec();assert.match(rows.textContent,/Cancel check/);assert.doesNotMatch(rows.textContent,/Delete/);
 ui.start(job.id);await ui.Ec();assert.equal(cancel.hidden,false);assert.equal(cancel.disabled,false);assert.doesNotMatch(rows.textContent,/Delete/);
 ui.stop();await ui.GD(job.id,'delete');assert.equal((await ui.gA(job.id)).state,'pending');
 await ui.pcStop(job.id,false);await ui.Ec();
 assert.match(rows.textContent,/Original saved/);assert.match(rows.textContent,/Delete/);
 await assert.rejects(job.write('result',{},'ready'));
 assert.equal((await ui.gA(job.id)).state,'cancelled');
 assert.equal(await (await job.file()).text(),'sample');
 await ui.GD(job.id,'delete');await assert.rejects(ui.gA(job.id));
});

test('protected viewer switches between PDF-equivalent AI bands and ranked source matches without losing a newer result',async()=>{
 const {window,document}=parseHTML(readFileSync('private/check.html','utf8'));
 const src=readFileSync('private/checker.js','utf8'),get=id=>document.getElementById(id);
 window.scrollTo=()=>{};get('viewport').scrollTo=()=>{};
 const context={window,document,location:{hash:'',href:'https://pakcheck.example/check'},navigator:{onLine:false},
  crypto,console,File,Blob,URL,TextEncoder,TextDecoder,Response,TextDecoderStream,DOMException,indexedDB,IDBKeyRange,atob,btoa,
  setTimeout,clearTimeout,setInterval:()=>1,clearInterval(){},confirm:()=>true,performance,AbortController,
  sessionStorage:{getItem(){},removeItem(){},setItem(){}}};
 const viewer=runInNewContext(src.replaceAll('import.meta.url',JSON.stringify(context.location.href))+';Xo',context);
 const text='This is an example with a passage for reading and another paragraph for comparison.';
 viewer.open({file:new File([text],'paper.txt'),text},16);
 assert.equal(get('pcAITab').disabled,true);
 viewer.aiReport({mode:'ai',ai:{status:'screened',screenedWords:400,flaggedWords:160,passages:[
  {words:160,band:'ai_signal',start:0,end:18},{words:240,band:'low_signal',start:19,end:78}]}});
 assert.equal(get('pcAITab').disabled,false);get('pcAITab').click();
 assert.equal(get('score').textContent,'40%');assert.equal(get('matches').children.length,2);
 assert.equal(get('sheet').querySelector('mark').textContent,'This is an example');
 viewer.results({mode:'similarity',similarity:{config:{minimum:8},similarity:20,exactWords:10,considered:50,searched:4,sources:[{exactWords:10,percent:20,title:'Comparison text',ranges:[[19,33]]}]}});
 assert.equal(get('score').textContent,'40%');get('pcSimTab').click();
 assert.equal(get('score').textContent,'20%');assert.equal(get('match-total').textContent,'1');
 assert.match(get('matches').textContent,/Comparison text/);
 get('pcAITab').click();assert.equal(get('score').textContent,'40%');viewer.close();
 assert.equal(get('pcAITab').disabled,true);
 viewer.open({file:new File([text],'another.txt'),text},16);
 viewer.aiReport({mode:'ai',ai:{status:'insufficient',reason:'Too short'}});
 get('pcAITab').click();assert.equal(get('score').textContent,'—');assert.match(get('matches').textContent,/Too short/);
 viewer.close();
});

test('each sample includes evidence, all marked sheets and links after editing, with the example label retained',async t=>{
 t.mock.method(globalThis,'fetch',async url=>new Response(readFileSync('public'+url)));
 for(const mode of ['ai','similarity']){
  const data=await createPDF(null,{brand:'Report design test',size:110,headerSize:23,layout:'right'},mode);
  const {meta,style}=await inspectPdf(data);
  assert.equal(meta.mode,mode);assert.equal(meta.sample,true);assert.equal(style.brand,'Report design test');
  assert.equal(meta.pages.filter(p=>p.framed).length,2);
  assert.ok(meta.pages.some(p=>p.label===(mode==='ai'?'Passage Review':'Top Sources')));
  const doc=await PDFDocument.load(data),pages=doc.getPages();
  assert.equal(pages.length,meta.pages.length);
  assert.ok(pages.at(-1).node.lookup(PDFName.of('Annots')).size()>0);
  for(const page of pages){
   const marks=page.node.Contents().asArray().filter(ref=>doc.context.lookup(ref).dict.get(PDFName.of('PakStyle')));
   assert.equal(marks.length,1);
  }
 }
});
