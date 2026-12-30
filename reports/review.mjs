// Switch the protected reader between its existing source inspector and
// the passage classifications used by the AI PDF. No second scan is run.
export function reader({similarity,show,format,breakdown,limited,words,pageOf}){
 const el=id=>document.getElementById(id);
 const sim=el('pcSimTab'),ai=el('pcAITab'),list=el('matches'),hint=document.querySelector('.match-hint'),heading=document.querySelector('.src-title h3');
 const originalHint=hint.textContent;
 let latest,preliminary=true,report,active=false,rows=[];
 function tab(value){
  active=value;document.body.classList.toggle('pc-reading-ai',value);
  ai.setAttribute('aria-pressed',String(value));sim.setAttribute('aria-pressed',String(!value));
  heading.textContent=value?'Screened passages':'Match overview';
  hint.textContent=value?'Cyan marks AI-like patterns. Review the text and drafts before drawing conclusions.':originalHint;
 }
 const label={ai_signal:'AI-like',uncertain:'Inconclusive',low_signal:'Low signal'};
 function select(index,jump=true){
  if(!active||!rows[index])return;
  const selected=list.children[index];
  list.querySelector('.selected')?.classList.remove('selected');
  selected.classList.add('selected');
  if(jump)show(report,rows,index);
  else selected.scrollIntoView({block:'nearest'});
 }
 function draw(){
  if(!report?.ai)return;
  tab(true);const value=report.ai,data=breakdown(value);
  const score=data?.rate;
  el('score').textContent=score==null?'—':format(score);
  el('score').parentElement.style.setProperty('--angle',((score||0)*3.6)+'deg');
  el('score-label').textContent=score==null?'No AI percentage':'AI-like writing';
  el('score-note').textContent=data?value.flaggedWords.toLocaleString('en-US')+' of '+value.screenedWords.toLocaleString('en-US')+' screened words flagged':'English prose screening';
  list.replaceChildren();rows=data?value.passages:[];
  el('match-total').textContent=rows.length;
  const info=el('pcAIInfo');info.replaceChildren();
  if(!data){
   const p=document.createElement('p');p.className='source-empty';p.textContent=value.reason||'There was not enough eligible English text to assign a score.';list.append(p);
  }else{
   for(const row of data.rows){
    const stat=document.createElement('span');stat.dataset.band=row.band;
    stat.textContent=label[row.band]+' · '+row.blocks;info.append(stat);
   }
   for(const [index,row] of rows.entries()){
    const button=document.createElement('button');button.type='button';button.className='pc-passage';button.dataset.band=row.band;
    const page=pageOf(row.start),title=document.createElement('strong'),excerpt=document.createElement('span');
    title.textContent=(index+1)+'. '+label[row.band]+' · '+row.words+' words'+(page?' · p. '+page:'');
    excerpt.textContent=words(row.start,Math.min(row.end,row.start+160)).trim();excerpt.dir='auto';
    button.append(title,excerpt);button.onclick=()=>select(index);list.append(button);
   }
  }
  show(report,rows,-1);
 }
 const reset=()=>{
  latest=report=null;preliminary=true;rows=[];ai.disabled=true;tab(false);
  sim.textContent='Similarity';ai.textContent='AI writing';el('pcAIInfo').replaceChildren();
 };
 sim.onclick=()=>{if(active){tab(false);similarity(latest,preliminary)}};
 ai.onclick=()=>{if(!active)draw()};
 reset();
 return {
  reset,select,
  results(result,partial=false){
   latest=result;preliminary=partial;
   const value=result?.similarity;
   sim.textContent='Similarity'+(!partial&&value&&!limited(value)?'  '+format(value.similarity):'');
   if(!active)similarity(result,partial);
  },
  ai(value){
   if(!value?.ai)return;
   report=value;ai.disabled=false;
   const pct=breakdown(value.ai)?.rate;
   ai.textContent='AI writing'+(pct!=null?'  '+format(pct):'');
   if(active)draw();
  }
 };
}
