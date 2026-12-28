const api='https://pakcheck-ai.fazal-ur-reh-4234.chatgpt.site/api/pakcheck/v1';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function post(action,secret,extra={}){
 const ctrl=new AbortController();
 const timeout=setTimeout(()=>ctrl.abort(),18000);
 try{
  const r=await fetch(api,{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',
   referrerPolicy:'no-referrer',headers:{'content-type':'text/plain;charset=UTF-8'},signal:ctrl.signal,
   body:JSON.stringify({action,secret,...extra})});
  if(!r.ok)throw Object.assign(Error('Search server unavailable'),{status:r.status});
  return r.json();
 }finally{clearTimeout(timeout);}
}
export const forgetRemote=secret=>post('remove',secret).catch(()=>null);
export function spreadIds(size){
 if(size<=6)return Array.from({length:size},(_,i)=>i);
 return Array.from({length:6},(_,i)=>Math.round(i*(size-1)/5));
}
// Three independent submissions fit the same short worker lifetime. Interleave
// the batches so that a slow or unavailable worker cannot omit a whole chapter.
export function backgroundPlan(count){
 const n=Math.min(18,count);
 if(n<1)return [];
 const sets=Array.from({length:Math.ceil(n/6)},()=>[]);
 for(let i=0;i<n;i++)sets[i%sets.length].push(n===1?0:Math.round(i*(count-1)/(n-1)));
 return sets;
}
export const forgetJob=record=>Promise.all((record?.parts||[record]).filter(p=>p?.secret).map(p=>forgetRemote(p.secret)));
const secret=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
export function makeCheckpoint(item,notify){
 let remote=null,received=0,cacheHits=0,blocked=false;
 const save=async(part,data,state)=>{
  if(!item||blocked)return;
  try{await item.write('cp:'+part,data,state);}catch{blocked=true;notify('Storage is full or unavailable. Keep this page open and download your reports.');}
 };
 const read=async part=>item?.read('cp:'+part).catch(()=>null);
 const stats=()=>({backgroundUsed:received,restored:cacheHits});
 const ready=new Map(),reserved=new Set();
 let pending;
 function receive(plan){
  if(!item||!plan.batches.length)return Promise.resolve();
  const parts=backgroundPlan(plan.batches.length);
  for(const i of parts.flat())reserved.add(i);
  pending=run(plan,parts).catch(()=>notify('Background search is unavailable. Saved progress resumes in this browser.')).finally(()=>reserved.clear());
  return pending;
 }
 async function run(plan,parts){
  if(await read('remote-finished'))return;
  remote=await item.read('remote');
  if(!remote){
   remote={created:Date.now(),parts:parts.map(ids=>({secret:secret(),ids}))};
   await item.write('remote',remote);
  }
  if(Date.now()-remote.created>86400000)return;
  const jobs=remote.parts||[{secret:remote.secret,ids:spreadIds(plan.batches.length)}];
  notify('Connecting to the background service. Wait for confirmation before leaving.');
  const accepted=await Promise.all(jobs.map(async(job,i)=>{
   const label=i?'accepted:'+i:'accepted';
   try{
    const prior=await read(label);
    if(!prior){
     const answer=await post('start',job.secret,{batches:job.ids.map(idx=>plan.batches[idx])});
     if(!answer.accepted||answer.total!==job.ids.length*3)return null;
     await save(label,true,'cloud');
    }
    return {job,prior};
   }catch{return null;}
  }));
  const tasks=accepted.filter(Boolean);
  if(!tasks.length||blocked)throw Error();
  const groups=tasks.reduce((n,t)=>n+t.job.ids.length,0),total=groups*3;
  const note='You can leave now. Return in this browser to finish.';
  notify(tasks.every(t=>t.prior)?'Retrieving your saved background results…':groups+' of '+plan.batches.length+' search groups accepted. '+note);
  const done=tasks.map(()=>0);
  const end=Date.now()+31900;
  const results=await Promise.allSettled(tasks.map(async({job,prior},i)=>{
   let first=!!prior;
   while(Date.now()<end){
    if(!first)await sleep(1750);
    first=false;
    const status=await post('status',job.secret);
    done[i]=status.done;
    if(status.finished||status.done===status.total)break;
    notify('Background search · '+done.reduce((a,b)=>a+b,0)+' of '+total+' requests finished. '+note);
   }
   const reply=await post('results',job.secret);
   for(const {route,part,value} of reply.replies||[]){
    if(!Number.isInteger(route)||route<0||route>2||!Number.isInteger(part)||job.ids[part]==null||value?.error||value?.bodyError||!Array.isArray(value?.sources))continue;
    const slot=route+':'+job.ids[part];
    if(ready.has(slot))continue;
    ready.set(slot,value);received++;
    await save('online:'+slot,value);
   }
   // Only erase a job after its replies have reached persistent storage.
   if(!blocked)void forgetRemote(job.secret);
  }));
  if(!blocked&&results.every(r=>r.status==='fulfilled'))await save('remote-finished',true,'pending');
  notify('Received '+received+' of '+total+' background replies. Remaining searches continue on this device.');
 }
 async function lookup(route,index){
  const slot=route+':'+index;
  if(ready.has(slot))return ready.get(slot);
  const cached=await read('online:'+slot);
  if(cached){cacheHits++;return cached;}
  if(reserved.has(index))await pending;
  return ready.get(slot)||null;
 }
 async function remove(){
  if(!item)return;
  const active=remote||await item.read('remote').catch(()=>null);
  if(active)void forgetJob(active);
 }
 return {read,save,lookup,receive,remove,stats,isReserved:i=>reserved.has(i)};
}
