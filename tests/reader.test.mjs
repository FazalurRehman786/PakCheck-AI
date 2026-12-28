import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {sections} from '../web/reader.mjs';
import {backgroundPlan,makeCheckpoint} from '../web/background.mjs';
import {articleLink} from '../web/press-list.mjs';
import {tokenize} from '../web/engine.mjs';
import {verifiedWindows} from '../web/press-search.mjs';
import {lookupCode} from '../web/press-list.mjs';
import {createHash} from 'node:crypto';
test('reader preserves every code point across long mixed-script section boundaries',()=>{
 const text='Urdu ۔ عالمی علمی جرائد اور تحقیق  𠊎\n'.repeat(29000);
 const parts=sections(text);
 assert.ok(parts.length>200);
 assert.ok(parts.every(({start,end})=>end>start&&!/[\uD800-\uDBFF]/.test(text[end-1])));
 assert.equal(parts.map(p=>text.slice(p.start,p.end)).join(''),text);
});
test('advance the beginning, middle and end with up to 3 independent server jobs',()=>{
 for(const size of [0,1,2,6,7,11,12,13,17,18,20,350,60000]){
  const groups=backgroundPlan(size),ids=groups.flat();
  assert.equal(new Set(ids).size,Math.min(size,18));
  assert.ok(groups.length<=3&&groups.every(g=>g.length>=1&&g.length<=6));
  if(size)assert.ok(ids.includes(0)&&ids.includes(size-1));
 }
});
test('after a tab closes, collect all accepted groups once, using only saved keys',async()=>{
 const fetchBefore=globalThis.fetch;
 const parts=backgroundPlan(29).map((ids,i)=>({ids,secret:String(i+1).repeat(64)}));
 const values=new Map([['remote',{parts,created:Date.now()}],['cp:accepted',true],['cp:accepted:1',true],['cp:accepted:2',true]]);
 const store={read:async k=>values.get(k),write:async(k,v)=>{values.set(k,v)}};
 const actions=[];
 globalThis.fetch=async(url,args)=>{
  const {action,secret,batches}=JSON.parse(args.body);
  assert.equal(batches,undefined);actions.push(action);
  const ids=parts.find(p=>p.secret===secret).ids;
  if(action==='status')return Response.json({done:18,total:18,finished:true});
  if(action==='results')return Response.json({replies:ids.map((id,part)=>({route:0,part,value:{sources:[],records:id+1}}))});
  if(action==='remove')return Response.json({removed:true});
  throw Error('Unexpected background operation');
 };
 try{
  const task=makeCheckpoint(store,()=>{});
  const pending=task.receive({batches:Array(29).fill([])});
  assert.equal(task.isReserved(0),true);
  await pending;
  assert.equal(task.stats().backgroundUsed,18);
  assert.equal(actions.filter(x=>x==='results').length,3);
  for(const idx of parts.flatMap(p=>p.ids))assert.equal((await task.lookup(0,idx)).records,idx+1);
  assert.equal(values.get('cp:remote-finished'),true);
 }finally{globalThis.fetch=fetchBefore}
});
test('expanded indexes contain canonical, distinct Pakistani sources with no article text',()=>{
 const urls=new Set(),providers=new Set();let papers=0;
 for(const lang of ['ur','en']){
  const rows=JSON.parse(gunzipSync(readFileSync(new URL('../web/assets/pk-'+lang+'.bin',import.meta.url))));
  for(const [url,marks,record] of rows){
   const link=articleLink(url);assert.equal(link?.url,url);assert.ok(!urls.has(url));
   urls.add(url);providers.add(link.key);
   if(['pjms','sas'].includes(link.key))papers++;
   assert.ok(marks.length&&record.windows.length&&record.title&&!record.text);
  }
 }
 assert.equal(urls.size,206);assert.equal(providers.size,13);assert.equal(papers,45);
});
test('journal windows join without adding or repeating any words',async()=>{
 const text='A careful study of growing seasons in the region documents different rainfall patterns and crop production over three years during summer';
 const tokens=tokenize(text),words=tokens.map(t=>t.word);
 const windows=[];
 for(let i=0;i+10<=words.length;i+=5){
  const term=words.slice(i,i+10).join(' '),buf=Buffer.alloc(36);
  buf.writeUInt32LE(lookupCode(term));createHash('sha256').update(term).digest().copy(buf,4);windows.push(buf);
 }
 const url='https://pjms.org.pk/index.php/pjms/article/view/19615';
 const get=ts=>verifiedWindows(ts,new Map([[url,{title:'Verification test',observed:'2026-12-28',windows:Buffer.concat(windows).toString('base64'),stride:5}]]));
 assert.equal((await get(tokens)).get(url).text,words.slice(0,20).join(' '));
 assert.equal((await get(tokens.slice(0,9))).size,0);
});
