import { doiURL, fetchPublic, safeUrl, pmcRecords } from './sources.mjs?v=1.19.0';
import { cleanPhrase, MAX_PHRASES } from './discovery.mjs?v=1.19.0';

const plos = 'https://api.plos.org/search';
const mastodon = 'https://mastodon.social/api/v1';
const bluesky = 'https://public.api.bsky.app/xrpc';
const stack = 'https://api.stackexchange.com/2.3';
const stackLicense = 'https://stackoverflow.com/help/licensing';
const commons = 'https://creativecommons.org/licenses/by-sa/4.0/';
const plosTerms = 'https://plos.org/terms-of-use/';
const MAX_TEXT = 180_000;
export const SOURCE_LINK_LIMIT = 8;

export const WEB_PROVIDERS = ['PLOS articles', 'Wikipedia pages', 'Mastodon posts', 'Bluesky posts', 'Stack Exchange posts'];
export const DEFAULT_PROVIDERS = ['PubMed Central', 'PLOS articles', 'Wikipedia pages', 'Mastodon posts', 'Stack Exchange posts'];

const instance = (host, path, params) => host + path + '?' + new URLSearchParams(params);
const list = input => Array.isArray(input) ? input : input ? [input] : [];
const clip = (str, max) => Array.from(str).slice(0, max).join('');
const atDate = date => /^\d{4}-\d{2}-\d{2}/.exec(date || '')?.[0] || '';
const epochDate = epoch => Number.isFinite(epoch) && epoch >= 0 && epoch <= 4_000_000_000 ?
  new Date(epoch * 1000).toISOString().slice(0, 10) : '';
const plain = text => {
  const str = list(text).join('\n')
    .replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/\s*(?:script|style)>/gi, ' ')
    .replace(/<\/?(?:p|br|li|div|h[1-6]|blockquote)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, ' ').replace(/</g, '&lt;');
  let value=str;
  if(str.includes('&')){
    if(typeof document!=='undefined'){
      const node=document.createElement('textarea');
      node.innerHTML=str;
      value=node.value;
    }else{
      value=str.replace(/&(lt|gt|amp|quot|apos|nbsp|#39);/ig,(_,k)=>({lt:'<',gt:'>',amp:'&',quot:'"',apos:"'",nbsp:' ','#39':"'"}[k.toLowerCase()]));
    }
  }
  return value.replace(/[^\S\n]+/gu, ' ').replace(/ *\n+ */g, '\n').trim();
};
const publicResult = (rows, detail) => {
  const metadata = rows.map(({title,authors,url,year}) => ({title,authors,url,year}));
  return { metadata, sources:rows.filter(x => x.text?.trim().length >= 20), detail };
};
const titleFor = (text, fallback) => text.length > 76 ? clip(text.replace(/\s+/g, ' '), 72) + '…' : text || fallback;

function article(row,includeTitle=true) {
  if (!/^10\.1371\//i.test(row.id || '')) return null;
  const doi = row.id.toLowerCase();
  const body = plain(row.body);
  const abstract = plain(row.abstract);
  const excerpt = body || abstract;
  const text = excerpt;
  const date = atDate(row.publication_date);
  return {
    id:'doi:' + doi, doi, title:plain(row.title_display) || doi, authors:list(row.author_display).map(plain),
    date, year:date.slice(0,4), url:doiURL(doi), provider:'PLOS',
    category:body ? 'Open-access journal article' : 'Open-access journal abstract',
    license:plosTerms, abstractOnly:!body,bodyVerified:!!body,clippedBody:body.length>650000,text:text.slice(0,650000)
  };
}

async function plosResults(query, rows, fullOnly = false, includeTitle = true) {
  const url = instance(plos, '', {
    q:query, fl:'id,title_display,author_display,publication_date,body', rows:String(rows), wt:'json',
    ...(fullOnly ? {fq:'doc_type:full'} : {})
  });
  const payload = await fetchPublic(url, 'json', 4_500_000,20000);
  const docs = payload.response?.docs;
  if (!Array.isArray(docs)) throw new Error('The article catalog returned an invalid response.');
  return docs.map(row=>article(row,includeTitle)).filter(Boolean);
}

export async function plosBodySearch(phrases) {
  const q='body:('+phrases.map(p=>'"'+p+'"').join(' OR ')+')';
  const rows=await plosResults(q,6,true,false);
  return {sources:rows.filter(r=>r.bodyVerified&&r.text.length>=20),records:rows.length,more:rows.length===6};
}

export async function wikiResults(lang, params) {
  const host = 'https://' + lang + '.wikipedia.org';
  const data = await fetchPublic(instance(host, '/w/api.php', {
    action:'query', prop:'extracts|info', inprop:'url', explaintext:'1', format:'json',
    formatversion:'2', origin:'*', redirects:'1', ...params
  }));
  if (data.error) throw new Error('Wikipedia did not accept this search.');
  return list(data.query?.pages).filter(page => Number.isSafeInteger(page.pageid) && page.extract?.trim()).map(page => ({
    id:'wiki-' + lang + '-' + page.pageid, title:String(page.title), authors:['Wikipedia contributors'],
    url:safeUrl(page.canonicalurl || page.fullurl) || host + '/?curid=' + page.pageid,
    provider:lang === 'ur' ? 'Urdu Wikipedia' : lang==='en'?'Wikipedia':lang.toUpperCase()+' Wikipedia', category:'Public reference webpage',
    text:String(page.extract || '').slice(0, MAX_TEXT), license:commons
  }));
}

export function mastodonPost(status) {
  const post = status?.reblog || status;
  if (post?.visibility !== 'public' || !post.account || !/^\d+$/.test(post.id)) return null;
  const url = safeUrl(post.url);
  if (!url) return null;
  const text = plain(post.content);
  const date = atDate(post.created_at);
  return { id:'mastodon:' + post.id, title:titleFor(text, 'Mastodon post'),
    authors:['@' + post.account.acct], date, year:date.slice(0,4), url, text:text.slice(0,12_000),
    provider:'Mastodon', category:'Public social post' };
}

export function blueskyPost(post) {
  const match = /^at:\/\/(did:[\w:%.-]+)\/app\.bsky\.feed\.post\/([\w.-]+)$/u.exec(post?.uri || '');
  if (!match || typeof post.record?.text !== 'string') return null;
  const text = post.record.text.trim();
  const date = atDate(post.record.createdAt);
  return { id:'bsky:' + match[1] + ':' + match[2], title:titleFor(text, 'Bluesky post'),
    authors:post.author?.handle ? ['@' + post.author.handle] : [], date, year:date.slice(0,4),
    url:'https://bsky.app/profile/' + match[1] + '/post/' + match[2],
    text:text.slice(0,12_000), provider:'Bluesky', category:'Public social post' };
}

export function stackPost(site, row) {
  const type = row.question_id && !row.answer_id ? 'question' : 'answer';
  const id = type === 'question' ? row.question_id : row.answer_id;
  if (!Number.isSafeInteger(id)) return null;
  const host = site === 'stackoverflow' ? 'stackoverflow.com' : site + '.stackexchange.com';
  const date = epochDate(row.creation_date);
  const text = plain(row.body);
  return { id:'stack:' + site + ':' + id, title:plain(row.title) || titleFor(text,'Stack Exchange ' + type),
    authors:row.owner?.display_name ? [plain(row.owner.display_name)] : [],
    date, year:date.slice(0,4), url:safeUrl(row.link) || 'https://' + host + '/' + (type === 'answer' ? 'a/' : 'q/') + id,
    text:text.slice(0, MAX_TEXT), provider:'Stack Exchange', category:'Public community post', license:stackLicense };
}

function publicTag(topic) {
  const explicit = /#([\p{L}\p{M}\p{N}_]{1,50})/u.exec(topic);
  const token = explicit?.[1] || topic.match(/[\p{L}\p{M}\p{N}_]{2,50}/u)?.[0];
  if (!token) throw new Error('Enter a searchable word or #hashtag for Mastodon.');
  return token;
}

async function forTopic(provider, topic) {
  if (provider === 'PLOS articles') {
    const terms = [...new Set(topic.match(/[\p{L}\p{M}\p{N}]{2,40}/gu) || [])].slice(0,10);
    if (!terms.length) throw new Error('Enter a public article topic.');
    const rows = await plosResults(terms.map(word => '"' + word + '"').join(' AND '), 8);
    return publicResult(rows, 'Article bodies or abstracts returned by PLOS');
  }
  if (provider === 'Wikipedia pages') {
    const lang = /\p{Script=Arabic}/u.test(topic) ? 'ur' : 'en';
    const rows = await wikiResults(lang, {generator:'search',gsrsearch:topic,gsrlimit:'6',exlimit:'6',exintro:'1'});
    return publicResult(rows, 'Matching reference-page introductions');
  }
  if (provider === 'Mastodon posts') {
    const tag = publicTag(topic);
    const statuses = await fetchPublic(instance(mastodon,'/timelines/tag/' + encodeURIComponent(tag),{limit:'18'}));
    if (!Array.isArray(statuses)) throw new Error('The Mastodon server returned an invalid response.');
    return publicResult(statuses.map(mastodonPost).filter(Boolean), 'Public #' + tag + ' timeline at mastodon.social');
  }
  if (provider === 'Bluesky posts') {
    const data = await fetchPublic(instance(bluesky,'/app.bsky.feed.searchPosts',{q:topic,limit:'15',sort:'top'}));
    if (!Array.isArray(data.posts)) throw new Error('The Bluesky endpoint returned an invalid response.');
    return publicResult(data.posts.map(blueskyPost).filter(Boolean), 'Public search results returned by Bluesky');
  }
  const sites = ['academia','stackoverflow'];
  const data = await Promise.allSettled(sites.map(async site => {
    const result = await fetchPublic(instance(stack,'/search/advanced',{
      q:topic,site,filter:'withbody',pagesize:'7',sort:'relevance'
    }));
    if (!Array.isArray(result.items)) throw new Error('The community catalog returned an invalid response.');
    return result.items.map(row => stackPost(site,row)).filter(Boolean);
  }));
  if (data.every(x => x.status === 'rejected')) throw data[0].reason;
  const searched = sites.filter((_,i) => data[i].status === 'fulfilled').join(', ');
  const failed = sites.filter((_,i) => data[i].status === 'rejected').join(', ');
  return publicResult(data.flatMap(x => x.status === 'fulfilled' ? x.value : []),
    'Communities searched: ' + searched + (failed ? '. Unavailable: ' + failed : ''));
}

export function sourceKey(source) {
  if(source.provided)return source.id;
  const doi = source.doi || (/^https?:\/\/doi\.org\/(10\.\d{4,9}\/.+)/i.exec(source.url || '')?.[1]);
  if (doi) {
    try {return 'doi:' + decodeURIComponent(doi).toLowerCase();}
    catch {return 'doi:' + doi.toLowerCase();}
  }
  const key = safeUrl(source.url);
  if (!key) return source.id;
  const url = new URL(key);
  // A permanent revision and the live version of the same Urdu entry
  // contribute a single source, with separate evidence buffers.
  if (url.hostname==='ur.wikipedia.org' && source.title && source.provider==='Urdu Wikipedia')
    return 'wiki:ur:'+source.title.normalize('NFC').replace(/_/g,' ').trim();
  url.hash = '';
  url.pathname = url.pathname.replace(/\/$/,'') || '/';
  return url.href;
}

const memo = new Map();
function cached(key, fn) {
  const prior = memo.get(key);
  if (prior && Date.now() - prior.when < 180_000) return prior.promise;
  if (memo.size >= 25) memo.delete(memo.keys().next().value);
  const promise = fn().catch(error => { memo.delete(key); throw error; });
  memo.set(key,{when:Date.now(),promise});
  return promise;
}

function issue(error) {
  if (error.name === 'AbortError') return 'Provider request timed out.';
  if (error.status) return 'Provider returned HTTP ' + error.status + '.';
  if (error instanceof TypeError) return 'The browser could not reach this provider.';
  return error.message;
}

export async function searchWebTopics(topic, providers, onStage = () => {}) {
  return Promise.all(providers.map(async provider => {
    try {
      const result = await cached(provider + '\n' + topic,() => forTopic(provider,topic));
      return { provider,state:'searched', ...result };
    } catch (error) {
      return { provider,state:'unavailable',detail:issue(error),metadata:[],sources:[] };
    } finally { onStage({key:'catalog',name:provider}); }
  }));
}

export async function searchPlosPhrases(phrases,onStage=()=>{}) {
  const provider='PLOS exact-phrase search';
  const response=await Promise.allSettled(phrases.map(phrase=>cached(provider+'\n'+phrase,()=>{
    const search='body:"'+phrase+'" OR abstract:"'+phrase+'" OR title:"'+phrase+'"';
    return plosResults(search,4,true);
  })));
  const dedup=new Map();
  let failures=0;
  for (const row of response) {
    if (row.status==='rejected') {failures++;continue;}
    for (const article of row.value) dedup.set(article.id,article);
  }
  const rows=[...dedup.values()];
  const state=failures===response.length?'unavailable':failures?'partly searched':'searched';
  const completed=phrases.length-failures;
  const detail=completed+(completed===1?' exact phrase lookup completed':' exact phrase lookups completed') + (failures?' · '+failures+' failed':'') +
    (!rows.length && completed>0?' · No candidate article text returned':'');
  onStage({key:'catalog',name:provider});
  return {provider,state,...publicResult(rows,detail)};
}

async function searchByPhrases(provider,phrases,lookup,onStage) {
  try {
    const result=await cached(provider+'\n'+phrases.join('\n'),lookup);
    return {provider,state:'searched',...result};
  } catch (error) {
    return {provider,state:'unavailable',detail:issue(error),metadata:[],sources:[]};
  } finally {onStage({key:'catalog',name:provider});}
}

export async function searchArticlePhrases(input,onStage = () => {}) {
  const phrases=[...new Set(input.map(cleanPhrase).filter(Boolean))].slice(0,MAX_PHRASES);
  if (!phrases.length) return [];
  const terms=phrases.map(phrase=>'"'+phrase+'"').join(' OR ');
  const wikipedia=async () => {
    // MediaWiki can return one full extract per query. Split long searches
    // into small groups by language. Never count metadata-only responses.
    const groups=[];
    for (const phrase of phrases) {
      const lang=/\p{Script=Arabic}/u.test(phrase)?'ur':'en';
      const group=groups.find(row=>row.lang===lang && row.terms.length<2);
      if (group) group.terms.push('"'+phrase+'"');
      else groups.push({lang,terms:['"'+phrase+'"']});
    }
    const results=await Promise.allSettled(groups.map(group=>wikiResults(group.lang,{
      generator:'search',gsrsearch:group.terms.join(' OR '),gsrlimit:'1',exlimit:'1'
    })));
    const failures=results.filter(row=>row.status==='rejected');
    if (failures.length===groups.length) throw failures[0].reason;
    const unique=new Map();
    for (const row of results) {
      if (row.status==='fulfilled') for (const page of row.value) unique.set(page.id,page);
    }
    const rows=[...unique.values()];
    const detail=(groups.length-failures.length)+' of '+groups.length+' searches completed · '+rows.length+' readable pages';
    return {...publicResult(rows,detail),state:failures.length?'partly searched':'searched'};
  };
  return Promise.all([
    searchPlosPhrases(phrases,onStage),
    searchByPhrases('Europe PMC exact-phrase search',phrases,()=>pmcRecords(terms),onStage),
    searchByPhrases('Wikipedia exact-phrase search',phrases,wikipedia,onStage)
  ]);
}

const DOI = /^10\.1371\/[a-z0-9._/-]{1,140}$/i;
function linkRoute(url) {
  const name = url.hostname;
  if (name === 'doi.org' || name === 'journals.plos.org') {
    const doi = name === 'doi.org' ? decodeURIComponent(url.pathname.slice(1)) : url.searchParams.get('id') || '';
    if (DOI.test(doi)) return async () => (await plosResults('id:"' + doi + '"',1))[0];
    if (name==='doi.org' && /^10\.\d{4,9}\/[-._;()/:a-z0-9]+$/i.test(doi)) {
      return async () => (await pmcRecords('DOI:"'+doi+'"',1)).sources[0];
    }
  }
  if (name==='pmc.ncbi.nlm.nih.gov' || name==='www.ncbi.nlm.nih.gov' || name==='europepmc.org') {
    const pmcid=/\/(?:articles|article\/pmc)\/(PMC\d+)\/?$/i.exec(url.pathname)?.[1];
    if (pmcid) return async () => (await pmcRecords('PMCID:'+pmcid.toUpperCase(),1)).sources[0];
  }
  if (['en.wikipedia.org','ur.wikipedia.org'].includes(name) && url.pathname.startsWith('/wiki/')) {
    const title = decodeURIComponent(url.pathname.slice(6)).slice(0,260).replace(/_/g,' ');
    return async () => (await wikiResults(name.slice(0,2),{titles:title,exlimit:'1'}))[0];
  }
  const masto = /^\/@[^/]+\/(\d{5,25})\/?$/.exec(url.pathname);
  if (name === 'mastodon.social' && masto) {
    return async () => mastodonPost(await fetchPublic(mastodon + '/statuses/' + masto[1]));
  }
  const at = /^\/profile\/([a-z0-9%:._-]{3,160})\/post\/([\w.-]{5,48})\/?$/i.exec(url.pathname);
  if (name === 'bsky.app' && at) {
    return async () => {
      const account = decodeURIComponent(at[1]);
      if (!/^(?:did:[\w:%.-]+|[a-z0-9][a-z0-9.-]+\.[a-z]+)$/i.test(account)) return null;
      const response = await fetchPublic(instance(bluesky,'/app.bsky.feed.getPostThread',{
        uri:'at://' + account + '/app.bsky.feed.post/' + at[2], depth:'0',parentHeight:'0'
      }));
      return blueskyPost(response.thread?.post);
    };
  }
  const stackHost = /^([a-z\d-]{2,42})\.stackexchange\.com$/.exec(name);
  const stackSite = name === 'stackoverflow.com' ? 'stackoverflow' : stackHost?.[1];
  const stackPath = /^\/(?:questions|q|a|answers)\/(\d{1,13})(?:\/|$)/.exec(url.pathname);
  if (stackSite && stackPath) {
    const type = /^\/(?:a|answers)\//.test(url.pathname) ? 'answers' : 'questions';
    return async () => {
      const data = await fetchPublic(instance(stack,'/' + type + '/' + stackPath[1],{site:stackSite,filter:'withbody'}));
      return data.items?.[0] ? stackPost(stackSite,data.items[0]) : null;
    };
  }
  return null;
}

// These are local suggestions only. Use the same allowlist as manual retrieval.
// Never carry a URL fragment, a credential or a tracking query into a lookup.
export function suggestedLinks(text) {
  const found=new Map();
  for (const match of text.matchAll(/https:\/\/[^\s<>"“”]+|\b10\.\d{4,9}\/[-._;()/:a-z0-9]+/giu)) {
    const raw=match[0].replace(/[.,;:!?\]}>…۔،]+$/u,'');
    const value=raw.endsWith(')') && !raw.includes('(')?raw.slice(0,-1):raw;
    if (value.length>420) continue;
    try {
      const url=new URL(/^10\./.test(value)?doiURL(value):value);
      if (url.username || url.password || url.port || url.protocol!=='https:') continue;
      const id=url.hostname==='journals.plos.org' && url.searchParams.get('id');
      url.search='';
      url.hash='';
      if (id) url.searchParams.set('id',id);
      if (linkRoute(url)) found.set(url.href.toLowerCase(),url.href);
      if (found.size===SOURCE_LINK_LIMIT) break;
    } catch { /* An incomplete URL or DOI cannot authorize a request. */ }
  }
  return [...found.values()];
}

export async function fetchSourceLinks(values,onStage = () => {}) {
  return Promise.all([...new Set(values)].slice(0,SOURCE_LINK_LIMIT).map(async (input,i) => {
    const sourceUrl = /^10\.\d{4,9}\/\S+$/i.test(input) ? doiURL(input) : safeUrl(input);
    const provider = 'Public link ' + (i+1);
    const row = {provider,url:sourceUrl,metadata:[],sources:[]};
    try {
      const url = sourceUrl ? new URL(sourceUrl) : null;
      const lookup = url?.protocol === 'https:' && !url.port ? linkRoute(url) : null;
      if (!lookup) return {...row,state:'text needed',detail:'Add an authorized excerpt for this link.'};
      const source = await cached('url:' + sourceUrl,lookup);
      if (!source?.text || source.text.length < 20) {
        return {...row,state:'text needed',detail:'The source did not return public, readable text. Add an authorized excerpt.'};
      }
      return {...row,state:'retrieved',...publicResult([source])};
    } catch (error) {
      return {...row,state:'unavailable',detail:issue(error) + ' You can add an authorized excerpt.'};
    } finally {onStage({key:'catalog',name:provider});}
  }));
}

export function clearPublicCache(){memo.clear();}
