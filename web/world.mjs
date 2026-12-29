// Direct, credential-free public APIs. No user-supplied URL is fetched here.
// Keep results as plain text and require on-device positional verification.
import {fetchPublic,doiURL,safeUrl} from './sources.mjs?v=1.19.0';
import {wikiResults,stackPost,blueskyPost,sourceKey,mastodonPost} from './public-web.mjs?v=1.19.0';

const list=x=>Array.isArray(x)?x:x==null?[]:[x];
const endpoint=(url,args)=>url+'?'+new URLSearchParams(args);
const get=(url,params,max=2700000,ms=12500)=>fetchPublic(endpoint(url,params),'json',max,ms);
const check=x=>{if(!Array.isArray(x))throw Error('Unexpected catalog response');return x};
const plain=x=>String(x||'').replace(/<(?:style|script|noscript|figure|svg|iframe)\b[^>]*>[\s\S]*?<\/(?:style|script|noscript|figure|svg|iframe)>/gi,' ')
 .replace(/<\/(?:p|li|div|blockquote|h[1-6])>|<br\s*\/?>/gi,'\n').replace(/<[^>]*>/g,'')
 .replace(/&#(x[\da-f]+|\d+);|&(amp|lt|gt|nbsp|ldquo|rdquo|lsquo|rsquo|quot|apos|ndash|mdash|hellip);/gi,(_,num,name)=>{
  if(num){const v=num[0]==='x'?parseInt(num.slice(1),16):Number(num);return v>0&&v<=0x10ffff?String.fromCodePoint(v):''}
  return ({amp:'&',lt:'<',gt:'>',nbsp:' ',ldquo:'“',rdquo:'”',lsquo:'‘',rsquo:'’',quot:'"',apos:"'",ndash:'–',mdash:'—',hellip:'…'})[name.toLowerCase()]||' ';
 }).replace(/[^\S\n]+/g,' ').replace(/\n\s*\n/g,'\n').trim();
const doiOf=x=>/^10\.\d{4,9}\/[-a-z0-9._;()/:+]+$/i.test(x||'')?x.toLowerCase():'';
const arrayNames=x=>list(x).slice(0,14).map(plain).filter(Boolean);
const yearOf=x=>String(x||'').match(/\b(?:18|19|20)\d\d\b/)?.[0];
const isUr=p=>/\p{Script=Arabic}/u.test(p);
const result=(sources,records=sources.length)=>({records,sources:sources.filter(s=>s?.title&&s.url&&s.text?.length>=20)});
const excerpt=(provider,id,title,body,link,authors,year,code,licenseLabel)=>{
 const doi=doiOf(code);
 return {provider,id:provider+':'+id,title:plain(title).slice(0,500),text:plain(body).slice(0,18000),url:doi?doiURL(doi):safeUrl(link),
 authors:arrayNames(authors),year:yearOf(year),doi:doi||undefined,licenseLabel,category:'Publication abstract',abstractOnly:true};
};
export function spread(items,n){
 if(items.length<=n)return items;
 if(n<2)return items.slice(0,1);
 return Array.from({length:n},(_,i)=>items[Math.round(i*(items.length-1)/(n-1))]);
}
const or=items=>items.map(x=>'"'+x+'"').join(' OR ');
const first=x=>list(x)[0];
async function several(items,fn){
 const settled=await Promise.allSettled(items.map(fn));
 const good=settled.filter(s=>s.status==='fulfilled').map(x=>x.value);
 if(!good.length)throw settled[0]?.reason||Error('Search not completed');
 const selected=new Map();
 for(const src of good.flatMap(x=>x.sources)){
  const k=sourceKey(src);
  if(k&&(!selected.has(k)||src.text.length>selected.get(k).text.length))selected.set(k,src);
 }
 return {sources:[...selected.values()],records:good.reduce((n,r)=>n+r.records,0),
  state:good.length===settled.length?'searched':'partly searched',queries:items.length,completed:good.length};
}
export async function halLookup(phrases){
 const x=await get('https://api.archives-ouvertes.fr/search/',{q:'abstract_t:('+or(phrases)+')',
 fl:'title_s,abstract_s,docid,authFullName_s,publicationDateY_i,doiId_s,uri_s',rows:'24',wt:'json'});
 const docs=check(x.response?.docs);
 return {more:Number(x.response.numFound)>docs.length,...result(docs.map(a=>excerpt('HAL',a.docid,first(a.title_s),list(a.abstract_s).join('\n\n'),a.uri_s,
 a.authFullName_s,a.publicationDateY_i,first(a.doiId_s),'CC0 metadata')),docs.length)};
}
export async function ericLookup(phrases){
 const x=await get('https://api.ies.ed.gov/eric/',{search:spread(phrases,7).map(p=>'description:"'+p+'"').join(' OR '),rows:'16',format:'json'});
 const docs=check(x.response?.docs);
 return result(docs.filter(a=>/^[a-z]{2}\d+$/i.test(a.id||'')).map(a=>excerpt('ERIC',a.id,a.title,a.description,'https://eric.ed.gov/?id='+a.id,a.author,a.publicationdateyear,undefined,'ERIC public record')),docs.length);
}
export async function zenodoLookup(phrases){
 const x=await get('https://zenodo.org/api/records',{q:'metadata.description:('+or(spread(phrases,6))+') AND resource_type.type:publication',size:'10'});
 const docs=check(x.hits?.hits);
 return result(docs.map(row=>{
  const a=row.metadata||{};
  return excerpt('Zenodo',row.id,a.title,a.description,'https://zenodo.org/records/'+encodeURIComponent(row.id),
    list(a.creators).map(author=>author.name),a.publication_date,a.doi,'CC0 record description');
 }),docs.length);
}
export async function dataCiteLookup(phrases){
 const x=await get('https://api.datacite.org/dois',{query:or(spread(phrases,4)),'page[size]':'12'});
 const docs=check(x.data);
 return result(docs.map(row=>{
  const a=row.attributes||{};
  const r=list(a.descriptions).find(d=>d.descriptionType==='Abstract')||first(a.descriptions);
  return excerpt('DataCite',row.id,first(a.titles)?.title,r?.description,a.url,list(a.creators).map(author=>author.name),a.publicationYear,row.id,'CC0 record description');
 }),docs.length);
}
export async function archiveLookup(phrases){
 const q='('+spread(phrases,5).map(s=>'description:"'+s+'"').join(' OR ')+') AND mediatype:texts AND licenseurl:*creativecommons.org*';
 const x=await get('https://archive.org/advancedsearch.php',{q,'fl[]':'identifier,title,creator,year,description,licenseurl',rows:'12',page:'1',output:'json'});
 const docs=check(x.response?.docs);
 return result(docs.filter(d=>/^https?:\/\/creativecommons\.org\/(?:licenses\/by(?:-sa)?\/|publicdomain\/)/i.test(first(d.licenseurl)||'')).map(d=>({
  ...excerpt('Internet Archive',d.identifier,first(d.title),first(d.description),'https://archive.org/details/'+encodeURIComponent(d.identifier),d.creator,d.year,undefined,first(d.licenseurl)),
  category:'Public archive description',descriptionOnly:true,abstractOnly:false})),docs.length);
}
// A search index returns short fragments. Never concatenate disconnected
// snippets, titles, highlighted query terms or search strings as evidence.
export function webRecords(x){
 const docs=check(x.results),sources=[];
 for(const row of docs){
  const url=safeUrl(row.url);
  const title=plain(row.title);
  if(!url||!title||url.length>900||typeof row.content!=='string')continue;
  const address=new URL(url);
  if(!address.hostname.includes('.')||address.username||address.password||address.port||/^(?:\d+\.){3}\d+$/.test(address.hostname)||/\.(?:local|internal|localhost)$/.test(address.hostname))continue;
  address.hash='';
  for(const key of [...address.searchParams.keys()])if(/^(?:utm_|ref$|source$|fbclid$|gclid$)/i.test(key))address.searchParams.delete(key);
  const clean=address.href;
  for(const part of plain(row.content).split(/…|\.{3,}|\[\s*…\s*\]/u)){
    if(part.trim().length<20)continue;
    const facebook=/(^|\.)facebook\.com$/i.test(address.hostname);
    sources.push({provider:facebook?'Facebook via Mwmbl':'Mwmbl',url:clean,id:'web:'+clean,title:title.slice(0,340),text:part.trim().slice(0,650),
     category:facebook?'Indexed Facebook excerpt':'Indexed web excerpt',snippetOnly:true,authors:[]});
  }
 }
 return result(sources,docs.length);
}
let nextWeb=0;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
export function webTerms(phrases){
 if(phrases.length<=3)return phrases;
 const score=s=>s.split(' ').reduce((n,w)=>n+(w.length>=4?1:0)+(w.length>=7 ? .4 : 0),0);
 // Rank the candidates within each third instead of hitting only the
 // introduction and last sentence. Prefer content over function words.
 const parts=[];
 for(let i=0;i<3;i++){
  const group=phrases.slice(Math.floor(phrases.length*i/3),Math.floor(phrases.length*(i+1)/3));
  parts.push(group.sort((a,b)=>score(b)-score(a))[0]);
 }
 return parts;
}
async function webLookup(phrases,extended){
 const parts=[...webTerms(phrases)];
 if(extended&&phrases.length>3){
   const left=phrases.filter(v=>!parts.includes(v));
   parts.push(...webTerms(left));
   const remaining=phrases.filter(t=>!parts.includes(t));
   parts.push(...spread(remaining,4));
   for(const pair of spread(phrases,2).map(usefulPair))if(!parts.includes(pair))parts.push(pair);
 }
 let completed=0,records=0;const sources=[];
 const end=Date.now()+27500;
 for(const phrase of parts){
  if(Date.now()>end-3000)break;
  if(Date.now()<nextWeb)await pause(nextWeb-Date.now());
  nextWeb=Date.now()+1150;
  try{
   const row=webRecords(await get('https://api.mwmbl.org/api/v2/search/',{q:'"'+phrase+'"'},1500000,Math.max(900,Math.min(12500,end-Date.now()))));
   sources.push(...row.sources);
   records+=row.records;completed++;
  }catch(e){
   if(!completed)throw e;
   if(e.status===429||e.status===403)break;
  }
 }
 return {records,completed,queries:parts.length,sources,state:completed===parts.length?'searched':'partly searched'};
}
const usefulPair=phrase=>{
 const words=phrase.split(' '),stop=/^(the|a|for|there|this|from|اور|سے|میں|ہے|ہیں|تھی|تھا|نے|کی|کے|کا|کو|پر|بھی)$/iu;
 const candidates=words.slice(1).map((word,i)=>[words[i],word]);
 let best=words.slice(0,2),top=0;
 for(const pair of candidates){
  const score=pair.reduce((n,w)=>n+(stop.test(w)?0:Math.min(w.length,9)),0);
  if(score>top){best=pair;top=score}
 }
 return best.join(' ');
};
export function wikiLanguage(sample){
 if(isUr(sample))return /[ٹڈڑںھہگےپچژک]|(?:^| )(?:اور|نے|اس|میں|ہیں|ہے)(?: |$)/u.test(sample)?'ur':'ar';
 if(/[\u0900-\u097F]/u.test(sample))return 'hi';
 if(/[\u0400-\u04ff]/u.test(sample))return 'ru';
 if(/[\u0980-\u09ff]/u.test(sample))return 'bn';
 const hints={de:'der die das und von den nicht sich des eine für ist im',fr:'les des une est pour dans avec et sur que du par',es:'los las del una los que para con por como en el',pt:'não das uma para com que dos nas pela pelo',tr:'bir ve ile için daha olarak bu gibi olan',it:'nel della che nella una degli dei per sono'};
 let lang='en',best=1;
 const words=new Set(sample.split(' '));
 for(const [key,h] of Object.entries(hints)){
  const score=new Set(h.split(' ').filter(w=>words.has(w))).size;
  if(score>best){best=score;lang=key}
 }
 return lang;
}
export const wikiLanguages=['en','ur','ar','hi','bn','ru','de','fr','es','pt','tr','it'];
export async function liveWiki(phrases,region){
 const batches=[];const snippets=spread(phrases,8);
 // Extracts return one article. Keep independent searches for short lists.
 const stride=snippets.length<=4?1:2;
 for(let i=0;i<snippets.length;i+=stride)batches.push(or(snippets.slice(i,i+stride)));
 const fallback=usefulPair(snippets[0]);
 if(region==='ur')batches.push(...urduTopics(snippets.join('\n')).slice(0,2));
 if(fallback.length>3)batches.push('"'+fallback+'"');
 return several([...new Set(batches)],async gsrsearch=>{
  const rows=await wikiResults(region,{generator:'search',gsrsearch,gsrlimit:'1',exlimit:'1'});
  return result(rows,rows.length);
 });
}
async function voices(phrases,language){
 const host=language==='ur'?'ur.globalvoices.org':'globalvoices.org';
 const service='Global Voices';
 const args=spread(phrases,2).map(usefulPair);
 return several([...new Set(args)],async search=>{
  const rows=check(await get('https://'+host+'/wp-json/wp/v2/posts',{search,per_page:'4',_fields:'id,date,title,content,link,yoast_head_json.author'},1700000,18000));
  return result(rows.filter(r=>r.content?.rendered&&!r.content.protected).map(r=>({
    id:host+':'+r.id,title:plain(r.title?.rendered),url:safeUrl(r.link),provider:service,
    authors:arrayNames(r.yoast_head_json?.author),date:r.date?.slice(0,10),year:yearOf(r.date),
    category:'Public reporting',text:plain(r.content.rendered).slice(0,95000),
    license:'https://creativecommons.org/licenses/by/3.0/',licenseLabel:'CC BY 3.0'
  })),rows.length);
 });
}
async function publicPosts(phrases){
 const search=spread(phrases,2);
 return several(search,async phrase=>{
  const x=await get('https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts',{q:'"'+phrase+'"',limit:'12',sort:'top'});
  const posts=check(x.posts);
  return result(posts.map(blueskyPost).filter(Boolean),posts.length);
 });
}
async function questions(phrases){
 const items=spread(phrases,2);
 return several(['academia','stackoverflow'],async(site,i)=>{
  const x=await get('https://api.stackexchange.com/2.3/search/advanced',{q:'"'+items[i%items.length]+'"',site,filter:'withbody',pagesize:'8',sort:'relevance'});
  const docs=check(x.items);
  return result(docs.map(d=>stackPost(site,d)),docs.length);
 });
}
// Select topics only after contact lines, addresses, URLs and exclusions are removed.
export function socialTopics(clean){
 const stop=/^(?:and|this|from|with|that|their|would|these|will|then|those|when|were|more|into|have|which|about|been|what|than|your|اما|اور|ہیں|میں|کی|کا|سے|پر|اس|ایک|نے)$/iu;
 const pairs=new Map();
 for(const line of clean.toLowerCase().split(/[\n\f.?!۔؟:;,]/u)){
  const words=line.match(/[\p{L}\p{M}\d]+/gu)||[];
  for(let i=1;i<words.length;i++){
   const a=words[i-1],b=words[i];
   if([a,b].some(w=>w.length<3||w.length>34||stop.test(w)||/\d/.test(w)))continue;
   const key=a+' '+b;
   if(pairs.size<12000||pairs.has(key))pairs.set(key,(pairs.get(key)||0)+1);
  }
 }
 const topics=[...pairs].sort((a,b)=>b[1]-a[1]).slice(0,6).map(t=>t[0]);
 const tags=[...clean.matchAll(/(?:^|\s)#([\p{L}\p{M}_]{3,44})(?![\p{L}\p{M}_\d])/gu)].map(x=>x[1].toLowerCase());
 return {topics,tags:[...new Set(tags)].slice(0,2)};
}
const headline=s=>plain(s).replace(/\s+/g,' ').slice(0,112);
export function hnRecords(data){
 const rows=check(data.hits);
 return result(rows.flatMap(r=>{
  if(!/^\d+$/.test(r.objectID)||!r.comment_text||r.deleted||r.dead)return [];
  return [{id:'hn:'+r.objectID,provider:'Hacker News',category:'Public comment',
   title:headline(r.story_title)||'Hacker News comment',url:'https://news.ycombinator.com/item?id='+r.objectID,
   text:plain(r.comment_text).slice(0,22000),authors:arrayNames(r.author),year:yearOf(r.created_at)}];
 }),rows.length);
}
export function lemmyRecords(data){
 const rows=check(data.posts);
 return result(rows.flatMap(item=>{
  const post=item.post;
  const url=safeUrl(post?.ap_id);
  if(!url||post.deleted||post.removed||post.nsfw||item.community?.nsfw||item.community?.deleted||
   item.community?.removed||item.community?.visibility&&item.community.visibility!=='Public'||!post.body)return [];
  return [{id:'lemmy:'+url,provider:'Lemmy',category:'Public social post',url,
   title:headline(post.name),text:plain(post.body).slice(0,24000),year:yearOf(post.published),
   authors:arrayNames(item.creator?.name)}];
 }),rows.length);
}
export function tagRecords(rows){
 check(rows);
 return result(rows.filter(s=>!s.sensitive&&!s.reblog?.sensitive&&s.visibility==='public').map(mastodonPost).filter(Boolean),rows.length);
}
export const englishOutlets=Object.freeze({
 'techcrunch.com':'TechCrunch','www.popsci.com':'Popular Science','www.sciencealert.com':'ScienceAlert',
 'www.carbonbrief.org':'Carbon Brief','earth.org':'Earth.Org','www.sciencenews.org':'Science News',
 'scienceblog.com':'ScienceBlog','grist.org':'Grist','www.factcheck.org':'FactCheck.org'
});
function publicTopics(schedule,phrases,info){
 const terms=[...new Set([...(info?.topics||[]),...spread(phrases,4).map(usefulPair)])].filter(t=>t.length>=4&&t.length<=69);
 const tags=[...new Set([...(info?.tags||[]),...terms.map(t=>t.replace(/\s+/g,''))])].filter(t=>/^[\p{L}\p{M}_]{3,50}$/u.test(t)).slice(0,2);
 if(tags.length)for(const host of ['mastodon.social','mastodon.online']){
  schedule(host,()=>several(tags,async tag=>tagRecords(await get('https://'+host+'/api/v1/timelines/tag/'+encodeURIComponent(tag),{limit:12}))));
 }
 if(!terms.length)return;
 const queries=terms.slice(0,3);
 const comments=[...new Set([...queries,...spread(phrases,3)])];
 schedule('Hacker News',()=>several(comments,async query=>hnRecords(await get('https://hn.algolia.com/api/v1/search',{query,tags:'comment',hitsPerPage:6}))));
 schedule('Lemmy',()=>several(queries.slice(0,2),async q=>lemmyRecords(await get('https://lemmy.world/api/v3/search',{q,type_:'Posts',limit:6}))));
 const en=terms.filter(t=>/^[a-z][a-z ]+$/i.test(t));
 if(en.length&&wikiLanguage(en.join(' '))==='en')Object.entries(englishOutlets).forEach(([host,label],i)=>schedule(label,()=>urduArticles(host,en,i)));
}


export function scheduleWorldwide(schedule,phrases,completePass=false,topics=[],social){
 if(completePass)publicTopics(schedule,phrases,social);
 if(completePass){
  const terms=topics.length?topics:urduTopics(phrases.join('\n'));
  if(terms.length&&wikiLanguage(terms.join(' '))==='ur')
   Object.entries(urduOutlets).forEach(([host,label],i)=>schedule(label,()=>urduArticles(host,terms,i)));
 }
 if(!phrases.length)return;
 const lat=phrases.filter(p=>!isUr(p));
 const arabic=phrases.filter(isUr);
 // Each service only receives a bounded selection. Never follow search-result URLs.
 schedule('Mwmbl web',()=>webLookup(phrases,completePass));
 if(!completePass)schedule('HAL',()=>halLookup(spread(phrases,8)));
 schedule('Zenodo',()=>zenodoLookup(phrases));
 schedule('DataCite',()=>dataCiteLookup(phrases));
 schedule('Internet Archive',()=>archiveLookup(phrases));
 if(lat.length){
  schedule('ERIC',()=>ericLookup(lat));
  schedule('Stack Exchange',()=>questions(lat));
 }
 for(const group of [arabic,lat].filter(parts=>parts.length)){
  const language=wikiLanguage(group.join(' '));
  schedule('Wikipedia · '+language.toUpperCase(),()=>liveWiki(group,language));
  if(language==='ur'||language==='en')schedule('Global Voices · '+language.toUpperCase(),()=>voices(group,language));
 }
 schedule('Bluesky',()=>publicPosts(phrases));
}


// Only fixed, public endpoints. The submission can never supply a host.
export const urduOutlets=Object.freeze({
 "wenews.pk": "WE News",
 "dailyausaf.com": "Daily Ausaf",
 "www.urduchannel.in": "Urdu Channel",
 "urdu.siasat.com": "Siasat Urdu",
 "www.humsub.com.pk": "Hum Sub",
 "urdu.app.com.pk/urdu": "APP Urdu",
 "urdu.pamirtimes.net": "Pamir Times Urdu",
 "dailyintekhab.pk": "Daily Intekhab",
 "urdu.voiceofsindh.com.pk": "Voice of Sindh",
 "www.baseeratonline.com": "Baseerat Online",
 "ibcurdu.com": "IBC Urdu",
 "humgaam.net": "Humgaam",
 "www.mukaalma.com": "Mukaalma",
 "www.jasarat.com": "Jasarat",
 "dailyswail.com": "Daily Swail",
 "www.tajziat.com": "Tajziat",
 "www.aikrozan.com": "Aik Rozan",
 "www.urdunews.com.pk": "Urdu News Pakistan",
 "dailyqudrat.pk": "Daily Qudrat",
 "ur.shafaqna.com": "Shafaqna Urdu"
});
const commonUrdu=new Set(('اگر اس ایک اپنی اپنے اپنا انہوں انہیں اور بلکہ بھی بعد پہلے پر تمام تک تو تھی تھے تھا جب جس جگہ جن ساتھ سے سال طرح لیے لئے میں نے ہے ہیں کرنا کرتے کیا گئے جائے اسے مجھے رہا رہی رہے سکتا سکتی لیے دوران بہت ابھی زیادہ کم تحت نہ نہیں ان یہ وہ وجہ مطابق ہونے ہوتے کرتے کہ جبکہ حوالے کیونکہ صرف لوگوں دوسرے مختلف تمام کوئی ہم تھا حصہ دیا جاتی جاتا جنہوں کیا کیا پھر ایسا ایسی کچھ بارے والی والے یہاں لیکن ساتھ ہوا ہوئی جس دنیا پاکستان بار ہوگی انہیں ظاہر ہوتے کہا سکتے اہم کئی تین دو').split(' '));
// Rank recurring adjacent topical words. Retain terms from across the text
// for independent searches instead of repeating its first sentence.
export function urduTopics(text){
 const counts=new Map(),singles=new Map();
 let prev='';
 for(const match of text.normalize('NFKC').matchAll(/[\p{L}\p{M}]+|[۔؟؛\n\f،]/gu)){
  const w=match[0].replace(/[\u064b-\u065f\u0640]/g,'').replace(/[يى]/g,'ی').replace(/ك/g,'ک');
  if(w.length<3||w.length>25||commonUrdu.has(w)||!/^\p{Script=Arabic}+$/u.test(w)){prev='';continue;}
  if(prev){
   const key=prev+' '+w;
   counts.set(key,1+(counts.get(key)||0));
  }
  if(w.length>4)singles.set(w,1+(singles.get(w)||0));
  prev=w;
 }
 const rank=m=>[...m.keys()].sort((a,b)=>m.get(b)-m.get(a));
 const pairs=rank(counts),words=rank(singles);
 return [...new Set([...pairs.slice(0,3),...words.slice(0,2),...spread(pairs,13),...spread(words,4)])];
}
export function urduPostRecords(host,rows){
 const service=Object.hasOwn(urduOutlets,host)?urduOutlets[host]:Object.hasOwn(englishOutlets,host)?englishOutlets[host]:null;
 if(!service)throw Error('Unknown publication');
 return result(check(rows).flatMap(r=>{
  const url=safeUrl(r?.link);
  if(!url||!Number.isSafeInteger(r.id)||r.content?.protected||!r.content?.rendered)return [];
  const target=new URL(url);
  if(target.hostname.replace(/^www\./,'')!==host.split('/')[0].replace(/^www\./,''))return [];
  const text=plain(r.content.rendered).slice(0,95000);
  if(urduOutlets[host]&&!isUr(text))return [];
  return [{id:host+':'+r.id,provider:service,title:plain(r.title?.rendered).slice(0,500),url,
   authors:arrayNames(r.yoast_head_json?.author),date:r.date?.slice(0,10),year:yearOf(r.date),
   category:'Public web article',text}];
 }),rows.length);
}
async function urduArticles(host,topics,i){
 const queries=[...new Set([topics[0],topics[1+i%Math.max(1,topics.length-1)]].filter(Boolean))];
 return several(queries,async search=>{
  const data=await get('https://'+host+'/wp-json/wp/v2/posts',{search,per_page:'4',_fields:'id,date,title,link,content,yoast_head_json.author'},1200000,16500);
  return urduPostRecords(host,data);
 });
}
