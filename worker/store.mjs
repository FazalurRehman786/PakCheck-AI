import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
const schema=()=>['0000_search','0001_members','0002_admin'].map(f=>readFileSync('drizzle/'+f+'.sql','utf8')).join('\n');
// One small membership ledger and an independent search index. Encrypted
// search payloads live in separate objects, never in the membership ledger.
export function blobDB(store){
 function statement(query,values=[]){
  return {query,values,bind:(...params)=>statement(query,params),
    first:()=>execute([{query,values}],'first'),
    all:()=>execute([{query,values}],'all'),
    run:()=>execute([{query,values}],'run')};
 }
 async function execute(statements,kind){
  const search=statements.some(s=>/\bpc_(task|answer|limit)\b/.test(s.query));
  const key=search?'search-v1':'members-v1';
  const read=statements.every(s=>/^SELECT /i.test(s.query));
  let pending;
  try{
   for(let attempt=0;attempt<9;attempt++){
    if(attempt)await wait(12+Math.random()*Math.min(450,28*2**attempt));
    const old=await store.getWithMetadata(key,{type:'arrayBuffer',consistency:'strong'});
    if(old&&(!old.etag||!old.data?.byteLength))throw Error('Cannot safely update the ledger.');
    const dir=mkdtempSync(join(tmpdir(),'pc-')),file=join(dir,'db');
    let d,result,bytes,discard=[],changed=false;
    try{
     if(old)writeFileSync(file,new Uint8Array(old.data),{mode:0o600});
     d=new DatabaseSync(file,{allowExtension:false});
     if(!old)d.exec(schema());
     d.exec('PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; BEGIN');
     const out=[];
     for(const {query,values} of statements){
      const args=values.map(x=>x instanceof ArrayBuffer?new Uint8Array(x):x);
      if(query.startsWith('DELETE FROM pc_answer WHERE task=')){
       discard.push(...d.prepare('SELECT payload FROM pc_answer WHERE task=?').all(args[0]));
      }else if(query.startsWith('DELETE FROM pc_task WHERE id IN')){
       discard.push(...d.prepare('SELECT payload FROM pc_answer WHERE task IN (SELECT id FROM pc_task WHERE expires<=? LIMIT 60)').all(args[0]));
      }else if(query.startsWith('INSERT INTO pc_answer')){
       args[2]=pending??='reply/'+crypto.randomUUID();
      }
      const stmt=d.prepare(query);
      if(kind==='first')out.push(stmt.get(...args)??null);
      else if(kind==='all')out.push({results:stmt.all(...args)});
      else out.push({meta:stmt.run(...args)});
     }
     changed=!read&&d.prepare('SELECT total_changes() AS n').get().n>0;
     d.exec('COMMIT');
     result=kind==='batch'?out:out[0];
     d.close();d=null;
     if(changed)bytes=readFileSync(file);
    }finally{try{d?.close()}finally{rmSync(dir,{recursive:true,force:true})}}
    if(!changed){
      if(kind==='all'&&statements[0].query.includes('FROM pc_answer')){
       await Promise.all(result.results.map(async row=>{
         const data=await store.get(row.payload,{type:'arrayBuffer',consistency:'strong'});
         if(!data)throw Error('Result no longer available');
         row.payload=data;
       }));
      }
      return result;
    }
    if(pending&&attempt===0){
     const input=statements.find(x=>x.query.startsWith('INSERT INTO pc_answer')).values[2];
     await store.set(pending,input);
    }
    // Never overwrite a newer version. On contention re-run the SQL, including
    // the unused-code condition, against the latest strongly consistent read.
    const options=old?{onlyIfMatch:old.etag}:{onlyIfNew:true};
    const written=await store.set(key,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),options);
    if(!written.modified)continue;
    pending=null;
    await Promise.allSettled(discard.filter(r=>String(r.payload).startsWith('reply/')).map(r=>store.delete(r.payload)));
    return result;
   }
   throw Error('Write conflict. Retry the request.');
  }finally{
   // A network timeout during a conditional write can leave its result
   // uncertain. Only remove an unreferenced encrypted object after a read.
   if(pending){
    try{
     const latest=await store.get(key,{type:'arrayBuffer',consistency:'strong'});
     if(latest&&!Buffer.from(latest).includes(pending))await store.delete(pending);
    }catch{}
   }
  }
 }
 return {prepare:statement,batch:list=>execute(list,'batch')};
}
