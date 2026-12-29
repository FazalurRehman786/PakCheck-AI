// Only deploy behind Sites' trusted authentication boundary. Never take an
// identity, role, entitlement or expiry from a client-supplied JSON field.
const utf8=new TextEncoder();
const day=86400000,period=30*day;
const hex=bytes=>Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
export const hashKey=async value=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',utf8.encode(value))));
function send(data,status=200,pub=false){
 const headers={'content-type':'application/json; charset=utf-8','cache-control':'private, no-store, max-age=0',
 'x-content-type-options':'nosniff','referrer-policy':'no-referrer','cross-origin-resource-policy':pub?'cross-origin':'same-origin'};
 if(pub)headers['access-control-allow-origin']='https://fazalurrehman786.github.io';
 return new Response(JSON.stringify(data),{headers,status});
}
const error=(message,code=400)=>send({error:message},code);
const clean=(s,max)=>typeof s==='string'&&s.trim().length>0&&s.trim().length<=max&&!/[\x00-\x1f\x7f<>\u202a-\u202e\u2066-\u2069]/u.test(s)?s.trim():null;
const defaults={offer:'PakCheck Pro',price:2000,contact:''};
const selectOffer=m=>m?{offer:m.offer,price:m.price,contact:m.contact}:defaults;
const userView=(u,owner,now)=>({id:u.uid,label:u.label,created:u.created,active:!u.suspended&&(owner||u.expires>now),owner,expires:u.expires,suspended:!!u.suspended});
const idOK=id=>typeof id==='string'&&/^[0-9a-f]{64}$/.test(id);
const receiptOK=id=>typeof id==='string'&&/^PKC-[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/.test(id);
export function issuePass(){
 const alpha='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
 const bytes=crypto.getRandomValues(new Uint8Array(20));
 return 'PKC-'+Array.from(bytes,b=>alpha[b%32]).join('').match(/.{4}/g).join('-');
}
const passText=v=>String(v??'').trim().toUpperCase().replace(/[\s-]/g,'');
async function codeHash(v){return hashKey('pakcheck/member-code/v1/'+passText(v));}
async function limited(db,kind,subject,n,now){
 const key=kind+'/'+Math.floor(now/60000)+'/'+await hashKey('pc/access/'+subject);
 const row=await db.prepare('INSERT INTO pc_limit(bucket,uses,until_ms) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET uses=uses+1 RETURNING uses').bind(key,now+120000).first();
 return row.uses>n;
}
const slow=()=>error('Too many attempts. Please try again in a minute.',429);
export async function members(request,env,ctx){
 const db=env.DB,now=Date.now(),url=new URL(request.url);
 if(!db)return error('Accounts are unavailable.',503);
 const stmt=(sql,...args)=>db.prepare(sql).bind(...args);
 const all=async(sql,...args)=>(await stmt(sql,...args).all()).results;
 const first=(sql,...args)=>stmt(sql,...args).first();
 const audit=(action,subject)=>stmt('INSERT INTO pc_membership_events(action,subject,recorded) VALUES(?,?,?)',action,subject,now);
 if(url.pathname==='/api/pakcheck/offer'){
  if(request.method!=='GET')return error('Use GET.',405);
  return send(selectOffer(await first('SELECT offer,price,contact FROM pc_management WHERE singleton=1')),200,true);
 }
 const origin=request.headers.get('origin'),site=request.headers.get('sec-fetch-site');
 if(origin&&origin!==url.origin||site&&site!=='same-origin'&&site!=='none')return error('Open your PakCheck account directly.',403);
 if(!['GET','POST'].includes(request.method))return error('Unsupported method.',405);
 const subject=request.headers.get('oai-authenticated-user-id');
 if(!subject)return request.method==='GET'?send({signedIn:false,offer:selectOffer(await first('SELECT offer,price,contact FROM pc_management WHERE singleton=1'))}):error('Sign in to continue.',401);
 const uid=await hashKey('pakcheck/member/v1/'+subject);
 const getUser=()=>first('SELECT uid,created,label,expires,suspended,settings FROM pc_accounts WHERE uid=?',uid);
 const getAdmin=()=>first('SELECT uid,price,offer,contact FROM pc_management WHERE singleton=1');
 let [u,m]=await Promise.all([getUser(),getAdmin()]);
 const isOwner=!!m&&m.uid===uid;
 if(u?.suspended)return error('Your membership is paused. Contact the PakCheck owner.',403);
 const view=async()=>send({signedIn:true,account:u?userView(u,isOwner,now):null,offer:selectOffer(m),
  canClaim:!m&&!!env.PAKCHECK_OWNER_DIGEST,settings:u?.settings?JSON.parse(u.settings):null,
  pending:u?await first('SELECT requested FROM pc_requests WHERE uid=?',uid):null,
  summaries:u?await all('SELECT report,recorded,words,matched,considered,sources,scope FROM pc_summaries WHERE uid=? ORDER BY recorded DESC LIMIT 100',uid):[]});
 if(request.method==='GET')return view();
 if(origin!==url.origin||request.headers.get('x-pakcheck')!=='dashboard'||request.headers.get('content-type')?.split(';')[0]!=='application/json')return error('Invalid request origin.',403);
 if(Number(request.headers.get('content-length'))>3000||!request.body)return error('Invalid request size.',413);
 const input=request.body.getReader();let body='',size=0;const dec=new TextDecoder();
 try{
  while(true){
   const {done,value}=await input.read();if(done)break;
   size+=value.length;if(size>3000){await input.cancel();return error('Request too large.',413);}
   body+=dec.decode(value,{stream:true});
  }
  body+=dec.decode();
 }finally{input.releaseLock();}
 let data;try{data=JSON.parse(body)}catch{return error('Expected JSON.')}
 if(!data||typeof data.action!=='string')return error('Invalid action.');
 const {action}=data;
 if(await limited(db,'members',uid,65,now))return slow();
 if(ctx?.waitUntil)ctx.waitUntil(db.prepare('DELETE FROM pc_limit WHERE until_ms<=?').bind(now).run().catch(()=>{}));
 if(action==='join'){
  const label=clean(data.label,60);
  if(!label||data.agree!==true)return error('Enter a display name and accept the account terms.');
  if(!u)await db.batch([stmt('INSERT OR IGNORE INTO pc_accounts(uid,label,created) VALUES(?,?,?)',uid,label,now),audit('Joined',uid.slice(0,10))]);
  u=await getUser();return view();
 }
 if(!u)return error('Complete signup first.',403);
 if(action==='profile'){
  const label=clean(data.label,60);if(!label)return error('Use 1–60 characters.');
  await stmt('UPDATE pc_accounts SET label=? WHERE uid=?',label,uid).run();
  u=await getUser();return view();
 }
 if(action==='close'){
  if(isOwner||data.confirm!=='DELETE')return error('This account cannot be deleted here.',403);
  await db.batch([stmt('DELETE FROM pc_summaries WHERE uid=?',uid),stmt('DELETE FROM pc_requests WHERE uid=?',uid),stmt('UPDATE pc_passes SET claimed=NULL WHERE claimed=?',uid),stmt('DELETE FROM pc_accounts WHERE uid=?',uid)]);
  return send({closed:true});
 }
 if(action==='claim'||action==='redeem'){
  if(await limited(db,'pass',uid,8,now)||await limited(db,'passip',request.headers.get('cf-connecting-ip')||'other',35,now))return slow();
 }
 if(action==='claim'){
  if(m||!idOK(env.PAKCHECK_OWNER_DIGEST)||typeof data.invitation!=='string'||await hashKey('pakcheck/owner/v1/'+data.invitation.trim())!==env.PAKCHECK_OWNER_DIGEST)
   return error('The setup invitation is invalid or has been used.',403);
  const assigned=await stmt('INSERT OR IGNORE INTO pc_management(singleton,uid,changed) SELECT 1,uid,? FROM pc_accounts WHERE uid=? AND suspended=0 RETURNING uid',now,uid).first();
  if(!assigned)return error('Owner access is already assigned.',409);
  await audit('Owner linked',uid.slice(0,10)).run();
  return send({claimed:true});
 }
 if(action==='redeem'){
  if(isOwner)return error('The owner already has Pro access.');
  if(typeof data.code!=='string'||!/^PKC[2-9A-HJ-NP-Z]{20}$/.test(passText(data.code)))return error('Enter the full monthly code.');
  const digest=await codeHash(data.code),activation=crypto.randomUUID();
  // A per-request random marker makes retries and simultaneous claims
  // idempotent inside the transactional D1 batch, without session variables.
  const claimed='EXISTS(SELECT 1 FROM pc_passes WHERE digest=? AND activation=? AND claimed=?)';
  const test=[digest,activation,uid];
  const out=await db.batch([
   stmt('UPDATE pc_passes SET redeemed=?,claimed=?,activation=? WHERE digest=? AND redeemed IS NULL AND revoked IS NULL AND redeem_by>? AND EXISTS(SELECT 1 FROM pc_accounts WHERE uid=? AND suspended=0)',now,uid,activation,digest,now,uid),
   stmt('UPDATE pc_accounts SET expires=max(expires,?)+? WHERE uid=? AND '+claimed,now,period,uid,...test),
   stmt("INSERT INTO pc_membership_events(action,subject,recorded) SELECT 'Activated',?,? WHERE "+claimed,uid.slice(0,10),now,...test),
   stmt('DELETE FROM pc_requests WHERE uid=? AND '+claimed,uid,...test)
  ]);
  if(!out[0].meta.changes)return error('This code is invalid, expired or already used.',409);
  if(!out[1].meta.changes)return error('Activation failed. Contact the account owner.',500);
  u=await getUser();return view();
 }
 if(action==='request'){
  if(isOwner)return error('The owner already has access.');
  const contact=clean(data.contact,100);
  if(!contact||!data.consent||contact.length<6)return error('Provide an email or phone number for the owner to contact you.');
  if(await limited(db,'requests',uid,3,now))return slow();
  await stmt('INSERT INTO pc_requests(uid,contact,requested) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET contact=excluded.contact,requested=excluded.requested',uid,contact,now).run();
  return view();
 }
 if(action==='cancelRequest'){
  await stmt('DELETE FROM pc_requests WHERE uid=?',uid).run();
  return view();
 }
 if(action==='removeSummary'){
  if(!receiptOK(data.report))return error('Invalid report ID.');
  await stmt('DELETE FROM pc_summaries WHERE uid=? AND report=?',uid,data.report).run();
  return view();
 }
 if(action==='summary'||action==='defaults'){
  if(!isOwner&&u.expires<=now)return error('Activate a monthly code for this feature.',403);
  if(action==='defaults'){
   if(![0,1,7,30].includes(data.days)||typeof data.exclude!=='boolean')return error('Invalid check settings.');
   await stmt('UPDATE pc_accounts SET settings=? WHERE uid=?',JSON.stringify({days:data.days,exclude:data.exclude}),uid).run();
   u=await getUser();
  }else{
   const {report,words,matched,considered,sources,scope}=data;
   if(!receiptOK(report)||![words,matched,considered,sources].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=150000)||matched>considered||considered>words||considered===0||!['local','online'].includes(scope))return error('Invalid summary.');
   await db.batch([stmt('INSERT OR IGNORE INTO pc_summaries(uid,report,recorded,words,matched,considered,sources,scope) VALUES(?,?,?,?,?,?,?,?)',uid,report,now,words,matched,considered,sources,scope),
    stmt('DELETE FROM pc_summaries WHERE uid=? AND report NOT IN (SELECT report FROM pc_summaries WHERE uid=? ORDER BY recorded DESC,report DESC LIMIT 100)',uid,uid)]);
  }
  return view();
 }
 if(!isOwner)return error('Owner access required.',403);
 if(action==='resolve'){
  if(!idOK(data.uid))return error('Invalid request.');
  await stmt('DELETE FROM pc_requests WHERE uid=?',data.uid).run();
  return send({resolved:true});
 }
 if(action==='offer'){
  const title=clean(data.offer,48),price=data.price,contact=data.contact===''?'':clean(data.contact,100);
  if(!title||!Number.isInteger(price)||price<0||price>999999||contact===null)return error('Check your offer title, contact and whole PKR price.');
  await db.batch([stmt('UPDATE pc_management SET price=?,offer=?,contact=?,changed=? WHERE singleton=1',price,title,contact,now),audit('Offer updated',String(price)+' PKR')]);
  return send({saved:true});
 }
 if(action==='issue'){
  const count=data.count;
  if(!Number.isInteger(count)||count<1||count>25)return error('Create 1–25 codes at a time.');
  if(await limited(db,'issue',uid,8,now))return slow();
  const codes=Array.from({length:count},issuePass);
  const rows=await Promise.all(codes.map(async code=>stmt('INSERT INTO pc_passes(digest,reference,suffix,issued,redeem_by) VALUES(?,?,?,?,?)',await codeHash(code),crypto.randomUUID(),code.slice(-4),now,now+period)));
  await db.batch([...rows,audit('Codes issued',String(count))]);return send({codes,redeemBy:now+period},201);
 }
 if(action==='revoke'){
  if(typeof data.reference!=='string')return error('Invalid code reference.');
  const r=await stmt('UPDATE pc_passes SET revoked=? WHERE reference=? AND redeemed IS NULL AND revoked IS NULL AND redeem_by>? RETURNING suffix',now,data.reference,now).first();
  if(!r)return error('This pass is no longer available.',409);
  await audit('Code revoked',r.suffix).run();return send({revoked:true});
 }
 if(action==='pause'||action==='restore'||action==='end'){
  if(!idOK(data.uid)||data.uid===uid)return error('Select another member.');
  const field=action==='end'?'expires=0':action==='pause'?'suspended=1':'suspended=0';
  const changed=await stmt('UPDATE pc_accounts SET '+field+' WHERE uid=?',data.uid).run();
  if(!changed.meta.changes)return error('Member not found.',404);
  await audit(action==='end'?'Pro ended':action==='pause'?'Member paused':'Member restored',data.uid.slice(0,10)).run();
  return send({saved:true});
 }
 if(action==='dashboard'){
  const offset=Number.isSafeInteger(data.offset)&&data.offset>=0?Math.min(10000000,data.offset):0;
  const passOffset=Number.isSafeInteger(data.passOffset)&&data.passOffset>=0?Math.min(10000000,data.passOffset):0;
  const [accounts,codes,events,users,passes,queue,requests]=await Promise.all([
   all('SELECT uid,label,created,expires,suspended FROM pc_accounts ORDER BY created DESC,uid LIMIT 25 OFFSET ?',offset),
   all('SELECT reference,suffix,issued,redeem_by,redeemed,revoked FROM pc_passes ORDER BY issued DESC,reference LIMIT 25 OFFSET ?',passOffset),
   all('SELECT action,subject,recorded FROM pc_membership_events ORDER BY event_id DESC LIMIT 20'),
   first('SELECT count(*) AS total,count(CASE WHEN expires>? AND suspended=0 THEN 1 END) AS active FROM pc_accounts WHERE uid<>?',now,uid),
   first('SELECT count(*) AS total,count(redeemed) AS used,count(CASE WHEN revoked IS NULL AND redeemed IS NULL AND redeem_by>? THEN 1 END) AS available FROM pc_passes',now),
   first('SELECT count(*) AS total FROM pc_task WHERE finished=0 AND started>? AND expires>?',now-30000,now),
   all('SELECT a.label,a.uid,r.contact,r.requested FROM pc_accounts a INNER JOIN pc_requests r ON a.uid=r.uid ORDER BY r.requested LIMIT 100')
  ]);
  return send({requests,accounts:accounts.map(a=>userView(a,a.uid===uid,now)),codes,events,users,passes,queue,offer:selectOffer(m),offset,passOffset});
 }
 return error('Unknown operation.');
}
