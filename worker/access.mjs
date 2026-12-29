import {Problem,now} from './billing.js';
export function googleAccount(user){
 if(!user?.id||user.provider!=='google'||!user.email||!user.confirmedAt)return null;
 return {uid:user.id,email:user.email.toLowerCase().trim()};
}
export async function authorizedEmail(email){
 if(!email)return false;
 const bytes=new TextEncoder().encode("pakcheck.admin.v1|"+email.toLowerCase().trim());
 const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 return id==='535d2d0f7994a3ec302d93fdf541499f511a1bb1260d4c0b7513c8aa1c263d2a';
}
export async function summary(db,page=0){
 const t=now(),limit=25,offset=page*limit;
 const q=db.prepare('SELECT COUNT(*) AS members, SUM(CASE WHEN (billing_state=\'active\' AND paid_until>?) OR EXISTS (SELECT 1 FROM passes WHERE claimed_by=members.uid AND valid_until>?) THEN 1 ELSE 0 END) AS active FROM members').bind(t,t);
 const counts=db.prepare('SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN claimed IS NULL AND revoked IS NULL THEN 1 ELSE 0 END),0) AS unused, COUNT(claimed) AS redeemed FROM passes');
 const people=db.prepare('SELECT email,created,billing_state,paid_until,cancel_end, COALESCE((SELECT MAX(valid_until) FROM passes WHERE claimed_by=members.uid),0) AS gift_end FROM members ORDER BY created DESC,uid LIMIT ? OFFSET ?').bind(limit,offset);
 const history=db.prepare('SELECT p.code_id,p.suffix,p.issued,p.claimed,p.valid_until,p.revoked,m.email FROM passes p LEFT JOIN members m ON m.uid=p.claimed_by ORDER BY p.issued DESC,p.code_id LIMIT ? OFFSET ?').bind(limit,offset);
 const [stats,codes,a,b]=await Promise.all([q.first(),counts.first(),people.all(),history.all()]);
 return {page,limit,stats:{...stats,...codes,active:stats.active||0},members:a.results.map(m=>({
   email:m.email,created:m.created,expires:Math.max(m.gift_end,m.paid_until),status:m.gift_end>t?'Code':m.billing_state==='active'&&m.paid_until>t?(m.cancel_end?'Ending':'Stripe'):m.gift_end||m.paid_until?'Expired':'Inactive'
 })),codes:b.results.map(p=>({id:p.code_id,suffix:p.suffix,issued:p.issued,email:p.email,expires:p.valid_until,claimed:p.claimed,status:p.revoked?'Revoked':!p.claimed?'Unused':p.valid_until>t?'Redeemed':'Expired'}))};
}
export async function revoke(db,codeId){
 if(typeof codeId!=='string'||!/^[a-f0-9-]{36}$/.test(codeId))throw new Problem(400,'Select a code first.');
 const result=await db.prepare('UPDATE passes SET revoked=? WHERE code_id=? AND claimed IS NULL AND revoked IS NULL').bind(now(),codeId).run();
 if(result.meta.changes!==1)throw new Problem(409,'This code is no longer available to revoke.');
 return {revoked:true};
}
