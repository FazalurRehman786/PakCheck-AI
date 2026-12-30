import {patchReader} from './patch-reader.mjs';
import {patchInsights} from './patch-insights.mjs';
// Small anchored changes to the content-verified 1.18 distribution. A new
// upstream version must pass each assertion before it can replace this one.
export function patchReports(src,once){
 let code=src;
 const sub=(a,b)=>{code=once(code,a,b)};
 function span(start,end,body){
  const p=code.indexOf(start),q=code.indexOf(end,p+1);
  if(p<0||q<=p)throw Error('Missing report anchor '+start);
  sub(code.slice(p,q),body);
 }
 patchInsights(sub,span);
 patchReader(sub);
 // Apply the editable cover and the two branding bands.
 // Keep the submission, source evidence, findings, digest and QR untouched.
 span('let O=Qu.author||String(Pt)', 'uu(D,424)', '');
 sub(',J("Independent PakCheck AI report. Review the evidence before making an academic decision.",D,719,8.1,!1,Re,x)','');
 sub('M(S,Du.get(S),V.label,i[0],i[1]-32,!1),M(S,Du.get(S),V.label,i[0],34,!0);continue','continue');
 sub('return A.save()}async function _V',`if(e.instructor){
   const pcMeta={sample:!!t.pcSample,id:e.id,mode:e.mode,name:e.name,title:Qu.title||e.name.replace(/\\.[a-z0-9]{2,5}$/i,'').replaceAll('_',' '),author:Qu.author||'',school:Qu.school||'',course:Qu.course||'',pages:N.map(item=>({page:Du.get(item.page)-1,label:item.label}))};
   pcReports.addFrames(pcMeta,Iu,Du);
   await pcReports.paint(A,pcMeta,t.pcStyle||{},{PDFName:H,rgb:bt,bold:y,regular:E,arabic:B,icon:C});
  }return A.save()}async function _V`);
 sub('s=t[u],l=await o(s,J6,{onWordPage:', 's=t[u],pcStyle=await pcReports.forDownload(s.id),l=await o(s,J6,{pcStyle,onWordPage:');
 sub('Qs(l,s,"pdf")','Qs(l,{...s,pcFilename:pcReports.filename(s,pcStyle)},"pdf")');
 sub('function Qs(e,u,t){let r=u.id+', 'function Qs(e,u,t){let r=u.pcFilename||u.id+');
 // Never retry a failed read by deleting the item. Confirm job state in
 // the same transaction that would remove its encrypted data.
 span('async function Xs(e){','async function DA()', 'async function Xs(e,expired=false){return pcReports.removeJob(await O6(),e,expired)}');
 sub('await Xs(r.id);continue','await Xs(r.id,true);continue');
 sub('t&&await Xs(e),Error("This item','t&&await Xs(e,true),Error("This item');
 sub('y.state==="ready"||(B=!0','(y.state==="ready"||y.state==="cancelled")||(B=!0');
 sub('if(u==="delete"){let o=await t.read("remote").catch(()=>null);await Xs(e),o&&a9(o),li===e&&$s();return}',`if(u==='delete'){
   if(!pcReports.canRemove(t.state)||!await Xs(e)){$e('store-error','This check is still running. Wait for it to finish or cancel it separately.',true);return}
   if(li===e)$s();return
 }`);
 sub('u==="delete"?(await Xs(e).catch(()=>{}),li===e&&$s()):$e','u==="delete"?$e("store-error","The saved check could not be deleted safely. Refresh and try again.",!0):$e');
 sub('s&&!l&&!u&&(await Xs(s.id).catch(()=>{}),li=null,$e("retained"))','s&&!l&&!u&&await pcReports.cancelJob(await O6(),s.id).catch(()=>{})');
 sub('r.state==="ready"?"Reports ready":s?', 'r.state==="ready"?"Reports ready":r.state==="cancelled"?"Cancelled · Original saved":s?');
 sub('c("Delete","delete","remove")',`pcReports.canRemove(r.state)?c('Delete','delete','remove'):['pending','cloud'].includes(r.state)&&!s&&pcCancelButton(a,r.id);
 if(r.state==='ready'&&pcIsAdmin){
  const edit=$i('a',a,'Edit report','pcEdit');edit.target='_blank';edit.rel='noopener';edit.href='/admin#report/PKC-'+r.id.toUpperCase();
 }`);
 sub('let r=()=>uG(e,u,t);',`let r=async()=>{
   if(u&&!await pcReports.resumeJob(await O6(),u.id,u.state)){ $e('store-error','This check has changed. Please reopen it.',true);return }
   return uG(e,u,t)
 };`);
 sub('function Un(){uo.disabled=', 'function Un(){pcSyncCancel();uo.disabled=');
 sub('li=u?.id||null,$e("retained")','pcStarting=!u&&!!i,li=u?.id||null,$e("retained")');
 sub('s&&(li=s.id,H9(s),Ec(),', 'pcStarting=false,pcSyncCancel(),s&&(li=s.id,H9(s),pcSyncCancel(),Ec(),');
 sub('ir("");Un();_6();',`let pcIsAdmin=false,pcClosing=false,pcStarting=false;
 const pcCancel=Zu('pcCancel');
 const pcCh=typeof BroadcastChannel==='function'?new BroadcastChannel('pakcheck-actions-v1'):null;
 function pcSyncCancel(){pcCancel.hidden=!qe;pcCancel.disabled=pcClosing||ta>0||pcStarting;}
 function pcCancelButton(parent,id){
  const btn=$i('button',parent,'Cancel check','remove');btn.type='button';
  btn.addEventListener('click',()=>pcStop(id,false));
 }
 function pcReload(){
  pcClosing=true;try{sessionStorage.setItem('pc-cancelled','yes')}catch{}
  location.reload();
 }
 async function pcStop(id,here){
  if(pcClosing||ta||!confirm(id?'Cancel this search? The original file stays saved. You can resume or delete it separately.':'Cancel this unsaved check? You will need to select the file again.'))return;
  if(!id){if(here&&qe&&!li)pcReload();return}
  try{
   const item=await gA(id);
   if(!await pcReports.cancelJob(await O6(),id)){$e('store-error','This report has already finished or changed.',true);await Ec();return}
   const remote=await item.read('remote').catch(()=>null);
   if(remote)await Promise.race([a9(remote),new Promise(resolve=>setTimeout(resolve,2500))]);
   pcCh?.postMessage({cancel:id});
   if(qe&&li===id){pcReload();return}
   await Ec();$e('store-error','Check cancelled. Your original file is still saved.');
  }catch{$e('store-error','Could not cancel safely. Refresh the saved list and try again.',true)}
 }
 pcCancel.onclick=()=>pcStop(li,true);
 if(pcCh)pcCh.onmessage=async ev=>{
   if(ev.data?.cancel===li&&li&&qe){try{if((await gA(li)).state==='cancelled')pcReload()}catch{}}
   else if(!qe)void Ec();
 };
 setInterval(async()=>{if(qe&&li)try{if(await pcReports.pulse(await O6(),li)==='cancelled')pcReload()}catch{}},15000);
 window.addEventListener('beforeunload',ev=>{if(!pcClosing&&(qe||ta)){ev.preventDefault();ev.returnValue=''}});
 window.addEventListener('pc-owner',()=>{pcIsAdmin=true;if(!qe)void Ec()});
 if(document.documentElement.dataset.pcOwner==='yes')pcIsAdmin=true;
 ir("");Un();
 let pcDidCancel=false;
 try{pcDidCancel=sessionStorage.getItem('pc-cancelled')==='yes';sessionStorage.removeItem('pc-cancelled')}catch{}
 const target=location.hash.match(/^#(similarity|ai|open)\\/(?:PKC-)?([a-f0-9-]{32,36})$/i);
 if(target){history.replaceState(null,'','/check');void GD(target[2].toLowerCase(),target[1])}
 else if(pcDidCancel){ir('Check cancelled. Saved files can be resumed or deleted separately.');void Ec()}
 else void _6();`);
 return code;
}
