import {scheduleWorldwide,spread,urduTopics,socialTopics,halLookup} from './world.mjs?v=1.18.0';
// Only public records with readable comparison text are eligible for a match.
import {suggestPhrases} from './discovery.mjs?v=1.18.0';
import {tokenize} from './engine.mjs?v=1.18.0';
import {safeUrl,doiURL,fetchPublic,pmcRecords} from './sources.mjs?v=1.18.0';
import {searchPlosPhrases,suggestedLinks,fetchSourceLinks,sourceKey,clearPublicCache} from './public-web.mjs?v=1.18.0';

const plain=value=>String(value||'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/\s+/g,' ').trim();
const urdu=/\p{Script=Arabic}/u;
const doiPart=/^10\.\d{4,9}\/[a-z0-9._;()/:+-]+$/i;
const linkForDOI=value=>doiPart.test(value||'')?doiURL(value):'';
const collect=(rows,detail='')=>({sources:rows.filter(r=>r?.text?.length>=35&&r.url&&r.title),detail});
const licensed=code=>/^(?:cc0|cc-by|cc-by-sa|public-domain)$/i.test(code||'');
export function languageFor(text) {
 const arabic=(text.match(/\p{Script=Arabic}/gu)||[]).length;
 return arabic>0&&arabic>=.25*(text.match(/\p{L}/gu)||[]).length?'ur':'en';
}
export function publicQueries(text,options={}) {
 const heading=/^[\t #]*(?:references|bibliography|works cited|literature cited|حوالہ[ \t]*جات|کتابیات|مراجع|مصادر)[ \t:：]*$/gimu;
 const original=text.normalize('NFKC');
 const sanitized=(options.includeNotes?original.replace(heading,'\n'):original.split(heading,1)[0])
  .replace(/https?:\/\/[^\s]+|(?:\bdoi:\s*)?10\.\d{4,9}\/[-._;()/:a-z0-9]+/giu,'\n\n')
  .replace(/^.*(?:@|(?:email|address|password|roll\s*(?:no|number)|phone|passport|CNIC|student id)\s*[:#]|(?:\d[ \t()-]{0,6}){7}).*$/gimu,'\n')
  .replace(/^.{0,100}(?:submitted by|supervis(?:ed by|or)|department of|faculty of|(?:student|author|name|roll no)\s*[:#]|نگران|محقق\s*[:：]|طالب علم\s*[:：]).*$/gimu,'\n')
  .replace(/^.{0,75}(?:\b\p{Lu}\p{Ll}+[ \t,.-]+){4,}.*$/gmu,'\n');
 const capacity=Math.min(24,Math.max(8,Math.min(14,Math.floor(sanitized.length/85)),Math.ceil(sanitized.length/600)));
 let segments=suggestPhrases(sanitized,capacity);
 // The Urdu word length distribution differs from English. Sample spaced
 // positions when the English rarity heuristic skips short Urdu words.
 if(!segments.length||(segments.length<capacity&&urdu.test(sanitized))){
  const terms=tokenize(sanitized);
  const selected=new Set(segments.flatMap(p=>p.split(' ').slice(0,-4).map((_,i)=>p.split(' ').slice(i,i+5).join(' '))));
  for(let k=0;k<capacity&&segments.length<capacity;k++){
   const at=Math.floor(Math.max(0,terms.length-8)*k/(capacity-1));
   const part=terms.slice(at,at+8);
   const phrase=part.map(t=>t.word).join(' ');
   const keys=part.slice(0,-4).map((_,i)=>part.slice(i,i+5).map(v=>v.word).join(' '));
   if(keys.some(k=>selected.has(k)))continue;
   if(part.length>=5&&(!segments.length||urdu.test(phrase))&&phrase.length<=108&&!/\d{5}/.test(phrase)&&
    !/[\n\f؛۔؟]/u.test(sanitized.slice(part[0].start,part.at(-1).end))&&!segments.includes(phrase)){segments.push(phrase);for(const k of keys)selected.add(k);}
  }
 }
 if(options.includeNotes){
  // Short-script words may score poorly under the rarity heuristic. Include
  // opening words of spaced paragraphs, including those after a bibliography.
  const starts=[];
  for(const line of sanitized.split(/\n\s*\n|\f/u)){
    const ts=tokenize(line.slice(0,155));
    if(ts.length<8)continue;
    const first=ts.slice(0,8).map(t=>t.word).join(' ');
    if(first.length<=108&&!/\d{5}/u.test(first)&&!segments.includes(first))starts.push(first);
  }
  if(starts.length&&segments.length<24)segments.push(...spread([...new Set(starts)],24-segments.length));
 }
 // On bilingual PDFs a label above an Urdu paragraph can use the
 // entire query budget for that region. Keep clean windows inside each
 // script run, irrespective of the length of the surrounding English prose.
 if(options.includeNotes&&urdu.test(sanitized)&&/\p{Script=Latin}/u.test(sanitized)){
  const ur=[];
  for(const run of sanitized.replace(/[؟؛۔]/gu,'\n').matchAll(/[\p{Script=Arabic}\p{M}\u200c\u200d]+(?:[ \t،]+[\p{Script=Arabic}\p{M}\u200c\u200d]+){4,}/gu)){
   const ts=tokenize(run[0]);
   if(ts.length<5)continue;
   const windows=[ts.slice(0,8)];
   if(ts.length>=16)windows.push(ts.slice(-8));
   for(const t of windows){
    const phrase=t.map(v=>v.word).join(' ');
    if(phrase.length<=108&&/^\p{L}[\p{L}\p{M} ]+$/u.test(phrase)&&new Set(t.map(v=>v.word)).size>=4)ur.push(phrase);
   }
  }
  const extra=spread([...new Set(ur)],6);
  if(extra.length){
   const rest=segments.filter(p=>!extra.includes(p)&&!(urdu.test(p)&&/\p{Script=Latin}/u.test(p)));
   segments=[...spread(rest,24-extra.length),...extra];
  }
 }
 const links=suggestedLinks(text);
 const dois=links.filter(v=>v.startsWith('https://doi.org/')).map(v=>decodeURIComponent(v.slice(16))).filter(x=>doiPart.test(x));
 return {...(options.urduOutlets&&options.includeNotes?{social:socialTopics(sanitized)}:{}),...(options.urduOutlets&&urdu.test(sanitized)?{urduTopics:urduTopics(sanitized)}:{}),phrases:segments.filter(t=>!/@|\d{5,}/u.test(t)).slice(0,options.includeNotes?24:capacity),links,dois};
}
export function doajRecord([key,doi,title,authors,year,text]){
 const url=linkForDOI(doi)||'https://doaj.org/article/'+encodeURIComponent(key);
 return {id:'doaj:'+key,doi:doi||undefined,title,authors,year,text,provider:'DOAJ',category:'Journal abstract',
  url,license:'https://doaj.org/terms/',licenseLabel:'CC0 article metadata',abstractOnly:true};
}
export async function searchDOAJ(phrases,dois=[]){
 const clauses=phrases.map(p=>'bibjson.abstract:"'+p+'"').concat(dois.map(d=>'bibjson.identifier.id:"'+d+'"'));
 const data=await fetchPublic('https://doaj.org/api/search/articles/'+encodeURIComponent(clauses.join(' OR '))+'?pageSize=24');
 if(!Array.isArray(data.results))throw new Error('Invalid response');
 const rows=data.results.map(({id,bibjson:b})=>doajRecord([id,(b.identifier||[]).find(n=>n.type==='doi')?.id,
  plain(b.title),(b.author||[]).slice(0,15).map(r=>plain(r.name)),b.year,plain(b.abstract).slice(0,18000)]));
 return {...collect(rows),records:data.results.length,more:Number(data.total)>data.results.length};
}
function abstractText(index){
 const words=[];
 let count=0;
 for(const [word,list] of Object.entries(index||{})){
  if(!Array.isArray(list))continue;
  for(const n of list){
   if(n>=0&&n<4500&&Number.isInteger(n)&&word.length<256)words[n]=word;
   if(++count>5000)break;
  }
  if(count>5000)break;
 }
 return words.join(' ').trim();
}
async function searchAlex(phrases,dois){
 const args=new URLSearchParams({per_page:'30',select:'id,doi,title,publication_year,authorships,open_access,best_oa_location,abstract_inverted_index'});
 if(phrases.length)args.set('search',spread(phrases,8).map(p=>'"'+p+'"').join(' OR '));
 else args.set('filter','doi:'+dois.join('|'));
 const data=await fetchPublic('https://api.openalex.org/works?'+args);
 if(!Array.isArray(data.results))throw new Error('Invalid response');
 const records=[];
 for(const r of data.results){
  if(!r.open_access?.is_oa||!licensed(r.best_oa_location?.license))continue;
  const doi=(r.doi||'').replace(/^https?:\/\/doi.org\//i,'');
  const text=abstractText(r.abstract_inverted_index);
  records.push({id:r.id,doi:doi||undefined,title:plain(r.title),year:r.publication_year,
    authors:(r.authorships||[]).slice(0,15).map(a=>plain(a.author?.display_name)),
    url:linkForDOI(doi)||safeUrl(r.id),licenseLabel:r.best_oa_location.license,
    provider:'OpenAlex',category:'Open-access publication abstract',text,abstractOnly:true});
 }
 return {...collect(records),records:data.results.length};
}
async function searchCrossref(phrases,dois){
 const args=new URLSearchParams({rows:'12',select:'DOI,title,abstract,author,issued,license'});
 if(dois.length)args.set('filter',dois.map(d=>'doi:'+d).join(','));
 else args.set('query.bibliographic',spread(phrases,2).join(' '));
 const data=await fetchPublic('https://api.crossref.org/works?'+args);
 if(!Array.isArray(data.message?.items))throw new Error('Invalid response');
 const rows=[];
 for(const item of data.message.items){
  const license=(item.license||[]).find(r=>/^https?:\/\/creativecommons.org\/(?:licenses\/by(?:-sa)?|publicdomain\/zero)\//i.test(r.URL));
  if(!license||!item.abstract)continue;
  rows.push({id:'doi:'+item.DOI,doi:item.DOI,title:plain(item.title?.[0]),text:plain(item.abstract).slice(0,20000),
   authors:(item.author||[]).slice(0,15).map(a=>plain([a.given,a.family||a.name].filter(Boolean).join(' '))),
   year:item.issued?.['date-parts']?.[0]?.[0],url:linkForDOI(item.DOI),provider:'Crossref',category:'Journal abstract',
   license:license.URL,abstractOnly:true});
 }
 return {...collect(rows),records:data.message.items.length};
}

async function grouped(terms,dois,fn,n=8){
 const blocks=[];
 for(let i=0;i<terms.length;i+=n)blocks.push(terms.slice(i,i+n));
 if(!blocks.length)blocks.push([]);
 const results=await Promise.allSettled(blocks.map((b,i)=>fn(b,i?[]:dois)));
 const good=results.filter(x=>x.status==='fulfilled').map(x=>x.value);
 if(!good.length)throw results[0].reason;
 return {sources:distinct(good),records:good.reduce((v,r)=>v+(r.records??r.metadata?.length??0),0),
  state:good.length===results.length?'searched':'partly searched',
  failedFullText:good.reduce((v,r)=>v+(r.failedFullText||0),0)};
}
export async function searchAcademic(query,progress=()=>{}) {
 const {phrases,links,dois}=query;
 const tasks=[];
 const schedule=(provider,run)=>tasks.push({provider,run});
 const en=phrases.filter(p=>!urdu.test(p));
 if(en.length&&!query.completePass)schedule('PLOS',()=>searchPlosPhrases(spread(en,8)));
 if((!query.completePass&&en.length)||dois.length)schedule('Europe PMC',()=>grouped(query.completePass?[]:en,dois,(batch,ids)=>pmcRecords(batch.map(t=>'"'+t+'"').concat(ids.map(d=>'DOI:"'+d+'"')).join(' OR '),en.length>8?4:7)));
 if(phrases.length||dois.length){
  schedule('DOAJ',()=>grouped(phrases,dois,searchDOAJ,6));
  if(query.completePass&&phrases.length)schedule('HAL',()=>halLookup(spread(phrases,8)));
  schedule('OpenAlex',()=>query.completePass?grouped(phrases,dois,searchAlex,6):searchAlex(phrases,dois));
  if(query.completePass&&phrases.length&&dois.length)schedule('OpenAlex · DOI',()=>searchAlex([],dois));
  schedule('Crossref',()=>query.completePass&&phrases.length?grouped(spread(phrases,4),[],searchCrossref,1):searchCrossref(phrases,dois));
  if(query.completePass&&phrases.length&&dois.length)schedule('Crossref · DOI',()=>searchCrossref([],dois));
 }
 scheduleWorldwide(schedule,phrases,query.completePass,query.urduTopics,query.social);
 if(links.length)schedule('Cited links',async()=>{
  const rows=await fetchSourceLinks(links);
  const sources=rows.flatMap(r=>r.sources||[]);
  return {sources,state:sources.length===links.length?'retrieved':sources.length?'partly searched':'unavailable',
   records:links.length};
 });
 let done=0;
 progress({key:'catalog',done,total:tasks.length});
 const deadline=Date.now()+29500;
 async function bounded(fn){
  let timer;
  try{
   return await Promise.race([fn(),new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(new Error('Search timed out')),Math.max(0,deadline-Date.now()));
   })]);
  }finally{clearTimeout(timer)}
 }
 const result=await Promise.all(tasks.map(async({provider,run})=>{
  try{
   const row=await bounded(run);
   return {provider,state:row.state||'searched',sources:distinct([row]),records:row.records??row.metadata?.length??0,failed:row.failedFullText||0};
  }catch(err){
   return {provider,state:err.status?'HTTP '+err.status:'unavailable',sources:[],records:0};
  }finally{progress({key:'catalog',name:provider,done:++done,total:tasks.length});}
 }));
 clearPublicCache();
 return result;
}
export function distinct(rows){
 const entries=new Map();
 for(const row of rows){
  for(const src of row.sources){
   const key=sourceKey(src);
   if(!key)continue;
   const old=entries.get(key);
   if(!src.text?.trim())continue;
   if(!old){entries.set(key,src);continue}
   // A verified article must never inherit snippets or abstract fragments.
   if(!!old.bodyVerified!==!!src.bodyVerified){entries.set(key,old.bodyVerified?old:src);continue;}
   const longest=old.text.length>=src.text.length?old:src;
   const credit=[old,src].find(r=>r.licenseLabel&&r.authors?.length&&r.provider==='Global Voices Urdu');
   const primary=credit?{...longest,authors:credit.authors,provider:credit.provider,license:credit.license,licenseLabel:credit.licenseLabel}:longest;
   const parts=[...new Set([old.text,...(old.otherFragments||[]),src.text,...(src.otherFragments||[])])];
   // Alternative renderings of a source are evaluated separately to prevent
   // a spurious match across the boundary between unrelated search results.
   const otherFragments=parts.filter(t=>!primary.text.includes(t));
   entries.set(key,otherFragments.length?{...primary,otherFragments}:primary);
  }
 }
 return [...entries.values()];
}
