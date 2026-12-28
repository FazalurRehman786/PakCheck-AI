import {DOMParser} from 'linkedom/worker';
import {papers,articleLink,archivePath} from './lib/press-list.mjs';
const selectors={
 we:'.content',hum:'.entry-content',jas:'.elementor-widget-theme-post-content',aus:'.elementor-widget-theme-post-content',qud:'.entry-content',appUr:'.entry-content',ibc:'.elementor-widget-theme-post-content',
 aajEn:'.story__content',radioEn:'.newsdetailcontent',profit:'.article-prose',propak:'article',
 jang:'.detail_view_content',geo:'.story-area .content-area',dawn:'.story__content',aaj:'.story__content',
 express:'.mainstorycontent-parent',dunya:'.main_news_detail',pakistan:'.news-detail-content-class',
 ary:'.entry-content',mashriq:'.entry-content',point:'.en-story__body',radio:'.newsdetailcontent',
 dawnEn:'.story__content',trib:'.story-text',news:'.story-detail',nation:'.news-detail-content-class',br:'.story__content',geoEn:'.story-area .content-area',
 today:'.article-prose',dailytimes:'article .entry-content',observer:'.single__content',app:'.entry-content',pak:'.news-detail__content-wrapper .post-content',aryEn:'article .post__content',
 ban:'article.fq .fq-text,article.bd .bd-body',fatwa:'#captureDiv',ahle:'.fatwa-question,#fatwa-answer-content',sist:'#main-qa-content .one-qa',
 iqa:'#single-post-content [class*="_postBody"]',min:'#UmairID',minhaj:'article .entry_content',moh:'.sub-list-view-bdy',dawat:'#articles-topic .blog-content',
 shia:'.elementor-widget-theme-post-content',shia3:'#mw-content-text .mw-parser-output',jami:'article .entry-content',alam:'.article-content',
 mufti:'.fatwa-doc-body .urdu-fatwa-body',ikhlas:'#printthis .UrduTextNafeesPara',shah:'article .elementor-widget-text-editor',akk:'article .elementor-widget-text-editor',far:'.gdlr-core-text-box-item-content',
 ind:'#post-conten-single',inq:'.news-details .maindescfont',siasat:'article .entry-content',base:'article .entry-content',
 urdu:'#article-content .wsw',urdun:'article.entry-article .field-name-body',indurdu:'.entry-content .field-name-body',islt:'#doctextarea',
 bbc:'main',dw:'article .content-area'
};
const clean=s=>String(s||'').replace(/[\u00ad\u200b\u200e\u200f]/g,'').replace(/\s+/g,' ').trim();
const ur=s=>(s.match(/[\p{Script=Arabic}]/gu)||[]).length;
const letters=(key,s)=>papers[key][4]==='en'?(s.match(/[a-z]/gi)||[]).length:ur(s);
function html(raw){
 const s=raw.replace(/<(script|style|noscript|svg|iframe)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'').replace(/<!--[\s\S]*?-->/g,'');
 return new DOMParser().parseFromString(s,'text/html');
}
function expressive(raw){
 const scripts=raw.match(/<script\b[^>]*application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi)||[];
 for(const block of scripts)try{
  const value=JSON.parse(block.replace(/^[^>]*>/,'').replace(/<\/script>$/i,''));
  for(const obj of [value,...(Array.isArray(value)?value:[]),...(Array.isArray(value?.['@graph'])?value['@graph']:[])]){
   if(typeof obj?.articleBody==='string'&&ur(obj.articleBody)>50)return clean(html('<div>'+obj.articleBody+'</div>').querySelector('div')?.textContent);
  }
 }catch{}
 return '';
}
export function readArticle(raw,target){
 const {key,url,name}=target;
 if(!Object.hasOwn(selectors,key))return null;
 const page=html(raw);
 const meta=key=>clean(page.querySelector('meta[property="'+key+'"],meta[name="'+key+'"]')?.getAttribute('content'));
 const heading={far:'h1.kingster-page-title',moh:'.sub-list-view-bdy h1:not(:empty),.sub-list-view-bdy p strong,.sub-list-view-bdy p b',sist:'#main-qa-content h1',ban:'.fq-title,.bd-title',iqa:'#single-post-content h1'}[key];
 const named=heading&&clean(page.querySelector(heading)?.textContent);
 const title=clean(named&&named.length<260&&letters(key,named)>1?named:meta('og:title')||page.querySelector('h1')?.textContent||page.querySelector('title')?.textContent).slice(0,320);
 const canonical=articleLink(meta('og:url'));
 if(canonical&&canonical.url.replace(/\/$/,'')!==url.replace(/\/$/,'')){
  const id=u=>key==='ban'?new URL(u).pathname.match(/^\/readquestion\/(?:[^/]+-)?(\d{9,15})\//)?.[1]:new URL(u).pathname.match(/^\/(?:news|story)\/(\d{4,})(?:\/|$)/)?.[1];
  if(canonical.key!==key||!id(url)||id(url)!==id(canonical.url))return null;
 }
 const blocks=[];
 let text=key==='express'?expressive(raw):'';
 // Restrict extraction to each publisher's article or answer, excluding
 // footers, related posts, subscription boxes and navigation.
 if(!text)for(const box of page.querySelectorAll(selectors[key])){
  for(const el of box.querySelectorAll('aside,nav,figure,footer,form,.ad,.related,.related-news,.sharedaddy,.also-read,.story__related,.en-ad,button,.share,blockquote.twitter-tweet,.toc,.navbox,.reflist,.mw-editsection,.infobox,.advertisement,[data-testid="related-content"],[data-component="links-block"]'))el.remove();
  for(const el of box.querySelectorAll('br'))el.replaceWith(' ');
  if(['sist','islt','ahle','mufti','ikhlas','ban','siasat','urdun','alam','fatwa','min'].includes(key)){
    for(const el of box.querySelectorAll('div,p,li,tr,h2,h3,h4,blockquote'))el.append('\n');
    blocks.push(...box.textContent.split(/\n+/).map(clean));
  }else{
    for(const el of box.querySelectorAll('p'))if(!el.querySelector('p'))blocks.push(clean(el.textContent));
  }
 }
 if(!text)text=[...new Set(blocks.filter(s=>letters(key,s)>2&&!/^(?:فقط والل[ہه] اعلم$|مزید پڑھ|یہ بھی پڑھ|یہ خبر بھی پڑھ|متعلقہ خبریں|read (?:more|also)\b|also read\b|published in (?:dawn|the express)|subscribe to\b)/iu.test(s)))].join('\n');
 if(!title||!text||letters(key,text)<48||text.split(/\s+/).length<12||letters(key,title)<2)return null;
 const date=meta('article:published_time')||raw.match(/["']publish_(?:time|date)["']\s*:\s*["']([^"']{6,25})["']/)?.[1]||raw.match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1]||page.querySelector('time.detail-publish-date')?.getAttribute('datetime')||url.match(/\/(\d{1,2}-[A-Za-z0-9]{2,3}-\d{4}|\d{4}-\d\d-\d\d)\//)?.[1]||'';
 const year=date.match(/(?:19|20)\d{2}/)?.[0];
 const by=clean(meta('author')||page.querySelector('.authorFullName,.author_agency,.story__byline a')?.textContent);
 const authors=by&&by.length<=110&&!/https?:|@|<|>/.test(by)?[by]:[];
 return {provider:name,id:'press:'+url,category:'Public web article',title,url,text:text.slice(0,55000),authors,year,bodyVerified:true,clippedBody:text.length>55000};
}
export function readFront(raw,key){
 const [name,host]=papers[key];const seen=new Map();
 const add=(path,title,lead='')=>{
  let link;
  try{link=articleLink(new URL(clean(path),'https://'+host+'/').href)}catch{}
  if(link?.key!==key||letters(key,title)<(key==='sist'?2:5)||seen.has(link.url)||seen.size>=130)return;
  seen.set(link.url,{url:link.url,title:clean(title).slice(0,190),lead:clean(lead).slice(0,118)});
 };
 if(/<rss[ >]/i.test(raw)){
  const xml=new DOMParser().parseFromString(raw,'text/xml');
  for(const item of xml.querySelectorAll('item')){
   const field=k=>item.querySelector(k)?.textContent||'';
   add(field('link'),field('title'),field('description').replace(/<[^>]*>/g,' '));
  }
 }else{
  const doc=html(raw);
  for(const a of doc.querySelectorAll('a[href]'))add(a.getAttribute('href'),clean(a.textContent)||a.getAttribute('title')||'');
 }
 return [...seen.values()];
}

// Cache only short-lived public listings and parsed public replies in this isolate.
// No user text, credentials, redirects, or browser headers go to publishers.
const memory=new Map(),ongoing=new Map();
async function source(url,parse){
 const prior=memory.get(url);
 if(prior?.until>Date.now())return prior.value;
 if(ongoing.has(url))return ongoing.get(url);
 const job=(async()=>{
  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(),8500);
  try{
   const open=target=>fetch(target,{redirect:'manual',credentials:'omit',signal:ctrl.signal,
    headers:{'accept':'application/rss+xml, application/xml, text/html; q=0.9','user-agent':'PakCheckResearch/1.18 (+https://fazalurrehman786.github.io/PakCheck-AI/)'}});
   let reply=await open(url);
   // Banuri resolves descriptive Urdu links to permanent BAY article IDs.
   if([301,302,307,308].includes(reply.status)&&articleLink(url)?.key==='ban'){
    const next=articleLink(new URL(reply.headers.get('location')||'/',url).href);
    if(next?.key==='ban'&&/^https:\/\/www\.banuri\.edu\.pk\/bayyinat-detail\/BAY\d+$/.test(next.url))reply=await open(next.url);
   }
   if(!reply.ok||!/(html|xml)/i.test(reply.headers.get('content-type')||'')||Number(reply.headers.get('content-length'))>1600000||!reply.body)throw Error('No article');
   const reader=reply.body.getReader(),decoder=new TextDecoder();
   let bytes=0,text='';
   try{
    while(true){
     const {done,value}=await reader.read();
     if(done)break;
     bytes+=value.length;
     if(bytes>1600000)throw Error('Page too large');
     text+=decoder.decode(value,{stream:true});
    }
   }finally{await reader.cancel().catch(()=>{});}
   const value=parse(text+decoder.decode());
   if(!value||Array.isArray(value)&&!value.length)throw Error('No usable text');
   if(memory.size>=112)memory.delete(memory.keys().next().value);
   memory.set(url,{value,until:Date.now()+240000});
   return value;
  }finally{clearTimeout(timer);}
 })();
 ongoing.set(url,job);
 try{return await job}finally{ongoing.delete(url)}
}
export async function pressService(body,reply){
 if(body?.action==='catalogs'){
  const items=body.items;
  if(!Array.isArray(items)||items.length<1||items.length>3||
    items.some(o=>!o||typeof o.key!=='string'||!Object.hasOwn(papers,o.key)||!papers[o.key][3].length||
     (o.topic!==undefined&&(typeof o.topic!=='string'||!archivePath(o.key,o.topic))))||
    new Set(items.map(o=>o.key)).size!==items.length)return reply({error:'invalid publisher list'},400);
  const lists=await Promise.all(items.map(async({key,topic})=>{
   const r=await pressService({action:'catalog',key,topic},value=>value);
   return {key,...r};
  }));
  return reply({lists});
 }
 if(body?.action==='catalog'&&Object.hasOwn(papers,body.key)){
  const key=body.key,[,host,,baseline]=papers[key];
  const archive=archivePath(key,body.topic);
  if(body.topic!==undefined&&!archive)return reply({error:'unsupported topic'},400);
  const feeds=archive?[archive,...baseline]:baseline;
  let archiveOK=false;
  const seen=new Map();let ok=0;
  const get=async path=>{
   try{
    const list=await source('https://'+host+path,s=>readFront(s,key));
    for(const item of list)seen.set(item.url,item);
    if(path===archive)archiveOK=true;
    ok++;
   }catch{}
  };
  // Limit concurrent requests to a single publisher.
  const deadline=Date.now()+9000;
  for(let i=0;i<feeds.length&&Date.now()<deadline;i+=2)await Promise.all(feeds.slice(i,i+2).map(get));
  return reply({rows:[...seen.values()],ok,total:feeds.length,archiveOK});
 }
 if(body?.action==='article'){
  const target=articleLink(body.url);
  if(!target||target.url!==body.url||!Object.hasOwn(selectors,target.key))return reply({error:'unsupported article'},400);
  try{
   const item=await source(target.url,s=>readArticle(s,target));
   return reply({item});
  }catch{return reply({error:'article unavailable'},422)}
 }
 return reply({error:'unsupported operation'},400);
}
