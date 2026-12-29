import {initPortal} from './portal.mjs?v=1.19.0';
import {createReader} from './reader.mjs?v=1.19.0';
import {pressSearch,explicitLinks,publisherGroups} from './press-search.mjs?v=1.19.0';
import {createItem,loadItem,historyList,discard} from './vault.mjs?v=1.19.0';
import {makeCheckpoint,forgetJob} from './background.mjs?v=1.19.0';
import {ncbiPass,evidenceRows,bodyTotals,metadataOnly} from './article-search.mjs?v=1.19.0';
import {showReview} from './review.mjs?v=1.19.0';
import {postComparison} from './post-input.mjs?v=1.19.0';
import {safeLines,coverFields,planFullText,searchFullText,providers,prioritize} from './full-text.mjs?v=1.19.0';
import {screenSummary} from './audit.mjs?v=1.19.0';
import {extract} from './extract.mjs?v=1.19.0';
import {tokenize,MAX_WORDS,maskBibliography} from './engine.mjs?v=1.19.0';
import {publicQueries,searchAcademic} from './academic.mjs?v=1.19.0';
import {percentage,limitedScope} from './markings.mjs?v=1.19.0';
import {digest} from './report.mjs?v=1.19.0';
import {saveCopy} from './exports.mjs?v=1.19.0';
import {screeningView} from './screening-view.mjs?v=1.19.0';
const $=id=>document.getElementById(id);
const groups=publisherGroups();
$('provider-count').textContent=groups.reduce((n,[,list])=>n+list.length,0)+' publishers and journal indexes';
for(const [name,list] of groups){
 const label=document.createElement('strong'),items=document.createElement('p');
 label.textContent=name;
 items.textContent=list.join(' · ');
 $('publisher-list').append(label,items);
}
const fileControl=$('paper'),status=$('message'),progress=$('progress'),notice=$('feedback');
let current=null,working=false;
const lang='en',exclude=$('exclude-bibliography');
const t=en=>en;
function message(text,done,total){
 status.textContent=text;
 status.lang=lang;
 status.dir='auto';
 progress.hidden=!Number.isFinite(total)||!total;
 if(!progress.hidden){progress.max=total;progress.value=done||0;}
}
function problem(error){
 notice.hidden=false;
 notice.textContent=error?.message||String(error);
}
function caption(id,text){
 const el=$(id+'-caption');el.textContent=text;el.lang='en';el.dir='ltr';
}
async function fileHash(buf){
 const bytes=await crypto.subtle.digest('SHA-256',buf);
 return [...new Uint8Array(bytes)].map(n=>n.toString(16).padStart(2,'0')).join('');
}
function uniqueID(){
 if(crypto.randomUUID)return crypto.randomUUID().toUpperCase();
 const b=crypto.getRandomValues(new Uint8Array(16));
 b[6]=b[6]&15|64;b[8]=b[8]&63|128;
 return [...b].map((n,i)=>([4,6,8,10].includes(i)?'-':'')+n.toString(16).padStart(2,'0')).join('').toUpperCase();
}
async function asset(name,binary=false){
 const r=await fetch(new URL('./assets/'+name+(['ai-model.json','pk-press.bin','pk-ur.bin','pk-en.bin'].includes(name)?'?v=1.19.0':''),import.meta.url));
 if(!r.ok)throw new Error('Missing library asset.');
 return binary?new Uint8Array(await r.arrayBuffer()):r.json();
}
function processing(){
 let worker=null,sequence=0;
 const pending=new Map();
 const fallback=async(data,cb)=>{
  const {execute}=await import('./instructor-engine.mjs?v=1.19.0');
  return execute(data,cb);
 };
 const ready=new Promise(resolve=>{
  try{worker=new Worker(new URL('./instructor-worker.mjs?v=1.19.0',import.meta.url),{type:'module'});}
  catch{resolve(false);return;}
  const timer=setTimeout(()=>resolve(false),8500);
  worker.onmessage=({data})=>{
   if(data.ready){clearTimeout(timer);resolve(true);return;}
   const entry=pending.get(data.seq);if(!entry)return;
   if(data.progress){entry.cb(data.progress);return;}
   pending.delete(data.seq);
   if(data.error)entry.reject(new Error(data.error));else entry.resolve(data.result);
  };
  worker.onerror=()=>{
   clearTimeout(timer);
   for(const item of pending.values())item.reject(new Error('This device could not process the file. Try the desktop site.'));
   pending.clear();worker.terminate();worker=null;resolve(false);
  };
 });
 return {async call(data,cb=()=>{}){
  if(!await ready||!worker)return fallback(data,cb);
  return new Promise((resolve,reject)=>{
   const seq=++sequence;
   pending.set(seq,{resolve,reject,cb});worker.postMessage({...data,seq});
  });
 },stop(){worker?.terminate();pending.clear();}};
}
function coverage(rows){
 const checked=rows.map(row=>{
  const count=row.screened??row.sources.length;
  const bodies=row.articleKeys?.length??row.sources.filter(s=>s.bodyVerified).length;
  const detail=[
    row.indexedPress?row.indexedPress+' indexed':'',
    row.indexedMatches?row.indexedMatches+' verified from index':'',
    row.topic?(row.archiveOK?'Subject listing':'Subject unavailable'):'',
    row.fileComparison?'On-device document':row.provided?'Supplied text · link unverified':'',
    row.fullPass?'Batches '+row.completed+'/'+row.batches:'',
    row.refinements?'Focused '+row.refined+'/'+row.refinements:'',
    row.bodyRequests!=null?'Bodies '+row.downloaded+'/'+row.bodyRequests:bodies?bodies+' article bodies':'',
    row.limited?row.limited+' beyond limit':'',
    row.bodyError||'',
    row.leads?row.leads+' leads excluded':'',
    row.stories?'Urdu reporting · CC BY 3.0':row.urduOpen?'Encyclopedia entries':'',
    !row.fullPass&&row.records?row.records+(row.press?' listings':' records'):''
  ].filter(Boolean).join(' · ');
  return {press:!!row.press,provider:row.provider,state:row.state,sources:count,detail,
    failedFullText:row.failedFullText||row.failed||0};
 });
 checked.push({provider:'Facebook',state:'no direct access',sources:0,detail:'Supplied text only'});
 return checked;
}
function resetWord(){
 $('word-actions').replaceChildren();$('word-options').hidden=true;
}
function wordButtons(){
 resetWord();
 for(const [mode,name] of [['similarity','Similarity'],['ai','AI']]){
  const b=document.createElement('button');
  b.type='button';b.disabled=true;b.id=mode+'-word';b.textContent=name+' Word copy (.docx)';
  b.addEventListener('click',async()=>{
    const saved=current;
    if(!saved?.[mode])return;
    b.disabled=true;
    try{
     const {wordCopy}=await import('./office-pages.mjs?v=1.19.0');
     const bytes=await wordCopy(saved[mode],saved.input);
     saveCopy(bytes,saved[mode],'docx');
    }catch(e){problem(e);}
    finally{b.disabled=false;}
  });
  $('word-actions').append(b);
 }
 $('word-options').hidden=false;
}
const retention=$('retention'),background=$('keep-going');
const reader=createReader();
let historyVersion=0,storageOK=true,opening=false,activeId=null,downloading=0;
function hint(key,text='',warn=false){
 const node=$(key);node.textContent=text;node.hidden=!text;node.classList.toggle('warning',warn);
}
let portal,method='file',reference=null,readingRef=false,touched=false,device=false;
try{device=localStorage.getItem('pc-local-v1')==='1';}catch{}
const localMode=()=>device||method==='pair'||navigator.onLine===false;
function chooseOffline(on){
 device=on;
 try{localStorage.setItem('pc-local-v1',on?'1':'0');}catch{}
 setOptions();
}
function setOptions(){
 const busy=working||opening||downloading>0||readingRef;
 const pair=method==='pair',offline=localMode();
 retention.disabled=busy||!storageOK;
 if(retention.value==='0'||!storageOK||offline)background.checked=false;
 background.disabled=retention.disabled||retention.value==='0'||offline;
 fileControl.disabled=busy||pair&&!reference;
 $('drop').classList.toggle('waiting',pair&&!reference);
 $('new-file').disabled=$('other-file').disabled=$('paste-body').disabled=exclude.disabled=busy;
 $('paste-start').disabled=busy||!$('paste-body').value.trim();
 $('web-mode').disabled=busy||pair||navigator.onLine===false;
 $('local-mode').disabled=busy||pair;
 $('web-mode').setAttribute('aria-pressed',String(!offline));
 $('local-mode').setAttribute('aria-pressed',String(offline));
 $('mode-text').textContent=pair?'Only the two files you choose will be compared.':offline?'Check stored sources on this device. Live web search is off.':'Search academic sources, public websites and the local collection.';
 $('notice').textContent=offline?'Document text stays on this device. No search phrases are sent.':(method==='paste'?'Checking this text':'Choosing a file')+' sends phrases to public search services. Only submit writing you can share.';
 $('press-links').disabled=offline||busy;$('press-options').hidden=offline;
 $('post-link').disabled=$('post-text').disabled=pair||busy;$('external').hidden=pair;
 $('cloud-explain').textContent=offline?'Background search is available in Online mode.':!Number(retention.value)?'Turn on device saving to resume searches.':'Send up to 18 phrase groups to the server for up to 30 seconds. Return to this browser to finish.';
 for(const b of document.querySelectorAll('[data-input],#saved-rows button'))b.disabled=busy;
}
function inputMode(dest){
 method=dest;
 for(const b of document.querySelectorAll('[data-input]'))b.setAttribute('aria-pressed',String(b.dataset.input===dest));
 $('pair-source').hidden=dest!=='pair';$('drop').hidden=dest==='paste';$('paste-zone').hidden=dest!=='paste';
 $('drop-title').textContent=dest==='pair'?'Drop the submission to compare':'Drop your document here';
 $('pick').textContent=dest==='pair'?'Choose submission':'Choose file';
 $('formats').textContent='PDF, DOCX, TXT, ODT or RTF · Up to 26 MB';
 notice.hidden=true;setOptions();
}
for(const b of document.querySelectorAll('[data-input]'))b.onclick=()=>inputMode(b.dataset.input);
$('web-mode').onclick=()=>chooseOffline(false);
$('local-mode').onclick=()=>chooseOffline(true);
for(const name of ['offline','online'])window.addEventListener(name,setOptions);
for(const control of [exclude,retention])control.addEventListener('change',()=>{touched=true;});
$('paste-body').oninput=()=>{
 $('paste-count').textContent=tokenize($('paste-body').value).length.toLocaleString('en')+' words';setOptions();
};
$('paste-start').onclick=()=>run(new File([$('paste-body').value],'Pasted text.txt',{type:'text/plain'}));
$('other-file').onchange=async()=>{
 const f=$('other-file').files[0];reference=null;notice.hidden=true;
 if(!f){$('pair-msg').textContent='Select the reference first.';setOptions();return;}
 readingRef=true;setOptions();$('pair-msg').textContent='Reading reference…';
 try{
  if(f.size>26*1024*1024)throw Error('Choose a reference file up to 26 MB.');
  const {text}=await extract(f,{layout:false,ocr:true,language:'ur'});
  const count=tokenize(text).length;
  if(count<8||count>MAX_WORDS||text.length<20)throw Error('Use a readable reference of 8 to 150,000 words.');
  const provider='Comparison document';
  reference={provider,provided:true,local:true,fileComparison:true,state:'local comparison',
   sources:[{id:'provided:reference',title:f.name,provider,category:'Supplied document',text,provided:true,fileComparison:true,authors:[]}]};
  $('pair-msg').textContent=count.toLocaleString('en')+' reference words. Now choose your submission.';
 }catch(err){$('other-file').value='';$('pair-msg').textContent=err.message;}
 finally{readingRef=false;setOptions();}
};
function el(tag,parent,text,style){
 const a=document.createElement(tag);if(style)a.className=style;
 if(text!=null)a.textContent=text;parent.append(a);return a;
}
function clearReport(){
 reader.close();
 current=null;activeId=null;resetWord();portal?.summaryToggle();
 $('review').hidden=true;$('review').replaceChildren();
 $('sim').disabled=$('ai').disabled=true;
 hint('retained');hint('remote-state');
 $('pick').textContent='Choose file';
 caption('sim','Matched sources and passages');caption('ai','English writing analysis');
 message('');
}
function setDownloads(entry){
 for(const [key,mode] of [['sim','similarity'],['ai','ai']]){
  $(key).disabled=!entry?.[mode];
  if($(mode+'-word'))$(mode+'-word').disabled=!entry?.[mode];
 }
}
function dateText(ms){
 return new Date(ms).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
}
function savedHint(item,ready=false){
 hint('retained',(ready?'Reports saved':'File saved')+' in this browser until '+dateText(item.expires)+'.');
}
function storageWarning(){
 hint('retained','Saving is unavailable. Keep this page open and download the reports before leaving.',true);
}
async function historyAction(id,action){
 if(working||opening||downloading||readingRef)return;
 opening=true;setOptions();hint('store-error');
 try{
  const item=await loadItem(id);
  if(action==='delete'){
    const remote=await item.read('remote').catch(()=>null);
    await discard(id);
    if(remote)void forgetJob(remote);
    if(activeId===id)clearReport();
    return;
  }
  const file=await item.file();
  if(action==='original'){
    const a=document.createElement('a'),u=URL.createObjectURL(file);
    a.href=u;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);
    return;
  }
  if(item.state!=='ready'){
   const settings=await item.read('settings');
   if(!settings?.offline&&localMode()){
    hint('store-error','Switch to Upload file and Online mode to resume this internet search.',true);return;
   }
   portal.navigate('inbox');
   if(!settings)throw Error('Missing scan choices');
   exclude.checked=!!settings.bibliography;
   background.checked=!!settings.cloud;
   retention.value=String(settings.days);
   $('press-links').value=(settings.press||[]).join('\n');
   $('post-link').value=settings.link||'';$('post-text').value=settings.post||'';
   opening=false;
   await run(file,item,settings);return;
  }
  const data=await item.read('result');
  if(!data?.similarity)throw Error('Missing saved report');
  portal.navigate('inbox');clearReport();
  current={input:{...data.input,file},similarity:data.similarity,ai:data.ai,expires:item.expires};
  activeId=id;
  reader.open(current.input,data.similarity.words);reader.results(data.similarity);
  const sim=data.similarity.similarity;
  $('press-links').value='';$('post-link').value='';$('post-text').value='';
  $('pick').textContent=file.name;notice.hidden=true;
  exclude.checked=!!sim.config?.bibliography;
  if(data.similarity.inputFormat==='docx')wordButtons();
  setDownloads(current);portal?.summaryToggle();
  caption('sim',limitedScope(sim)?'Limited evidence':percentage(sim.similarity)+' · '+sim.exactWords+' matched words');
  if(data.ai?.ai)caption('ai',screeningView(data.ai.ai,lang).finding||'English writing analysis');
  showReview($('review'),sim,{articles:data.similarity.fullSearch?.articles||0},data.similarity.coverage);
  savedHint(item,true);
  message('Saved report opened · No new search');
  if(action==='similarity'||action==='ai')await download(action==='ai'?'ai':'sim',action);
  else $('message').scrollIntoView({block:'center'});
 }catch(e){
  if(action==='delete'){await discard(id).catch(()=>{});if(activeId===id)clearReport();}
  else hint('store-error','Could not open that saved check. It may have expired or been deleted.',true);
 }finally{opening=false;setOptions();await refreshHistory();}
}
async function refreshHistory(){
 const token=++historyVersion;
 try{
  const items=await historyList();
  if(token!==historyVersion)return [];
  const container=$('saved-rows');container.replaceChildren();
  $('rail-count').textContent=$('saved-number').textContent=String(items.length);
  const all=document.body.dataset.view==='saved',needle=$('find-report').value.toLowerCase().trim();
  const visible=all?items.filter(it=>(it.name||'').toLowerCase().includes(needle)):items.slice(0,3);
  if(!visible.length)el('p',container,items.length?'No saved documents match your search.':'No submissions yet. Your saved reports will appear here.','empty-history');
  for(const item of visible){
   const row=el('div',container,null,'history-row history-grid'),meta=el('div',row,null,'history-title');
   el('b',meta,item.name||'Unreadable file').dir='auto';
   const sum=item.summary;
   el('small',meta,(sum?sum.words.toLocaleString('en')+' words · '+sum.mode+' · ':'')+'Expires '+dateText(item.expires));
   el('span',row,dateText(item.created),'submitted');
   el('b',row,sum?.similarity!=null?percentage(sum.similarity):'—','percentage');
   const state=item.state==='ready'?'Ready':activeId===item.id&&working?'Checking…':item.state==='cloud'?'Sent':item.state==='unreadable'?'Unavailable':'Paused';
   el('span',row,state,'state-text '+(state==='Ready'?'done':''));
   const actions=el('div',row,null,'history-actions');
   const menu=el('details',actions);el('summary',menu,'•••').setAttribute('aria-label','More actions for '+item.name);
   const list=el('div',menu,null,'more-list');menu.ontoggle=()=>{if(menu.open)for(const el of container.querySelectorAll('details[open]'))if(el!==menu)el.open=false;};
   const button=(title,action,style='')=>{
     const b=el('button',style?list:actions,title,style);b.type='button';
     if(!style)actions.prepend(b);
     b.addEventListener('click',()=>{
      if(action==='delete'&&b.textContent==='Delete'){
       b.textContent='Confirm delete';
       setTimeout(()=>{b.textContent='Delete';},5000);return;
      }
      void historyAction(item.id,action);
     });return b;
   };
   if(item.state==='ready'){
    button('Open','open');
    button('Similarity PDF','similarity','muted');
    if(item.hasAI)button('AI PDF','ai','muted');
   }else if(item.state!=='unreadable')button('Resume','resume');
   if(item.state!=='unreadable')button('Original','original','muted');
   button('Delete','delete','remove');
  }
  setOptions();
  return items;
 }catch{
  storageOK=false;retention.value='0';setOptions();
  hint('store-error','Private storage is unavailable. Downloads still work while this page is open.',true);return [];
 }
}
async function resumeOnReturn(){
 const items=await refreshHistory();
 if(working||opening||current||touched||readingRef||method!=='file'||localMode()||document.hidden||!portal?.active())return;
 const open=items.find(it=>['pending','cloud'].includes(it.state));
 if(open)await historyAction(open.id,'resume');
}
$('new-file').addEventListener('click',()=>{if(working||downloading||opening)return;clearReport();fileControl.value=$('paste-body').value=$('other-file').value='';reference=null;
 $('paste-count').textContent='0 words';$('pair-msg').textContent='Select the reference first. Both files are compared on this device.';
 inputMode('file');portal.navigate('inbox');$('press-links').value=$('post-text').value=$('post-link').value='';$('drop').scrollIntoView({block:'center'});});
document.addEventListener('click',e=>{for(const el of $('saved-rows').querySelectorAll('details[open]'))if(!el.contains(e.target))el.open=false;});
retention.addEventListener('change',setOptions);
window.addEventListener('online',resumeOnReturn);
window.addEventListener('pageshow',e=>{if(e.persisted)void resumeOnReturn();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void resumeOnReturn();});
setInterval(()=>{
 if(activeId&&current?.expires&&current.expires<Date.now()&&!working)clearReport();
 if(!working&&!opening&&!document.hidden&&!$('saved-rows').querySelector('details[open]'))void refreshHistory();
},60000);

async function run(file,existing=null,savedSettings=null){
 if(!file||working)return;
 const launch=()=>processFile(file,existing,savedSettings);
 if(existing&&navigator.locks?.request){
  return navigator.locks.request('pakcheck-'+existing.id,{ifAvailable:true},lock=>{
   if(lock)return launch();
   hint('store-error','This check is running in another tab.');
  });
 }
 return launch();
}
async function processFile(file,existing,savedSettings){
 if(!file||working)return;
 const comparing=savedSettings?!!savedSettings.comparison:method==='pair';
 if(comparing&&!savedSettings&&!reference)return;
 const offline=savedSettings?!!savedSettings.offline||navigator.onLine===false:localMode();
 let supplied=null,press=[];
 try{if(!offline)press=explicitLinks($('press-links').value)}
 catch(e){$('press-options').open=true;problem(e);return;}
 try{if(!comparing)supplied=postComparison($('post-link').value,$('post-text').value);}
 catch(e){$('external').open=true;problem(e);return;}
 $('review').hidden=true;$('review').replaceChildren();
 reader.close();
 resetWord();
 working=true;fileControl.disabled=exclude.disabled=$('press-links').disabled=$('post-link').disabled=$('post-text').disabled=true;
 const days=Number(retention.value);
 const settings=savedSettings||{press,offline,comparison:comparing?reference:null,bibliography:exclude.checked,days,cloud:!!(!offline&&background.checked&&days),link:comparing?'':$('post-link').value,post:comparing?'':$('post-text').value};
 let item=existing;
 let valid=false,checkpoint,unlock;
 activeId=existing?.id||null;hint('retained');hint('remote-state');setOptions();
 $('sim').disabled=$('ai').disabled=true;current=null;
 notice.hidden=true;
 $('pick').textContent=file.name;
 caption('sim','Looking for sources');caption('ai','Checking eligible prose');
 message('Reading document…');
 const engine=processing();
 try{
  if(!existing&&days&&file.size>0&&file.size<=26*1024*1024&&/\.(pdf|txt|docx|odt|rtf)$/i.test(file.name)){
   message('Saving this upload securely…');
   try{item=await createItem(file,settings,days);}catch{storageWarning();}
  }
  if(item){
   activeId=item.id;savedHint(item);void refreshHistory();
   if(!existing&&navigator.locks?.request){
    // Keep a new upload from being resumed by a second tab during this scan.
    navigator.locks.request('pakcheck-'+item.id,()=>new Promise(resolve=>{unlock=resolve;if(!working)resolve();})).catch(()=>{});
   }
  }
  checkpoint=makeCheckpoint(item,msg=>{
   if(msg.startsWith('Storage'))storageWarning();
   else hint('remote-state',msg,msg.includes('unavailable'));
  });
  message(existing?'Restoring your saved check…':'Reading document…');
  const format=file.name.split('.').pop().toLowerCase();
  const restored=existing?await checkpoint.read('input'):null;
  const input=restored||await extract(file,{layout:format==='pdf',ocr:true,language:'ur',onStage:p=>{
   if(p.key==='pages'||p.key==='ocr')message((p.key==='ocr'?'Reading scanned page ':'Reading page ')+Math.min(p.total,Math.ceil(p.done||1))+' / '+p.total,p.done,p.total);
  }});
  const {text,structure}=input;
  const count=tokenize(text).length;
  if(count>MAX_WORDS)throw new Error('The document exceeds 150,000 words.');
  if(!count)throw new Error('No readable words were found. Please use a searchable PDF or Word file.');

  valid=true;
  if(item&&!restored)await checkpoint.save('input',input);
  message(t('Preparing word searches…','متن کی تلاش کی تیاری جاری ہے۔'));
  const comparisonText=settings.bibliography?maskBibliography(text):text;
  const clean=safeLines(comparisonText);
  const plan=offline?{phrases:[],eligible:0,protectedWords:0,shortWords:0}:prioritize(planFullText(text,clean));
  const query=offline?{phrases:[],links:[]}:{...publicQueries(clean,{includeNotes:true,urduOutlets:true}),completePass:true};
  input.notes=(input.notes||[]).map(v=>v.startsWith('PDF_LAM_REPAIR:')?
    t('Arabic letter mappings were repaired on '+v.split(':')[1]+' page(s). Check these words against the original.',
    'پی ڈی ایف سے متن اخذ کرتے وقت حرف ل کی درستگی کی گئی۔ اصل دستاویز سے تصدیق کریں۔'):v);
  const base={id:item?'PKC-'+item.id.toUpperCase():'PKC-'+uniqueID(),date:new Date(item?.created??Date.now()).toISOString(),name:file.name,instructor:true,details:coverFields(text),words:count,characters:[...text].length,
     inputFormat:format,originalPages:input.layout?.length,fileBytes:file.size,notes:input.notes||[],documentHash:await fileHash(await file.arrayBuffer()),
     textHash:await fileHash(new TextEncoder().encode(text)),ocr:{enabled:true,language:'ur'}};
  const inputFile={...input,file};
  current={input:inputFile,expires:item?.expires};
  reader.open(inputFile,count);
  if(format==='docx'){
   wordButtons();
   base.notes=[...base.notes,'Word pages are rendered on this device. Fonts or line breaks can differ. Download the Word copy to retain the original document styles and media.'];
  }
  const complete=async(mode,fields)=>{
   const report={...base,mode,coverage:[],...fields};
   report.digest=await digest(report);
   current[mode]=report;
   if(mode==='similarity')reader.results(report,!!fields.fullSearch?.interim);
   $(mode==='similarity'?'sim':'ai').disabled=false;
   if(format==='docx')$(mode+'-word').disabled=false;
  };
  let pressStatus='',webDone=0,webTotal=0,libCount=0,libTotal=0,batch={done:0,total:0,onlineWords:0};
  function update(){
   const parts=[];
   if(pressStatus)parts.push(pressStatus);
   if(libTotal)parts.push(t('Local texts ','مقامی متون ')+libCount+' / '+libTotal);
   if(batch.total)parts.push(t('Search batches ','تلاش کے حصے ')+batch.done+' / '+batch.total);
   if(batch.articleBodies)parts.push('Online article bodies '+batch.articleBodies);
   if(batch.refinements)parts.push(t('Focused searches ','مزید مخصوص تلاش ')+batch.refined+' / '+batch.refinements);
   if(webTotal&&webDone<webTotal)parts.push(t('Other searches ','مزید تلاش ')+webDone+' / '+webTotal);
   if(batch.total)parts.push(t('Words in successful searches ','کامیاب تلاش میں الفاظ ')+batch.onlineWords+' / '+count);
   message(parts.join(' · ')||(offline?'Comparing on this device…':'')||t('Searching academic sources…','علمی ماخذ کی تلاش جاری ہے۔'),webDone+batch.done,webTotal+batch.total);
  }
  update();
  const model=asset('ai-model.json').catch(()=>null);
  const aiResult=async()=>{
   try{
    const ai=await checkpoint.read('ai')||await engine.call({kind:'ai',model:await model,format,text,structure});
    await complete('ai',{ai});
    if(item)await checkpoint.save('ai',ai);
    const view=screeningView(ai,lang);
    caption('ai',screenSummary(ai)?.rate!=null?t(ai.flaggedWords+' of '+ai.screenedWords+' screened words flagged',ai.flaggedWords+' / '+ai.screenedWords+' نشان زدہ'):view.finding);
   }catch(e){caption('ai',t('Screening unavailable','جانچ دستیاب نہیں'));problem(e);}
  };
  // No pending online work is queued for a later reconnect.

  const ncbi=ncbiPass();
  const remote=(!offline&&item&&settings.cloud)?checkpoint.receive(plan):Promise.resolve();
  if(settings.cloud&&(!item||offline))hint('remote-state','Background search needs an internet connection and local saving.',true);
  const deeper=offline?Promise.resolve({rows:[],ledger:{words:count,onlineWords:0,eligible:0,successful:0,phrases:0}}):searchFullText(text,plan,p=>{batch=p;update();},offline?[]:providers(ncbi),1050,item?checkpoint:null).catch(()=>{
   // Preserve independent local and supplemental checks if a batch crashes.
   return {rows:[{provider:'NCBI / PLOS / Europe PMC',sources:[],state:'unavailable'}],
    ledger:{...batch,words:count,eligible:plan.eligible,phrases:plan.phrases.length,protectedWords:plan.protectedWords,
      shortWords:plan.shortWords,successful:0,onlineWords:0}};
  });
  let deliverIndex;
  const firstHits=new Promise(resolve=>{deliverIndex=resolve;});
  const papers=(async()=>{
   if(comparing)return [];
   const cache=await checkpoint.read('publishers18');
   if(cache)return cache;
   let results;
   try{
    results=await pressSearch(comparisonText,settings.press||[],async({arabic,latin})=>{
     const files=['pk-press.bin'];
     if(arabic>=3)files.push('pk-ur.bin');
     if(latin>=5)files.push('pk-en.bin');
     return (await Promise.all(files.map(file=>asset(file,true).catch(()=>null)))).filter(Boolean);
    },(n,total,bodies)=>{
     pressStatus='Publishers '+n+' / '+total+' · '+bodies+' articles checked';update();
    },offline?null:undefined,deliverIndex);
   }catch{results=[{provider:'Publications',state:'unavailable',sources:[],press:true}]}
   if(item&&results.some(r=>r.sources?.length))await checkpoint.save('publishers18',results);
   return results;
  })();
  papers.then(r=>deliverIndex(r.flatMap(x=>x.sources||[])),()=>deliverIndex([]));
  const online=(async()=>{
   if(offline)return [];
   const cached=await checkpoint.read('more');
   if(cached)return cached;
   const result=await searchAcademic(query,p=>{webDone=p.done;webTotal=p.total;update();});
   if(item&&result.some(r=>r.sources?.length))await checkpoint.save('more',result);
   return result;
  })();
  let finished=false;
  deeper.then(()=>{finished=true;},()=>{finished=true;});
  const local=async()=>{
   const channels=[];
   if(/\p{Script=Arabic}/u.test(text))channels.push(['Global Voices Urdu','urdu-stories.bin'],['Urdu open texts','urdu-open.bin']);
   const ticks=channels.map(()=>({done:0,total:0}));
   return Promise.all(channels.map(async([provider,assetName],i)=>{
    try{
     const data=await asset(assetName,true);
     return await engine.call({kind:'library',text:comparisonText,data,evidenceOnly:true},p=>{
      ticks[i]=p;
      libCount=ticks.reduce((n,item)=>n+item.done,0);
      libTotal=ticks.reduce((n,item)=>n+item.total,0);
      update();
     });
    }catch{return {provider:provider+' · local',local:true,state:'unavailable',sources:[]};}
   }));
  };
  const extra=async()=>{
   try{
    const sources=(await asset('corpus.json')).sources;
    return [
     {provider:'Europe PMC · offline',state:'indexed',local:true,sources:sources.filter(s=>!s.provider.includes('Wikipedia'))},
     {provider:'Urdu Wikipedia · offline',state:'indexed',local:true,sources:sources.filter(s=>s.provider.includes('Wikipedia'))}
    ];
   }catch{return [];}
  };
  const aiTask=aiResult();
  const [indexed,old,instant]=comparing?[[],[],[]]:await Promise.all([local(),extra(),firstHits]);
  const baseRows=[...(settings.comparison?[settings.comparison]:[]),...(supplied?[supplied]:[]),...indexed,...old].filter(r=>r.sources.length||r.screened||r.state==='unavailable');
  const excludedCount=settings.bibliography?count-tokenize(comparisonText).length:0;
  const localWords=baseRows.some(r=>r.screened||r.sources.length)?count-excludedCount:0;
  const compareRows=async(rows,interim=false)=>{
    if(!interim)message(t('Checking exact matches…','متن کی مماثلت دیکھی جا رہی ہے۔'));
    return engine.call({kind:'compare',text,structure,rows,settings},p=>{
     if(!interim&&p.key==='compare')message(t('Comparing sources ','ماخذ کا موازنہ ')+(p.done+1)+' / '+p.total,p.done+1,p.total);
    });
  };
  const previewRows=evidenceRows([...baseRows,...(instant.length?[{provider:'Verified articles',sources:instant,press:true}]:[])]);
  if(!offline&&previewRows.some(r=>r.sources?.length)){
   const preview=await compareRows(previewRows,true);
   reader.results({mode:'similarity',similarity:preview},true);
  }
  const [other,news]=await Promise.all([online,papers,aiTask]);
  const supplement=[...news,...other];
  if(!finished&&batch.total>=45&&batch.total-batch.done>=8&&localWords){
   const partial=evidenceRows([...supplement,...baseRows]);
   const sim=await compareRows(partial,true);
   if(!finished){
    await complete('similarity',{id:'PKC-'+uniqueID(),similarity:sim,coverage:coverage(partial),onlinePhrases:query.phrases.length,onlineLinks:query.links.length,
      fullSearch:{interim:true,words:count,localWords,eligible:plan.eligible,onlineWords:0}});
    caption('sim',t('Preliminary PDF · full search in progress','ابتدائی رپورٹ ۔ مکمل تلاش جاری ہے'));
    update();
   }
  }
  const full=await deeper;
  await remote;
  // Re-open public article identifiers and strong catalog leads as full bodies.
  // A failed resolution remains visible, without crediting the search hit.
  const onlineRows=[...full.rows,...supplement];
  if(!offline){
   const prior=new Set(onlineRows.flatMap(r=>r.sources.filter(s=>s.bodyVerified).map(s=>s.doi)));
   const doiCandidates=new Set([...query.dois].filter(d=>!prior.has(d)));
   const anchors=new Set(plan.phrases);
   for(const r of supplement)for(const s of r.sources){
    if(!s.doi||!metadataOnly(s)||prior.has(s.doi)||doiCandidates.size>=6)continue;
    const words=tokenize(s.text||'').map(t=>t.word);
    for(let i=0;i+5<=words.length;i++)if(anchors.has(words.slice(i,i+5).join(' '))){doiCandidates.add(s.doi);break;}
   }
   const pmcids=[...new Set([...[...clean.matchAll(/\bPMC([1-9]\d{3,10})\b/gi)].map(x=>x[1])])];
   if(doiCandidates.size||pmcids.length){
     const provider='NCBI · identifiers';
     message('Retrieving article bodies by identifier…');
     try{
      const result=await ncbi.references(pmcids,[...doiCandidates]);
      onlineRows.push(result?{provider,state:result.bodyError?'partly searched':'searched',...result}:
        {provider,state:'skipped',sources:[]});
     }catch(err){onlineRows.push({provider,state:err.status?'HTTP '+err.status:'unavailable',sources:[]});}
   }
  }
  const live=evidenceRows(onlineRows);
  const rows=[...live,...evidenceRows(baseRows)];
  const counts=bodyTotals(live);
  const checked=coverage(rows);
  const sim=await compareRows(rows);
  await complete('similarity',{similarity:sim,coverage:checked,onlinePhrases:query.phrases.length,onlineLinks:query.links.length,
    fullSearch:{...full.ledger,...counts,...checkpoint.stats(),localWords,offline,bibliographyWords:excludedCount}});
  if(item){
   await checkpoint.remove();
   try{
    await item.write('result',{input,similarity:current.similarity,ai:current.ai},'ready');
    savedHint(item,true);
   }catch{storageWarning();}
  }
  const previous=checkpoint.stats();
  if(previous.restored||previous.backgroundUsed)hint('remote-state',[previous.restored?previous.restored+' saved search replies reused':'',previous.backgroundUsed?previous.backgroundUsed+' background search replies received':''].filter(Boolean).join(' · '));
  else if(settings.cloud&&item&&!offline)hint('remote-state','No background results were available. Results below reflect the checks that responded.');
  showReview($('review'),sim,counts,checked);portal?.summaryToggle();
  const scope=limitedScope(sim);
  caption('sim',scope?t('Limited evidence','شواہد ناکافی ہیں'):!sim.exactWords?'No match in checked texts':percentage(sim.similarity)+' · '+sim.exactWords+t(' matched words',' مماثل الفاظ'));
  const n=sim.sources.filter(s=>s.exactWords>0).length;
  const onlineCount=!offline&&live.some(r=>r.sources.length||r.screened);
  const title=!sim.searched?t('No comparison texts available','موازنہ کے لیے متن دستیاب نہیں'):onlineCount?t('Reports ready','رپورٹیں تیار ہیں'):t('Local comparison only','صرف مقامی موازنہ');
  message(title+' · '+n+' matching '+(n===1?'source':'sources')+(offline?' · Offline': ' · '+counts.articles+' online article '+(counts.articles===1?'body':'bodies')+' · '+full.ledger.onlineWords+' / '+count+' words in successful phrase searches'));
 }catch(error){
  problem(error);
  if(item&&!valid&&!existing){await discard(item.id).catch(()=>{});activeId=null;hint('retained');}
  message(t('Choose another document to try again.','دوسری فائل منتخب کریں۔'));
 }finally{
  engine.stop();working=false;unlock?.();background.checked=false;setOptions();void refreshHistory();
  if(!current){$('pick').textContent='Choose file';$('formats').textContent='PDF, DOCX, TXT, ODT or RTF · Up to 26 MB';}
 }
}
async function download(key,mode){
 const entry=current;
 if(!entry?.[mode])return;
 downloading++;setOptions();
 const node=$(key),title=$(key+'-title'),before=title.textContent;
 node.disabled=true;
 title.textContent=t('Preparing PDF…','پی ڈی ایف تیار ہو رہی ہے۔');
 notice.hidden=true;
 if(!working)fileControl.disabled=true;
 try{
  const {buildPDF}=await import('./download-pdf.mjs?v=1.19.0');
  const report=entry[mode];
  const bytes=await buildPDF(report,lang,{
   onWordPage:(i,n)=>{title.textContent='Rendering Word page '+i+' / '+n;},
   onWordError:e=>{problem('Word page rendering failed. The PDF includes extracted text. Use the Word copy for the original layout. '+e.message);}
  },undefined,entry.input);
  saveCopy(bytes,report,'pdf');
 }catch(error){problem(error);}
 finally{
  if(entry===current){node.disabled=false;title.textContent=before;}
  downloading--;setOptions();
 }
}
fileControl.addEventListener('change',()=>{const file=fileControl.files[0];fileControl.value='';run(file);});
$('sim').addEventListener('click',()=>download('sim','similarity'));
$('ai').addEventListener('click',()=>download('ai','ai'));
function invalidate(){
 if(!current||working)return;
 // A change from excluded to included requires new public queries. Require
 // explicit file selection again rather than sending anything automatically.
 clearReport();
 $('sim').disabled=$('ai').disabled=true;
 $('pick').textContent='Choose file';
 caption('sim','Matched sources and passages');caption('ai','English writing analysis');
 message('Choose your file again to apply this setting.');
}
exclude.addEventListener('change',invalidate);
for(const id of ['post-link','post-text','press-links'])$(id).addEventListener('input',invalidate);
const registration='serviceWorker' in navigator&&!window.PakNative?
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>null):null;
async function offlinePack(action,progress){
 const reg=await registration;
 if(!reg)throw Error('Open the HTTPS website in a browser with service workers enabled.');
 const sw=await Promise.race([navigator.serviceWorker.ready.then(r=>r.active),new Promise(resolve=>setTimeout(resolve,60000))]);
 if(!sw)throw Error('The download is still preparing. Check your connection and reopen Offline access.');
 return new Promise((resolve,reject)=>{
  const ch=new MessageChannel();
  let timeout;
  const reset=()=>{clearTimeout(timeout);timeout=setTimeout(()=>{ch.port1.close();reject(Error('Refresh this page while online and try again.'));},90000);};
  ch.port1.onmessage=({data})=>{
   if(data.progress){progress(data);reset();return;}
   clearTimeout(timeout);ch.port1.close();
   if(data.error||data.version!=='1.19.0')reject(Error('Reconnect and refresh to finish this update.'));
   else resolve(data);
  };
  reset();sw.postMessage({action},[ch.port2]);
 });
}
portal=initPortal({report:()=>current?.similarity,refresh:refreshHistory,pack:offlinePack,problem,
 local:()=>chooseOffline(true),defaults:s=>{if(!working&&!current&&!touched){exclude.checked=s.exclude;retention.value=String(s.days);setOptions();}}});
message('');setOptions();void resumeOnReturn();
