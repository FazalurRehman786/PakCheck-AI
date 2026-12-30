import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {createDatabase} from '../scripts/local-db.mjs';
import {serve,oneMonthFrom} from '../worker/index.js';
import {lookup,now,makeStripe,billingMode} from '../worker/billing.js';
import {parseHTML} from 'linkedom';
import {runInNewContext} from 'node:vm';
import {googleAccount,authorizedEmail} from '../worker/access.mjs';
import {database} from '../worker/pg.mjs';
import {PGlite} from '@electric-sql/pglite';
const ownerEmail=process.env.TEST_OWNER_EMAIL;
const account=uid=>uid?{uid,email:uid==='owner'?ownerEmail:uid+'@example.test'}:null;
import Stripe from 'stripe';
const origin='https://pakcheck.example';
function fixture(paid=false){
 const env={DB:createDatabase(),PUBLIC_ORIGIN:origin,getProtected:p=>readFileSync(p==='/check'?'private/check.html':'private/checker.js')};
 if(paid)Object.assign(env,{STRIPE_MODE:'test',STRIPE_PRICE_ID:'price_fixture',STRIPE_SECRET_KEY:'sk_test_local_fixture',STRIPE_WEBHOOK_SECRET:'whsec_local_fixture'});
 env.STRIPE_PRICE_ID=paid?'price_fixture1':undefined;
 const price={id:env.STRIPE_PRICE_ID,active:true,unit_amount:1000,currency:'usd',recurring:{usage_type:'licensed',interval:'month',interval_count:1},billing_scheme:'per_unit',livemode:false};
 const payments=[],subscriptions=[];
 const session={id:'cs_1',url:'https://checkout.stripe.com/c/pay/test',expires_at:now()+3600,status:'open',customer:'cus1'};
 const stripe={prices:{retrieve:async()=>price},customers:{create:async()=>({id:'cus1'})},
  subscriptions:{list:async()=>({data:subscriptions})},billingPortal:{sessions:{create:async x=>({url:'https://billing.stripe.com/portal/'+x.customer})}},
  checkout:{sessions:{create:async args=>{payments.push(args);return session},retrieve:async()=>session,expire:async()=>{session.status='expired'}}},
  webhooks:paid?makeStripe(env).webhooks:null};
 const send=async(uid,path,data,extra={})=>{
   const headers={origin,'content-type':'application/json',...(uid?{'oai-authenticated-user-id':uid,'oai-authenticated-user-email':uid+'@example.test'}:{}),...extra};
   const req=new Request(origin+'/api/'+path,{method:data===undefined?'GET':'POST',headers,body:data===undefined?undefined:JSON.stringify(data)});
   const res=await serve(req,{...env,viewer:account(uid)},{waitUntil:()=>{}},()=>stripe);
   return {status:res.status,...await res.json()};
 };
 const join=uid=>send(uid,'join',{});
 const code=async()=>{await join('owner');return (await send('owner','codes',{})).code};
 const event=async(id,type='invoice.paid',signature)=>{
   const evt={id,type,livemode:false,data:{object:{customer:'cus1'}}};
   const sig=signature||Stripe.webhooks.generateTestHeaderString({payload:JSON.stringify(evt),secret:env.STRIPE_WEBHOOK_SECRET});
   return send(null,'stripe/webhook',evt,{'stripe-signature':sig});
 };
 return {env,send,join,code,event,price,payments,subscriptions,session};
}
test('guest can see the plan but cannot enroll without trusted identity',async()=>{
 const {send}=fixture();
 assert.equal((await send(null,'account')).joined,false);
 assert.equal((await send(null,'join',{uid:'owner'})).status,401);
 assert.equal((await send('a','join',{},{origin:'https://elsewhere.example'})).status,403);
 assert.equal((await send('a','codes',{})).status,403);
});
test('membership is idempotent and persists, only owner issues codes',async()=>{
 const {send,join}=fixture();
 const a=await join('a');assert.equal(a.memberId,(await join('a')).memberId);
 assert.equal((await send('a','codes',{})).status,403);
 assert.equal((await join('owner')).issuer,true);
 assert.equal((await send('a','account')).pro,false);
 assert.equal((await send('a','pakcheck/v1')).status,403);
});
test('only a single person can claim a code and the pass lasts one calendar month',async()=>{
 const {send,join,code,env}=fixture();
 const c=await code();
 await join('a');await join('b');
 const out=await Promise.all(['a','b'].map(user=>send(user,'redeem',{code:c.toLowerCase()})));
 assert.deepEqual(out.map(x=>x.status).sort(),[200,409]);
 const id=out[0].pro?'a':'b';
 const a=await send(id,'account');
 assert.ok(Math.abs(a.expires-oneMonthFrom(now()))<10);
 assert.equal(a.source,'pass');
 assert.equal((await send(id,'pakcheck/v1')).available,true);
 assert.equal((await send(id,'redeem',{code:await code()})).status,409);
 await env.DB.prepare('UPDATE passes SET valid_until=? WHERE claimed_by=?').bind(now()-1,id).run();
 assert.equal((await send(id,'pakcheck/v1')).status,403);
 assert.equal((await send(id,'redeem',{code:c})).status,409);
});
test('invalid codes are rejected and guesses rate limited',async()=>{
 const {send,join}=fixture();await join('a');
 for(let i=0;i<10;i++)assert.equal((await send('a','redeem',{code:'mistyped'})).status,400);
 assert.equal((await send('a','redeem',{code:'mistyped'})).status,429);
});
test('no charge or entitlement with missing credentials or a return URL',async()=>{
 const {send,join,env}=fixture();await join('a');
 assert.equal(billingMode(env),'off');assert.equal((await send('a','checkout',{})).status,503);
 assert.equal((await send('a','account?checkout=success')).pro,false);
});
test('wrong currency, price or interval blocked before creating checkout',async()=>{
 for(const change of [{currency:'eur'},{unit_amount:999},{recurring:{interval:'year'}},{livemode:true},{active:false}]){
   const {send,join,price,payments}=fixture(true);await join('a');Object.assign(price,change);
   assert.equal((await send('a','checkout',{})).status,503);assert.equal(payments.length,0);
 }
});
test('Stripe monthly checkout without code entry, customer portal and repeat checkouts',async()=>{
 const {send,join,payments}=fixture(true);const a=await join('a');
 const out=await send('a','checkout',{amount:1,customer:'another',plan:'free'});
 assert.equal(out.status,200);assert.equal(payments[0].mode,'subscription');
 assert.deepEqual(payments[0].line_items,[{price:'price_fixture1',quantity:1}]);
 assert.equal(payments[0].allow_promotion_codes,false);
 assert.equal(payments[0].client_reference_id,a.memberId);
 assert.equal(payments[0].customer,'cus1');assert.equal((await send('a','checkout',{})).url,out.url);assert.equal(payments.length,1);
 assert.equal((await send('a','portal',{})).url,'https://billing.stripe.com/portal/cus1');
 assert.equal((await send('a','account')).pro,false);
});
test('signed webhooks use current Stripe state, reject forgery and deduplicate events',async()=>{
 const {send,join,subscriptions,event,price}=fixture(true);const a=await join('a');await send('a','checkout',{});
 const sub={id:'sub_1',customer:'cus1',metadata:{pakcheck_id:a.memberId},status:'active',latest_invoice:{status:'paid'},items:{data:[{price,quantity:1,current_period_end:now()+86400}]}};
 subscriptions.push(sub);
 assert.equal((await event('id1','invoice.paid','test')).status,400);
 assert.equal((await send('a','account')).pro,false);
 assert.equal((await event('id1')).status,200);
 assert.equal((await send('a','account')).pro,true);
 assert.equal((await send('a','checkout',{})).status,409);
 sub.status='canceled';
 assert.equal((await event('id2','customer.subscription.deleted')).status,200);
 await event('id1');await event('id3','invoice.paid');
 assert.equal((await send('a','account')).pro,false);
});
test('prior Stripe checkout cannot coexist with a redeemed pass',async()=>{
 const {send,join,code,session}=fixture(true);await join('a');await send('a','checkout',{});
 const valid=await code();assert.equal((await send('a','redeem',{code:valid})).pro,true);
 assert.equal(session.status,'expired');assert.equal((await send('a','checkout',{})).status,409);
});
test('subscription status without a paid invoice cannot grant access',async()=>{
 const {send,join,price,subscriptions,event}=fixture(true);
 const u=await join('a');await send('a','checkout',{});
 subscriptions.push({id:'sub_1',customer:'cus1',metadata:{pakcheck_id:u.memberId},status:'active',latest_invoice:{status:'open'},items:{data:[{price,quantity:1,current_period_end:now()+86400}]}});
 await event('pending','customer.subscription.updated');
 assert.equal((await send('a','account')).pro,false);
});
test('one member cannot consume two passes at the same time',async()=>{
 const {send,join,code}=fixture();const c1=await code(),c2=await code();await join('a');await join('b');
 const results=await Promise.all([c1,c2].map(c=>send('a','redeem',{code:c})));
 assert.deepEqual(results.map(v=>v.status).sort(),[200,409]);
 assert.equal((await send('b','redeem',{code:results[0].pro?c2:c1})).status,200);
});
test('calendar-month expiry handles varying months and leap years in UTC',()=>{
 for(const [a,b] of [['2026-01-31','2026-02-28'],['2027-12-29','2028-01-29'],['2028-01-31','2028-02-29'],['2026-05-03','2026-06-03']]){
  const ts=d=>Date.parse(d+'T11:25:30Z')/1000;
  assert.equal(oneMonthFrom(ts(a)),ts(b));
 }
});
test('normal redemption never creates a customer or checks out, even with Stripe ready',async()=>{
 const {env,join,code,send,payments}=fixture(true);
 const c=await code();await join('a');
 const out=await send('a','redeem',{code:c});
 assert.equal(out.source,'pass');assert.equal(out.pro,true);
 assert.equal(payments.length,0);
 const m=await lookup(env.DB,'a');assert.equal(m.customer,null);assert.equal(m.checkout_id,null);
 assert.equal((await send('a','checkout',{})).status,409);assert.equal(payments.length,0);
});
test('no anonymous access, no free checks even for a signed-in owner, expiry closes checking',async()=>{
 const {env,join,send,code}=fixture();
 const get=(uid,path)=>serve(new Request(origin+path,{headers:{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':ownerEmail}}),{...env,viewer:account(uid)},{});
 await join('a');await join('owner');
 for(const uid of [null,'a','owner']){
   assert.equal((await get(uid,'/check')).status,303);
   assert.equal((await get(uid,'/checker.js')).status,403);
   assert.equal((await send(uid,'pakcheck/v1')).status,403);
   assert.equal((await send(uid,'pakcheck/press',{})).status,403);
 }
 await send('a','redeem',{code:await code()});
 assert.match(await (await get('a','/check')).text(),/Check a document/);
 assert.equal((await get('a','/checker.js')).status,200);
 await env.DB.prepare('UPDATE passes SET valid_until=? WHERE claimed_by=?').bind(now()-1,'a').run();
 assert.equal((await get('a','/checker.js')).status,403);
 assert.equal((await get('a','/check')).status,303);
 assert.equal(existsSync('public/checker.js'),false);
 assert.equal(existsSync('public/check.html'),false);
});
test('only a verified Google account can be an administrator',async()=>{
 const user={id:'g1',email:ownerEmail,provider:'google',confirmedAt:'2026-01-12'};
 assert.equal(googleAccount({...user,confirmedAt:null}),null);
 assert.equal(googleAccount({...user,provider:'email'}),null);
 assert.equal(googleAccount({...user,userMetadata:{email:ownerEmail},email:null}),null);
 assert.equal(await authorizedEmail(googleAccount(user).email),true);
 assert.equal(await authorizedEmail('owner@example.test'),false);
});
async function dashboardCase(f){
 const {join,code,send}=f;
 await join('a');await join('b');const first=await code();const second=await code();
 assert.equal((await send('a','admin',{})).status,403);
 assert.equal((await send(null,'admin',{})).status,401);
 const pass=await send('a','redeem',{code:first});assert.equal(pass.pro,true);
 const out=await send('owner','admin',{});
 assert.equal(out.status,200);
 assert.equal(out.stats.active,1);assert.equal(out.stats.members,3);
 assert.equal(out.stats.redeemed,1);assert.equal(out.stats.unused,1);
 assert.equal(out.codes.length,2);assert.ok(!JSON.stringify(out).includes(first));
 assert.equal(out.members.find(m=>m.email==='a@example.test').status,'Code');
 const unused=out.codes.find(c=>c.status==='Unused');
 const used=out.codes.find(c=>c.status==='Redeemed');
 assert.equal(used.email,'a@example.test');assert.equal(used.suffix,first.slice(-4));
 assert.equal((await send('b','revoke',{id:unused.id})).status,403);
 assert.equal((await send('owner','revoke',{id:used.id})).status,409);
 assert.equal((await send('owner','revoke',{id:unused.id})).revoked,true);
 assert.equal((await send('b','redeem',{code:second})).status,409);
 assert.equal((await send('owner','admin',{})).stats.unused,0);
}
test('dashboard permissions, membership stats, single-use code revocation and masked codes',()=>dashboardCase(fixture()));
test('Optional Postgres adapter supports the same access logic',async()=>{
 const client=new PGlite();
 try{
  await client.exec(readFileSync('tests/fixtures/pg.sql','utf8'));
  const f=fixture();f.env.DB=database(client);
  await dashboardCase(f);
 }finally{await client.close()}
});
test('public site only offers Google sign-in and never includes the checker',()=>{
 for(const name of ['admin','membership','index','redeem']){
  const html=readFileSync('public/'+name+'.html','utf8');
  assert.match(html,/Continue with Google/);assert.doesNotMatch(html,/chatgpt|type="file"|checker.js|free checks/i);
  if(name==='redeem')assert.doesNotMatch(html,/stripe|\$10/i);
 }
});
async function renderPage(f,file,uid){
 const {document}=parseHTML(readFileSync('public/'+file+'.html','utf8'));
 const $=id=>document.getElementById(id);
 const calls=[];
 const api=async(route,opt)=>{
  calls.push(route);
  const res=await f.send(uid,route.slice(5),opt.body?JSON.parse(opt.body):undefined);
  return Response.json(res,{status:res.status});
 };
 for(const el of document.querySelectorAll('*'))el.scrollIntoView=()=>{};
 const src=readFileSync('member/membership.js','utf8').replace(/^import .*;/,'');
 await runInNewContext(src,{document,fetch:api,sessionStorage:{getItem:()=>null},location:{origin,pathname:'/'+file,search:''},URL,URLSearchParams,
   handleAuthCallback:async()=>null,window:{addEventListener(){}},getUser:async()=>account(uid)});
 await new Promise(resolve=>setImmediate(resolve));
 return {$,calls};
}
test('admin issues a code, Google user redeems without billing and dashboard reflects their access',async()=>{
 const f=fixture();
 const owner=await renderPage(f,'admin','owner');
 assert.equal(owner.$('dashboard').hidden,false,owner.$('message').textContent||owner.calls.join(','));
 await owner.$('generate').onclick();
 const code=owner.$('issued').textContent;
 assert.match(code,/^PC-/);
 const signup=await renderPage(f,'membership',null);assert.equal(signup.$('sign').hidden,false);
 assert.equal(signup.$('checker').hidden,true);
 const logged=await renderPage(f,'redeem','a');assert.equal(logged.$('redeemForm').hidden,false);
 logged.$('code').value=code;logged.$('redeemForm').onsubmit({preventDefault(){}});
 await new Promise(resolve=>setTimeout(resolve,45));
 assert.deepEqual(logged.calls,['/api/account','/api/join','/api/redeem']);
 assert.equal(logged.$('checker').hidden,false);
 await owner.$('refresh').onclick();
 assert.equal(owner.$('active').textContent,'1');assert.match(owner.$('entries').textContent,/a@example.test/);
 const denied=await renderPage(f,'admin','a');
 assert.equal(denied.$('dashboard').hidden,true);
});

import {blobDB} from '../worker/store.mjs';
function memoryStore(){
 const rows=new Map();let seq=0;
 return {rows,async getWithMetadata(k){return rows.get(k)??null},async get(k){return rows.get(k)?.data??null},
 async set(k,data,opt={}){
  await new Promise(r=>setTimeout(r,1));
  if((opt.onlyIfNew&&rows.has(k))||(opt.onlyIfMatch&&rows.get(k)?.etag!==opt.onlyIfMatch))return {modified:false};
  rows.set(k,{data,etag:String(++seq)});return {modified:true};
 },async delete(k){rows.delete(k)}};
}
test('Netlify storage persists member state across separate invocations and enforces admin access',async()=>{
 const s=memoryStore(),f=fixture();f.env.DB=blobDB(s);
 await dashboardCase(f);
 f.env.DB=blobDB(s);
 assert.equal((await f.send('owner','admin',{})).stats.active,1);
});
test('two simultaneous redeemers on independent servers cannot claim the same code',async()=>{
 const s=memoryStore(),a=fixture(),b=fixture();a.env.DB=blobDB(s);b.env.DB=blobDB(s);
 await Promise.all([a.join('a'),b.join('b')]);const code=await a.code();
 const cases=await Promise.all([a.send('a','redeem',{code}),b.send('b','redeem',{code})]);
 assert.deepEqual(cases.map(x=>x.status).sort(),[200,409]);
 assert.equal((await a.send('owner','admin',{})).stats.active,1);
});
test('encrypted background search replies are stored separately and removed with their job',async()=>{
 const s=memoryStore(),db=blobDB(s),id='random-test-job',t=Date.now();
 await db.prepare('INSERT OR IGNORE INTO pc_task(id,started,expires,total) VALUES(?,?,?,?)').bind(id,t,t+50000,1).run();
 const payload=new Uint8Array([11,33,77,99]).buffer;
 await db.batch([db.prepare('INSERT INTO pc_answer(task,route,part,payload) SELECT id,?,?,? FROM pc_task WHERE id=? AND expires>?').bind(1,2,payload,id,t),db.prepare('UPDATE pc_task SET done=done+1 WHERE id=?').bind(id)]);
 const r=await db.prepare('SELECT route,part,payload FROM pc_answer WHERE task=? ORDER BY route,part').bind(id).all();
 assert.deepEqual(r.results[0].payload,payload);
 await db.batch([db.prepare('DELETE FROM pc_answer WHERE task=?').bind(id),db.prepare('DELETE FROM pc_task WHERE id=?').bind(id)]);
 assert.deepEqual([...s.rows.keys()],['search-v1']);
});

import {resolveGoogle} from '../worker/session.mjs';
test('the identity service must confirm a Google profile when session claims omit the confirmation date',async()=>{
 const request=new Request(origin+'/api/account',{headers:{cookie:'nf_jwt=test.session.example'}});
 const service=(id='u',provider='google',confirmed='2026-01-01')=>async(url,opts)=>{
  assert.equal(url,'https://pakcheck.netlify.app/.netlify/identity/user');
  assert.equal(opts.redirect,'error');
  return Response.json({id,email:'member@example.net',app_metadata:{provider},confirmed_at:confirmed});
 };
 assert.equal((await resolveGoogle(request,{}, {id:'u'},service())).uid,'u');
 assert.equal(await resolveGoogle(request,{}, {id:'mismatch'},service()),null);
 assert.equal(await resolveGoogle(request,{},null,service('u','email')),null);
 assert.equal(await resolveGoogle(request,{},null,service('u','google',null)),null);
 assert.equal(await resolveGoogle(new Request(origin),{},null,service()),null);
});

test('only the owner can edit designs, Pro downloads inherit new defaults without changing other reports',async()=>{
 const f=fixture(),s=memoryStore();s.setJSON=s.set;f.env.reportStore=s;
 const id='PKC-12345678-1234-1234-1234-123456789ABC',second='PKC-'+('E'.repeat(32));
 const settings=(uid,params={})=>f.send(uid,'report-settings',{action:'read',...params});
 const admin=params=>settings('owner',params);
 assert.equal((await settings(null)).status,401);
 await f.join('a');
 assert.equal((await settings('a')).status,403);
 await f.send('a','redeem',{code:await f.code()});
 assert.equal((await settings('a',{action:'save',style:{size:40},version:''})).status,403);
 assert.equal((await f.send('owner','report-settings',{action:'reset',version:''},{origin:'https://elsewhere.example'})).status,403);
 assert.equal((await admin({id:'../other'})).status,400);
 for(const style of [{score:42},{size:300},{title:'private'}, {logo:'bad'},{line:'bad'},{filePrefix:'../file'}]){
  assert.equal((await admin({action:'save',version:'',style})).status,400);
 }
 const logo='data:image/png;base64,'+readFileSync('orig/icon192.png').toString('base64');
 const initial={action:'save',version:'',style:{brand:'Faculty',size:92,logo}};
 const attempts=await Promise.all([admin(initial),admin(initial)]);
 assert.deepEqual(attempts.map(x=>x.status).sort(),[200,409]);
 const v=(await admin()).version;
 assert.equal((await admin({id,action:'save',version:'',baseVersion:v,style:{title:'Corrected title',size:40}})).status,200);
 const one=await admin({id});
 assert.equal(one.style.logo,logo);
 assert.equal((await admin({action:'save',version:v,style:{size:102,brand:'Library'}})).status,200);
 const result=await settings('a',{id}),other=await settings('a',{id:second});
 assert.equal(result.style.brand,'Library');assert.equal(result.style.title,'Corrected title');assert.equal(result.style.size,40);
 assert.equal(other.style.title,undefined);assert.equal(other.style.size,102);assert.equal(result.history,undefined);
 assert.equal((await admin({id,version:one.version,baseVersion:v,action:'reset'})).status,409);
 const global=await admin();
 assert.equal((await admin({id,version:one.version,baseVersion:global.version,action:'reset'})).status,200);
 assert.deepEqual((await settings('a',{id})).style,other.style);
 assert.equal((await admin({action:'restore',version:global.version,target:v})).status,200);
 assert.equal((await settings('a',{id})).style.logo,logo);
});
