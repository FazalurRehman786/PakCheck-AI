import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { tokenize, scan } from '../web/engine.mjs';
import { detectAI } from '../web/ai.mjs';
import { cleanPhrase, suggestPhrases } from '../web/discovery.mjs';

const source = (key, text) => ({ id:key,title:key,category:'Controlled comparison fixture',text });
const words = 'Transparent records preserve details so independent readers can review the original evidence.';
const model = JSON.parse(await readFile(new URL('../web/assets/ai-model.json',import.meta.url),'utf8'));

test('overlapping sources count once in total coverage', () => {
  const result = scan(words,[source('a',words),source('b',words)],{minimum:5});
  assert.equal(result.exactWords,tokenize(words).length);
  assert.equal(result.similarity,100);
  assert.equal(result.sources.length,2);
  assert.ok(result.sources.every(s => s.duplicate && s.percent === 100));
});
test('disjoint runs and exclusions use the eligible denominator', () => {
  const primary = 'A line we can count here.\n“Discarded five words of quotation.”\nReferences\nAnother cited document in full.';
  const second = 'A line we can count here. Discarded five words of quotation. Another cited document in full.';
  const found = scan(primary,[source('a',second)],{minimum:5,quotes:true,references:true});
  assert.deepEqual([found.words,found.considered,found.exactWords,found.similarity],[17,6,6,100]);
});
test('Urdu variants and numeral normalization retain offsets', () => {
  const a = 'كسان كی خوش حالی سے زرعی پیداوار بہتر ہو سکتی ہے ۲۰۲۶';
  const b = 'کسان کی خوش حالی سے زرعی پیداوار بہتر ہو سکتی ہے ٢٠٢٦';
  const report = scan(a,[source('ur',b)],{minimum:8});
  assert.equal(report.similarity,100);
  assert.equal(report.sources[0].exact[0].text,a);
  assert.equal(report.sources[0].exact[0].sourceText,b);
  assert.equal(tokenize('۲۰۲۶ ١٩٩٥')[1].word,'1995');
});
test('lexical candidates do not increase confirmed textual overlap', () => {
  const first = 'Automatic irrigation scheduling can improve water efficiency through reliable soil moisture sensing.';
  const second = 'Water efficiency may improve through soil moisture sensing and reliable automatic irrigation scheduling.';
  const report = scan(first,[source('topic',second)],{minimum:8});
  assert.equal(report.similarity,0);
  assert.ok(report.sources[0].review.some(x => x.kind === 'lexical'));
});
test('excluded sources, short matches, and absent scope', () => {
  assert.equal(scan(words,[source('skip',words)],{sources:['skip']}).similarity,null);
  assert.equal(scan('identical four token text',[source('short','identical four token text')],{}).similarity,null);
  assert.equal(scan(words,[],{}).similarity,null);
});
test('150,000 words process to a deterministic exact count', () => {
  const large = Array.from({length:150000},(_,i) => 'token' + i).join(' ');
  const result = scan(large,[source('part',large.split(' ').slice(4000,44000).join(' '))],{lexical:false});
  assert.equal(result.words,150000);
  assert.equal(result.exactWords,40000);
});
test('AI abstains on Urdu and short text, and returns reproducible categorical findings', () => {
  assert.equal(detectAI('یہ اردو میں ایک دستاویز ہے۔',model).status,'unsupported_language');
  assert.equal(detectAI(words,model).status,'insufficient');
  const english = ('This paper describes irrigation planning and the role of sensor measurements. ' +
    'We used the output to compare the consistency of each method across plots. ').repeat(14);
  const result = detectAI(english,model);
  assert.equal(result.status,'screened');
  assert.ok(['ai_signal','low_signal','uncertain','mixed_signals'].includes(result.classification));
  assert.ok(!('score' in result) && !('humanLikelihood' in result));
  assert.deepEqual(result,detectAI(english,model));
  assert.equal(detectAI(english,null).status,'model_unavailable');
});
test('article search suggests bounded phrases from body text', () => {
  const text='Each calibration procedure records independent observations in the laboratory notebook.\nReferences\n' +
    'bibliography entries contain antidisestablishmentarianism and pneumonoultramicroscopicsilicovolcanoconiosis';
  const phrases=suggestPhrases(text);
  assert.ok(phrases.length>0 && phrases.length<=4);
  assert.ok(phrases.every(phrase=>phrase===cleanPhrase(phrase) && !phrase.includes('bibliography')));
  assert.equal(cleanPhrase('too short'),null);
});

import { pageText } from '../web/pdf-layout.mjs';
import { highlights, reportPart, limitedScope, sourcePages } from '../web/markings.mjs';
import { suggestedLinks } from '../web/public-web.mjs';

test('PDF fragments, line wrapping and soft hyphens retain original offsets',()=>{
  const item=(str,x,y,width)=>({str,transform:[12,0,0,12,x,y],width,height:12,dir:'ltr',fontName:'F1'});
  const {raw,runs}=pageText({items:[item('Agri',10,200,22),item('cultural',32,200,43),
    item('disas-',78,200,32),item('ters reduce wheat yields during spring droughts',10,185,249)],styles:{}},9);
  assert.equal(raw,'Agricultural disas-\nters reduce wheat yields during spring droughts');
  assert.equal(runs[1].start,13);
  const target='Agricultural disasters reduce wheat yields during spring droughts';
  const hit=scan(raw,[source('test',target)]);
  assert.equal(hit.exactWords,8);
  assert.equal(hit.sources[0].exact[0].text,raw);
  assert.equal(scan(target.replace('disasters','di\u00adsasters'),[source('test',target)]).exactWords,8);
});
test('retains offsets for every match after the excerpt limit',()=>{
  const runs=Array.from({length:52},(_,i)=>Array.from({length:9},(_,j)=>'k'+i+'t'+j).join(' '));
  const checked=runs.join(' break1 '),other=runs.join(' break2 ');
  const similarity=scan(checked,[source('A',other)],{lexical:false});
  const match=similarity.sources[0];
  assert.equal(similarity.exactWords,52*9);
  assert.equal(match.exact.length,36);
  assert.equal(highlights({similarity}).length,52);
  assert.equal(highlights({similarity}).at(-1).end,checked.length);
  assert.deepEqual(sourcePages(match,[{start:0,end:25},{start:checked.length-40,end:checked.length}]),[1,2]);
});
test('report separation, overlaps, missing scope and coverage are explicit',()=>{
  const data={mode:'combined',coverage:[{provider:'Manual'}],notes:[],similarity:{sources:[{ranges:[[0,10]]},{ranges:[[4,15]]}]},
    ai:{passages:[{start:8,end:14,band:'ai_signal'},{start:20,end:25,band:'uncertain'}]}};
  const ai=reportPart(data,'ai'),sim=reportPart(data,'similarity');
  assert.equal(ai.similarity,undefined);
  assert.deepEqual(ai.coverage,[]);
  assert.equal(sim.ai,undefined);
  assert.deepEqual(highlights(ai).map(r=>[r.start,r.end]),[[8,14]]);
  assert.deepEqual(highlights(sim).map(r=>[r.number,r.start,r.end]),[[1,0,10],[2,10,15]]);
  assert.equal(limitedScope(scan(words,[{...source('B','unrelated text containing at least eight words for testing'),bundled:true}])),'local');
  assert.equal(limitedScope(scan('too short',[source('b',words)])),'short');
  assert.equal(limitedScope(scan(words,[])),'none');
});
test('screening separates manuscript prose from a heading, table, and short first page',()=>{
  const paragraph='The test measured water in the field and compared it with the other readings. '.repeat(22).trim();
  const first='INTAKE REPORT\nResults by year\nPage 1 of 2\nShort section.\n\f\nFIELD OBSERVATIONS\nStudy outcomes\n';
  const a=detectAI(first+paragraph,model,undefined,{format:'pdf'});
  assert.equal(a.screenedWords,tokenize(paragraph).length);
  assert.equal(a.passages[0].start,first.length);
  assert.equal(a.unscreenedWords,tokenize(first).length);
  assert.equal(a.flaggedWords,a.passages.filter(p=>p.band==='ai_signal').reduce((n,p)=>n+p.words,0));
  const b=detectAI(paragraph+'\n\n'+paragraph,model,undefined,{format:'docx',structure:[{kind:'table',start:0,end:paragraph.length}]});
  assert.equal(b.passages.length,1);
  assert.equal(b.passages[0].start,paragraph.length+2);
  assert.equal(b.unscreenedWords,b.screenedWords);
});
test('suggestions accept supported public links and strip tracking parameters',()=>{
  const doi='https://doi.org/10.1371/journal.pone.0156362';
  const post='https://mastodon.social/@AgriBloom/117843229899512426';
  assert.deepEqual(suggestedLinks([doi+'.','10.1371/journal.pone.0156362',post+'?marketing=remove#s',
    'https://example.org/unknown','https://private@doi.org/10.1371/journal.pone.0156362'].join('\n')),[doi,post]);
});

import {screenSummary} from '../web/audit.mjs';
test('review groups partition unique words and types use a union',()=>{
 const text=[words,words+' (Ahmad, 2019)','“'+words+'”','“'+words+'” [1]'].join('\n\n');
 const result=scan(text,[source('file',words),source('second',words),{...source('article',words),category:'PLOS article'}],{minimum:6,lexical:false});
 const n=tokenize(words).length;
 assert.deepEqual(result.audit.groups.map(g=>g.words),[n,n,n,n]);
 assert.equal(result.exactWords,4*n);
 assert.equal(result.audit.categories.find(x=>x.key==='file').words,4*n);
 assert.equal(result.audit.categories.find(x=>x.key==='publication').words,4*n);
});
test('screened word shares are bounded, with no rate on inconclusive or unsupported text',()=>{
 const row={status:'screened',screenedWords:400,flaggedWords:160,unscreenedWords:100,passages:[{words:160,band:'ai_signal'},{words:240,band:'low_signal'}]};
 assert.equal(screenSummary(row).rate,40);
 assert.equal(screenSummary({...row,flaggedWords:0,passages:[{words:400,band:'uncertain'}]}).rate,null);
 assert.equal(screenSummary({...row,screenedWords:500}),null);
 assert.equal(screenSummary({status:'unsupported_language'}),null);
});
test('unsearched text has no score and excluded sources do not contribute to flags',()=>{
 const a=scan(words,[source('ignore',words)],{minimum:5,sources:['ignore']});
 assert.equal(a.similarity,null);
 assert.equal(a.exactWords,0);
 assert.equal(a.audit.categories.length,0);
 assert.ok(a.audit.groups.every(g=>g.words===0));
});
