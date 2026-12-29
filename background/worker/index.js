import {members} from "./members.mjs";
import {pressService} from './press.mjs';
import {providers} from './lib/full-text.mjs';
import {tokenize} from './lib/engine.mjs';
import {bodyQuery,metadataOnly} from './lib/article-search.mjs';
import {sourceKey} from './lib/public-web.mjs';

const encoder=new TextEncoder();
const at='https://fazalurrehman786.github.io';
const home=at+'/PakCheck-AI/';
const path='/api/pakcheck/v1';
const maxAge=86400000;
const later=t=>new Promise(done=>setTimeout(done,t));
const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(text))),b=>b.toString(16).padStart(2,'0')).join('');
function response(obj,status=200){
 return new Response(JSON.stringify(obj),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','access-control-allow-origin':at,'access-control-allow-methods':'POST, OPTIONS, GET','access-control-allow-headers':'Content-Type','vary':'Origin','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}});
}
async function getKey(secret){
 const bytes=Uint8Array.from(secret.match(/../g),x=>parseInt(x,16));
 return crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt']);
}
const aad=(id,r,i)=>encoder.encode(id+'|'+r+'|'+i);
async function seal(value,key,bind){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bind},key,encoder.encode(JSON.stringify(value))));
 const result=new Uint8Array(12+cipher.length);result.set(iv);result.set(cipher,12);
 return result.buffer;
}
async function open(bytes,key,bind){
 const wire=new Uint8Array(bytes);
 return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:wire.slice(0,12),additionalData:bind},key,wire.slice(12))));
}
async function limited(db,bucket,period,max,units=1){
 const now=Date.now(),start=Math.floor(now/period)*period;
 const r=await db.prepare('INSERT INTO pc_limit(bucket,uses,until_ms) VALUES(?,?,?) ON CONFLICT(bucket) DO UPDATE SET uses=uses+excluded.uses RETURNING uses').bind(bucket+start,units,start+period).first();
 return r.uses>max;
}
// Only the fixed public APIs compiled into providers() can be fetched.
// Save encrypted, verified article candidates. Neither the submitted file nor
// the search windows, the client secret or the encryption key is persisted.
function candidates(result,phrases){
 const keys=new Set(phrases);
 const sources=[],articleKeys=[];
 let left=515000,clipped=0;
 for(const s of result.sources||[]){
  if(metadataOnly(s)||!s.bodyVerified||!s.text)continue;
  const id=sourceKey(s);
  if(!id)continue;
  articleKeys.push(id);
  const tokens=tokenize(s.text);
  let hit=-1;
  for(let k=0;k+5<=tokens.length;k++){
   const a=tokens[k].word+' '+tokens[k+1].word+' '+tokens[k+2].word+' '+tokens[k+3].word+' '+tokens[k+4].word;
   if(keys.has(a)){hit=tokens[k].start;break;}
  }
  if(hit<0)continue;
  const bound=Math.min(145000,Math.floor(left/4));
  if(bound<2000){clipped++;continue;}
  const start=Math.max(0,Math.min(hit-Math.floor(bound/3),s.text.length-bound));
  const body=s.text.slice(start,start+bound);
  const item={...s,text:body,clippedBody:!!s.clippedBody||body.length<s.text.length};
  if(item.clippedBody)clipped++;
  const size=encoder.encode(JSON.stringify(item)).length;
  if(size>left){clipped++;continue;}
  left-=size;sources.push(item);
 }
 return {sources,articleKeys,clipped,records:result.records||0,bodyRequests:result.bodyRequests,downloaded:result.downloaded,limited:result.limited,bodyError:result.bodyError,more:!!result.more,cloud:true};
}
async function work(db,id,key,batches,begin){
 const routes=providers();
 const stop=begin+23200;
 async function lane({lookup},route){
  for(let i=0;i<batches.length;i++){
   if(Date.now()+1200>=stop)return;
   if(i>0){
    await later(1000);
    if(!(await db.prepare('SELECT id FROM pc_task WHERE id=? AND expires>?').bind(id,Date.now()).first()))return;
   }
   const phrases=batches[i];
   let saved,halt=false;
   try{
    const reply=await lookup(phrases);
    saved=candidates(reply,phrases);
   }catch(err){
    saved={error:'unavailable',status:err.status||0};
    halt=[401,403,429].includes(err.status);
   }
   const data=await seal(saved,key,aad(id,route,i));
   await db.batch([
    db.prepare('INSERT INTO pc_answer(task,route,part,payload) SELECT id,?,?,? FROM pc_task WHERE id=? AND expires>?').bind(route,i,data,id,Date.now()),
    db.prepare('UPDATE pc_task SET done=done+1 WHERE id=?').bind(id)
   ]);
   if(halt)return;
  }
 }
 await Promise.allSettled(routes.map(lane));
 await db.prepare('UPDATE pc_task SET finished=1 WHERE id=?').bind(id).run();
}
async function api(request,env,ctx){
 const url=new URL(request.url);
 if(url.pathname==='/api/pakcheck/account'||url.pathname==='/api/pakcheck/offer')return members(request,env,ctx);
 if(url.pathname==='/api/pakcheck/discover')return response({error:'retired'},410);
 if(url.pathname==='/api/pakcheck/press'){
  const origin=request.headers.get('origin');
  if(origin&&origin!==at&&origin!==url.origin)return response({error:'origin'},403);
  if(request.method==='OPTIONS')return response({ok:true});
  if(request.method!=='POST'||!env.DB)return response({error:'method'},405);
  if(!request.headers.get('content-type')?.startsWith('text/plain')||!(Number(request.headers.get('content-length'))<=1700))return response({error:'size'},413);
  const raw=await request.text();
  if(raw.length>1560)return response({error:'size'},413);
  let body;try{body=JSON.parse(raw)}catch{return response({error:'format'},400)}
  const bucket=await hash('PakCheck/press/'+Math.floor(Date.now()/maxAge)+'/'+(request.headers.get('cf-connecting-ip')||'shared'));
  const charge=body?.action==='catalogs'?Math.max(1,Math.min(3,body?.items?.length||1)):1;
  if(await limited(env.DB,'press/'+bucket,60000,156,charge)||await limited(env.DB,'press/global',60000,650,charge))return response({error:'busy'},429);
  if(ctx?.waitUntil)ctx.waitUntil(env.DB.prepare('DELETE FROM pc_limit WHERE until_ms<=?').bind(Date.now()).run().catch(()=>{}));
  return pressService(body,response);
 }
 if(url.pathname!==path){
  if(env.ASSETS?.fetch)return env.ASSETS.fetch(request);
  return Response.redirect(home,302);
 }
 if(request.method==='OPTIONS')return response({ok:true});
 const db=env.DB;
 if(request.method==='GET')return response({service:'PakCheck AI',version:1,available:!!db&&typeof ctx?.waitUntil==='function'});
 if(request.method!=='POST'||!db||!ctx?.waitUntil)return response({error:'disabled'},503);
 const origin=request.headers.get('origin');
 if(origin&&origin!==at&&origin!==url.origin)return response({error:'origin'},403);
 if(Number(request.headers.get('content-length'))>48000)return response({error:'size'},413);
 const raw=await request.text();
 if(raw.length>48000)return response({error:'size'},413);
 let data;
 try{data=JSON.parse(raw);}catch{return response({error:'format'},400);}
 if(typeof data?.secret!=='string'||!/^([a-f0-9]{64})$/.test(data.secret))return response({error:'access'},400);
 const key=await getKey(data.secret);
 const id=await hash('PakCheck/job/1/'+data.secret);
 const now=Date.now();
 if(data.action==='remove'){
  await db.batch([db.prepare('DELETE FROM pc_answer WHERE task=?').bind(id),db.prepare('DELETE FROM pc_task WHERE id=?').bind(id)]);
  return response({removed:true});
 }
 const job=await db.prepare('SELECT total,started,expires,done,finished FROM pc_task WHERE id=? AND expires>?').bind(id,now).first();
 if(data.action==='start'){
  if(job)return response({accepted:true,total:job.total,started:job.started,expires:job.expires});
  const batches=data.batches;
  try{
   if(!Array.isArray(batches)||!batches.length||batches.length>6)throw Error();
   for(const group of batches){
    if(!Array.isArray(group)||group.some(p=>typeof p!=='string'||p.length>245)||encodeURIComponent(bodyQuery(group)).length>2080)throw Error();
   }
  }catch{return response({error:'invalid windows'},400);}
  const bucket=await hash('PakCheck/'+Math.floor(now/maxAge)+'/'+(request.headers.get('cf-connecting-ip')||'shared'));
  if(await limited(db,bucket,60000,12)||await limited(db,'global',60000,65))return response({error:'busy'},429);
  const total=batches.length*3;
  const res=await db.prepare('INSERT OR IGNORE INTO pc_task(id,started,expires,total) VALUES(?,?,?,?)').bind(id,now,now+maxAge,total).run();
  if(res.meta.changes){
   ctx.waitUntil(work(db,id,key,batches,now).catch(()=>{}));
   ctx.waitUntil(db.batch([db.prepare('DELETE FROM pc_task WHERE id IN (SELECT id FROM pc_task WHERE expires<=? LIMIT 60)').bind(now),db.prepare('DELETE FROM pc_limit WHERE until_ms<=?').bind(now)]).catch(()=>{}));
  }
  return response({accepted:true,total,started:now,expires:now+maxAge},202);
 }
 if(!job)return response({error:'missing'},404);
 if(data.action==='status'){
  return response({total:job.total,done:job.done,finished:!!job.finished||now-job.started>29000,elapsed:now-job.started});
 }
 if(data.action==='results'){
  const answer=await db.prepare('SELECT route,part,payload FROM pc_answer WHERE task=? ORDER BY route,part').bind(id).all();
  const replies=[];
  for(const row of answer.results){
    const value=await open(row.payload,key,aad(id,row.route,row.part));
    replies.push({route:row.route,part:row.part,value});
  }
  return response({replies});
 }
 return response({error:'invalid operation'},400);
}
export default {async fetch(request,env,ctx){try{return await api(request,env,ctx);}catch{return response({error:'unavailable'},503);}}};
