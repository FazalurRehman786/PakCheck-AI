import {Problem,hasPro} from './billing.js';
import {defaults,checkStyle,reportId} from '../reports/schema.mjs';
const entry=async(store,key)=>{
 const obj=await store.getWithMetadata(key,{type:'json',consistency:'strong'});
 if(!obj)return {version:'',style:{},time:0,history:[]};
 if(!obj.etag||!obj.data?.version)throw new Problem(503,'Could not read the current report settings.');
 return {...obj.data,etag:obj.etag};
};
export async function reportSettings(env,member,isAdmin,body){
 const {action,id=''}=body||{};
 if(!isAdmin&&(!hasPro(member)||action!=='read'))throw new Problem(403,'Administrator access required.');
 if(id!==''&&!reportId(id))throw new Problem(400,'Use the full PKC submission ID printed on the report.');
 const store=env.reportStore;
 if(!store)throw new Problem(503,'Report settings storage unavailable.');
 const globalKey='template-v1',key=id?'reports/'+id:globalKey;
 const [global,specific]=await Promise.all([entry(store,globalKey),id?entry(store,key):null]);
 const current=specific||global;
 const base={...defaults,...global.style};
 if(action==='read'){
  const effective={...base,...specific?.style};
  return isAdmin?{style:effective,base,overrides:specific?.style||{},version:current.version,baseVersion:global.version,time:current.time,history:current.history.map(({time,version})=>({time,version}))}:{style:effective};
 }
 if(!['save','restore','reset'].includes(action))throw new Problem(400,'Unknown settings action.');
 if(body.version!==current.version||(id&&body.baseVersion!==global.version))throw new Problem(409,'Settings changed in another tab. Reload the editor before saving.');
 let next={};
 if(action==='restore'){
  const item=current.history.find(h=>h.version===body.target);
  if(!item)throw new Problem(409,'That revision is no longer available.');
  next=item.style;
 }else if(action==='save'){
  try{next=checkStyle(body.style,!!id)}catch(e){throw new Problem(400,e.message)}
 }
 const {time,version,style}=current;
 const data={version:crypto.randomUUID(),time:Date.now(),style:next,history:[{time,version,style},...current.history].slice(0,4)};
 const write=await store.setJSON(key,data,current.etag?{onlyIfMatch:current.etag}:{onlyIfNew:true});
 if(!write.modified)throw new Problem(409,'A newer revision was saved. Reload the editor.');
 return {saved:true,version:data.version};
}
