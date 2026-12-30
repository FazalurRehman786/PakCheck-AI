import {oauthLogin,logout,handleAuthCallback,getUser} from '@netlify/identity';
const $=id=>document.getElementById(id);
const path=location.pathname.replace(/\/$/,'').replace(/\.html$/,'');
const admin=path==='/admin',redeem=path==='/redeem';
const status=new URLSearchParams(location.search).get('checkout');
const date=t=>t?new Date(t*1000).toLocaleString(undefined,{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'}):'—';
let busy=false,mode='codes',page=0,data;
function note(text,error=false){
 const node=$('message');node.hidden=!text;node.textContent=text;node.classList.toggle('error',error);
 if(text)node.scrollIntoView({block:'nearest'});
}
async function run(fn){
 if(busy)return;
 busy=true;note('');
 try{await fn()}catch(e){note(e.message||'Please try again.',true)}finally{busy=false}
}
async function call(route,params){
 const response=await fetch('/api/'+route,{cache:'no-store',...(params?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(params)}:{})});
 const result=await response.json().catch(()=>({error:'Unable to connect to PakCheck. Try again shortly.'}));
 if(!response.ok||result.error)throw Error(result.error||'Please sign in again.');
 return result;
}
function signIn(){
 sessionStorage.setItem('pc-next',admin?(location.hash==='#reports'?'/admin#reports':'/admin'):redeem?'/redeem':'/membership');
 try{oauthLogin('google')}catch(e){if(!e.message.includes('Redirecting'))note('Google sign-in is unavailable. Please try again later.',true)}
}
$('sign').onclick=signIn;
$('signout').onclick=()=>run(async()=>{await logout();location.replace('/membership')});
function render(a){
 $('identity').hidden=false;$('signout').hidden=!a.authenticated&&!$('message').textContent;$('sign').hidden=a.authenticated;
 $('checker').hidden=!a.pro;$('adminNav').hidden=!a.issuer;$('dashboard').hidden=!admin||!a.issuer;
 $('heading').textContent=admin?'Admin dashboard':redeem?'Redeem your code':a.pro?'Your membership':'PakCheck Pro';
 $('intro').textContent=admin?'Manage members, monthly access codes and report design.':redeem?'One code unlocks a month of unlimited checks.':'Check English and Urdu documents and download reports with an active Pro plan.';
 $('name').textContent=a.email||'Sign up or sign in';
 $('tier').textContent=a.pro?'Pro':a.authenticated?'Inactive':'';
 if(a.authenticated)$('accountNote').textContent=a.pro?(a.source==='pass'?'Pass expires ':a.willCancel?'Access ends ':'Subscription period ends ')+date(a.expires):'Activate a monthly code or subscribe to start checking documents.';
 if(admin){
  if(!a.issuer)$('accountNote').textContent=a.authenticated?'This account does not have administrator access.':'Sign in with the authorized Google account.';
  else $('accountNote').textContent='Administrator · Members, access codes and reports';
  $('issue').hidden=!a.issuer;return;
 }
 $('panels').hidden=false;$('requestRow').hidden=!a.whatsapp||a.pro;
 if(a.whatsapp)$('request').href='https://wa.me/'+a.whatsapp+'?text='+encodeURIComponent('Hello, I would like a one-month PakCheck Pro code for unlimited checks.');
 if(a.pro)$('redeemNote').textContent='Pro is active. Save additional codes until the current period ends.';
 if(redeem){
   $('redeemForm').hidden=!a.joined||a.pro;
   if(!a.pro)$('redeemNote').textContent=(a.joined?'Paste your WhatsApp code below.':'Continue with Google to enter your WhatsApp code.')+' No card, checkout or automatic renewal.';
   return;
 }
 const live=a.mode==='live';
 $('openCode').hidden=a.pro;
 $('inactive').hidden=live||a.pro;$('subscribeLogin').hidden=!live||a.joined;
 $('subscribe').hidden=!live||a.pro||!a.joined||!['none','canceled','incomplete_expired'].includes(a.billingState);
 $('manage').hidden=!a.canManage;
 $('stripeNote').textContent=a.source==='pass'?'Your code will not renew or charge you.':!live?'Card subscriptions are unavailable. You can request a code on WhatsApp.':'Stripe processes payments using your account email.';
 $('details').textContent=!live&&a.source!=='pass'?'A code gives you the same unlimited checks for one calendar month.':a.source==='pass'?'Your pass includes all Pro features.':a.willCancel?'This subscription will not renew.':'Renews monthly until cancelled. Manage your subscription in Stripe.';
}
if(!admin&&!redeem){
 $('subscribeLogin').onclick=signIn;
 for(const [id,route] of [['subscribe','checkout'],['manage','portal']]){
  $(id).onclick=()=>run(async()=>{
   const result=await call(route,{}),u=new URL(result.url);
   if(u.origin!==(route==='checkout'?'https://checkout.stripe.com':'https://billing.stripe.com'))throw Error('Invalid billing destination.');
   location.assign(u.href);
  });
 }
}
if(redeem)$('redeemForm').onsubmit=e=>{
 e.preventDefault();run(async()=>{
   const a=await call('redeem',{code:$('code').value});$('code').value='';render(a);
   note('Pro is active until '+date(a.expires)+'. You can now check a document.');
 });
};
function row(table,cells,tag='td'){
 const tr=document.createElement('tr');
 for(const item of cells){
   const cell=document.createElement(tag);
   if(typeof item==='object'&&item!==null)cell.append(item);else cell.textContent=item??'—';
   tr.append(cell);
 }
 table.append(tr);
}
function draw(){
 const codes=mode==='codes',stats=data.stats;
 for(const [id,name] of [['totalMembers','members'],['active','active'],['unused','unused'],['used','redeemed']])$(id).textContent=stats[name];
 $('showCodes').setAttribute('aria-pressed',String(codes));$('showMembers').setAttribute('aria-pressed',String(!codes));
 $('cols').replaceChildren();$('entries').replaceChildren();
 row($('cols'),codes?['Code ending','Status','Issued','Redeemed by','Redeemed on','Expires','']:['Email','Joined','Access','Expires'],'th');
 for(const entry of data[mode]){
   const badge=document.createElement('span');badge.className='state '+entry.status.toLowerCase();badge.textContent=entry.status;
   let btn='';
   if(codes&&entry.status==='Unused'){
    btn=document.createElement('button');btn.type='button';btn.className='quiet revoke';btn.textContent='Revoke';
    btn.onclick=()=>{if(confirm('Revoke the unused code ending in '+entry.suffix+'? This cannot be undone.'))run(async()=>{await call('revoke',{id:entry.id});await refresh();note('Code revoked.')})};
   }
   row($('entries'),codes?['•••• '+entry.suffix,badge,date(entry.issued),entry.email,date(entry.claimed),date(entry.expires),btn]:[entry.email,date(entry.created),badge,date(entry.expires)]);
 }
 const total=codes?stats.total:stats.members;
 if(!total){row($('entries'),[codes?'No codes issued yet.':'No members yet.']);$('entries').querySelector('td').colSpan=codes?7:4}
 $('prev').disabled=!page;$('next').disabled=(page+1)*data.limit>=total;
 $('page').textContent='Page '+(page+1)+' of '+Math.max(1,Math.ceil(total/data.limit));
}
async function refresh(){data=await call('admin',{page});draw()}
$('showCodes').onclick=()=>run(async()=>{mode='codes';page=0;await refresh()});
$('showMembers').onclick=()=>run(async()=>{mode='members';page=0;await refresh()});
$('refresh').onclick=()=>run(refresh);
$('prev').onclick=()=>run(async()=>{if(page)page--;await refresh()});
$('next').onclick=()=>run(async()=>{page++;await refresh()});
$('generate').onclick=()=>run(async()=>{
 const result=await call('codes',{});$('issued').textContent=result.code;
 $('manualCopy').hidden=$('copyResult').hidden=true;$('manualCopy').value='';$('newPass').hidden=false;
 $('generate').textContent='Generate another code';$('generate').hidden=true;
 mode='codes';page=0;await refresh();
});
async function copyPass(withMessage){
 const code=$('issued').textContent;
 if(!code)return;
 const message=['Here is your PakCheck Pro code for one month of unlimited checks.',code,'','Continue with Google at '+location.origin+'/redeem','Paste the code and select Redeem code. No card is required. This code works once and does not renew automatically.'].join('\n');
 const value=withMessage?message:code;
 $('manualCopy').hidden=true;
 try{
   await navigator.clipboard.writeText(value);
   $('copyResult').textContent=withMessage?'Message copied. Paste it into a private WhatsApp chat.':'Code copied.';
 }catch{
   $('manualCopy').value=value;$('manualCopy').hidden=false;$('manualCopy').select();
   $('copyResult').textContent='Copy the selected text before leaving this page.';
 }
 $('copyResult').hidden=false;$('generate').hidden=false;
}
$('copy').onclick=()=>copyPass(false);
$('copyMessage').onclick=()=>copyPass(true);

window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
run(async()=>{
 const result=await handleAuthCallback();
 const next=sessionStorage.getItem('pc-next');
 if(result?.user&&next&&['/admin','/admin#reports','/redeem','/membership'].includes(next)){
   sessionStorage.removeItem('pc-next');
   if(path!==next.split('#')[0]){location.replace(next);return}
   if(next==='/admin#reports')history.replaceState(null,'',next);
 }
 const identity=await getUser();
 let a=await call('account');
 if(identity&&!a.authenticated){$('signout').hidden=false;note('We couldn’t verify your Google account. Sign out and try again.',true)}
 if(a.authenticated&&!a.joined)a=await call('join',{});
 if(!redeem&&!admin&&a.joined&&a.mode==='live'&&['success','return'].includes(status))a=await call('refresh',{});
 render(a);
 if(a.issuer&&admin){
  if($('editor'))import('/editor.js').then(m=>m.mountEditor(a)).catch(()=>note('Could not load the report editor. Refresh the page to try again.',true));
  await refresh();
 }
 if(status==='success'&&!a.pro&&!redeem&&!admin)note('Waiting for payment confirmation. Refresh your membership shortly.');
 if(a.pro&&path==='')location.replace('/check');
});
