// Membership runs only at the authenticated account origin. The free static
// site links to it and can read only public pricing. No bearer tokens in URLs.
const base='https://pakcheck-ai.fazal-ur-reh-4234.chatgpt.site';
const hosted=location.origin===base;
const home=hosted?location.origin:base;
const url=page=>home+'/?panel='+encodeURIComponent(page);
const $=id=>document.getElementById(id);
const money=price=>'PKR '+Number(price).toLocaleString('en-US');
const stamp=ms=>new Date(ms).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
const states={inbox:'Submissions',saved:'Saved reports',plans:'Monthly plan',redeem:'Redeem code',offline:'Offline access',signup:'Sign up',login:'Sign in',account:'My account',admin:'Owner dashboard',help:'Help & privacy'};
const gated=['signup','login','redeem','account','admin'];
const sessionPath='/api/pakcheck/account';
let identity=null,offer={offer:'PakCheck Pro',price:2000,contact:''},page='inbox',generation=0,loadError=false;
let apiHooks;
function add(root,tag,txt,cls){
 const el=document.createElement(tag);if(cls)el.className=cls;if(txt!=null)el.textContent=txt;
 root.append(el);return el;
}
function link(root,label,route,cls='primary'){
 const a=add(root,'a',label,cls);
 a.href=gated.includes(route)&&!hosted?url(route):'#'+route;
 if(!hosted&&gated.includes(route)){a.target='_blank';a.rel='noopener noreferrer';}
 return a;
}
function auth(root,label,route,logout=false){
 const a=add(root,'a',label,logout?'secondary':'primary');a.href=(logout?'/signout-with-chatgpt':'/signin-with-chatgpt')+'?return_to='+encodeURIComponent('/?panel='+route);a.target='_top';return a;
}
const panel=()=> $('panel');
function note(root,txt,warn=false){
 const p=add(root,'p',txt,warn?'callout error':'callout');p.setAttribute('role',warn?'alert':'status');return p;
}
function card(root,title,desc=''){
 const box=add(root,'section',null,'module');
 add(box,'h2',title);if(desc)add(box,'p',desc);return box;
}
function field(root,title,id,type='text',max=60,init=''){
 const label=add(root,'label',title,'field');
 const entry=add(label,'input');entry.id=id;entry.type=type;entry.value=init;entry.maxLength=max;
 if(type!=='checkbox')entry.autocomplete='off';return entry;
}
function check(root,text,id){
 const label=add(root,'label',null,'consent');
 const input=add(label,'input');input.type='checkbox';input.id=id;add(label,'span',text);return input;
}
function button(root,title,action,cls='primary'){
 const b=add(root,'button',title,cls);b.type='button';
 b.onclick=async()=>{
  if(b.disabled)return;
  const target=root.closest('.module')||root;
  target.querySelector('.op-error')?.remove();
  b.disabled=true;
  try{await action(b);}catch(e){note(target,e.message||'Please try again.',true).classList.add('op-error');}
  finally{b.disabled=false;}
 };
 return b;
}
async function api(body){
 if(!hosted||navigator.onLine===false)throw Error('Connect to the internet to use your account.');
 const c=new AbortController(),timeout=setTimeout(()=>c.abort(),15000);
 try{
  const r=await fetch(sessionPath,{method:body?'POST':'GET',credentials:'same-origin',redirect:'error',cache:'no-store',signal:c.signal,
   ...(body?{headers:{'content-type':'application/json','x-pakcheck':'dashboard'},body:JSON.stringify(body)}:{})});
  if(!r.headers.get('content-type')?.includes('application/json'))throw Error('Account service is unavailable.');
  const out=await r.json();
  if(!r.ok)throw Error(out.error||'The account request failed.');
  return out;
 }catch(e){
  if(e.name==='AbortError'||e instanceof TypeError)throw Error('Could not reach your account. Refresh before retrying.');
  throw e;
 }finally{clearTimeout(timeout);}
}
function top(){
 const user=identity?.account;
 $('login').hidden=$('join').hidden=!!user;
 $('owner-link').hidden=!user?.owner;$('profile').hidden=!user;
 if(user){$('profile').querySelector('span').textContent=user.label;}
 $('rail-offer').textContent=offer.offer;
 $('rail-price').textContent=user?.active?'Pro active':money(offer.price)+' / 30 days';
 $('rail-caption').textContent=user?.owner?'Owner access':user?.active?'Through '+stamp(user.expires):'Activate with a monthly code';
 $('save-filters').hidden=!user?.active;
 summaryToggle();
}
function assign(data){
 identity=data;loadError=false;if(data?.offer)offer=data.offer;top();
}
async function reloadAccount(){
 if(!hosted)return;
 try{assign(await api());}catch(e){identity=null;loadError=e.message;top();}
}
const infoView=()=>add(panel(),'div',null,'module-grid');
function headline(title,desc){
 const wrap=add(panel(),'div',null,'page-title');add(wrap,'h1',title);if(desc)add(wrap,'p',desc);
}
function membership(root){
 const user=identity?.account;
 const box=card(root,offer.offer,'Manual activation · 30 days');
 box.classList.add('pro-box');
 add(box,'strong',money(offer.price),'cost');
 const ul=add(box,'ul');
 for(const t of ['All free checks and both report downloads','Save up to 100 report summaries across devices','Export your activity as CSV','Keep preferred settings across browsers'])add(ul,'li',t);
 if(user?.active)note(box,user.owner?'Owner access is active.':'Active until '+stamp(user.expires)+'. A new code adds 30 days.');
 if(offer.contact){add(box,'b','Contact the owner');add(box,'p',offer.contact,'contact-text');}
 add(box,'p','No automatic payment or renewal. The owner handles payment separately and provides the activation code.');
 if(page!=='redeem')link(box,user?.owner?'Owner dashboard':'Redeem or request a code',user?.owner?'admin':'redeem');
 return box;
}
function plans(){
 headline('Choose a plan','Keep checking on this device or connect your work across devices.');
 const grid=infoView(),free=card(grid,'Free','No account required');
 add(free,'strong','PKR 0','cost');
 const list=add(free,'ul');
 for(const v of ['English and Urdu similarity checks','Compare two files offline','Separate similarity and English AI reports','Encrypted history in this browser'])add(list,'li',v);
 link(free,'Open submissions','inbox','secondary');
 membership(grid);
}
function signUp(route){
 const wantOwner=route==='admin',target=route==='login'?'account':route;
 headline(wantOwner?'Owner access':route==='signup'?'Create a PakCheck account':route==='redeem'?'Activate Pro':'Sign in to PakCheck',
  'You can check documents without signing in.');
 const grid=infoView(),box=card(grid,identity?.signedIn?'Finish signup':'Secure sign-in');
 if(!identity?.signedIn){
  add(box,'p',wantOwner?'Sign in with your own account. The first setup also requires your private owner invitation.':'Use your ChatGPT account to identify yourself. New members can register a PakCheck profile after sign-in.');
  if(!hosted)link(box,'Open account page',route);
  else auth(box,'Continue with ChatGPT',target);
 }else{
  const name=field(box,'Display name','member-name');
  const consent=check(box,'I agree to the account terms and privacy notice.','agreement');
  link(box,'Read terms and privacy','help','soft-link');
  button(box,'Create account',async()=>{
    assign(await api({action:'join',label:name.value,agree:consent.checked}));
    navigate(route==='signup'||route==='login'?'account':route);
  });
  auth(box,'Sign out','inbox',true);
 }
 if(wantOwner)card(grid,'Administrator access','A one-time invitation links one signed-in member to this dashboard. Publishers and members can never see your invitation.');
 else membership(grid);
}
function redeem(){
 headline('Monthly access','Every valid monthly code adds 30 days. Codes can be used once.');
 const grid=infoView(),left=add(grid,'div',null,'section-stack');
 const box=card(left,'Redeem your code');
 if(identity.account.owner){note(box,'Your owner account already includes Pro.');link(box,'Manage codes','admin');return;}
 const input=field(box,'Monthly code','pass-code','text',44);input.placeholder='PKC-XXXX-XXXX-XXXX-XXXX-XXXX';input.spellcheck=false;
 button(box,'Activate Pro',async()=>{
  assign(await api({action:'redeem',code:input.value}));navigate('account');
  note(panel().querySelector('.module'),'Your monthly code was applied. Pro is active until '+stamp(identity.account.expires)+'.');
 });
 const request=card(left,'Request a code','The owner will contact you directly to arrange manual activation.');
 if(identity.pending){
  note(request,'Your request was submitted on '+stamp(identity.pending.requested)+'.');
  button(request,'Cancel request',async()=>{assign(await api({action:'cancelRequest'}));draw();},'secondary');
 }else{
  const contact=field(request,'Email or phone number','member-contact','text',100);
  const agree=check(request,'Share this contact with the PakCheck owner for this request.','member-consent');
  button(request,'Send request to owner',async()=>{
   assign(await api({action:'request',contact:contact.value,consent:agree.checked}));draw();
  },'secondary');
 }
 membership(grid);
}
function row(root,values){
 const r=add(root,'div',null,'data-row');for(const x of values)add(r,'span',x);return r;
}
function exportRows(rows){
 const values=[['Report ID','Saved UTC','Words','Matched','Compared','Matching sources','Scope'],...rows.map(r=>[r.report,new Date(r.recorded).toISOString(),r.words,r.matched,r.considered,r.sources,r.scope])];
 const uri=URL.createObjectURL(new Blob([values.map(cols=>cols.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=uri;a.download='PakCheck_activity.csv';a.click();setTimeout(()=>URL.revokeObjectURL(uri),4000);
}
function profile(){
 const u=identity.account;
 headline('My account','Signed in as '+u.label);
 const grid=infoView(),p=card(grid,'Profile');
 const name=field(p,'Display name','edit-name','text',60,u.label);
 button(p,'Save name',async()=>{assign(await api({action:'profile',label:name.value}));draw();},'secondary');
 auth(p,'Sign out','inbox',true);
 if(u.active)link(p,'Check a document','inbox');
 if(u.owner)link(p,'Open owner dashboard','admin','secondary');
 if(!u.owner){
  const d=add(p,'details');add(d,'summary','Delete account');
  add(d,'p','This removes your membership, contact request and online summaries. It does not delete files saved in this browser. Used codes stay used.');
  const confirm=field(d,'Type DELETE to confirm','close-account');
  button(d,'Permanently delete account',async()=>{
   if(confirm.value!=='DELETE')throw Error('Type DELETE to continue.');
   await api({action:'close',confirm:confirm.value});location.assign('/signout-with-chatgpt?return_to=/');
  },'danger');
 }
 membership(grid);
 const box=card(panel(),'Report summaries','Only summaries you choose to save appear here. These are personal records entered from your browser. They do not certify authorship.');
 const sums=identity.summaries||[];
 if(!sums.length)add(box,'p','After checking a document in this account, use Save to my account to keep just the ID and counts.');
 if(u.active&&sums.length)button(box,'Download activity CSV',()=>exportRows(sums),'secondary');
 for(const s of sums){
  const r=row(box,[stamp(s.recorded),s.report.slice(0,12)+'…',s.matched+' / '+s.considered+' words',s.scope]);
  button(r,'Remove',async()=>{assign(await api({action:'removeSummary',report:s.report}));draw();},'soft-link');
 }
}
function summaryToggle(){
 const r=apiHooks?.report();
 $('save-summary').hidden=!(identity?.account?.active&&r?.similarity?.considered>0&&r.similarity.searched&&!r.fullSearch?.interim);
 const b=$('push-summary'),stored=identity?.summaries?.some(s=>s.report===r?.id);
 b.textContent=stored?'Summary saved':'Save to my account';b.disabled=!!stored;
}
let offset=0,passOffset=0;
function confirmButton(parent,title,action){
 let second=false;
 return button(parent,title,async b=>{
  if(!second){second=true;b.textContent='Confirm';setTimeout(()=>{b.textContent=title;second=false;},5000);return;}
  await action();
 },'soft-link');
}
async function dashboard(ticket){
 const u=identity.account;
 if(!u.owner){
  headline('Owner setup','Administrator privileges require a private invitation.');
  const claim=card(panel(),'Activate owner access','You are signed in as '+u.label+'. Use the account that will permanently manage this workspace.');
  if(!identity.canClaim){note(claim,'This account does not have owner access.',true);auth(claim,'Switch account','admin',true);return;}
  const code=field(claim,'One-time owner invitation','invitation','password',100);code.autocomplete='off';
  button(claim,'Activate owner access',async()=>{
   const invitation=code.value;code.value='';
   await api({action:'claim',invitation});await reloadAccount();draw();
  });return;
 }
 headline('Owner dashboard','Manage members and monthly access. Student documents and text stay private.');
 const loading=note(panel(),'Loading account totals…');
 const state=await api({action:'dashboard',offset,passOffset});
 if(ticket!==generation)return;
 loading.remove();
 const totals=add(panel(),'div',null,'admin-numbers');
 for(const [k,v] of [['Members',state.users.total],['Active Pro',state.users.active],['Unused codes',state.passes.available],['Redeemed',state.passes.used],['Running jobs',state.queue.total]]){
  const box=add(totals,'div');add(box,'span',k);add(box,'b',v);
 }
 const grid=infoView();
 const codes=card(grid,'Issue monthly codes','A code expires if unused after 30 days. Keep the list before leaving. Only the last four characters can be recovered.');
 const n=field(codes,'Number of codes (1–25)','issue-count','number',2,'1');n.min=1;n.max=25;
 const generate=button(codes,'Generate codes',async b=>{
  const result=await api({action:'issue',count:Number(n.value)});
  b.hidden=true;
  const field=add(codes,'textarea');field.readOnly=true;field.setAttribute('aria-label','Issued monthly codes');field.value=result.codes.join('\n');field.rows=Math.min(result.codes.length+1,10);
  note(codes,'Redeem by '+stamp(result.redeemBy)+'. Give one code to each approved member.');
  button(codes,'Copy codes',async btn=>{try{await navigator.clipboard.writeText(field.value);btn.textContent='Copied';}catch{field.focus();field.select();btn.textContent='Select and copy';}},'secondary');
  button(codes,'I saved these codes',()=>{field.value='';passOffset=0;draw();},'secondary');
 });
 const settings=card(grid,'Offer settings','Prices are displayed in Pakistani rupees. Collect payments separately.');
 const offerTitle=field(settings,'Offer title','offer-name','text',48,state.offer.offer);
 const price=field(settings,'Price for 30 days (PKR)','offer-price','number',6,state.offer.price);price.min=0;price.max=999999;
 const contact=field(settings,'Public business contact or instructions (optional)','offer-contact','text',100,state.offer.contact);
 button(settings,'Update offer',async()=>{
  if(price.value==='')throw Error('Enter a whole price.');
  await api({action:'offer',offer:offerTitle.value,price:Number(price.value),contact:contact.value});
  await reloadAccount();note(settings,'Offer saved. Visitors see the new price on their next visit.');
 });
 const requests=card(panel(),'Activation requests','Verify payment manually. Send a code privately using the contact shown. Closing a request clears its contact details.');
 if(!state.requests.length)add(requests,'p','No pending requests.');
 for(const req of state.requests){
  const r=row(requests,[req.label,req.contact,stamp(req.requested)]);
  confirmButton(r,'Close request',async()=>{await api({action:'resolve',uid:req.uid});r.remove();});
 }
 const members=card(panel(),'Members','Select a member to pause their account or end their current Pro period.');
 for(const member of state.accounts){
  const r=row(members,[member.label,member.id.slice(0,10),member.owner?'Owner':member.suspended?'Paused':member.active?'Pro until '+stamp(member.expires):'Free']);
  if(!member.owner){
   confirmButton(r,member.suspended?'Restore':'Pause',async()=>{await api({action:member.suspended?'restore':'pause',uid:member.id});draw();});
   if(member.active)confirmButton(r,'End Pro',async()=>{await api({action:'end',uid:member.id});draw();});
  }
 }
 if(offset)button(members,'Previous members',()=>{offset-=25;draw();},'secondary');
 if(offset+25<state.users.total+1)button(members,'More members',()=>{offset+=25;draw();},'secondary');
 const inventory=card(panel(),'Code history','Refresh the dashboard after you have copied the issued codes.');
 button(inventory,'Refresh dashboard',()=>draw(),'secondary');
 for(const code of state.codes){
  const valid=!code.redeemed&&!code.revoked&&code.redeem_by>Date.now();
  const r=row(inventory,['•••• '+code.suffix,stamp(code.issued),code.revoked?'Revoked':code.redeemed?'Used '+stamp(code.redeemed):valid?'Redeem by '+stamp(code.redeem_by):'Expired']);
  if(valid)confirmButton(r,'Revoke',async()=>{await api({action:'revoke',reference:code.reference});draw();});
 }
 if(passOffset)button(inventory,'Previous codes',()=>{passOffset-=25;draw();},'secondary');
 if(passOffset+25<state.passes.total)button(inventory,'More codes',()=>{passOffset+=25;draw();},'secondary');
 const log=card(panel(),'Recent activity');
 for(const e of state.events)row(log,[stamp(e.recorded),e.action,e.subject]);
}
function help(){
 headline('Help & privacy','Academic Integrity. Authentic Research.');
 card(panel(),'What is searched?','An online check sends overlapping word groups, public links and selected phrases to academic and web search providers. These services may log requests. Use online mode only when you are allowed to share the writing. Offline checks use downloaded collections. Compare files checks only your two documents. Results cover only the material checked.');
 card(panel(),'Can I leave a search?','Save on device keeps your paper, settings and reports encrypted in this browser. Anyone using this browser profile may open them. The optional background service can search up to 18 sets of overlapping phrases for about 30 seconds. Its encrypted replies expire after 24 hours. Reopen the same website in this browser to finish. Use Delete in Saved reports to remove a check.');
 card(panel(),'How should I interpret the reports?','Similarity identifies matching words. Review sources and citations before judging plagiarism. AI screening is experimental for eligible English prose. There is no validated Urdu AI-writing estimate. No report proves authorship.');
 card(panel(),'Account terms','Use only documents you are authorized to process. An account uses your sign-in identity and chosen display name. Owners see the display name, membership status and any activation contact you provide. Activation contacts are cleared on redemption, cancellation or closure. Accounts are optional for free checks. Service availability and results may vary.');
 card(panel(),'Privacy and billing','Pro lasts 30 days per code. Payments are handled manually by the owner, with no automatic charges. Pro summaries are opt-in and store report IDs, dates, word counts, match counts, search mode and source counts. Full reports stay on this device. You can remove these summaries or delete your membership in My account. Uploaded documents are never added to the public index or used to train a model.');
 link(panel(),'Back to submissions','inbox','primary');
}
function offline(){
 headline('Offline access','Prepare this browser once while online. Then open the same address to check documents without an internet connection.');
 const box=card(panel(),'Offline files','The offline pack includes English and Urdu indexes, fonts, PDF and Word readers, text recognition and the English writing model. It uses about 33 MB of storage.');
 const status=note(box,'Checking saved files…');
 const prog=add(box,'progress');prog.hidden=true;
 const go=button(box,'Prepare offline access',async()=>refresh('prepare'));
 const refresh=async action=>{
  go.disabled=true;
  try{
   const result=await apiHooks.pack(action,p=>{status.textContent='Saving '+p.done+' of '+p.total+' files…';prog.hidden=false;prog.max=p.total;prog.value=p.done;});
   prog.hidden=true;
   status.textContent=result.missing?'Saved '+result.done+' of '+result.total+' files. Connect to finish the download.':'Ready for offline checks. All '+result.total+' files are available in this browser.';
   go.hidden=!result.missing;
  }catch(e){status.textContent=e.message;prog.hidden=true;}
  finally{go.disabled=false;}
 };
 void refresh('status');
 button(box,'Start offline check',()=>{apiHooks.local();navigate('inbox');},'secondary');
 card(panel(),'Available offline','Check against the stored index, compare files, and download PDF reports. Live websites, background requests, membership activation and cloud summaries need an internet connection. Clearing site data also removes saved work.');
}
function draw(){
 const n=++generation,route=page;
 const inbox=page==='inbox',saved=page==='saved';
 const root=panel();root.replaceChildren();root.hidden=inbox||saved;
 $('station').hidden=!inbox;$('saved').hidden=!(inbox||saved);$('scope').hidden=!inbox;
 $('where').textContent=states[page];document.body.dataset.view=route;
 $('history-title').textContent=saved?'Saved reports':'Recent submissions';
 $('history-filter').hidden=!saved;$('view-all').hidden=saved;
 $('find-report').value='';void apiHooks.refresh();
 for(const a of document.querySelectorAll('#rail [data-route]')){
  if(a.dataset.route===route)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
 }
 if(inbox||saved)return;
 if(route==='offline')return offline();
 if(route==='help')return help();
 if(route==='plans'&&!hosted){
  headline('Member workspace','The checker on this site is free. Monthly plans and activation are managed on the separate account site.');
  link(panel(),'Open member workspace','account');return;
 }
 if(route==='plans')return plans();
 if(!navigator.onLine||loadError){
  headline('Account access',loadError||'An internet connection is required for your account.');
  if(navigator.onLine)button(root,'Try again',async()=>{await reloadAccount();draw();});
  if(hosted&&loadError)auth(root,'Sign out','inbox',true);
  link(root,'Back to submissions','inbox','secondary');return;
 }
 if(!identity?.account)return signUp(route);
 if(route==='admin'){void dashboard(n).catch(e=>{if(n===generation)note(root,e.message,true);});return;}
 if(route==='redeem')return redeem();
 profile();
}
function navigate(dest){
 if(!Object.hasOwn(states,dest))dest='inbox';
 page=dest;document.title=states[dest]+' · PakCheck AI';document.body.classList.remove('menu-visible');$('veil').hidden=true;
 $('menu-open').setAttribute('aria-expanded','false');
 if(location.hash!=='#'+dest)history.replaceState(null,'',location.pathname+'#'+dest);
 draw();window.scrollTo(0,0);
}
function configure(){
 const actual=navigator.onLine!==false;
 $('net-text').textContent=actual?'Online':'Offline';
 $('net-label').classList.toggle('off',!actual);
}
export function initPortal(hooks){
 apiHooks=hooks;
 for(const a of document.querySelectorAll('a[data-route]')){
  if(!hosted&&(gated.includes(a.dataset.route)||a.dataset.route==='plans')){a.href=url(a.dataset.route);a.target='_blank';a.rel='noopener noreferrer';}
 }
 const toggle=on=>{document.body.classList.toggle('menu-visible',on);$('veil').hidden=!on;$('menu-open').setAttribute('aria-expanded',String(on));};
 $('menu-open').onclick=()=>toggle(true);$('veil').onclick=()=>toggle(false);
 window.addEventListener('keydown',e=>{if(e.key==='Escape')toggle(false)});
 document.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(a&&Object.hasOwn(states,a.hash.slice(1))){e.preventDefault();navigate(a.hash.slice(1));}});
 $('find-report').oninput=()=>void hooks.refresh();
 window.addEventListener('hashchange',()=>navigate(location.hash.slice(1)));
 window.addEventListener('online',configure);window.addEventListener('offline',configure);
 $('push-summary').onclick=async()=>{
  const r=hooks.report(),s=r?.similarity;
  if(!s?.considered||!s.searched||r.fullSearch?.interim)return;
  $('push-summary').disabled=true;
  try{
   assign(await api({action:'summary',report:r.id,words:r.words,matched:s.exactWords,considered:s.considered,sources:s.sources.filter(x=>x.exactWords>0).length,scope:r.fullSearch?.offline?'local':'online'}));
  }catch(e){hooks.problem(e);$('push-summary').disabled=false;}
 };
 $('save-filters').onclick=async()=>{
  try{assign(await api({action:'defaults',days:Number($('retention').value),exclude:$('exclude-bibliography').checked}));$('save-filters').textContent='Defaults saved';}
  catch(e){hooks.problem(e);}
 };
 configure();top();
 const requested=location.hash.slice(1)||new URLSearchParams(location.search).get('panel')||'inbox';
 const gatedPage=gated.includes(requested);
 if(!gatedPage)navigate(requested);
 else{panel().hidden=false;$('station').hidden=$('saved').hidden=true;note(panel(),'Opening your account…');}
 void (async()=>{
  if(hosted&&navigator.onLine){
   await reloadAccount();
   if(identity?.account?.active&&identity.settings)hooks.defaults(identity.settings);
  }else if(navigator.onLine){
   try{
    const res=await fetch(base+'/api/pakcheck/offer',{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000)});
    if(res.ok){offer=await res.json();top();}
   }catch{}
  }
  if(gatedPage&&generation===0)navigate(requested);
  else if(hosted&&(page==='plans'||gated.includes(page))&&generation===1)draw();
 })();
 return {navigate,summaryToggle,active:()=>page==='inbox'&&!$('station').hidden};
}
