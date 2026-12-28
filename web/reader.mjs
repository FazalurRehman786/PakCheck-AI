import {highlights,matchRanges,overlapping,percentage,limitedScope,sourceColor} from './markings.mjs?v=1.18.0';
import {safeUrl} from './sources.mjs?v=1.18.0';

// Text sections preserve every offset, including spaces, newlines and surrogate pairs.
export function sections(text,size=2300){
 const list=[];
 for(let start=0;start<text.length;){
  let end=Math.min(start+size,text.length);
  if(end<text.length){
   const min=start+size*.62;
   for(const sep of ['\n',' ']){
    const cut=text.lastIndexOf(sep,end-1);
    if(cut>=min){end=cut+1;break;}
   }
   if(/[\uD800-\uDBFF]/.test(text[end-1]))end++;
  }
  list.push({start,end});start=end;
 }
 return list;
}
const $=id=>document.getElementById(id);
function add(root,tag,value,cls){
 const node=document.createElement(tag);
 if(cls)node.className=cls;
 if(value!=null)node.textContent=value;
 root.append(node);return node;
}
export function createReader(){
 const view=$('viewport'),sheet=$('sheet'),list=$('matches'),zoom=$('fit'),current=$('page-number'),toggle=$('switch-view');
 let model,report,focusOffset=-1,marks=[],ranges=[],mode='text',page=0,mult=1,serial=0,render=0,selected=0,pdf,word;
 const numPages=()=>mode==='docx'?word?.pageCount||1:ranges.length;
 const release=()=>{if(pdf)void pdf.destroy().catch(()=>{});pdf=null;if(word)word.destroy();word=null;};
 function close(){
  serial++;render++;release();model=report=null;marks=[];ranges=[];page=selected=0;mult=1;mode='text';
  sheet.replaceChildren();list.replaceChildren();
  $('desk').hidden=$('work').hidden=$('new-file').hidden=true;
  $('setup').hidden=false;document.body.classList.remove('reading-mode');
 }
 function controls(){
  const total=numPages();page=Math.max(0,Math.min(page,total-1));
  current.value=page+1;current.max=total;$('page-total').textContent='of '+total;
  $('page-kind').textContent=mode==='text'&&!model.layout?.length?'Section':'Page';
  $('back-pg').disabled=page===0;$('next-pg').disabled=page===total-1;
  $('grow').disabled=mult>=2.5;$('shrink').disabled=mult<=.65;zoom.textContent=Math.round(mult*100)+'%';
  toggle.hidden=!pdf&&!word;toggle.textContent=mode==='text'?'Page view':'Text view';
 }
 function mark(node,m){
  node.dataset.source=String(m.number);
  if(m.start<=focusOffset&&focusOffset<m.end)node.dataset.target='true';node.style.setProperty('--tint',m.tint);node.style.setProperty('--ink',m.ink);
  node.classList.toggle('chosen',selected===m.number);node.title='Source '+m.number;
 }
 function plain(container){
  const {start,end}=ranges[page],text=model.text;
  container.className='text-sheet';
  container.style.fontSize=(mult*16)+'px';
  const block=add(container,'div');block.dir='auto';
  const part=text.slice(start,end);if(/[\p{Script=Arabic}]/u.test(part))block.lang='ur';
  let pos=start;
  for(const m of overlapping(marks,start,end)){
   const a=Math.max(start,m.start),b=Math.min(m.end,end);
   if(a>pos)block.append(text.slice(pos,a));
   mark(add(block,'mark',text.slice(a,b)),m);pos=b;
  }
  block.append(text.slice(pos,end));
 }
 async function draw(jump=false){
  if(!model)return;
  const ticket=++render;controls();
  const layer=document.createElement('div');
  layer.className='printed';
  try{
   if(mode==='text')plain(layer);
   else{
    const canvas=add(layer,'canvas');canvas.setAttribute('aria-label','Document page '+(page+1)+'. For readable text, choose Text view.');
    const w=Math.max(260,Math.min(880,view.clientWidth-36))*mult;
    if(mode==='pdf'){
     const pg=await pdf.getPage(page+1);
     if(ticket!==render)return;
     const raw=pg.getViewport({scale:1});
     const scale=Math.min(2*w/raw.width,3150/Math.max(raw.width,raw.height));
     const vp=pg.getViewport({scale});canvas.width=Math.ceil(vp.width);canvas.height=Math.ceil(vp.height);
     const ctx=canvas.getContext('2d');
     await pg.render({canvasContext:ctx,viewport:vp}).promise;
     if(ticket!==render)return;
     const {markedRectangles}=await import('./pdf-markup.mjs?v=1.18.0');
     if(ticket!==render)return;
     const measure=document.createElement('canvas').getContext('2d');
     for(const box of markedRectangles(ranges[page],marks,model.text,measure)){
      const {x,y,width,height,angle}=box,dx=Math.cos(angle),dy=Math.sin(angle);
      const [a,b]=vp.convertToViewportPoint(x,y),[c,d]=vp.convertToViewportPoint(x+width*dx-height*dy,y+width*dy+height*dx);
      const rect=add(layer,'span',null,'overlay');mark(rect,box.mark);
      Object.assign(rect.style,{left:100*Math.min(a,c)/vp.width+'%',top:100*Math.min(b,d)/vp.height+'%',width:100*Math.abs(a-c)/vp.width+'%',height:100*Math.abs(b-d)/vp.height+'%'});
     }
    }else{
     const size=word.pageSize(page);
     if(!(size.widthPt>0&&size.heightPt>0&&size.heightPt/size.widthPt<10))throw Error();
     await word.renderPage(canvas,page,{width:Math.round(w),dpr:Math.min(2,3150/(w*Math.max(1,size.heightPt/size.widthPt)))});
    }
   }
  }catch{
   if(ticket!==render)return;
   mode='text';page=Math.min(page,ranges.length-1);controls();layer.replaceChildren();plain(layer);
  }
  if(ticket!==render)return;
  sheet.style.width=mult*100+'%';sheet.replaceChildren(layer);
  view.scrollTo(0,0);
  if(jump){
   const target=sheet.querySelector('[data-target]')||sheet.querySelector('.chosen');
   if(target)view.scrollTop=Math.max(0,target.getBoundingClientRect().top-view.getBoundingClientRect().top-80);
   if(window.innerWidth<810)view.scrollIntoView({block:'nearest',behavior:'smooth'});
  }
 }
 function go(n){if(!model)return;page=n;void draw();}
 $('back-pg').onclick=()=>go(page-1);$('next-pg').onclick=()=>go(page+1);
 current.onchange=()=>go(Math.round(Number(current.value)||1)-1);current.onkeydown=e=>{if(e.key==='Enter')current.blur();};
 function resize(n){mult=Math.max(.65,Math.min(2.5,+n.toFixed(2)));void draw();}
 $('grow').onclick=()=>resize(mult+.2);$('shrink').onclick=()=>resize(mult-.2);zoom.onclick=()=>resize(1);
 toggle.onclick=()=>{mode=mode==='text'?(pdf?'pdf':'docx'):'text';void draw();};
 function select(no,jump=true,idx=0){
  const src=report?.similarity?.sources?.[no-1];if(!src)return;
  selected=no;
  for(const row of list.children)row.classList.toggle('selected',Number(row.dataset.item)===no);
  if(!jump){list.querySelector('.selected')?.scrollIntoView({block:'nearest'});return;}
  const hits=matchRanges(src),start=hits[idx]?.[0];
  if(start==null)return;
  focusOffset=start;
  const pg=ranges.findIndex(p=>p.start<=start&&p.end>start);
  if(pg<0)return;
  if(mode==='docx')mode='text';
  // When a passage belongs to two sources, selecting one brings its colour forward.
  const spans=hits.map(([start,end])=>({start,end,number:no,...sourceColor(no)})).sort((a,b)=>a.start-b.start);
  marks=highlights(report);
  const full=marks;
  marks=full.flatMap(m=>{
   const cuts=overlapping(spans,m.start,m.end),out=[];let cur=m.start;
   for(const h of cuts){
    const start=Math.max(cur,h.start),end=Math.min(m.end,h.end);
    if(end<=start)continue;
    if(start>cur)out.push({...m,start:cur,end:start});
    out.push({...h,start,end});cur=end;
   }
   if(cur<m.end)out.push({...m,start:cur});return out;
  });
  page=pg;void draw(true);
 }
 sheet.onclick=e=>{const m=e.target.closest('[data-source]');if(m)select(+m.dataset.source,false);};
 async function original(key,entry,marked){
  try{
   if(entry.file.name.toLowerCase().endsWith('.pdf')&&entry.layout?.length){
    const mod=await import('./assets/vendor/pdf.mjs');
    mod.GlobalWorkerOptions.workerSrc=new URL('./assets/vendor/pdf.worker.mjs',import.meta.url).href;
    const doc=await mod.getDocument({data:new Uint8Array(await entry.file.arrayBuffer()),isEvalSupported:false,disableFontFace:false,useSystemFonts:true,useWasm:false,maxImageSize:20000000}).promise;
    if(key!==serial){await doc.destroy();return;}
    pdf=doc;if(!selected)mode='pdf';
   }else if(entry.file.name.toLowerCase().endsWith('.docx')){
    const {openWord}=await import('./office-pages.mjs?v=1.18.0');
    const doc=await openWord(marked,entry);
    if(key!==serial){doc.destroy();return;}
    if(word)word.destroy();
    word=doc;if(!selected&&(!marked||mode==='docx'||toggle.hidden))mode='docx';
   }else return;
   void draw();
  }catch{if(key===serial){mode='text';void draw();}}
 }
 function open(input,count){
  close();model=input;
  $('setup').hidden=true;$('work').hidden=$('desk').hidden=$('new-file').hidden=false;
  document.body.classList.add('reading-mode');
  $('file-name').textContent=input.file.name;
  const ext=input.file.name.split('.').pop().toUpperCase();
  $('file-meta').textContent=ext+' · '+count.toLocaleString('en-US')+' words'+(ext==='DOCX'?' · Word preview may reflow':'');
  ranges=input.layout?.length?input.layout:sections(input.text);
  results(null,true);void original(serial,input,null);
  window.scrollTo(0,0);
 }
 function results(value,interim=false){
  if(!model)return;
  report=value;focusOffset=-1;selected=0;marks=report?highlights(report):[];
  const sim=report?.similarity,visible=sim&&!limitedScope(sim)&&(!interim||sim.exactWords>0);
  $('score').textContent=visible?percentage(sim.similarity):'—';
  $('score').parentElement.style.setProperty('--angle',(visible?Math.min(100,sim.similarity):0)*3.6+'deg');
  $('score-label').textContent=interim?(visible?'Preliminary similarity':'Searching sources'):'Overall similarity';
  $('score-note').textContent=visible?sim.exactWords.toLocaleString('en-US')+' of '+sim.considered.toLocaleString('en-US')+' words matched':interim?'Your document is ready to read.':'Limited comparison evidence';
  list.replaceChildren();
  for(const [i,src] of (sim?.sources||[]).entries()){
   if(!src.exactWords)continue;
   const row=add(list,'div',null,'source-row'),n=i+1;
   row.dataset.item=n;row.style.setProperty('--ink',sourceColor(n).ink);
   const button=add(row,'button',null,'go-source');button.type='button';
   add(button,'b',n);const info=add(button,'span');
   const title=add(info,'strong',src.title||src.provider||'Comparison text');title.dir='auto';
   if(/[\p{Script=Arabic}]/u.test(title.textContent))title.lang='ur';
   add(info,'small',(src.provider||'Source')+' · '+src.exactWords+' words');
   add(button,'em',percentage(src.percent));
   button.onclick=()=>select(n);
   const detail=add(row,'div',null,'row-detail');
   const href=safeUrl(src.url);
   if(href){const a=add(detail,'a','Open source ↗');a.href=href;a.target='_blank';a.rel='noopener noreferrer';}
   const hits=matchRanges(src);
   if(hits.length>1){
    let pos=0;
    const next=add(detail,'button','Next passage (1/'+hits.length+')');
    next.onclick=()=>{pos=(pos+1)%hits.length;select(n,true,pos);next.textContent='Next passage ('+(pos+1)+'/'+hits.length+')';};
   }
  }
  $('match-total').textContent=list.childElementCount;
  if(!list.childElementCount)add(list,'p',interim?'Verified matches will appear here.':visible?'No matching passages in the sources checked.':'No confirmed source matches.','source-empty');
  void draw();
  if(report&&sim?.exactWords&&model.file.name.toLowerCase().endsWith('.docx'))void original(++serial,model,report);
 }
 return {open,close,results};
}
