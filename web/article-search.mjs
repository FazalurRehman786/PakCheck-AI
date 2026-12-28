// PMC via NCBI E-Utilities. Only fixed endpoints receive the masked phrases.
// Search results identify candidates. They are never positive evidence by themselves.
import {fetchPublic,articleLicense,doiURL} from './sources.mjs?v=1.18.0';
import {sourceKey} from './public-web.mjs?v=1.18.0';
const BASE='https://eutils.ncbi.nlm.nih.gov/entrez/eutils/';
const idRE=/^[1-9]\d{0,10}$/;
const doiRE=/^10\.\d{4,9}\/[\w.()/:;+-]{1,170}$/i;
const line=el=>el?.textContent?.replace(/\s+/gu,' ').trim()||'';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const service=(op,params)=>BASE+op+'.fcgi?'+new URLSearchParams({db:'pmc',...params,tool:'pakcheck_ai'});
export function bodyQuery(phrases){
 if(!phrases.length||phrases.length>16||phrases.some(p=>!/^[\p{L}\p{M}\p{Nd}]+(?: [\p{L}\p{M}\p{Nd}]+){4}$/u.test(p)))throw Error('Invalid search window');
 return '('+phrases.map(p=>'"'+p+'"[body]').join(' OR ')+') AND open access[filter]';
}
export function articleFromXML(node,requested){
 const meta=node.querySelector(':scope > front > article-meta');
 const val=q=>line(meta?.querySelector(q));
 const raw=val('article-id[pub-id-type="pmcid"]')||val('article-id[pub-id-type="pmc"]');
 const id=raw.replace(/^PMC/i,'');
 if(!idRE.test(id)||!requested.has(id))return null;
 const license=articleLicense(meta);
 if(!license)return null;
 const title=val('title-group > article-title');
 const doi=val('article-id[pub-id-type="doi"]').toLowerCase();
 const year=val('pub-date[pub-type="epub"] year')||val('pub-date year');
 const authors=Array.from(meta.querySelectorAll('contrib[contrib-type="author"]')).slice(0,30)
  .map(el=>[line(el.querySelector('given-names')),line(el.querySelector('surname'))].filter(Boolean).join(' ')||line(el.querySelector('collab'))).filter(Boolean);
 // JATS has separate front matter and references. Do not include either, or
 // captions, notes, repeated table cells or supplementary material.
 const paragraphs=[];
 for(const el of node.querySelectorAll(':scope > body p')){
  if(el.parentElement?.closest('p,table-wrap,fig,abstract,ref-list,fn,supplementary-material,sub-article,app,boxed-text'))continue;
  const p=line(el);
  if(p)paragraphs.push(p);
 }
 const text=paragraphs.join('\n\n');
 if(!title||text.length<20)return null;
 const pmcid='PMC'+id,validDOI=doiRE.test(doi);
 return {id:pmcid,pmcid,title,authors,year,license,licenseLabel:'License',doi:validDOI?doi:undefined,
  provider:'PubMed Central · NCBI',category:'Open-access journal article',bodyVerified:true,
  url:validDOI?doiURL(doi):'https://pmc.ncbi.nlm.nih.gov/articles/'+pmcid+'/',
  clippedBody:text.length>650000,text:text.slice(0,650000)};
}
export function readArticles(xml,ids){
 const valid=new Set(ids);
 if(xml.documentElement?.localName!=='pmc-articleset')throw Error('Invalid PMC download');
 const out=[];
 for(const node of xml.documentElement.children){
  if(node.localName!=='article')continue;
  const article=articleFromXML(node,valid);
  if(article){out.push(article);valid.delete(article.pmcid.slice(3));}
 }
 return out;
}
// One queue per document. The subsequent DOI lookups share this budget.
// Bound memory for low-cost devices and keep requests below three per second.
export function ncbiPass({request=fetchPublic,parse=readArticles,budget=48,interval=450}={}){
 const seen=new Set();
 let earliest=0,halted=0;
 async function call(url,type,max){
  if(halted)throw Object.assign(Error('Unavailable'),{status:halted});
  if(Date.now()<earliest)await wait(earliest-Date.now());
  if(globalThis.navigator?.onLine===false)throw Error('Offline');
  earliest=Date.now()+interval;
  try{return await request(url,type,max,23000);}
  catch(e){if([401,403,429].includes(e.status))halted=e.status;throw e;}
 }
 async function search(term,n=4){
  const r=await call(service('esearch',{term,retmax:String(n),retmode:'json',sort:'relevance'}),'json',150000);
  const result=r?.esearchresult,ids=result?.idlist;
  if(!Array.isArray(ids)||result.ERROR||!/^\d+$/.test(result.count)||ids.some(id=>typeof id!=='string'||!idRE.test(id)))throw Error('Invalid PMC search reply');
  const fresh=[...new Set(ids)].filter(id=>!seen.has(id));
  const chosen=fresh.slice(0,budget);
  const row={sources:[],records:ids.length,bodyRequests:chosen.length,downloaded:0,limited:fresh.length-chosen.length,more:+result.count>ids.length&&budget>chosen.length};
  if(!chosen.length)return row;
  budget-=chosen.length;
  for(const id of chosen)seen.add(id);
  try{
    const xml=await call(service('efetch',{id:chosen.join(','),retmode:'xml'}),'xml',6800000);
    row.sources=parse(xml,chosen);
    row.downloaded=row.sources.length;
  }catch(err){
    row.bodyError=err.status?'HTTP '+err.status:'download unavailable';
    if(halted)row.more=false;
  }
  return row;
 }
 const lookup=phrases=>search(bodyQuery(phrases));
 // Identifiers originate in masked text or a matching catalog lead. Never
 // fetch a URL or a host selected by the document or supplied by an index.
 lookup.references=async(ids,dois)=>{
   const fields=[...new Set(ids.filter(id=>idRE.test(id)).map(id=>id+'[uid]')),...new Set(dois.filter(d=>doiRE.test(d)).map(d=>'"'+d+'"[doi]'))].slice(0,6);
   if(!fields.length||!budget)return null;
   return search('('+fields.join(' OR ')+') AND open access[filter]',fields.length);
 };
 return lookup;
}
export function metadataOnly(s){
 return !!(s.abstractOnly||s.descriptionOnly||s.snippetOnly||/\babstract\b/i.test(s.category||''));
}
// Preserve coverage rows and show which lookups yielded only metadata.
// Filter before merging DOI duplicates to avoid credit for a metadata fragment.
export function evidenceRows(rows){
 return rows.map(r=>{
  if(r.evidenceOnly)return r;
  const sources=r.sources.filter(s=>!metadataOnly(s)&&s.text?.length>=20);
  const leads=(r.leads||0)+r.sources.length-sources.length;
  const screened=r.screened==null?sources.length:Math.max(sources.length,r.screened-(r.sources.length-sources.length));
  return {...r,screened,sources,leads,evidenceOnly:true};
 });
}
export function bodyTotals(rows){
 const ids=new Set(),clipped=new Set();
 for(const r of rows)for(const id of r.articleKeys||[])ids.add(id);
 for(const r of rows)for(const src of r.sources){
  if(!src.bodyVerified||r.local||metadataOnly(src))continue;
  const id=sourceKey(src);
  if(id){ids.add(id);if(src.clippedBody)clipped.add(id);}
 }
 return {articles:ids.size,clipped:clipped.size,leads:rows.reduce((n,r)=>n+(r.leads||0),0)};
}
