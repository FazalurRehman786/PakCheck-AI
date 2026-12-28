import test from 'node:test';
import assert from 'node:assert/strict';
import {bodyQuery,ncbiPass,evidenceRows,bodyTotals} from '../web/article-search.mjs';
import {distinct} from '../web/academic.mjs';
import {compare} from '../web/instructor-engine.mjs';
import {searchFullText,planFullText,safeLines} from '../web/full-text.mjs';
import {maskBibliography} from '../web/engine.mjs';
const line='the survey team carried a notebook along the irrigation canal';
const phrase=[line.split(' ').slice(0,5).join(' ')];
const article={id:'sample',text:line,bodyVerified:true,category:'Open-access journal article'};
const row=s=>({provider:'test fixture',sources:s});
test('PMC query accepts only normalized five-token phrases and searches the body field',()=>{
 const q=bodyQuery(phrase);
 assert.ok(q.includes('[body]')&&q.includes('open access[filter]'));
 assert.ok(bodyQuery(['تعلیم اور مطالعہ کی اہمیت']).includes('[body]'));
 for(const v of ['test','http://example.org','a b c d "x','a b c d @e','a b c d e[title]'])assert.throws(()=>bodyQuery([v]));
});
test('article requests contain only validated PMC IDs and duplicate IDs are fetched once',async()=>{
 const calls=[];
 const request=async url=>{
  const u=new URL(url);calls.push(u);assert.equal(u.origin,'https://eutils.ncbi.nlm.nih.gov');
  return u.pathname.includes('esearch')?{esearchresult:{count:'3',idlist:['123','123','456']}}:{};
 };
 const run=ncbiPass({request,interval:0,parse:(_xml,ids)=>ids.map(id=>({...article,id}))});
 const a=await run(phrase);assert.equal(a.downloaded,2);
 assert.equal(calls[1].searchParams.get('id'),'123,456');
 assert.equal(calls[1].searchParams.get('term'),null);
 assert.equal((await run(phrase)).bodyRequests,0);
 assert.equal(calls.length,3);
});
test('missing article body gives no match even when an abstract is identical',()=>{
 for(const k of ['abstractOnly','snippetOnly','descriptionOnly']){
  const r=evidenceRows([row([{id:'catalog',text:line,[k]:true}])]);
  assert.equal(r[0].leads,1);
  const sim=compare(line,[],r);
  assert.equal(sim.exactWords,0);assert.equal(sim.similarity,null);
 }
});
test('catalog metadata cannot re-enter the score by sharing a DOI with an article',()=>{
 const doi='10.1111/unit-test';
 const meta={id:'catalog',doi,text:line.repeat(5),abstractOnly:true};
 const body={...article,doi,text:'This completely different wording concerns a different study area.'};
 for(const order of [[meta,body],[body,meta]]){
   const merged=distinct([row(order)]);
   assert.equal(merged.length,1);
   assert.equal(merged[0].text,body.text);
   assert.equal(merged[0].otherFragments,undefined);
   assert.equal(compare(line,[],evidenceRows([row(merged)])).exactWords,0);
 }
});
test('two routes to one publication do not inflate the paper count or match score',()=>{
 const doi='10.1111/unit-test';
 const data=evidenceRows([row([{...article,doi}]),row([{...article,id:'second',doi:doi.toUpperCase()}])]);
 assert.equal(bodyTotals(data).articles,1);
 const sim=compare(line,[],data);assert.equal(sim.sources.length,1);assert.equal(sim.exactWords,10);assert.equal(sim.similarity,100);
});
test('search success and download failure are reported separately',async()=>{
 const run=ncbiPass({interval:0,request:async u=>{
  if(u.includes('efetch'))throw Error('Unavailable');
  return {esearchresult:{idlist:['100'],count:'1'}};
 }});
 const {rows,ledger}=await searchFullText(line,planFullText(line),()=>{},[{name:'test',lookup:run}],0);
 assert.equal(ledger.successful,1);assert.equal(rows[0].downloaded,0);assert.equal(rows[0].bodyRequests,1);
 assert.equal(rows[0].state,'partly searched');assert.equal(compare(line,[],rows).similarity,null);
});
test('never use a malformed returned ID in an article request',async()=>{
 let count=0;
 const run=ncbiPass({interval:0,request:async()=>{count++;return {esearchresult:{idlist:['10&parameter=1'],count:'1'}};}});
 await assert.rejects(()=>run(phrase));assert.equal(count,1);
});
test('masked fields and excluded bibliography stay out of online body searches',()=>{
 const text='Student name: A private name\n'+line+'\n\nReferences\n\nBibliography only words in a hidden entry for comparison';
 const p=planFullText(text,safeLines(maskBibliography(text)));
 for(const b of p.batches)assert.doesNotMatch(bodyQuery(b),/private|references|hidden|student/i);
 assert.ok(p.eligible>=10);
});
test('priority groups retain every window, even late Urdu phrases, with no duplicate submission per pass',async()=>{
 const {prioritize}=await import('../web/full-text.mjs');
 const s=('We checked the rainfall observations on the village bridges رہنما اصول برائے فصل اور تحقیق '+
 'میرے ہاتھ میں ایک پرانی کتاب ہے and compared the entries over several seasons ').repeat(4)+'نزدیکی لائبریری میں ایک قدیم کتاب ابھی تک محفوظ ہے';
 const p=planFullText(s),v=prioritize(p);
 assert.equal(v.priority,true);assert.ok(v.batches[0].length<=4);
 assert.deepEqual(v.batches.flat().sort(),p.phrases.slice().sort());
 const seen=[[],[],[]];
 const result=await searchFullText(s,v,undefined,seen.map((list,i)=>({name:String(i),lookup:async terms=>{list.push(...terms);return {sources:[]};}})),0);
 for(const list of seen)assert.deepEqual(list.sort(),p.phrases.slice().sort());
 assert.equal(result.ledger.onlineWords,p.eligible);
});
