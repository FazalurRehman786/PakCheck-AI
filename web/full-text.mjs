import {addUrduAnchors,hasUrduAnchor} from './urdu-match.mjs?v=1.19.0';
// The full pass works in offsets of the *same* normalized tokens used to score.
// Query terms stay in memory and never go in the saved coverage ledger.
import {pmcPass} from './sources.mjs?v=1.19.0';
import {tokenize} from './engine.mjs?v=1.19.0';
import {distinct} from './academic.mjs?v=1.19.0';
import {ncbiPass,metadataOnly} from './article-search.mjs?v=1.19.0';
import {plosBodySearch,sourceKey} from './public-web.mjs?v=1.19.0';

const WIDTH=5, STRIDE=4;
const BLOCK=/(?:\b(?:student[ \t]*(?:id|number)|roll[ \t]*(?:no|number)|reg(?:istration)?[ \t]*(?:no|number)|passport|CNIC|password|api[ _-]?key|submitted by|supervised by|supervisor)\b|نگران|رول نمبر|شناختی کارڈ|پاس ورڈ|فون نمبر|ای میل|طالب علم|محقق|رجسٹریشن نمبر|(?:\b(?:name|student|author|token|secret|e-?mail|phone|tel|address)|نام)[ \t]*[:：#=])/iu;
const IDENTIFIER=/[^\s@＠]{0,150}[@＠][^\s@＠]*|(?:\p{Nd}[ \t().+-]{0,4}){7,}/gu;
const LINK=/(?:https?:\/\/|www\.)[^\s<>"“”]+|(?:\bdoi:[ \t]*)?10\.\d{4,9}\/[-._;()/:a-z0-9]+/giu;

// Filtering is a precaution, never a promise to anonymize. Preserve line
// breaks and UTF-16 offsets so a blocked line cannot shift the next window.
// Explicit fields copied from the opening page. Never infer an author from
// the filename, the editor's account name, or an unlabelled first line.
const fieldLine=/^[ \t]*(?:student name|submitted by|author|prepared by|institution|university|course(?: title)?|assignment(?: title)?|طالب علم|نام|محقق|جامعہ|عنوان|کورس)[ \t]*[:：][ \t]*/iu;
export function coverFields(text){
 const result={};
 for(const line of text.slice(0,3500).split('\f')[0].split(/\r?\n/u).slice(0,42)){
  const clean=line.normalize('NFKC');
  const match=fieldLine.exec(clean);
  if(!match)continue;
  const value=clean.slice(match[0].length).trim().replace(/\s+/gu,' ');
  if(value.length<2||value.length>120||/[@＠<>]|https?:|\p{Nd}{5}/iu.test(value))continue;
  const label=match[0].trim();
  const key=/^(student|submitted|author|prepared|طالب علم|نام|محقق)/iu.test(label)?'author':
    /^(course|کورس)/iu.test(label)?'course':
    /^(institution|university|جامعہ)/iu.test(label)?'school':'title';
  if(key==='author'&&(/\p{Nd}/u.test(value)||value.split(' ').length>9))continue;
  if(!result[key])result[key]=value;
 }
 return result;
}
export function safeLines(text){
 return text.replace(/[^\r\n\f]+/gu,line=>{
  const plain=line.normalize('NFKC');
  if(BLOCK.test(plain)||fieldLine.test(plain))return ' '.repeat(line.length);
  if(!/[@＠]|\p{Nd}/u.test(plain))return line;
  const masked=line.replace(IDENTIFIER,x=>' '.repeat(x.length));
  if(/[@＠]/.test(masked.normalize('NFKC')))return ' '.repeat(line.length);
  return masked;
 });
}
export function planFullText(text,clean=safeLines(text)){
 const ts=tokenize(text), words=ts.length, ranges=new Map();
 const safe=clean.replace(LINK,x=>' '.repeat(x.length));
 const masked=new Uint8Array(words);
 let protectedWords=0,shortWords=0;
 for(let i=0;i<words;i++){
  const t=ts[i];
  if(safe.slice(t.start,t.end)!==text.slice(t.start,t.end)||t.word.length>48||
     !/^[\p{L}\p{M}\p{Nd}]+$/u.test(t.word)||/\d{5}/u.test(t.word)||
     (t.word.length>18&&/\d/u.test(t.word))||encodeURIComponent(t.word).length>210){
   masked[i]=1;protectedWords++;
  }
 }
 function add(at){
  const phrase=ts.slice(at,at+WIDTH).map(x=>x.word).join(' ');
  if(!ranges.has(phrase))ranges.set(phrase,[]);
  ranges.get(phrase).push(at);
 }
 for(let i=0;i<words;){
  if(masked[i]){i++;continue;}
  const start=i;
  while(i<words&&!masked[i])i++;
  if(i-start<WIDTH){shortWords+=i-start;continue;}
  // Each eligible eight-word span contains at least one complete query.
  for(let at=start;at<i-WIDTH;at+=STRIDE)add(at);
  add(i-WIDTH);
 }
 const phrases=[...ranges.keys()],batches=[];
 let items=[],cost=0;
 for(const phrase of phrases){
  // Bound the encoded URL, including Urdu and field names. No term sampling.
  const size=encodeURIComponent(phrase).length+40;
  if(items.length&&(cost+size>1590||items.length===16)){batches.push(items);items=[];cost=0;}
  items.push(phrase);cost+=size;
 }
 if(items.length)batches.push(items);
 return {words,protectedWords,shortWords,eligible:words-protectedWords-shortWords,phrases,ranges,batches};
}

export const providers=(pmc=ncbiPass())=>[
 {name:'PubMed Central · NCBI',lookup:pmc},
 {name:'PLOS',lookup:plosBodySearch},
 {name:'Europe PMC · phrases',lookup:pmcPass()}
];
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));

// Three runs with at least 15 words include at least one five-word anchor. Keep only those
// candidate bodies, so a long scan doesn't retain thousands of unrelated texts.
function prefilter(text,minimum){
 const tokens=tokenize(text);
 function key(list,i){
  let k=list[i].word;
  for(let j=1;j<minimum;j++)k+=' '+list[i+j].word;
  return k;
 }
 const keys=new Set();
 addUrduAnchors(keys,tokens);
 for(let i=0;i<=tokens.length-minimum;i++)keys.add(key(tokens,i));
 return body=>{
  const list=tokenize(body);
  for(let i=0;i<=list.length-minimum;i++)if(keys.has(key(list,i)))return true;
  return hasUrduAnchor(keys,list);
 };
}

// Common phrases can crowd a more distinctive result off page one. Retry
// only previously submitted phrases that are absent from the returned text.
// No extra wording is disclosed. Never follow arbitrary result URLs.
export function refineQuery(group,sources){
 if(group.length<2)return [];
 const terms=new Set(group);
 for(const s of sources){
  const ts=tokenize(s.text||'');
  for(let i=0;i+5<=ts.length&&terms.size;i++){
    const row=ts[i].word+' '+ts[i+1].word+' '+ts[i+2].word+' '+ts[i+3].word+' '+ts[i+4].word;
    terms.delete(row);
  }
  if(!terms.size)break;
 }
 const weight=p=>p.split(' ').reduce((n,w)=>n+Math.min(w.length,10)**1.3,0);
 return [...terms].sort((a,b)=>weight(b)-weight(a)).slice(0,Math.min(4,Math.ceil(group.length/2)));
}

// Put distinctive windows in a short first request, isolated from generic
// phrases. All original windows remain in the plan, each exactly once.
// Rotate the rest across the providers to give later pages an early turn.
export function prioritize(plan){
 if(plan.phrases.length<7)return plan;
 const selected=[];
 let cost=0;
 for(const p of refineQuery(plan.phrases,[])){
  const size=encodeURIComponent(p).length+40;
  if(cost+size>1590)continue;
  selected.push(p);cost+=size;
 }
 if(!selected.length)return plan;
 const remainder=plan.batches.map(b=>b.filter(p=>!selected.includes(p))).filter(b=>b.length);
 return {...plan,batches:[selected,...remainder],priority:true};
}

export async function searchFullText(text,plan,progress=()=>{},routes=providers(),interval=1150,checkpoint=null){
 const {words,eligible,protectedWords,shortWords,batches,phrases,ranges}=plan;
 const total=batches.length*routes.length;
 const ledger={words,eligible,protectedWords,shortWords,phrases:phrases.length,
   total,attempted:0,successful:0,submittedWords:0,onlineWords:0,done:0,refinements:0,refined:0,articleBodies:0};
 const sent=new Uint8Array(words),received=new Uint8Array(words);
 function union(batch,marks){
  let count=0;
  for(const p of batch)for(const start of ranges.get(p)){
   for(let i=start;i<start+WIDTH;i++)if(!marks[i]){count++;marks[i]=1;}
  }
  return count;
 }
 const notify=()=>progress({...ledger});
 notify();
 if(!total)return {rows:[],ledger};
 const qualifies=prefilter(text,5);
 const articles=new Set();
 const rows=await Promise.all(routes.map(async({name,lookup},lane)=>{
  const row={provider:name,fullPass:true,attempted:0,completed:0,
    batches:batches.length,sources:[],screened:0,records:0,state:'unavailable'};
  const seen=new Set(),bodies=new Set(),leads=new Set();
  row.refinements=0;row.refined=0;
  function collect(reply){
   const added=[];
   for(const key of reply.articleKeys||[]){seen.add(key);bodies.add(key);articles.add(key);}
   ledger.articleBodies=articles.size;
   row.records+=reply.records??reply.sources.length;
   if(reply.bodyRequests!==undefined){
     row.bodyRequests=(row.bodyRequests||0)+reply.bodyRequests;
     row.downloaded=(row.downloaded||0)+(reply.downloaded||0);
     row.limited=(row.limited||0)+(reply.limited||0);
     if(reply.bodyError)row.bodyError=reply.bodyError;
   }
   for(const source of reply.sources){
    if(!source.text||source.text.length<20)continue;
    const id=sourceKey(source);
    if(!id)continue;
    if(metadataOnly(source)){leads.add(id);continue;}
    if(source.bodyVerified){bodies.add(id);articles.add(id);ledger.articleBodies=articles.size;}
    seen.add(id);
    if(qualifies(source.text)){row.sources.push(source);added.push(source);}
   }
   row.screened=seen.size;
   return added;
  }
  let consecutive=0,next=0;
  // Offset each catalog so an interrupted search has looked beyond page 1.
  // Run unscheduled groups immediately. Reserve server groups until their
  // replies arrive, then retry only the unavailable ones in this browser.
  const first=plan.priority?1:0,remaining=batches.length-first;
  const direct=[],queued=[];
  for(let i=0;i<batches.length;i++){
   const index=i<first?0:first+(i-first+Math.floor(lane*remaining/routes.length))%remaining;
   (checkpoint?.isReserved?.(index)?queued:direct).push(index);
  }
  for(const index of direct.concat(queued)){
   if(globalThis.navigator?.onLine===false)break;
   const group=batches[index];
   const cached=await checkpoint?.lookup(lane,index);
   if(!cached&&next>Date.now())await pause(next-Date.now());
   if(!cached)next=Date.now()+interval;
   ledger.attempted++;row.attempted++;
   ledger.submittedWords+=union(group,sent);
   let reply;
   try{
    reply=cached||await lookup(group);
    if(!Array.isArray(reply?.sources))throw Error('Invalid provider response');
   }catch(e){
    row.lastError=e.status?'HTTP '+e.status:'unavailable';
    ledger.done++;notify();
    if([401,403,429].includes(e.status)||++consecutive>=2)break;
    continue;
   }
   consecutive=0;
   ledger.onlineWords+=union(group,received);
   row.completed++;ledger.successful++;
   const added=collect(reply);
   const focus=reply.focus??(reply.more?refineQuery(group,reply.sources):[]);
   if(checkpoint&&!cached&&!reply.bodyError){
    const articleKeys=reply.sources.filter(s=>s.bodyVerified).map(sourceKey);
    await checkpoint.save('online:'+lane+':'+index,{...reply,sources:added,articleKeys,focus});
   }
   let stop=false;
   if(focus.length&&globalThis.navigator?.onLine!==false){
    if(next>Date.now())await pause(next-Date.now());
    if(globalThis.navigator?.onLine!==false){
     next=Date.now()+interval;
     row.refinements++;ledger.refinements++;
     try{
      const key='focus:'+lane+':'+index;
      const previous=await checkpoint?.read(key);
      const extra=previous||await lookup(focus);
      if(!Array.isArray(extra?.sources))throw Error('Invalid refinement response');
      const narrowed=collect(extra);
      if(checkpoint&&!previous&&!extra.bodyError)await checkpoint.save(key,{...extra,sources:narrowed,articleKeys:extra.sources.filter(s=>s.bodyVerified).map(sourceKey)});
      row.refined++;ledger.refined++;
     }catch(e){
      stop=[401,403,429].includes(e.status);
      row.lastError=e.status?'HTTP '+e.status:'unavailable';
     }
    }
   }
   ledger.done++;notify();
   if(stop)break;
  }
  ledger.done+=row.batches-row.attempted;
  notify();
  row.state=row.completed===row.batches&&row.refinements===row.refined?'searched':row.completed?'partly searched':row.lastError||'unavailable';
  row.leads=leads.size;
  row.articleKeys=[...bodies];
  if(row.bodyError&&row.state==='searched')row.state='partly searched';
  row.sources=distinct([row]);
  return row;
 }));
 return {rows,ledger};
}

