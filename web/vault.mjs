// Saved papers stay in this browser. Each job has a separate, non-exportable
// Web Crypto key. The original file, report data, checkpoint and name are sealed
// individually. A person with access to this browser profile can open them.
const DB_NAME='pakcheck-history-v1';
const enc=new TextEncoder(),dec=new TextDecoder();
let opened;
function openDatabase(){
 if(!globalThis.indexedDB||!globalThis.crypto?.subtle)throw Error('Private storage unavailable');
 if(!opened)opened=new Promise((resolve,reject)=>{
  const q=indexedDB.open(DB_NAME,1);
  q.onupgradeneeded=()=>{
   q.result.createObjectStore('jobs',{keyPath:'id'});
   q.result.createObjectStore('parts');
  };
  q.onsuccess=()=>{
   q.result.onversionchange=()=>{q.result.close();opened=null;};
   resolve(q.result);
  };
  q.onblocked=q.onerror=()=>{opened=null;reject(q.error||Error('Storage blocked'));};
 });
 return opened;
}
function done(tx){
 return new Promise((resolve,reject)=>{
  tx.oncomplete=()=>resolve();
  tx.onerror=tx.onabort=()=>reject(tx.error||Error('Cannot save in this browser'));
 });
}
const request=q=>new Promise((resolve,reject)=>{q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
const partRange=id=>IDBKeyRange.bound([id,''],[id,'\uffff']);
const checkpointRange=id=>IDBKeyRange.bound([id,'cp:'],[id,'cp:\uffff']);
const associated=(id,part)=>enc.encode('PakCheck.1.'+id+'.'+part);
export async function seal(key,id,part,value){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const raw=part==='file'?value:enc.encode(JSON.stringify(value));
 return {iv,body:await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:associated(id,part)},key,raw)};
}
export async function unseal(key,id,part,value){
 const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:value.iv,additionalData:associated(id,part)},key,value.body);
 return part==='file'?data:JSON.parse(dec.decode(data));
}
export async function discard(id){
 const db=await openDatabase();
 const tx=db.transaction(['jobs','parts'],'readwrite');
 tx.objectStore('parts').delete(partRange(id));
 tx.objectStore('jobs').delete(id);
 return done(tx);
}
export async function historyList(){
 const db=await openDatabase();
 const rows=await request(db.transaction('jobs').objectStore('jobs').getAll());
 const out=[];
 for(const entry of rows){
  if(entry.expires<=Date.now()){await discard(entry.id);continue;}
  const {id,key,created,expires,state,info}=entry;
  try{out.push({id,created,expires,state,hasAI:!!entry.hasAI,summary:entry.summary?await unseal(key,id,'summary',entry.summary):null,...await unseal(key,id,'info',info)});}
  catch{out.push({id,created,expires,state:'unreadable',name:'Unreadable saved item'});}
 }
 return out.sort((a,b)=>b.created-a.created);
}
function wrap(db,entry){
 const {id,key,created,expires}=entry;
 const check=()=>{if(expires<=Date.now())throw Error('Saved check expired.');};
 async function read(part){
  check();
  const row=await request(db.transaction('parts').objectStore('parts').get([id,part]));
  return row?unseal(key,id,part,row):null;
 }
 async function write(part,value,state){
  check();
  const sealed=await seal(key,id,part,value);
  const report=state==='ready'?value?.similarity:null,match=report?.similarity;
  const summary=match?await seal(key,id,'summary',{words:report.words,
   mode:report.fullSearch?.offline?'Local':'Online',
   similarity:match.bundledOnly&&!match.exactWords?null:match.similarity}):null;
  const tx=db.transaction(['jobs','parts'],'readwrite');
  const jobs=tx.objectStore('jobs'),parts=tx.objectStore('parts');
  const lookup=jobs.get(id);
  let active=false;
  lookup.onsuccess=()=>{
   const saved=lookup.result;
   if(!saved||saved.expires<=Date.now()||saved.state==='ready')return;
   active=true;parts.put(sealed,[id,part]);
   if(state==='ready'){
    parts.delete(checkpointRange(id));
    parts.delete([id,'remote']);
    parts.delete([id,'preliminary']);
    parts.delete([id,'settings']);
   }
   if(state)jobs.put({...saved,state,summary,hasAI:state==='ready'&&!!value.ai});
  };
  await done(tx);
  if(!active)throw Error('This check has expired, completed or been deleted.');
 }
 async function file(){
  const info=await unseal(key,id,'info',entry.info);
  const buffer=await read('file');
  if(!buffer)throw Error('The saved file is unavailable.');
  return new File([buffer],info.name,{type:info.type,lastModified:info.lastModified});
 }
 return {id,created,expires,state:entry.state,read,write,file};
}
export async function loadItem(id){
 const db=await openDatabase();
 const row=await request(db.transaction('jobs').objectStore('jobs').get(id));
 if(!row||row.expires<=Date.now()){
  if(row)await discard(id);
  throw Error('This item is no longer saved on this device.');
 }
 return wrap(db,row);
}
export async function createItem(file,settings,days){
 if(![1,7,30].includes(days)||!file.size||file.size>26*1024*1024)throw Error('Cannot retain this file.');
 const db=await openDatabase();
 const id=crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const created=Date.now();
 const info=await seal(key,id,'info',{name:file.name,type:file.type,lastModified:file.lastModified,cloud:settings.cloud});
 const entry={id,key,created,expires:created+days*86400000,state:'pending',info};
 const raw=await seal(key,id,'file',await file.arrayBuffer());
 const config=await seal(key,id,'settings',settings);
 const tx=db.transaction(['jobs','parts'],'readwrite');
 tx.objectStore('jobs').add(entry);
 tx.objectStore('parts').add(raw,[id,'file']);
 tx.objectStore('parts').add(config,[id,'settings']);
 await done(tx);
 return wrap(db,entry);
}
export async function purgeExpired(){
 await historyList();
}
