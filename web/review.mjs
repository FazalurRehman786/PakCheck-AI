import {sourceColor,percentage,limitedScope} from './markings.mjs?v=1.19.0';
import {safeUrl} from './sources.mjs?v=1.19.0';
import {kindNames,sourceKind,KINDS,groupNames} from './audit.mjs?v=1.19.0';

function el(tag,parent,value,css){
 const item=document.createElement(tag);
 if(css)item.className=css;
 if(value!=null)item.textContent=String(value);
 parent.append(item);
 return item;
}
function passage(parent,head,text){
 const block=el('div',parent);
 el('strong',block,head);
 const p=el('p',block,text);
 p.dir='auto';
 if(/\p{Script=Arabic}/u.test(text))p.lang='ur';
}
export function showReview(section,sim,counts,coverage){
 section.replaceChildren();
 const scope=limitedScope(sim);
 const title=el('div',section,null,'summaryline');
 el('h2',title,'Similarity overview');
 el('strong',title,scope?'Limited evidence':percentage(sim.similarity));
 const matches=sim.sources.filter(s=>s.exactWords);
 el('p',section,scope?'There was too little comparable text to report overall similarity.':
   sim.exactWords+' of '+sim.considered+' words matched. Each word counts once, even when several sources overlap.');
 el('p',section,counts.articles+' online article '+(counts.articles===1?'body':'bodies')+' checked. Abstracts, descriptions and search snippets alone do not count.','readout');
 if(matches.length){
  const groups=el('div',section,null,'groups');
  sim.audit?.groups.forEach((g,i)=>{
   const cell=el('div',groups);
   el('b',cell,groupNames.en[i]);
   el('span',cell,percentage(100*g.words/sim.considered)+' · '+g.words+' words');
  });
  el('p',section,'These labels use nearby citations and quotation marks. Review the context before drawing conclusions.','readout');
  el('h3',section,'Matched sources ('+matches.length+')');
 }
 const list=el('div',section,null,'matched');
 for(const [i,s] of sim.sources.entries()){
  if(!s.exactWords)continue;
  const entry=el('details',list);
  const summary=el('summary',entry);
  const number=el('b',summary,i+1);
  number.style.backgroundColor=sourceColor(i+1).ink;
  const text=el('span',summary,s.title||s.url||s.provider);
  text.dir='auto';
  el('strong',summary,percentage(s.percent));
  entry.addEventListener('toggle',()=>{
    if(!entry.open||entry.childElementCount!==1)return;
    const body=el('div',entry,null,'twotexts');
    el('p',body,[s.indexVerified?'SHA-256 verified · live article unavailable':s.bodyVerified?'Article body':kindNames.en[KINDS.indexOf(sourceKind(s))],s.provider,s.year,s.authors?.slice(0,4).join(', '),s.exactWords+' words'].filter(Boolean).join(' · '));
    if(safeUrl(s.url)){
      const a=el('a',body,s.provided?'Open supplied link':'Open source');
      a.href=safeUrl(s.url);a.rel='noopener noreferrer';a.target='_blank';
    }
    if(s.pmcid&&/^PMC\d+$/.test(s.pmcid)){
     const a=el('a',body,'Read full article');
     a.href='https://pmc.ncbi.nlm.nih.gov/articles/'+s.pmcid+'/';a.rel='noopener noreferrer';a.target='_blank';
    }
    for(const hit of [...s.exact,...(s.linked||[])].sort((a,b)=>a.start-b.start)){
      const pair=el('div',body,null,'pair');
      passage(pair,'Your document',hit.text);
      passage(pair,s.indexVerified?'Indexed words (normalized)':s.provided?'Supplied text':'Source passage',hit.sourceText);
    }
  });
 }
 const news=coverage.filter(c=>c.press);
 if(news.length){
  const details=el('details',section,null,'providers press-report');
  const checkedCount=news.reduce((n,r)=>n+r.sources,0);
  el('summary',details,'Publisher search · '+checkedCount+' source '+(checkedCount===1?'text':'texts')+' checked');
  el('p',details,'The index and public listings help locate candidates. Indexed matches verify at least ten consecutive normalized words from a previously retrieved page. Other matches require live article text. Coverage is partial.','readout');
  for(const r of news){
   const row=el('div',details);
   el('b',row,r.provider);el('span',row,[r.state,r.detail].filter(Boolean).join(' · '));
  }
 }
 const checked=el('details',section,null,'providers');
 el('summary',checked,'Search coverage');
 for(const r of coverage){
  const row=el('div',checked);
  el('b',row,r.provider);
  el('span',row,[r.state,r.sources+(r.sources===1?' text':' texts'),r.detail].filter(Boolean).join(' · '));
 }
 section.hidden=false;
}
