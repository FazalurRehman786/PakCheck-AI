import {DOMParser} from 'linkedom/worker';
const EPMC = 'https://www.ebi.ac.uk/europepmc/webservices/rest';
const DOI_RE = /\b10\.\d{4,9}\/[-._;()/:A-Z0-9%+]+/gi;
const SAFE_DOI = /^10\.\d{4,9}\/[\w.()/:;%-]+$/i;
const LICENSE_RE = /^https?:\/\/creativecommons\.org\/(?:licenses\/by(?:-sa)?\/|publicdomain\/(?:zero|mark)\/)/i;

export const safeUrl = value => {
  try {
    const url = new URL(value);
    return /^(?:http|https):$/.test(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
};
export const doiURL = doi => 'https://doi.org/' + doi.split('/').map(encodeURIComponent).join('/');
const plain = value => String(value || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const timeout = ms => {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), ms);
  return { signal: abort.signal, stop: () => clearTimeout(timer) };
};

export async function fetchPublic(url, type = 'json', max = 2_500_000, milliseconds=12500) {
  const guard = timeout(milliseconds);
  try {
    const response = await fetch(url, { signal: guard.signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
    if (!response.ok) {
      const failure = new Error('HTTP ' + response.status);
      failure.status = response.status;
      throw failure;
    }
    const reader = response.body?.getReader();
    if (!reader) throw new Error('Empty network response');
    const decode = new TextDecoder();
    let size = 0, body = '';
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > max) throw new Error('Response size limit exceeded');
        body += decode.decode(value, { stream: true });
      }
      body += decode.decode();
    } finally { await reader.cancel().catch(() => {}); }
    return type === 'xml' ? parseXML(body) : JSON.parse(body);
  } finally { guard.stop(); }
}

function parseXML(text) {
  if (/<!ENTITY/i.test(text)) throw new Error('Unexpected external XML entities');
  const xml = new DOMParser().parseFromString(text.replace(/<!DOCTYPE[^>]*>/ig, ''), 'application/xml');
  if (xml.querySelector('parsererror')) throw new Error('Invalid provider XML');
  return xml;
}

const crossrefRecord = row => ({
  title: plain(row.title?.[0]), authors: (row.author || []).slice(0, 20).map(x => x.family ? [x.given, x.family].filter(Boolean).join(' ') : plain(x.name)),
  year: row.published?.['date-parts']?.[0]?.[0] ?? row.issued?.['date-parts']?.[0]?.[0] ?? null,
  url: row.DOI ? doiURL(row.DOI) : safeUrl(row.URL), doi: row.DOI?.toLowerCase() || null
});

async function searchProvider(provider, topic) {
  const q = encodeURIComponent(topic);
  switch (provider) {
    case 'Crossref': {
      const data = await fetchPublic('https://api.crossref.org/works?rows=6&query.bibliographic=' + q);
      return data.message.items.map(crossrefRecord);
    }
    case 'OpenAlex': {
      const data = await fetchPublic('https://api.openalex.org/works?per_page=6&search=' + q);
      return data.results.map(row => ({
        title: plain(row.display_name), authors: row.authorships.slice(0, 20).map(x => x.author.display_name),
        year: row.publication_year, url: safeUrl(row.doi || row.id)
      }));
    }
    case 'DOAJ': {
      const data = await fetchPublic('https://doaj.org/api/search/articles/' + q + '?pageSize=6');
      return data.results.map(({ bibjson: row }) => ({
        title: plain(row.title), authors: (row.author || []).slice(0, 20).map(x => x.name),
        year: row.year, url: safeUrl(row.link?.[0]?.url)
      }));
    }
    case 'Semantic Scholar': {
      const data = await fetchPublic('https://api.semanticscholar.org/graph/v1/paper/search?limit=6&fields=title,year,authors,url&query=' + q);
      return (data.data || []).map(row => ({
        title: plain(row.title), authors: row.authors.map(x => x.name), year: row.year, url: safeUrl(row.url)
      }));
    }
    case 'arXiv': {
      const xml = await fetchPublic('https://export.arxiv.org/api/query?max_results=6&search_query=' + encodeURIComponent('all:"' + topic.replace(/["]/g, '') + '"'), 'xml');
      return [...xml.getElementsByTagName('entry')].map(row => ({
        title: plain(row.querySelector('title')?.textContent),
        authors: [...row.querySelectorAll('author name')].map(x => plain(x.textContent)),
        year: row.querySelector('published')?.textContent?.slice(0, 4),
        url: safeUrl(row.querySelector('id')?.textContent?.replace(/^http:/, 'https:'))
      }));
    }
    default: throw new Error('Provider is not configured');
  }
}

export function articleLicense(xml) {
  for (const row of xml.querySelectorAll(xml.localName==='article-meta'?':scope > permissions > license':'article-meta permissions license')) {
    for (const entry of [row, ...row.querySelectorAll('ext-link')]) {
      const href = [...entry.attributes].find(a => a.localName === 'href')?.value;
      if (LICENSE_RE.test(href || '')) return href;
    }
    const found = row.textContent.match(/https?:\/\/creativecommons\.org\/(?:licenses\/by(?:-sa)?|publicdomain\/(?:zero|mark))\/\d+\.\d+\/?/i);
    if (found) return found[0];
  }
  return null;
}

function licenseFromRecord(row) {
  const type=/^cc[ -]?(by(?:[ -]sa)?|0)$/i.exec(row.license || '')?.[1]?.toLowerCase();
  if (type) return 'https://europepmc.org/articles/'+row.pmcid;
  return null;
}

async function openArticle(row,meta,withBody=true) {
  let xml;
  if(withBody)try {
    xml=await fetchPublic(EPMC+'/'+row.pmcid+'/fullTextXML','xml',4_500_000,18000);
  } catch {
    // A licensed abstract can still be compared if the full text is unavailable.
  }
  const license=(xml && articleLicense(xml)) || licenseFromRecord(row);
  const abstract=plain(row.abstractText);
  const body=xml && license ? [...xml.querySelectorAll('article > body p')]
    .map(p=>plain(p.textContent)).join('\n\n') : '';
  const text=(body||abstract).slice(0,650_000);
  if (!license || text.length<20) return null;
  return {...meta, id:row.pmcid, doi:row.doi, license,licenseLabel:xml?'License':String(row.license).toUpperCase(), text,
    category:body?'Open-access journal article':'Open-access journal abstract',
    provider:'PubMed Central via Europe PMC', abstractOnly:!body,bodyVerified:!!body,pmcid:row.pmcid,clippedBody:body.length>650_000};
}

async function pmcList(query,limit) {
  const params=new URLSearchParams({
    query:'IN_PMC:Y AND OPEN_ACCESS:Y AND ('+query+')',
    format:'json',resultType:'core',pageSize:String(limit)
  });
  const data=await fetchPublic(EPMC+'/search?'+params,'json',4_500_000,20000);
  if (!Array.isArray(data.resultList?.result)) throw new Error('Invalid article search response.');
  const items=data.resultList.result.filter(x=>/^PMC\d+$/.test(x.pmcid));
  const records=[...new Map(items.map(item=>[item.pmcid,item])).values()];
  const metadata=records.map(row=>({
    title:plain(row.title),authors:String(row.authorString || '').split(/,\s*/).filter(Boolean),
    year:row.pubYear,url:row.doi?doiURL(row.doi):'https://pmc.ncbi.nlm.nih.gov/articles/'+row.pmcid+'/'
  }));
  return {records,metadata};
}
// One independent budget per submitted document. The index searches every
// eligible batch. Only content with an accepted open licence is compared.
// Prefer a new article body when the search words are outside its abstract.
export function pmcPass(search=pmcList,article=openArticle,bodyBudget=8){
  const seen=new Set();
  return async phrases=>{
    const query=phrases.map(s=>(search===pmcList?'BODY:':'')+'"'+s+'"').join(' OR ');
    const {records,metadata}=await search(query,12);
    const unique=records.map((row,i)=>({row,i})).filter(({row})=>!seen.has(row.pmcid));
    const rank=({row})=>{
      const words=plain(row.abstractText).toLowerCase().replace(/[^\p{L}\p{Nd}]+/gu,' ');
      return (licenseFromRecord(row)?4:0)+(phrases.some(p=>words.includes(p))?0:2);
    };
    const candidates=unique.filter(({row})=>!row.license||licenseFromRecord(row));
    candidates.sort((a,b)=>rank(b)-rank(a));
    const chosen=bodyBudget>0?candidates[0]?.row.pmcid:null;
    if(chosen)bodyBudget--;
    let downloaded=0;
    const jobs=unique.map(async({row,i})=>{
      seen.add(row.pmcid);
      const item=await article(row,metadata[i],row.pmcid===chosen);
      if(item&&!item.abstractOnly)downloaded++;
      return item;
    });
    const results=await Promise.allSettled(jobs);
    const sources=results.filter(r=>r.status==='fulfilled'&&r.value?.text?.length>=20).map(r=>r.value);
    return {sources,records:records.length,bodyRequests:chosen?1:0,downloaded};
  };
}
export async function pmcRecords(query,limit=6) {
  const {records,metadata}=await pmcList(query,limit);
  const fetched=await Promise.allSettled(records.map((row,i)=>openArticle(row,metadata[i])));
  const sources=fetched.filter(r=>r.status==='fulfilled' && r.value).map(r=>r.value);
  const abstracts=sources.filter(source=>source.abstractOnly).length;
  return {metadata,sources,failedFullText:records.length-sources.length+abstracts,
    detail:records.length+(records.length===1?' record':' records')+' · '+(sources.length-abstracts)+' full texts · '+abstracts+(abstracts===1?' abstract':' abstracts')};
}

function searchPMC(topic) {
  return pmcRecords('"'+topic.replace(/"/g,'')+'"');
}

const searchCache = new Map();
export const PROVIDERS = ['PubMed Central', 'Crossref', 'OpenAlex', 'DOAJ', 'Semantic Scholar', 'arXiv', 'CORE'];

export async function publicSources(topic, providers, backend = false, onStage = () => {}) {
  if (!topic.trim() || topic.length > 100) throw new Error('Enter a public research topic of 1–100 characters.');
  const results = await Promise.all(providers.map(async provider => {
    const key = provider + ':' + topic;
    const prior = searchCache.get(key);
    if (prior && Date.now() - prior.when < 20 * 60 * 1000) return prior.value;
    try {
      let data;
      if (backend) {
        const r = await fetch('/api/public/search?' + new URLSearchParams({ provider, topic }));
        if (!r.ok) throw new Error('HTTP ' + r.status);
        data = await r.json();
      } else if (provider === 'PubMed Central') data = await searchPMC(topic);
      else if (provider === 'CORE') return { provider, state:'key_required', metadata: [], sources: [] };
      else data = { metadata: await searchProvider(provider, topic), sources: [] };
      const result = { provider, state: 'searched', ...data };
      if (searchCache.size >= 24) searchCache.delete(searchCache.keys().next().value);
      searchCache.set(key, { when: Date.now(), value: result });
      return result;
    } catch (error) {
      return { provider, state: 'unavailable', detail: error.name === 'AbortError' ? 'Timed out' : error.message, metadata: [], sources: [] };
    } finally { onStage({ key: 'catalog', name: provider }); }
  }));
  return results;
}

function trimDOI(value) {
  let trimmed = value.replace(/[.,;:]+$/g, '');
  while (trimmed.endsWith(')') && (trimmed.match(/\)/g)||[]).length > (trimmed.match(/\(/g)||[]).length) trimmed = trimmed.slice(0,-1);
  return trimmed.toLowerCase();
}

function referenceSections(text) {
  const heading = /^(?:[ \t#]*)(?:references|bibliography|works cited|literature cited|حوالہ[ \t]*جات|مراجع|کتابیات)[ \t:]*$/imu.exec(text);
  const boundary = heading ? heading.index + heading[0].length : text.length;
  const trailing = text.slice(boundary).trim().split(/\n\s*(?:appendix|annex|ضمیمہ)(?:\s+\w+)?\s*\n/iu)[0];
  return { body: text.slice(0, heading ? heading.index : text.length), trailing, hasHeading: !!heading };
}

function entries(section) {
  const lines = section.split(/\r?\n/);
  const result = [];
  let item = '';
  for (const line of lines) {
    const text = line.trim();
    if (!text) {
      if (item) result.push(item);
      item = '';
      continue;
    }
    const start = /^(?:\[\d+\]|\d+[.)]\s|[\p{L}’'-]+,\s)/u.test(text);
    if (item && (start || /(?:\.\s*$|https?:\/\/\S+\s*$)/i.test(item))) { result.push(item); item = ''; }
    item += (item ? ' ' : '') + text;
  }
  if (item) result.push(item);
  return result;
}

const referenceKey = text => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const surnames = value => referenceKey(value.split(',')[0]).split(' ').slice(-1)[0];

async function lookupDOI(doi, backend) {
  if (backend) {
    const response = await fetch('/api/public/doi?' + new URLSearchParams({ doi }));
    if (!response.ok) return { status: 'unverified', detail: 'Registry lookup unavailable.' };
    return response.json();
  }
  const path = doi.split('/').map(encodeURIComponent).join('/');
  let reason = '';
  try {
    const result = await fetchPublic('https://api.crossref.org/works/' + path);
    return { status: 'verified', registry: 'Crossref', record: crossrefRecord(result.message) };
  } catch (error) { reason = error.status === 404 ? 'Crossref had no record. ' : 'Crossref lookup failed. '; }
  try {
    const result = await fetchPublic('https://api.datacite.org/dois/' + path);
    const row = result.data.attributes;
    return { status: 'verified', registry: 'DataCite', record: {
      title: row.titles?.[0]?.title || '', authors: row.creators?.map(x => x.name) || [],
      year: row.publicationYear, url: doiURL(doi), doi
    } };
  } catch (error) {
    return { status: 'unverified', detail: reason + (error.status === 404 ? 'DataCite had no record.' : 'DataCite lookup failed.') };
  }
}

export async function checkReferences(text, live, backend = false, onStage = () => {}) {
  const { body, trailing, hasHeading } = referenceSections(text);
  const bibliography = entries(trailing).slice(0, 800);
  const citations = [...body.matchAll(/\[(\d{1,4})\]|\(([\p{L}][\p{L}'’\-]+)(?:\s+et\s+al\.)?,?\s*((?:19|20)\d{2})[a-z]?\)|\b([\p{L}][\p{L}'’\-]+)(?:\s+et\s+al\.)?\s+\(((?:19|20)\d{2})[a-z]?\)/giu)]
    .map(m => m[1] ? m[1] : referenceKey(m[2] || m[4]) + ' ' + (m[3] || m[5]));
  const keys = bibliography.map(line => {
    const number = /^(?:\[(\d+)\]|(\d+)[.)])/.exec(line);
    if (number) return number[1] || number[2];
    const year = /\b(?:19|20)\d{2}\b/.exec(line)?.[0];
    return year && surnames(line.slice(0, line.indexOf(year))) + ' ' + year;
  });
  const repeats = new Map(), duplicate = [];
  bibliography.forEach((line, i) => {
    const id = (line.match(DOI_RE) || []).map(trimDOI)[0] || referenceKey(line.replace(/^(?:\[\d+\]|\d+[.)])\s*/, ''));
    if (repeats.has(id)) duplicate.push([repeats.get(id) + 1, i + 1]);
    else repeats.set(id, i);
  });
  const doiList = [...new Set((text.match(DOI_RE) || []).map(trimDOI))].slice(0, 60);
  const badDOI = [...text.matchAll(/(?:doi\s*:\s*|https?:\/\/(?:dx\.)?doi\.org\/)([^\s<>]+)/gi)]
    .map(hit => trimDOI(hit[1])).filter(doi => !SAFE_DOI.test(doi));
  const checks = [];
  for (let i = 0; i < doiList.length; i += 4) {
    const batch = await Promise.all(doiList.slice(i, i + 4).map(async doi => {
      if (!live) return { doi, status: 'unchecked', detail: 'Live lookup is off.' };
      const status = await lookupDOI(doi, backend);
      const citation = bibliography.find(line => line.toLowerCase().includes(doi));
      const findings = [];
      if (citation && status.record) {
        const citedYear = citation.match(/\b(?:19|20)\d{2}\b/)?.[0];
        if (status.record.year && citedYear && String(status.record.year) !== citedYear) findings.push('Year differs from registry; check online and print publication dates.');
        if (status.record.authors?.length) {
          const names = status.record.authors[0].split(/\s+/).map(referenceKey).filter(x => x.length > 2);
          const normalized = ' ' + referenceKey(citation) + ' ';
          if (names.length && !names.some(name => normalized.includes(' ' + name + ' '))) findings.push('First author name could not be reconciled with registry metadata.');
        }
      }
      return { doi, ...status, findings };
    }));
    checks.push(...batch);
    onStage({ key: 'references', done: checks.length, total: doiList.length });
  }
  return {
    hasHeading, count: bibliography.length, checks, duplicate, malformed: [...new Set(badDOI)],
    missing: [...new Set(citations)].filter(key => !keys.includes(key)).slice(0, 100),
    uncited: keys.flatMap((key, i) => key && !citations.includes(key) ? [{ number: i + 1, text: bibliography[i] }] : []).slice(0, 100),
    live
  };
}
