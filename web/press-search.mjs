import {tokenize,normalize} from './engine.mjs?v=1.18.0';
import {articleLink,papers,pressKeys,scrapeLinks,topicList,lookupCode,proofWidth} from './press-list.mjs?v=1.18.0';
import {gunzipSync} from './assets/vendor/fflate.mjs';

const endpoint='https://pakcheck-ai.fazal-ur-reh-4234.chatgpt.site/api/pakcheck/press';
const isUrdu=text=>/[\p{Script=Arabic}]/u.test(text);
export const names=()=>Object.values(papers).map(p=>p[0]);
export function explicitLinks(raw){
 const values=raw.trim().split(/\s+/).filter(Boolean);
 if(values.length>10)throw Error('Use up to ten direct article links.');
 return [...new Set(values.map(value=>{
  const link=articleLink(value);
  if(!link)throw Error('Use a supported public article link without tracking parameters. For another website use the text comparison below.');
  return link.url;
 }))];
}
async function request(data,ms){
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),ms);
 try{
  const response=await fetch(endpoint,{method:'POST',mode:'cors',headers:{'content-type':'text/plain;charset=UTF-8'},
   credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',signal:c.signal,body:JSON.stringify(data)});
  if(!response.ok)throw Error('Unavailable');
  return await response.json();
 }finally{clearTimeout(timer)}
}
// A stored SHA-256 digest covers exactly ten consecutive normalized words
// from a public article retrieved on the recorded date. Window order is
// retained. No raw article text or submission data is in this file.
export async function verifiedWindows(tokens,archives){
 const output=new Map();
 if(!archives.size||tokens.length<proofWidth||!globalThis.crypto?.subtle)return output;
 const keys=new Map(),catalog=[];
 for(const [url,data] of archives){
  if(!data?.title||!data.observed||!data.windows)continue;
  const raw=atob(data.windows);
  if(!raw.length||raw.length%36)continue;
  catalog.push([url,data,raw]);
  for(let i=0;i<raw.length;i+=36){
   const code=(raw.charCodeAt(i)|raw.charCodeAt(i+1)<<8|raw.charCodeAt(i+2)<<16|raw.charCodeAt(i+3)<<24)>>>0;
   if(!keys.has(code))keys.set(code,new Set());
   keys.get(code).add(raw.slice(i+4,i+36));
  }
 }
 const words=tokens.map(t=>t.word),todo=new Map(),enc=new TextEncoder(),found=new Map();
 for(let i=0;i+proofWidth<=words.length;i++){
  const value=words.slice(i,i+proofWidth).join(' ');
  const eligible=keys.get(lookupCode(value));
  if(eligible)todo.set(value,eligible);
 }
 const batch=[...todo];
 for(let i=0;i<batch.length;i+=48){
  await Promise.all(batch.slice(i,i+48).map(async([value,eligible])=>{
   const digest=await crypto.subtle.digest('SHA-256',enc.encode(value));
   const bytes=String.fromCharCode(...new Uint8Array(digest));
   if(eligible.has(bytes))found.set(bytes,value);
  }));
 }
 if(!found.size)return output;
 for(const [url,data,raw] of catalog){
  const target=articleLink(url);
  if(!target)continue;
  const runs=[];
  let last=-2;
  for(let i=0;i<raw.length;i+=36){
   const value=found.get(raw.slice(i+4,i+36));
   if(!value)continue;
   const step=data.stride||1;
   if(last+36===i&&[1,5].includes(step))runs[runs.length-1]+=' '+value.split(' ').slice(-step).join(' ');
   else runs.push(value);
   last=i;
  }
  if(!runs.length)continue;
  // Each output sequence consists only of words validated above. A gap
  // in original offsets always starts a different comparison fragment.
  const [text,...otherFragments]=[...new Set(runs)];
  output.set(url,{url,id:'press:'+url,provider:target.name+' · indexed '+data.observed,
   title:data.title,year:data.year,authors:data.authors||[],category:papers[target.key][5]==='journal'?'Journal article':'Public web article',
   indexVerified:true,observed:data.observed,text,otherFragments});
 }
 return output;
}
export function indexedHits(bytes,words,rows,archives,keys=pressKeys(words)){
 const matches=[];
 const all=JSON.parse(new TextDecoder().decode(gunzipSync(bytes)));
 for(const [url,data,archive] of all){
  const target=articleLink(url);
  if(!target||!rows[target.key])continue;
 
  rows[target.key].indexedPress++;
  const b=atob(data);let count=0;
  for(let i=0;i+3<b.length;i+=4){
   const mark=(b.charCodeAt(i)|b.charCodeAt(i+1)<<8|b.charCodeAt(i+2)<<16|b.charCodeAt(i+3)<<24)>>>0;
   if(keys.has(mark))count++;
  }
  if(archive&&(count||!archive.stride))archives?.set(url,archive);
  if(count&&papers[target.key][5]!=='journal')matches.push({url,score:count+count*150/(b.length/4+10),count});
 }
 return matches.sort((a,b)=>b.score-a.score);
}
function scorer(tokens){
 const stop=new Set('the from with have has and among more after there their than about into said were will for one pakistan also been them those that over this they when first between are was through two other would should could his her ایک میرے ہوتی یہاں تمام لیکن پہلے اس کے میں لئے لیے اور ہیں ساتھ پاکستان انہوں کرنے کریں بعد بھی نہیں تھے اپنی اپنے ہوئے والا'.split(' '));
 const dict=new Set(tokens.map(t=>t.word).filter(w=>(isUrdu(w)||/^[a-z]+$/.test(w))&&w.length>=3&&!stop.has(w)));
 const pairs=new Set();
 for(let i=1;i<tokens.length;i++){
  const a=tokens[i-1].word,b=tokens[i].word;
  if(dict.has(a)||dict.has(b))pairs.add(a+' '+b);
 }
 return item=>{
  const ts=tokenize(item.title+'\n'+(item.lead||'')).map(t=>t.word);
  const hits=new Set(ts.filter(w=>dict.has(w)));
  let two=0;
  for(let j=1;j<ts.length;j++)if(pairs.has(ts[j-1]+' '+ts[j]))two++;
  return (hits.size>=2||two)?(hits.size+two*3)/Math.sqrt(ts.length+3):0;
 };
}
async function pool(items,n,fn){
 let i=0;
 await Promise.all(Array.from({length:Math.min(items.length,n)},async()=>{
  while(i<items.length){const x=items[i++];await fn(x);}
 }));
}
// Select a predefined public subject locally. The archive service rejects
// arbitrary queries. No private sentence or unique name can be sent here.
export function archiveTopic(key,frequencies){
 let best,highest=0;
 for(const term of topicList(key)){
  const n=frequencies.get(normalize(term))||0;
  if(n>highest){highest=n;best=term;}
 }
 return best;
}
export function publisherGroups(){
 return [['en','Pakistani English newspapers and journals'],['ur','Pakistani Urdu'],['study','Religious and educational'],['world','Indian and international Urdu']].map(([tag,name])=>[name,Object.values(papers).filter(p=>(p[4]||'ur')===tag).map(p=>p[0])]);
}
export async function pressSearch(text,manual,bytes,progress=()=>{},post=request,onIndexed=()=>{}){
 const links=[...new Set([...manual,...scrapeLinks(text)])].slice(0,14);
 const tokens=tokenize(text),frequencies=new Map();
 let arabic=0,latin=0;
 for(const {word} of tokens){
  if(isUrdu(word))arabic++;
  else if(/^[a-z]+$/.test(word))latin++;
  frequencies.set(word,(frequencies.get(word)||0)+1);
 }
 const active=k=>papers[k][4]==='en'?latin>=5:arabic>=3;
 const keys=Object.keys(papers).filter(k=>active(k)||links.some(u=>articleLink(u)?.key===k));
 if(!keys.length)return [];
 const score=scorer(tokens),rows={};
 for(const k of keys)rows[k]={provider:papers[k][0],press:true,indexedPress:0,bodyRequests:0,downloaded:0,records:0,failed:0,sources:[]};
 // Start public listings before downloading and verifying the local index.
 // Group at most three fixed publisher IDs in one round trip. This carries
 // the same rate-limit cost as separate calls and includes no private text.
 let done=0,checked=0;
 const begin=Date.now(),potential=[];
 const requests=keys.filter(k=>post&&active(k)&&papers[k][3].length).map(key=>{
  const topic=archiveTopic(key,frequencies);if(topic)rows[key].topic=true;
  return topic?{key,topic}:{key};
 });
 done=keys.length-requests.length;
 const grouped=post===request?3:1,groups=[];
 for(let i=0;i<requests.length;i+=grouped)groups.push(requests.slice(i,i+grouped));
 const catalogs=pool(groups,grouped===3?6:8,async group=>{
  try{
   const ms=Math.min(group.some(o=>o.key==='jang'||o.key==='ban')?19200:11800,36000-(Date.now()-begin));
   if(ms<600){for(const {key} of group)rows[key].limited=1;return;}
   const lists=group.length===1?[await post({action:'catalog',...group[0]},ms)]:
    (await post({action:'catalogs',items:group},ms)).lists;
   for(const [i,{key,topic}] of group.entries()){
    const r=rows[key],reply=lists[i];
    if(!reply||group.length>1&&reply.key!==key){r.sections=0;continue;}
    if(topic)r.archiveOK=!!reply.archiveOK;
    r.sections=reply.ok||0;r.sectionCount=reply.total;
    const list=(reply.rows||[]).filter(a=>articleLink(a?.url)?.key===key);
    r.records=list.length;
    const choices=list.map(a=>({url:a.url,score:score(a)})).filter(a=>a.score>0).sort((a,b)=>b.score-a.score);
    const limit=key==='jang'||key==='ban'?6:3;
    if(choices.length>limit)r.limited=(r.limited||0)+choices.length-limit;
    choices.slice(0,limit).forEach((a,rank)=>potential.push({...a,key,rank}));
   }
  }catch{for(const {key} of group)rows[key].sections=0;}
  finally{done+=group.length;progress(done,keys.length,checked);}
 });
 let indexed=[];
 const archives=new Map();
 let verified=new Map();
 try{
  const pieces=await bytes({arabic,latin});
  const keys=pressKeys(tokens);
  for(const piece of (Array.isArray(pieces)?pieces:[pieces])){
   try{indexed.push(...indexedHits(piece,tokens,rows,archives,keys))}catch{}
  }
  indexed.sort((a,b)=>b.score-a.score);
 }catch{}
 try{verified=await verifiedWindows(tokens,archives)}catch{}
 onIndexed([...verified.values()]);
 const direct=[...verified.keys()].filter(url=>papers[articleLink(url).key][5]!=='journal'&&!indexed.some(hit=>hit.url===url));
 indexed.unshift(...direct.map(url=>({url})));
 const selected=new Set(links);
 const priority=indexed.slice(0,22);
 for(const {url} of indexed.slice(priority.length)){
  const r=rows[articleLink(url).key];r.limited=(r.limited||0)+1;
 }
 for(const item of priority)selected.add(item.url);
 const seen=new Set();
 async function body(url,started=begin){
  const target=articleLink(url),r=rows[target?.key];
  if(!post||!r||seen.has(url)||papers[target.key][5]==='journal')return;
  seen.add(url);r.bodyRequests++;
  try{
   const remaining=48500-(Date.now()-started);
   if(remaining<600){r.limited=(r.limited||0)+1;return;}
   const {item}=await post({action:'article',url},Math.min(12500,remaining));
   if(!item?.bodyVerified||item.url!==url||item.provider!==r.provider||!item.text||(papers[target.key][4]==='en'?!/[a-z]{3}/i.test(item.text):!isUrdu(item.text)))throw Error('Missing public article');
   r.sources.push(item);r.downloaded++;checked++;
  }catch{r.failed++}finally{progress(done,keys.length,checked)}
 }
 const ranked=[];
 const first=pool([...selected],3,body);
 await catalogs;
 for(const {key,url,score,rank} of potential){
  if(!selected.has(url))ranked.push({key,url,score,rank});
 }
 ranked.sort((a,b)=>a.rank-b.rank||b.score-a.score);
 const candidates=new Set(ranked.slice(0,Math.max(0,36-selected.size)).map(x=>x.url));
 for(const a of ranked)if(!candidates.has(a.url)){const row=rows[a.key];row.limited=(row.limited||0)+1;}
 await first;
 await pool([...candidates],5,body);
 // Prefer the live article when available. Retain only verified
 // normalized windows if the server could not supply the public body.
 for(const [url,ref] of verified){
  const r=rows[articleLink(url).key];
  if(!r||r.sources.some(s=>s.url===url))continue;
  r.sources.push(ref);r.indexedMatches=(r.indexedMatches||0)+1;
 }
 for(const r of Object.values(rows)){
  const partial=r.failed||r.limited||r.sections<r.sectionCount||r.sections===0||(r.topic&&!r.archiveOK);
  r.state=r.downloaded?(partial?'partly searched':'searched'):
   r.indexedMatches?'indexed match':r.bodyRequests?'article unavailable':r.records?'headlines only':r.indexedPress?'index only':'unavailable';
 }
 return Object.values(rows);
}
