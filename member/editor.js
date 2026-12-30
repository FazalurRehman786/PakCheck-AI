import {defaults,perReport,reportId,checkStyle,lengths,limits,diffStyle,filename} from '../reports/schema.mjs';

const $=id=>document.getElementById(id);
const labels={brand:'Brand name',school:'Institution',course:'Course or department',byline:'Credit line',similarityTitle:'Similarity report heading',aiTitle:'AI report heading',footer:'Cover footer',note:'Cover note',accent:'Accent colour',ink:'Heading colour',layout:'Cover alignment',size:'Cover logo size',headerSize:'Page logo size',titleSize:'Title font size',showLogo:'Show logo',showHeader:'Show header branding',showFooter:'Show footer branding and cover footer',line:'Show divider lines',filePrefix:'Download filename prefix',title:'Document title',author:'Author or student',reviewer:'Reviewed by',reference:'Class or reference number'};
const modeText={
 site:'These settings apply to future similarity and AI PDF downloads, including checks already saved. Files on your device stay unchanged.',
 one:'Use the submission ID from a PakCheck PDF. Settings are saved on the server for both PDF types under this ID. Use only details meant for recipients. The preview shows example content.',
 pdf:'Open an existing report on this device, change its presentation and download a new copy. Only the submission ID is sent to look up settings. The PDF stays on this device. The original remains unchanged.'
};
const prettyTime=v=>v?new Date(v).toLocaleString():'Original settings';
const controls=new Map();
let mounted=false;
export function mountEditor(account){
 if(mounted||!account.issuer||!$('editor'))return;
 mounted=true;
 for(const [id,accept] of [['edFile','application/pdf,.pdf'],['edLogo','image/png,image/jpeg,image/webp']]){
  const input=document.createElement('input');
  input.type='file';input.id=id;input.accept=accept;
  $(id+'Slot').replaceWith(input);
 }
 const form=$('edForm'),body=$('edBody'),preview=$('edPreviewStatus');
 let scope='site',version=null,id='',file=null,logo='',dirty=false,busy=false,seq=0,renderId=0,timer,local=[],loading=false;
 let page=1,total=1,previewBytes=null;
 function resetPage(){page=1;total=1;previewBytes=null;$('edPager').hidden=true}
 const pdf=()=>import('/pc-pdf.mjs');
 function tell(msg='',error=false,where='edState'){
  const node=$(where);node.textContent=msg;node.classList.toggle('ed-error',error);
 }
 function add(group,key){
  const wrap=$(group),label=document.createElement('label');
  const control=document.createElement(key==='layout'?'select':['note','footer'].includes(key)?'textarea':'input');
  control.id='opt-'+key;control.name=key;label.htmlFor=control.id;label.textContent=labels[key];
  if(key==='layout')for(const pos of ['left','center','right'])control.add(new Option(pos[0].toUpperCase()+pos.slice(1),pos));
  else if(limits[key]){
   control.type='range';[control.min,control.max]=limits[key];
   const out=document.createElement('output');out.id='val-'+key;label.append(out);
  }else if(typeof defaults[key]==='boolean'){control.type='checkbox';label.prepend(control);wrap.append(label);controls.set(key,control);return}
  else if(key==='ink'||key==='accent')control.type='color';
  else{
   control.maxLength=lengths[key];control.dir='auto';
   if(['author','course','school','title'].includes(key))control.placeholder='Use the original when blank';
   if(key==='filePrefix')control.placeholder='Optional, e.g. Faculty';
  }
  wrap.append(label,control);controls.set(key,control);
 }
 for(const [group,keys] of Object.entries({
  edDetails:Object.keys(perReport),edLook:['size','headerSize','titleSize','layout','showLogo'],
  edText:['brand','similarityTitle','aiTitle','school','course','byline'],
  edNotes:['note','footer','filePrefix'],edColors:['accent','ink','showHeader','showFooter','line']
 }))for(const k of keys)add(group,k);
 function fields(){
  const draft={logo};
  for(const [key,el] of controls){
   if(scope==='site'&&Object.hasOwn(perReport,key))continue;
   draft[key]=el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value;
  }
  return checkStyle(draft,scope!=='site');
 }
 function populate(value){
  const data={...defaults,...perReport,...value};
  logo=data.logo;
  $('edLogo').value='';
  for(const [key,el] of controls)if(el.type==='checkbox')el.checked=data[key];else el.value=data[key];
  previewLater(5);
 }
 function previewLater(ms=300,reuse=false){
  if(!reuse)previewBytes=null;
  const ticket=++renderId;clearTimeout(timer);
  $('edImage').src=logo||'/icon192.png';
  for(const k in limits)$('val-'+k).textContent=controls.get(k).value+' pt';
  if(body.hidden)return;
  preview.textContent='Preparing preview…';
  timer=setTimeout(async()=>{
   try{
    const style=fields(),lib=await pdf();
    if(ticket!==renderId)return;
    const output=previewBytes||await lib.createPDF(file,style,$('edMode').value);
    if(ticket!==renderId)return;
    previewBytes=output;
    const result=await lib.renderPreview(output,$('edCanvas'),()=>ticket===renderId,page);
    if(ticket!==renderId)return;
    page=result.index;total=result.total;
    $('edPage').value=page;$('edPage').max=total;$('edTotal').textContent='of '+total;
    $('edPager').hidden=total<=1;
    $('edPrev').disabled=page<=1;$('edNext').disabled=page>=total;
    preview.textContent=file?'Edited preview · original PDF unchanged':'Sample report · illustrative paper and sources';
   }catch(e){if(ticket===renderId)preview.textContent='Preview unavailable. '+e.message}
  },ms);
 }
 function mark(){
  dirty=true;tell('Unsaved changes.',false,'edSaveStatus');previewLater();
 }
 function mayLeave(){return !busy&&(!dirty||confirm('Discard the unsaved changes in this editor?'))}
 window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
 async function api(action,params={}){
  const r=await fetch('/api/report-settings',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({id,action,...params})});
  const result=await r.json();
  if(!r.ok)throw Error(result.error||'Could not save settings. Sign in again.');
  return result;
 }
 function wait(state){
  busy=state;
  for(const el of $('editor').querySelectorAll('button,input,select,textarea,fieldset'))el.disabled=state;
  if(!state){$('edPrev').disabled=page<=1;$('edNext').disabled=page>=total}
 }
 function versions(){
  const list=$('edList');list.replaceChildren();
  if(!version?.history?.length)list.textContent='No earlier versions yet.';
  for(const v of version?.history||[]){
   const btn=document.createElement('button');btn.type='button';btn.className='secondary';btn.textContent='Restore '+prettyTime(v.time);
   btn.onclick=()=>save('restore',v.version);list.append(btn);
  }
 }
 async function load(nextId='',source=null){
  const ticket=++seq;id=nextId;resetPage();
  body.hidden=true;dirty=false;loading=true;version=null;file=null;++renderId;
  $('edDownloads').hidden=true;tell('Loading settings…');tell('',false,'edSaveStatus');
  try{
   const fresh=await api('read');
   if(ticket!==seq)return;
   version=fresh;file=source;
   $('edPersonal').hidden=scope==='site';
   $('edHistory').hidden=scope==='pdf';
   $('edSave').textContent=scope==='pdf'?'Download updated PDF':scope==='one'?'Save for this report':'Save defaults';
   $('edSample').hidden=scope==='pdf';
   $('edMode').hidden=!!file;
   $('edPreviewLabel').textContent=file?'Edited PDF':'PDF preview';
   $('edReset').textContent=scope==='pdf'?'Revert to imported file':scope==='one'?'Use site defaults':'Reset to original design';
   if(scope==='one'){
    const item=local.find(x=>x.id===id);
    if(account.pro&&item){
     $('edDownloads').hidden=false;$('edAI').hidden=!item.hasAI;
     $('edSim').href='/check#similarity/'+id;$('edAI').href='/check#ai/'+id;
    }
   }
   $('edApply').hidden=scope!=='pdf';
   body.hidden=false;populate(file?.style||version.style);versions();
   tell(file?'Opened '+id+' · '+(file.meta.mode==='ai'?'AI writing':'Similarity')+(file.meta.legacy?' · Legacy PDF. Changes overlay the old design and are not redactions.':''):scope==='one'?'Editing '+id+'. Empty title and author fields use the original report.':'Defaults apply at download time. '+(version.time?'Last saved '+prettyTime(version.time)+'.':''));
  }catch(e){if(ticket===seq)tell(e.message,true)}
  finally{if(ticket===seq)loading=false}
 }
 function download(bytes,name){
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),90000);
 }
 async function save(action='save',target){
  if(busy||!version||body.hidden)return;
  if(scope==='one'&&$('edId').value.trim().toUpperCase()!==id){
   tell('The submission ID has changed. Select Load report first, or enter the previous ID to keep editing it.',true,'edSaveStatus');return;
  }
  if(action==='restore'&&!confirm('Restore this version? It will replace the current settings and any unsaved draft.'))return;
  wait(true);
  try{
   if(scope==='pdf'||action==='sample'){
    const draft=fields(),lib=await pdf(),output=await lib.createPDF(file,draft,$('edMode').value);
    download(output,file?filename(file.meta,draft,'updated'):'PakCheck-'+$('edMode').value+'-sample.pdf');
    if(file)dirty=false;
    tell(file?'Updated copy prepared. Your original is unchanged.':'Sample downloaded. Your draft has not been published.',false,'edSaveStatus');
    return;
   }
   const params={version:version.version,baseVersion:version.baseVersion,target};
   if(action==='save'){
    const draft=fields();
    params.style=scope==='one'?diffStyle(draft,{...version.base,...perReport}):draft;
   }
   tell('Saving…',false,'edSaveStatus');
   await api(action,params);
   await load(id);
   tell('Saved. Download the report again to get the new design.',false,'edSaveStatus');
  }catch(e){tell(e.message,true,'edSaveStatus')}
  finally{wait(false)}
 }
 async function listLocal(){
  const picker=$('edLocal');picker.replaceChildren(new Option('Enter an ID above or choose a completed check',''));
  local=[];
  try{
   const db=await new Promise((ok,no)=>{
    const req=indexedDB.open('pakcheck-history-v1',1);
    req.onupgradeneeded=()=>req.transaction.abort();
    req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error);
   });
   const jobs=await new Promise((ok,no)=>{const q=db.transaction('jobs').objectStore('jobs').getAll();q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
   db.close();
   local=jobs.filter(j=>j.state==='ready'&&j.expires>Date.now()).sort((a,b)=>b.created-a.created).map(j=>({id:'PKC-'+j.id.toUpperCase(),hasAI:j.hasAI,created:j.created}));
   for(const row of local)picker.add(new Option(prettyTime(row.created)+' · '+row.id,row.id));
  }catch{}
  if(!local.length)picker.options[0].textContent='No completed checks saved in this browser';
 }
 function changeScope(next,target=''){
  if(!mayLeave())return;
  ++seq;++renderId;resetPage();scope=next;version=null;file=null;dirty=false;loading=false;body.hidden=true;tell();
  $('edScopeText').textContent=modeText[next];$('edFile').value='';$('edId').value=target;
  $('edLookup').hidden=next!=='one';$('edPick').hidden=next!=='pdf';$('edDownloads').hidden=true;
  for(const b of $('editor').querySelectorAll('[data-scope]'))b.setAttribute('aria-pressed',String(b.dataset.scope===next));
  if(next==='one')void listLocal();
  if(next==='site'||target)void load(target);
 }
 function openEditor(target){
  $('editor').hidden=false;$('issue').hidden=true;$('accountsLedger').hidden=true;$('accountStats').hidden=true;
  $('editorTab').setAttribute('aria-pressed','true');$('accountsTab').setAttribute('aria-pressed','false');
  if(target)changeScope('one',target);else if(!version&&!loading)changeScope(scope);
 }
 $('accountsTab').onclick=()=>{
  if(busy)return;
  $('editor').hidden=true;$('issue').hidden=false;$('accountsLedger').hidden=false;$('accountStats').hidden=false;
  $('editorTab').setAttribute('aria-pressed','false');$('accountsTab').setAttribute('aria-pressed','true');
 };
 $('editorTab').onclick=()=>openEditor();
 for(const b of $('editor').querySelectorAll('[data-scope]'))b.onclick=()=>changeScope(b.dataset.scope);
 $('edFind').onclick=()=>{
  const value=$('edId').value.trim().toUpperCase();
  if(!reportId(value)){tell('Enter a complete PKC submission ID.',true);return}
  if(mayLeave())void load(value);
 };
 $('edId').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('edFind').click()}};
 $('edLocal').onchange=()=>{const val=$('edLocal').value;if(val&&mayLeave()){$('edId').value=val;void load(val)}};
 $('edReload').onclick=()=>{if(mayLeave()){if(scope==='pdf'&&file)void load(id,file);else changeScopeUnchecked()}};
 function changeScopeUnchecked(){dirty=false;changeScope(scope,id)}
 function goPage(value){
  page=Math.max(1,Math.min(total,Math.floor(Number(value))||1));previewLater(0,true);
 }
 $('edNext').onclick=()=>goPage(page+1);
 $('edPrev').onclick=()=>goPage(page-1);
 $('edPage').onchange=e=>goPage(e.target.value);
 $('edPage').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
 $('edMode').onchange=()=>{resetPage();previewLater(0)};
 form.onsubmit=e=>e.preventDefault();
 form.oninput=e=>{if(e.target.type!=='file')mark()};
 $('edSave').onclick=()=>save();$('edSample').onclick=()=>save('sample');
 $('edReset').onclick=()=>{populate(file?file.style||version.style:scope==='one'?version.base:defaults);mark()};
 $('edApply').onclick=()=>{populate({...version.base,...Object.fromEntries(Object.keys(perReport).map(k=>[k,controls.get(k).value]))});mark()};
 $('edOriginalLogo').onclick=()=>{logo='';$('edLogo').value='';mark()};
 $('edLogo').onchange=async e=>{
  const input=e.target.files[0];if(!input)return;
  wait(true);
  try{
   if(input.size>8000000||!['image/png','image/jpeg','image/webp'].includes(input.type))throw Error('Choose a PNG, JPEG or WebP under 8 MB.');
   const image=await createImageBitmap(input);
   try{
    const canvas=document.createElement('canvas');let edge=540,value='';
    do{
     const ratio=Math.min(1,edge/Math.max(image.width,image.height));
     canvas.width=Math.max(1,Math.round(image.width*ratio));canvas.height=Math.max(1,Math.round(image.height*ratio));
     const ctx=canvas.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,canvas.width,canvas.height);
     value=canvas.toDataURL('image/png');edge=Math.floor(edge*.8);
    }while(value.length>240000&&edge>48);
    checkStyle({logo:value});logo=value;mark();
   }finally{image.close()}
  }catch(e){tell(e.message,true,'edSaveStatus')}finally{wait(false)}
 };
 $('edFile').onchange=async e=>{
  const input=e.target.files[0];if(!input||!mayLeave())return;
  wait(true);body.hidden=true;file=null;++seq;++renderId;tell('Reading the PDF on this device…');
  try{
   if(input.size>60*1024*1024||!input.name.toLowerCase().endsWith('.pdf'))throw Error('Choose a PakCheck PDF of up to 60 MB.');
   const bytes=new Uint8Array(await input.arrayBuffer()),lib=await pdf(),original=await lib.inspectPdf(bytes);
   await load(original.meta.id,{...original,bytes});
  }catch(e){tell(e.message||'This report could not be opened.',true);$('edFile').value=''}
  finally{wait(false)}
 };
 const target=location.hash.split('/')[1];
 if(location.hash==='#reports'||location.hash==='#editor')openEditor();
 else if(location.hash.startsWith('#report/')&&reportId(target))openEditor(target);
}
