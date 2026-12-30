import {reportSettings} from './reports.mjs';
import {authorizedEmail,summary,revoke} from './access.mjs';
import search from '../source/background/worker/index.js';
import {Problem,billingMode,makeStripe,now,lookup,hasPro,isPaid,sync,startCheckout,portal,handleStripe} from './billing.js';

const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin'}});
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const digest=async value=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('PC-pass-v1|'+value))));
const randomCode=()=>hex(crypto.getRandomValues(new Uint8Array(12))).toUpperCase();
// Preserve UTC time and clamp the renewal day when the next month is shorter.
export function oneMonthFrom(ts){
 const d=new Date(ts*1000), day=d.getUTCDate();
 d.setUTCMonth(d.getUTCMonth()+1,1);
 const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();
 d.setUTCDate(Math.min(day,last));
 return Math.floor(d.getTime()/1000);
}
// Only a server-verified identity can populate this value.
function viewer(env){return env.viewer||null}
function denyCrossSite(req){
 const o=req.headers.get('origin'), site=req.headers.get('sec-fetch-site');
 if((!o && site!=='same-origin') || (o&&o!==new URL(req.url).origin) || (site&&site!=='same-origin'))
   throw new Problem(403,'Open PakCheck in a new tab and try again.');
}
async function limit(db,key,n,sec=600){
 const t=now();
 const row=await db.prepare('INSERT INTO pc_limit(bucket,uses,until_ms) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET uses=CASE WHEN until_ms<=? THEN 1 ELSE uses+1 END,until_ms=CASE WHEN until_ms<=? THEN excluded.until_ms ELSE until_ms END RETURNING uses')
  .bind('members/'+key,(t+sec)*1000,t*1000,t*1000).first();
 if(row.uses>n)throw new Problem(429,'Too many attempts. Please wait a few minutes.');
}
async function issuer(env,user){
 if(!user||!await authorizedEmail(user.email))return false;
 const id=await env.DB.prepare("SELECT uid FROM issuer WHERE role='owner'").first();
 return id?.uid===user.uid;
}
async function account(env,user,m){
 const mode=billingMode(env);
 const contact=String(env.PAKCHECK_WHATSAPP||'').trim().replace(/^\+/,'');
 return {authenticated:!!user,joined:!!m,email:user?.email||null,mode,
   whatsapp:/^[1-9][0-9]{7,14}$/.test(contact)?contact:null,
   memberId:m?.member_id||null,pro:hasPro(m),source:isPaid(m)?'stripe':hasPro(m)?'pass':'inactive',
   expires:Math.max(m?.paid_until||0,m?.gift_end||0),billingState:m?.billing_state||'none',
   willCancel:!!m?.cancel_end,canManage:!!m?.customer&&mode!=='off',issuer:!!m&&await issuer(env,user)};
}
export async function membership(req,env,ctx,client=makeStripe) {
 const url=new URL(req.url),path=url.pathname,user=viewer(env);
 if(path==='/api/account'&&req.method==='GET'&&!user)return json(await account(env,null,null));
 const db=env.DB;
 if(!db)throw new Problem(503,'Account storage is unavailable. Please try again.');
 if(path==='/api/stripe/webhook'){
   if(req.method!=='POST')throw new Problem(405,'Use POST.');
   if(!req.headers.get('stripe-signature'))throw new Problem(400,'Missing Stripe signature.');
   if(billingMode(env)==='off')throw new Problem(503,'Stripe is not configured.');
   if(Number(req.headers.get('content-length'))>524288)throw new Problem(413,'Payload too large.');
   const raw=await req.text();
   if(raw.length>524288)throw new Problem(413,'Payload too large.');
   return json(await handleStripe(env,client(env),raw,req.headers.get('stripe-signature')));
 }
 if(path==='/api/account'&&req.method==='GET'){
   return json(await account(env,user,user?await lookup(db,user.uid):null));
 }
 if(!user)throw new Problem(401,'Sign in to continue.');
 const {uid,email}=user;
 if(req.method!=='POST')throw new Problem(405,'Use POST.');
 denyCrossSite(req);
 if(req.headers.get('content-type')?.split(';')[0]!=='application/json')throw new Problem(415,'Use a JSON request.');
 const maxSize=path==='/api/report-settings'&&await issuer(env,user)?260000:2048;
 if(Number(req.headers.get('content-length'))>maxSize)throw new Problem(413,'Request too large.');
 const raw=await req.text();
 if(raw.length>maxSize)throw new Problem(413,'Request too large.');
 let data;
 try {data=JSON.parse(raw)} catch {throw new Problem(400,'Invalid request.')}
 if(path==='/api/join'){
   await db.prepare('INSERT INTO members(uid,created,member_id,email) VALUES(?,?,?,?) ON CONFLICT(uid) DO UPDATE SET email=excluded.email').bind(uid,now(),crypto.randomUUID(),email).run();
   if(await authorizedEmail(email)){
     await db.prepare("INSERT OR IGNORE INTO issuer(role,uid) VALUES('owner',?)").bind(uid).run();
   }
 }
 let m=await lookup(db,uid);
 if(!m)throw new Problem(403,'Sign in to PakCheck first.');
 if(path==='/api/join')return json(await account(env,user,m));
 if(path==='/api/report-settings')return json(await reportSettings(env,m,await issuer(env,user),data));
 if(path==='/api/admin'||path==='/api/revoke'){
   if(!await issuer(env,user))throw new Problem(403,'Administrator access required.');
   if(path==='/api/revoke')return json(await revoke(db,data?.id));
   return json(await summary(db,Number.isSafeInteger(data?.page)&&data.page>=0&&data.page<100000?data.page:0));
 }
 if(path==='/api/codes'){
   if(!await issuer(env,user))throw new Problem(403,'Only the site owner can issue codes.');
   await limit(db,'issue/'+uid,20,60);
   const code=randomCode(),hash=await digest(code);
   await db.prepare('INSERT INTO passes(digest,issued,issuer,code_id,suffix) VALUES(?,?,?,?,?)').bind(hash,now(),uid,crypto.randomUUID(),code.slice(-4)).run();
   return json({code:'PC-'+code.match(/.{4}/g).join('-'),months:1});
 }
 if(path==='/api/redeem'||path==='/api/checkout'){
   const op=crypto.randomUUID();
   const locked=await db.prepare('UPDATE members SET operation=?,operation_end=? WHERE uid=? AND operation_end<=?').bind(op,now()+180,uid,now()).run();
   if(!locked.meta.changes)throw new Problem(409,'Another account update is in progress. Please try again shortly.');
   try{
     m=await lookup(db,uid);
     return await mutate();
   }finally{
     await db.prepare('UPDATE members SET operation=NULL,operation_end=0 WHERE uid=? AND operation=?').bind(uid,op).run();
   }
 }
 return mutate();
 async function mutate(){
 if(path==='/api/redeem'){
   await limit(db,'redeem/'+uid,10);
   const code=typeof data?.code==='string'?data.code.toUpperCase().replace(/[\s-]/g,'').replace(/^PC/,''):'';
   if(!/^[A-F0-9]{24}$/.test(code))throw new Problem(400,'Check the code. It should contain six groups of four characters.');
   if(hasPro(m))throw new Problem(409,'You already have Pro. Keep this code for when your access ends.');
   if(m.checkout_end>now()){
     if(!await db.prepare('SELECT 1 FROM passes WHERE digest=? AND claimed_by IS NULL AND revoked IS NULL').bind(await digest(code)).first())
       throw new Problem(409,'The code is invalid or has already been used.');
     if(billingMode(env)==='off')throw new Problem(409,'Finish or cancel your previous checkout first.');
     const stripe=client(env);
     const checkout=await stripe.checkout.sessions.retrieve(m.checkout_id);
     if(checkout.status==='open')await stripe.checkout.sessions.expire(m.checkout_id);
     if(checkout.status==='complete')throw new Problem(409,'Your previous payment is being verified.');
     await db.prepare('UPDATE members SET checkout_end=0 WHERE uid=? AND checkout_id=?').bind(uid,m.checkout_id).run();
   }
   const t=now();
   const used=await db.prepare(`UPDATE passes SET claimed_by=?,claimed=?,valid_until=?
     WHERE digest=? AND claimed_by IS NULL AND revoked IS NULL
     AND NOT EXISTS (SELECT 1 FROM passes WHERE claimed_by=? AND valid_until>?)
     AND EXISTS (SELECT 1 FROM members WHERE uid=? AND paid_until<=? AND checkout_end<=? AND billing_state IN ('none','canceled','incomplete_expired'))`)
      .bind(uid,t,oneMonthFrom(t),await digest(code),uid,t,uid,t,t).run();
   if(used.meta.changes!==1)throw new Problem(409,'The code is invalid, has already been used, or an existing subscription needs attention.');
   return json(await account(env,user,await lookup(db,uid)));
 }
 if(!['/api/checkout','/api/portal','/api/refresh'].includes(path))throw new Problem(404,'Unknown request.');
 if(billingMode(env)==='off'||url.origin!==env.PUBLIC_ORIGIN)throw new Problem(503,'Card subscriptions are unavailable. You can still redeem a Pro code.');
 await limit(db,'billing/'+uid,12,60);
 const api=client(env);
 if(path==='/api/checkout')return json(await startCheckout(env,api,m,email));
 if(path==='/api/portal')return json(await portal(env,api,m));
 m=await sync(env,api,m);
 return json(await account(env,user,m));
 }
}
export async function serve(req,env,ctx,client=makeStripe){
 try {
   const url=new URL(req.url), p=url.pathname;
   if(p.startsWith('/api/pakcheck/')||p==='/check'||p==='/checker.js'){
     const user=viewer(env);
     if(!user||!hasPro(await lookup(env.DB,user.uid))){
       if(p==='/check')return new Response(null,{status:303,headers:{Location:'/membership','Cache-Control':'private, no-store'}});
       throw new Problem(403,'An active Pro subscription or a monthly code is required.');
     }
     if(p==='/check'||p==='/checker.js'){
       if(req.method!=='GET')throw new Problem(405,'Use GET.');
       return new Response(await env.getProtected(p),{headers:{'Content-Type':p==='/check'?'text/html; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'same-origin','X-Content-Type-Options':'nosniff'}});
     }
     if(req.method==='POST')denyCrossSite(req);
     return await search.fetch(req,env,ctx);
   }
   if(p.startsWith('/api/'))return await membership(req,env,ctx,client);
   throw new Problem(404,'Page unavailable.');
 }catch(err){
   if(err instanceof Problem)return json({error:err.message},err.status);
   return json({error:'Could not complete this request. Please retry shortly.'},503);
 }
}
export default {fetch:(req,env,ctx)=>serve(req,env,ctx)};
