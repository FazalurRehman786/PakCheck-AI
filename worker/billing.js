import Stripe from 'stripe';
export class Problem extends Error {
  constructor(status,message) { super(message); this.status=status; }
}
export function billingMode(env) {
  const mode=env.STRIPE_MODE;
  if(!['test','live'].includes(mode) || !env.STRIPE_WEBHOOK_SECRET?.startsWith('whsec_') ||
     !/^price_[a-zA-Z0-9]+$/.test(env.STRIPE_PRICE_ID||'') ||
     !new RegExp('^(sk|rk)_'+mode+'_').test(env.STRIPE_SECRET_KEY||'') ||
     !/^https:\/\/[\w.-]+$/.test(env.PUBLIC_ORIGIN||'')) return 'off';
  return mode;
}
export const makeStripe=env=>new Stripe(env.STRIPE_SECRET_KEY,{
  httpClient:Stripe.createFetchHttpClient(), maxNetworkRetries:1,timeout:8500,telemetry:false
});
export const now=()=>Math.floor(Date.now()/1000);
export const lookup=(db,uid)=>db.prepare('SELECT m.*, COALESCE((SELECT max(valid_until) FROM passes WHERE claimed_by=m.uid),0) AS gift_end FROM members m WHERE uid=?').bind(uid).first();
const ref=x=>typeof x==='string'?x:x?.id;
function validPrice(p,env){
  return p?.id===env.STRIPE_PRICE_ID && p.currency==='usd' && p.unit_amount===1000 &&
    p.recurring?.interval==='month' && p.recurring.interval_count===1 && p.recurring.usage_type==='licensed' &&
    p.livemode===(env.STRIPE_MODE==='live') && p.billing_scheme==='per_unit' && !p.transform_quantity;
}
export const isPaid=m=>!!m&&m.billing_state==='active'&&m.paid_until>now();
export const hasPro=m=>!!m&&(m.gift_end>now()||isPaid(m));
const currentStates=new Set(['active','trialing','unpaid','past_due','paused','incomplete']);
export async function sync(env,api,m){
  if(!m.customer)return m;
  // Retrieve Stripe's latest state even for late or out-of-order webhook delivery.
  const db=env.DB;
  const seq=await db.prepare('UPDATE members SET refresh_seq=refresh_seq+1 WHERE uid=? RETURNING refresh_seq').bind(m.uid).first();
  const list=await api.subscriptions.list({customer:m.customer,status:'all',limit:100,expand:['data.latest_invoice']});
  const matches=list.data.filter(s=>ref(s.customer)===m.customer&&s.metadata?.pakcheck_id===m.member_id&&
    s.items?.data?.length===1&&s.items.data[0].quantity===1&&validPrice(s.items.data[0].price,env));
  const sub=matches.find(s=>s.status==='active')||matches.find(s=>currentStates.has(s.status))||matches[0];
  if(!sub && list.has_more) throw new Problem(503,'Billing review is needed. Please contact support.');
  const state=sub?.status||'none';
  const end=state==='active'&&sub.latest_invoice?.status==='paid'?Number(sub.items.data[0].current_period_end||sub.current_period_end||0):0;
  const until=sub?.cancel_at?Math.min(end,sub.cancel_at):end;
  await db.prepare('UPDATE members SET subscription=?,billing_state=?,paid_until=?,cancel_end=?,applied_seq=? WHERE uid=? AND applied_seq<?')
    .bind(sub?.id||null,state,until,sub?.cancel_at_period_end||sub?.cancel_at?1:0,seq.refresh_seq,m.uid,seq.refresh_seq).run();
  return lookup(db,m.uid);
}
function checkedURL(url,host){
  if(!url||new URL(url).origin!=='https://'+host)throw new Problem(502,'Stripe could not open a secure page.');
  return {url};
}
export async function startCheckout(env,api,m,email){
  if(m.gift_end>now())throw new Problem(409,'Your code is active. Subscribe after your pass ends.');
  const price=await api.prices.retrieve(env.STRIPE_PRICE_ID);
  if(!validPrice(price,env)||!price.active)throw new Problem(503,'The $10 monthly price is unavailable.');
  if(!m.customer){
    const customer=await api.customers.create({email,metadata:{pakcheck_id:m.member_id}},{idempotencyKey:'pakcheck-customer-'+m.member_id});
    await env.DB.prepare('UPDATE members SET customer=? WHERE uid=? AND customer IS NULL').bind(customer.id,m.uid).run();
    m=await lookup(env.DB,m.uid);
  }
  m=await sync(env,api,m);
  if(currentStates.has(m.billing_state))throw new Problem(409,'A subscription already exists. Choose Manage billing.');
  if(m.checkout_end>now()&&m.checkout_id){
    const session=await api.checkout.sessions.retrieve(m.checkout_id);
    if(session.status==='open'&&ref(session.customer)===m.customer)return checkedURL(session.url,'checkout.stripe.com');
    if(session.status==='complete')throw new Problem(409,'Payment is being confirmed. Refresh your account shortly.');
  }
  const base=env.PUBLIC_ORIGIN+'/membership';
  const session=await api.checkout.sessions.create({
    mode:'subscription',customer:m.customer,client_reference_id:m.member_id,
    subscription_data:{metadata:{pakcheck_id:m.member_id}},
    line_items:[{price:price.id,quantity:1}],allow_promotion_codes:false,
    success_url:base+'?checkout=success',cancel_url:base+'?checkout=cancelled'
  },{idempotencyKey:'pakcheck-sub-'+m.member_id+'-'+(m.checkout_id||'initial')});
  await env.DB.prepare('UPDATE members SET checkout_id=?,checkout_end=? WHERE uid=?')
   .bind(session.id,session.expires_at,m.uid).run();
  return checkedURL(session.url,'checkout.stripe.com');
}
export async function portal(env,api,m){
  if(!m.customer)throw new Problem(409,'No Stripe customer is linked to this account.');
  const s=await api.billingPortal.sessions.create({customer:m.customer,return_url:env.PUBLIC_ORIGIN+'/membership?checkout=return'});
  return checkedURL(s.url,'billing.stripe.com');
}
export async function handleStripe(env,api,body,signature){
  let evt;
  try{
    evt=await api.webhooks.constructEventAsync(body,signature,env.STRIPE_WEBHOOK_SECRET,300,Stripe.createSubtleCryptoProvider());
  }catch{throw new Problem(400,'Invalid webhook signature.')}
  if(evt.livemode!==(env.STRIPE_MODE==='live'))throw new Problem(400,'Mode mismatch.');
  if(!['checkout.session.completed','customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','customer.subscription.paused','customer.subscription.resumed','invoice.paid','invoice.payment_failed','checkout.session.expired'].includes(evt.type))return {ignored:true};
  const db=env.DB;
  if(await db.prepare('SELECT 1 FROM billing_events WHERE event_id=?').bind(evt.id).first())return {received:true};
  const obj=evt.data.object,customer=ref(obj.customer);
  if(!customer)return {ignored:true};
  const m=await db.prepare('SELECT * FROM members WHERE customer=?').bind(customer).first();
  if(m){
    await sync(env,api,m);
    if(evt.type.startsWith('checkout.session.')){
      await db.prepare('UPDATE members SET checkout_end=0 WHERE uid=? AND checkout_id=?').bind(m.uid,obj.id).run();
    }
  }
  await db.prepare('INSERT OR IGNORE INTO billing_events(event_id,processed) VALUES(?,?)').bind(evt.id,now()).run();
  return {received:true};
}
