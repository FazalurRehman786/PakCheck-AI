import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {articleLink,scrapeLinks,pressKeys,papers,topicList} from '../web/press-list.mjs';
import {pressSearch,explicitLinks,indexedHits} from '../web/press-search.mjs';
import {tokenize} from '../web/engine.mjs';
import {compare} from '../web/instructor-engine.mjs';
const s='آج طلبہ نے کتاب کے مختلف ابواب کا مطالعہ کیا اور ان پر تفصیلی گفتگو کی';
const url='https://jang.com.pk/news/1303029';
const assets=()=>readFileSync(new URL('../web/assets/pk-press.bin',import.meta.url));
test('only known publisher and article paths can leave the device',()=>{
 for(const x of ['https://jang.com.pk.evil.test/news/1303029','https://jang.com.pk@other.test/news/1303029','https://127.0.0.1/news/1303029','https://jang.com.pk:8443/news/1303029','https://jang.com.pk/a/../news/1303029',url+'?auth=private',url+'#part',url+'%0d','https://jang.com.pk/rss/1/1','https://www.dawnnews.tv/search'])assert.equal(articleLink(x),null);
 assert.deepEqual(explicitLinks(url+'\n'+url),[url]);
 assert.throws(()=>explicitLinks(url+'?q=secret'));
 assert.deepEqual(scrapeLinks('Sources '+url+' https://unknown.test/abc'),[url]);
 assert.deepEqual(scrapeLinks('ignore '+url+'?token=xxx'),[]);
});
test('fingerprints are invariant under Urdu keyboard variants and spacing',()=>{
 const a=pressKeys(tokenize(s),6);
 const b=pressKeys(tokenize(s.replaceAll('ک','ك').replaceAll('ی','ي').replace('طلبہ نے','طلبہنے')));
 assert.ok(a.size>=4&&[...a].every(k=>b.has(k)));
});
test('real index has canonical entries for every configured publisher',()=>{
 const records=Object.fromEntries(Object.keys(papers).map(k=>[k,{indexedPress:0}]));
 indexedHits(assets(),tokenize(s),records);
 for(const lang of ['en','ur'])indexedHits(readFileSync(new URL('../web/assets/pk-'+lang+'.bin',import.meta.url)),tokenize(s),records);
 assert.ok(Object.values(records).every(r=>r.indexedPress>0));
});
test('no words in a headline count if retrieval fails',async()=>{
 const rows=await pressSearch(s,[],assets,()=>{},async q=>{
  if(q.action==='catalog'&&q.key==='jang')return {ok:1,total:1,rows:[{url,title:s}]};
  throw Error('Unavailable');
 });
 const report=compare(s,[],rows);
 assert.equal(report.exactWords,0);
 assert.equal(report.similarity,null);
 assert.ok(rows[0].failed);
});
test('direct links require retrieved body text and never transmit document phrases',async()=>{
 let calls=[];
 const rows=await pressSearch(s,[url],assets,()=>{},async q=>{
  calls.push(q);
  if(q.action==='catalog')return {rows:[],ok:0};
  if(q.url===url)return {item:{provider:'Daily Jang',title:'Unit test',url,text:s,bodyVerified:true,category:'Public web article'}};
  throw Error('Unavailable');
 });
 assert.equal(compare(s,[],rows).exactWords,tokenize(s).length);
 assert.equal(calls.filter(q=>q.url===url).length,1);
 assert.ok(calls.every(q=>Object.keys(q).every(k=>['action','key','url','topic'].includes(k))));
 assert.ok(calls.every(q=>!q.topic||(q.topic==='کتاب'&&topicList(q.key).includes(q.topic))));
 assert.ok(calls.every(q=>!JSON.stringify(q).includes(s)));
});
test('English-only checks call Pakistani English outlets and no Urdu catalogues',async()=>{
 const calls=[];
 const rows=await pressSearch('A clear and simple test.',[],assets,()=>{},async q=>{calls.push(q);return{rows:[],ok:1,total:1}});
 assert.equal(rows.length,18);assert.ok(calls.some(q=>q.key==='dawnEn')&&calls.some(q=>q.key==='trib'));
 assert.ok(calls.filter(q=>q.key).every(q=>papers[q.key][4]==='en'));
});
test('mixed writing uses both directories with public subjects only',async()=>{
 const calls=[];
 const rows=await pressSearch(s+' نماز نماز climate research for universities and colleges',[],assets,()=>{},async q=>{calls.push(q);return{rows:[],ok:1,total:1}});
 assert.equal(rows.length,Object.keys(papers).length);
 assert.equal(calls.find(q=>q.key==='jami').topic,'نماز');
 assert.equal(calls.find(q=>q.key==='trib').topic,'climate');
 assert.ok(calls.every(q=>!q.topic||['climate','نماز','کتاب'].includes(q.topic)));
});
test('accept Urdu slugs, approved numeric IDs and reject alternate domains and encoded paths',()=>{
 const x='https://ur.al-shia.org/تعلیم-اور-تدریس/';
 assert.equal(articleLink(x).url,encodeURI(x));
 assert.deepEqual(scrapeLinks(x+' '+encodeURI(x)),[encodeURI(x)]);
 assert.equal(articleLink('https://alikhlasonline.com/detail.aspx?id=70614').key,'ikhlas');
 assert.equal(articleLink('https://www.banuri.edu.pk/readquestion/144209201495/02-05-2021').key,'ban');
 assert.equal(articleLink('https://www.dawn.com/news/2054154').key,'dawnEn');
 for(const v of ['https://www.banuri.edu.pk/api/questions','https://www.banuri.edu.pk@other.example/readquestion/144209201495/02-05-2021','https://www.dawn.com/news/2054154?q=s','https://www.dawn.com/news/2054154/%2e%2e','https://alikhlasonline.com/detail.aspx?id=70614&x=test',x+'%2f',x+'%00',x+'%252F',x+'#','https://www.dawn.com:443/news/2054154','https://www.dawn.com/news/2054154/../../other','https://ur.al-shia.org/%D9%81%2F%D8%AA/'])assert.equal(articleLink(v),null,v);
});
test('article fingerprint priority includes a match at the very end of long English text',()=>{
 const t='This independent investigation considered the economics of managing seasonal drought in southern districts.';
 const a=pressKeys(tokenize(t),6),b=pressKeys(tokenize('research '.repeat(150000-20)+t));
 assert.ok(a.size>7&&[...a].every(k=>b.has(k)));
});

import {createHash} from 'node:crypto';
import {verifiedWindows} from '../web/press-search.mjs';
import {lookupCode} from '../web/press-list.mjs';
const firstURL='https://www.dawn.com/news/2054143';
function laboratory(words,corrupt=false){
 const data=Buffer.alloc((words.length-9)*36);
 for(let i=0;i<words.length-9;i++){
  const seq=words.slice(i,i+10).join(' ');
  data.writeUInt32LE(lookupCode(seq),i*36);
  createHash('sha256').update(seq).digest().copy(data,i*36+4);
  if(corrupt)data[i*36+5]^=1;
 }
 return new Map([[firstURL,{title:'Test case',observed:'2026-12-28',windows:data.toString('base64')}]]);
}
test('verified index requires all 32 digest bytes with at least ten words in order',async()=>{
 const raw='Students in class discussed different chapters after reading several books together.';
 const ts=tokenize(raw),w=ts.map(t=>t.word);
 const snap=await verifiedWindows(ts,laboratory(w));
 assert.equal(snap.size,1);
 assert.equal(snap.get(firstURL).text,w.join(' '));
 assert.equal((await verifiedWindows(ts.slice(0,9),laboratory(w))).size,0);
 assert.equal((await verifiedWindows(tokenize(raw.replace('chapters','chapels')),laboratory(w))).size,0);
 assert.equal((await verifiedWindows(ts,laboratory(w,true))).size,0);
 const exact=compare(raw,[],[{sources:[snap.get(firstURL)]}]);
 assert.equal(exact.exactWords,11);
 assert.equal(exact.sources[0].duplicate,false);
 assert.ok(exact.sources[0].exact[0].indexVerified);
 assert.equal(compare(raw.replace('chapters','chapels'),[],[{sources:[snap.get(firstURL)]}]).exactWords,0);
});
test('verified windows cannot bridge gaps, count a bibliography, or double-count a second source',async()=>{
 const x='Several students discussed ten different chapters in their reading groups';
 const y='Their teachers discussed teaching methods and suggested further research directions';
 const w=tokenize(x+' gap '+y).map(t=>t.word);
 const a=(await verifiedWindows(tokenize(x+' '+y),laboratory(w))).get(firstURL);
 assert.equal(a.otherFragments.length,1);
 const raw=x+'\nReferences\n'+y;
 const b={...a,text:x,bodyVerified:true,indexVerified:false,url:'https://www.dawn.com/news/2054154',id:'second'};
 const result=compare(raw,[],[{sources:[a,b]}],()=>{},{bibliography:true});
 assert.equal(result.exactWords,10);
 assert.equal(result.sources.reduce((n,v)=>n+v.primaryWords,0),10);
});
