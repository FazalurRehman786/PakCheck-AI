const active=state=>state==='cloud'||state==='pending';
const complete=state=>state==='ready'||state==='cancelled'||state==='failed';
function change(db,id,fn){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(['jobs','parts'],'readwrite'),jobs=tx.objectStore('jobs'),parts=tx.objectStore('parts');
  const read=jobs.get(id);let result;
  read.onsuccess=()=>{const row=read.result;if(row)result=fn(row,jobs,parts)};
  tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error||Error('Could not update this check.'));
 });
}
export async function exclusive(id,fn,locks=globalThis.navigator?.locks){
 if(!locks?.request)return fn();
 return locks.request('pakcheck-'+id,{ifAvailable:true},lock=>lock?fn():false);
}
export async function removeJob(db,id,expired=false){
 return exclusive(id,()=>change(db,id,(row,jobs,parts)=>{
  if(expired){
   if(row.expires>Date.now()||active(row.state)&&Date.now()-(row.heartbeat||row.created)<120000)return false;
  }else if(!complete(row.state))return false;
  parts.delete(IDBKeyRange.bound([id,''],[id,'\uffff']));
  jobs.delete(id);return true;
 }));
}
export function cancelJob(db,id){
 return change(db,id,(row,jobs)=>{
  if(!active(row.state))return false;
  jobs.put({...row,state:'cancelled',heartbeat:0});return true;
 });
}
export function resumeJob(db,id,previous){
 return change(db,id,(row,jobs,parts)=>{
  if(row.expires<=Date.now()||row.state!==previous||row.state==='ready')return false;
  if(row.state==='cancelled'){
   parts.delete([id,'remote']);parts.delete(IDBKeyRange.bound([id,'cp:accepted'],[id,'cp:accepted\uffff']));
   parts.delete([id,'cp:remote-finished']);
  }
  jobs.put({...row,state:'pending',heartbeat:Date.now()});return true;
 });
}
export function pulse(db,id){
 return change(db,id,(row,jobs)=>{
  if(active(row.state))jobs.put({...row,heartbeat:Date.now()});
  return row.state;
 });
}
export const canRemove=complete;
