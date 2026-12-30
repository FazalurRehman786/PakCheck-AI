// Read-only view of PakCheck's measurement objects. Nothing here writes to the
// detector, modifies word offsets, or applies a second scoring model.
const groups=[
 ['plain','Not cited or quoted','#BB264D'],
 ['citation','Citation without quotes','#BC560F'],
 ['quotation','Quotation without citation','#866006'],
 ['both','Cited and quoted','#087161']
];
const categories={web:'Internet sources',publication:'Publications',social:'Social posts',file:'Comparison files',excerpt:'Supplied excerpts'};
const bands=[
 ['ai_signal','AI-like patterns','#006B7D','#8BEAF2'],
 ['uncertain','Inconclusive','#8F5810','#F7E5C6'],
 ['low_signal','Low signal','#476079','#DDE6EF']
];
const number=n=>Number.isFinite(n)?n.toLocaleString('en-US'):'–';
const pct=n=>!Number.isFinite(n)?'–':n>0&&n<.05?'<0.1%':Number(n.toFixed(1))+'%';
const fraction=(n,of)=>of>0&&Number.isFinite(n)?pct(100*n/of):'–';
const count=(n,word)=>number(n)+' '+word+(n===1?'':'s');
const trim=v=>String(v??'').replace(/\s+/gu,' ').trim();
const navy='#162B40',slate='#475D70',muted='#536979',faint='#D5DFE3',paper='#F2F6F8',white='#FFFFFF',teal='#006553',cyan='#006B7D';

export function insights(context){
 const {report:r,text,rect,dot,next,link,tag,palette,sourcePages,sourceKind,pageAt,original,open,split}=context;
 const S=r.similarity,G=r.ai;
 const line=(str,x,y,size=10,w=540,bold=false,c=navy,align='left',target)=>text(String(str??''),x,y,size,bold,c,w,align,target);
 const rule=(top,x=36,width=540)=>rect(x,top,width,.7,faint);
 const right=(v,x,y,size,w,bold,c,target)=>line(v,x-w,y,size,w,bold,c,'right',target);
 const small=(v,x,y,max=250,c=slate)=>line(v,x,y,8.2,max,true,c);
 const title=(v,x,y,w=252)=>line(v,x,y,13.1,w,true);
 const paired=(v,sub,x,y,w=235)=>{line(v,x,y,10.4,w,true);line(sub,x,y+14,8.7,w,false,slate)};
 const score=(label,value,caption,explain,highlight,ratio,notice,warning,sub)=>{
  small(label,36,84,295,highlight);
  line(value,36,134,43,290,true,navy);
  line(caption,36,155,11.1,292,true,highlight);
  line(explain,36,171,8.8,295,false,slate);
  rect(344,73,232,108,'#EDF5FA');rect(344,73,3,108,'#397194');
  line(notice,358,95,10.7,209,true,'#15496B');
  const lines=split(warning,202,9.3,false);
  for(const [i,v] of lines.slice(0,5).entries())line(v,358,113+i*12.2,9.3,205,false,'#29465C');
  rect(36,199,540,8,'#E6EDF0');
  if(ratio>0)rect(36,199,Math.max(1,540*Math.min(1,ratio)),8,highlight);
  line(sub,36,224,9.2,540,false,slate);
 };
 const foot=(a,b,href)=>{
  rule(682);line(a,36,700,9,540,false,slate);
  line(b,36,717,9.2,540,true,teal,'left',href);
 };
 function similarity(){
  const {exactWords,considered,audit,config={},sources=[],searched}=S;
  const matches=sources.filter(s=>s.exactWords>0);
  const unavailable=context.limited||!Number.isFinite(S.similarity)||!considered;
  const reason=context.limited==='short'?'Too few eligible words for comparison.':context.limited==='local'?'Only the local collection was available.':'No usable comparison result was returned.';
  const partial=!!r.fullSearch?.interim;
  score(partial?'PRELIMINARY SIMILARITY':S.bundledOnly?'LOCAL COLLECTION SIMILARITY':'OVERALL SIMILARITY',unavailable?'No score':pct(S.similarity),
   unavailable?'Limited comparison':number(exactWords)+' of '+number(considered)+' eligible words matched',
   unavailable?reason:count(matches.length,'matching source')+(Number.isFinite(searched)?' across '+count(searched,'text')+' compared':''),
   teal,unavailable?0:exactWords/considered,partial?'Search still running':'Review matches in context',
   partial?'The online search is incomplete. Download the final report once the check finishes.':'Similarity alone cannot establish plagiarism. Check the wording, citation and original source for each match before reaching a conclusion.',
   unavailable?'The highlighted passages, if any, are available for manual review.':'Overlapping text counts once in the overall percentage. Source percentages can overlap.');
  rule(243);title('Match groups',36,268);title('Source types',319,268);
  rect(303,259,.7,161,faint);
  const summary=audit?.groups||[];
  if(!summary.length)line('Match group details unavailable.',36,300,9.8,250,false,slate);
  groups.forEach(([key,label,color],i)=>{
   const g=summary.find(row=>row.key===key);if(!g)return;
   const y=294+i*35;
   dot(41,y-3,4.4,color);
   paired(label,count(g.runs,'passage')+'   /   '+count(g.words,'word'),54,y,189);
   right(unavailable?'–':fraction(g.words,considered),287,y,11.5,46,true,color);
  });
  const types=(audit?.categories||[]).filter(x=>x.words>0).sort((a,b)=>b.words-a.words);
  if(!types.length)line(matches.length?'Source classification unavailable.':'No matching sources to list.',319,297,9.6,253,false,slate);
  types.forEach((row,i)=>{
   const y=294+i*(types.length>=5?28:34);
   line(categories[row.key]||'Other sources',319,y,10.3,194,true);
   right(unavailable?'–':fraction(row.words,considered),576,y,11.2,57,true,teal);
   line(count(row.documents,'source')+'   /   '+count(row.words,'word'),319,y+12,8.4,252,false,slate);
  });
  line('Groups use nearby citations and quotation marks. Verify attribution in the original passage.',36,448,8.7,540,false,slate);
  rule(461);title('Integrity flags',36,485);title('Comparison settings',319,485);
  const flags=audit?.flags;
  if(flags){
   const flagged=flags.mixedAlphabetWords+flags.hiddenSeparators;
   line(flagged?count(flagged,'item')+' to review':'No flags detected',36,507,10,245,true,flagged?'#A14324':teal);
   line(count(flags.mixedAlphabetWords,'mixed-alphabet word')+'   /   '+count(flags.hiddenSeparators,'hidden separator'),36,522,8.7,264,false,slate);
  }else line('Flag data unavailable for this check.',36,507,9.4,252,false,slate);
  line('Minimum match   '+count(config.minimum??8,'word'),319,507,9.7,250,true);
  line('Bibliography '+(config.bibliography?'excluded':'included')+'   /   '+count(Math.max(0,r.words-considered),'word')+' excluded',319,522,8.6,257,false,slate);
  rule(540);title('Top sources',36,564);
  right(matches.length?'View source list  >':'View search coverage  >',576,564,9.4,210,true,teal,matches.length?'sources':'coverage');
  if(!matches.length)line(unavailable?reason:'No matches were detected in the texts compared.',36,598,10,538,false,slate);
  for(const [i,source] of matches.slice(0,3).entries()){
   const idx=sources.indexOf(source)+1,c=palette(idx),y=590+29*i;
   rect(36,y-12,22,17,c.ink);
   line(idx,36,y,9,22,true,white,'center','src'+idx);
   line(source.title||source.url||source.provider||'Source '+idx,67,y,10.1,365,true,navy,'auto','src'+idx);
   right(count(source.exactWords,'word'),501,y,8.3,67,false,slate);
   right(pct(source.percent),576,y,11.2,65,true,c.ink,'src'+idx);
  }
  foot('Each source number corresponds to the same colour in the highlighted submission.',
   'Open the submission  >','paper');
 }
 function sources(){
  const hits=[],rows=S.sources||[];
  const matchedCount=rows.filter(s=>s.exactWords>0).length;
  let y=0,first=true;
  const begin=()=>{
   next(first?'sources':null,'Top Sources',first?'Sources':null);
   small('SIMILARITY REPORT',36,82,270,teal);
   line(first?'Top sources':'Top sources continued',36,111,23,350,true);
   right(count(matchedCount,'matched source'),576,109,10.3,180,true,slate);
   line('Select a source number to visit the submission. Select Compare to see the excerpts side by side.',36,134,9.3,540,false,slate);
   line('Each source share includes overlaps. The overall score counts the same words only once.',36,148,9.3,540,false,slate);
   rect(36,164,540,24,paper);
   small('NO.',43,180,30);small('SOURCE AND EVIDENCE',81,180);right('SHARE',566,180,8.2,72,true,slate);
   y=202;first=false;
  };
  if(!rows.length)return hits;
  begin();
  for(const [i,row] of rows.entries()){
   const id=i+1,matched=row.exactWords>0,ink=matched?palette(id).ink:slate;
   const pages=sourcePages(row),to=pages.length?'pg'+pages[0]:row.ranges?.length&&r.inputFormat!=='docx'?'sourceText'+id:'paper';
   const exact=[...row.linked||[],...row.exact||[]].slice(0,12),review=(row.review||[]).slice(0,4);
   const source=trim(row.title||row.url||row.provider||'Source '+id);
   const label=matched?categories[sourceKind(row)]||'Other source':'Review only';
   const titleRows=split(source.slice(0,450),399,10.5,true).slice(0,4);
   const licence=row.provider==='Urdu Wikipedia'?['Urdu Wikipedia contributors   /   Plain-text excerpt   /   CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/']:
    row.provider?.startsWith('Global Voices')?['Global Voices   /   Plain-text excerpt   /   CC BY 3.0','https://creativecommons.org/licenses/by/3.0/']:null;
   const type=row.bodyVerified?'Article body':row.snippetOnly?'Web excerpt':row.descriptionOnly?'Description':row.abstractOnly?'Abstract':'';
   const meta=[label,type,row.provider,row.date||row.year,...(row.authors||[])].filter(Boolean).join('   /   ');
   const url=row.provider==='Urdu Wikipedia'&&row.id?.startsWith('wiki-ur-')?'https://ur.wikipedia.org/?curid='+row.id.slice(8):row.url;
   const size=65+Math.max(0,titleRows.length-1)*13+(url?13:0)+(licence?13:0);
   if(y+size>730)begin();
   tag('src'+id);
   rect(39,y-1,26,19,ink);line(id,39,y+12.5,9.7,26,true,white,'center',to);
   link(to,39,y-1,26,19);
   right(matched?pct(row.percent):'–',568,y+13,15,75,true,ink);
   right(count(row.exactWords,'word'),568,y+28,8.6,85,false,slate);
   for(const [j,t] of titleRows.entries())line(t,81,y+10+13*j,10.5,399,true,navy,'auto',to);
   let b=y+13*titleRows.length+12;
   line(meta,81,b,8.55,397,false,slate,'auto');
   if(url){b+=13;line(url,81,b,8.45,399,false,ink);open(url,81,b-9,395,12)}
   b+=14;
   const detail=[];
   if(Number.isInteger(row.primaryWords))detail.push(number(row.primaryWords)+' unique here',number(row.overlapWords)+' overlapping');
   if(pages.length)detail.push('Page'+(pages.length>1?'s ':' ')+pages.join(', '));
   if(!detail.length)detail.push(matched?'View highlighted submission':'Excluded from similarity');
   line(detail.join('   /   '),81,b,8.5,392,false,slate,'left',to);
   if(exact.length||review.length)right('Compare  >',568,b,9.2,85,true,ink,'evidence'+id);
   if(licence){b+=13;line(licence[0],81,b,8.2,395,false,teal);open(licence[1],81,b-9,375,12)}
   y+=size;rule(y-11);
   for(const hit of [...exact,...review])hits.push({n:id,hit});
  }
  return hits;
 }
 function ai(){
  const data=context.breakdown,info=context.aiInfo,passages=G.passages||[];
  const screened=!!data&&G.status==='screened',hasRate=screened&&Number.isFinite(data.rate);
  const total=G.screenedWords||0,flagged=G.flaggedWords||0;
  const outside=G.unscreenedWords??Math.max(0,(r.words||0)-total);
  const reason=G.reason||info.reason||'This check did not return a usable classification.';
  score('AI WRITING OVERVIEW',hasRate?pct(data.rate):'No score',hasRate?'of screened writing flagged as AI-like':screened?'Inconclusive screening':'Screening unavailable',
   screened?number(flagged)+' of '+count(total,'screened word')+' in flagged passages':info.finding,cyan,
   hasRate?flagged/total:0,'Human review required','The model can flag human writing and miss generated writing. Review the passages, drafts and author’s explanation before drawing conclusions.',
   screened?'The percentage covers eligible English prose. It does not measure the probability of AI authorship.':'A missing score does not mean that the document contains 0% AI writing.');
  rule(243);
  if(screened){
   title('Detection breakdown',36,270);
   right('View all passages  >',576,270,9.3,202,true,cyan,'passages');
   rect(36,286,540,24,paper);small('SIGNAL',46,302);right('PASSAGES',349,302,8.2,100,true,slate);
   right('WORDS',455,302,8.2,90,true,slate);right('SHARE',566,302,8.2,82,true,slate);
   for(const [i,[key,label,ink,fill]] of bands.entries()){
    const row=data.rows.find(x=>x.band===key),y=333+i*35;
    rect(46,y-10,14,13,fill);rect(46,y-10,2,13,ink);line(label,70,y,10.7,200,true,navy);
    right(number(row.blocks),349,y,10,100,false,slate);right(number(row.words),455,y,10,90,false,slate);
    right(fraction(row.words,total),566,y,11,80,true,ink);rule(y+12);
   }
   title('Screening coverage',36,448);
   const vals=[[total,'Words screened'],[outside,'Words outside screening'],[passages.length,'Screened passages']];
   vals.forEach(([v,k],i)=>{const x=36+184*i;line(number(v),x,481,19,163,true,navy);line(k,x,498,9.4,170,false,slate)});
   rule(517);title('Reading the highlights',36,544);
   rect(36,558,71,16,bands[0][3]);line('Cyan text',42,570,9.7,65,true,navy);
   line('marks flagged passages. Use the passage list to review each finding in context.',113,570,9.6,462,false,slate);
   line('Unmarked text may be inconclusive, low signal or outside the screening criteria.',36,588,9.6,540,false,slate);
   line(hasRate?'A low signal cannot verify human authorship.':'Some passages were inconclusive. An overall percentage was withheld.',36,606,9.6,540,true,navy);
   const pages=[...new Set(passages.filter(p=>p.band==='ai_signal').map(p=>pageAt(p.start)).filter(Boolean))];
   if(pages.length)line('Flagged submission pages    '+pages.join(', '),36,629,9.4,540,true,cyan,'pg'+pages[0]);
   if(info.model)line('Screening model    '+info.model,36,649,8.5,540,false,muted);
   if(info.benchmark)split(info.benchmark,534,8.1,false).slice(0,2).forEach((v,i)=>line(v,36,662+i*11,8.1,540,false,muted));
  }else{
   title('Why a percentage is unavailable',36,276,505);
   split(reason,516,11,false).slice(0,5).forEach((v,i)=>line(v,36,304+i*16,11,519,false,slate));
   rule(414);title('What to review',36,443);
   line('This model screens English prose. Urdu and Arabic passages need manual review.',36,472,10.4,535,false,slate);
   line('For a short or scanned paper, check that readable body text was extracted.',36,491,10.4,535,false,slate);
   line('The submitted document is included for review when its text or pages are available.',36,510,10.4,535,false,slate);
  }
  foot('Screening requires at least '+number(G.minimumProse||300)+' eligible English words. Headings and short fragments may be excluded.',
   'Open the submission  >','paper');
  if(!screened){context.seek(727);return}
  let y=0;
  const begin=first=>{
   next(first?'passages':null,'Passage Review',first?'Passages':null);
   small('AI WRITING REPORT',36,83,265,cyan);line('Passage review',36,112,23,342,true);
   right(count(passages.length,'screened passage'),576,110,10.2,185,true,slate);
   line('Passages are listed in reading order. Select a passage number to open the corresponding text.',36,137,9.3,540,false,slate);
   rule(155);y=174;
  };
  begin(true);
  for(const [idx,pass] of passages.entries()){
   const [,label,ink,fill]=bands.find(x=>x[0]===pass.band)||bands[1];
   const page=pageAt(pass.start),end=pageAt(Math.max(pass.start,pass.end-1));
   const target=page?'pg'+page:r.inputFormat==='docx'?'paper':'passText'+pass.start;
   const snippet=trim(original?.slice(pass.start,Math.min(pass.end,pass.start+1000))||G.evidence?.find(v=>v.start===pass.start)?.text);
   const lines=split(snippet||'See the submission for this passage.',470,9.6,false);
   const visible=lines.slice(0,3),height=47+visible.length*13.4;
   if(y+height>728)begin(false);
   tag('aiPassage'+pass.start);
   rect(36,y-3,37,19,ink);line(idx+1,36,y+10.5,9.6,37,true,white,'center',target);
   link(target,36,y-3,37,19);rect(85,y-3,112,19,fill);line(label,90,y+10.5,9,102,true,navy,'center');
   line(count(pass.words,'word'),209,y+10,9.45,119,true,slate);
   right(page?(page===end||!end?'Page '+page:'Pages '+page+' to '+end)+'  >':'View submission  >',576,y+10,9.2,180,true,ink,target);
   const more=lines.length>3||pass.end-pass.start>1000;
   for(const [j,v] of visible.entries())line(v+(more&&j===visible.length-1?'…':''),85,y+33+j*13.4,9.6,491,false,navy,'auto',target);
   y+=height;rule(y-14);
  }
  context.seek(y+5);
 }
 return {similarity,ai,sources};
}
