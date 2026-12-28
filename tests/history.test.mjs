import test from 'node:test';
import assert from 'node:assert/strict';
import {seal,unseal} from '../web/vault.mjs';
import {spreadIds,makeCheckpoint} from '../web/background.mjs';
import {protectedImages} from '../web/pdf-layout.mjs';
import {markedRectangles} from '../web/pdf-markup.mjs';
import {searchFullText,planFullText} from '../web/full-text.mjs';
import {readFileSync} from 'node:fs';
const fresh=()=>crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
test('per-file encryption resists cross-item reads, tampering and chunk swaps',async()=>{
 const key=await fresh(),data={name:'My paper',phrases:['a private passage from the text']};
 const a=await seal(key,'id1','payload',data),b=await seal(key,'id1','payload',data);
 assert.notDeepEqual(a.iv,b.iv);
 assert.deepEqual(await unseal(key,'id1','payload',a),data);
 await assert.rejects(unseal(await fresh(),'id1','payload',a));
 await assert.rejects(unseal(key,'id1','other',a));
 await assert.rejects(unseal(key,'id2','payload',a));
 new Uint8Array(a.body)[0]^=1;
 await assert.rejects(unseal(key,'id1','payload',a));
});
test('saved file bytes restore exactly including arbitrary binary logo bytes',async()=>{
 const key=await fresh();
 const bytes=readFileSync(new URL('../web/assets/icon192.png',import.meta.url));
 const cipher=await seal(key,'one','file',bytes);
 assert.ok(bytes.equals(Buffer.from(await unseal(key,'one','file',cipher))));
});
test('the background pass covers the ends of long submissions with a maximum of six groups',()=>{
 for(const count of [0,1,6,7,1000,61000]){
   const ids=spreadIds(count);
   assert.equal(new Set(ids).size,Math.min(6,count));
   if(count)assert.equal(ids.at(-1),count-1);
 }
});
test('checkpoint resumes completed groups without sending the words a second time',async()=>{
 const map=new Map(),device={read:async k=>map.get(k),write:async(k,v)=>map.set(k,structuredClone(v))};
 const main='the researchers compared village observations throughout the planting season';
 const p=planFullText(main);let calls=0;
 const routes=[{name:'test',lookup:async()=>{calls++;return {sources:[{id:'1',text:main,bodyVerified:true}]};}}];
 const first=await searchFullText(main,p,()=>{},routes,0,makeCheckpoint(device,()=>{}));
 const second=await searchFullText(main,p,()=>{},routes,0,makeCheckpoint(device,()=>{}));
 assert.equal(calls,1);
 assert.deepEqual(first.rows,second.rows);assert.equal(first.ledger.onlineWords,second.ledger.onlineWords);
});
test('small logos cut holes in highlights, while full-page scans remain searchable',()=>{
 const ops={transform:1,save:2,restore:3,paintImageXObject:4};
 const art=protectedImages({fnArray:[2,1,4,3,1,4],argsArray:[null,[25,0,0,20,20,20],[],null,[612,0,0,792,0,0],[]]},ops,[0,0,612,792]);
 assert.deepEqual(art,[[19,19,46,41]]);
 const runs=[{x:5,y:22,angle:0,height:10,ascent:.8,width:95,start:0,end:5}];
 const rects=[...markedRectangles({runs,artwork:art},[{start:0,end:5}], 'words')];
 assert.deepEqual(rects.map(r=>[r.x,r.x+r.width]),[[5,19],[46,100]]);
});

test('reopening a confirmed background job fetches the results without uploading phrases again',async()=>{
 const oldFetch=globalThis.fetch, actions=[];
 const parts=new Map([['remote',{secret:'4'.repeat(64),created:Date.now()}],['cp:accepted',true]]);
 const device={read:async name=>parts.get(name),write:async (name,data)=>{parts.set(name,data)}};
 globalThis.fetch=async (url,args)=>{
  const body=JSON.parse(args.body);
  actions.push(body.action);
  assert.equal(body.batches,undefined);
  if(body.action==='status')return Response.json({done:3,total:3,finished:true});
  if(body.action==='results')return Response.json({replies:[{route:0,part:0,value:{sources:[],records:0}}]});
  if(body.action==='remove')return Response.json({removed:true});
  throw Error('Unexpected request');
 };
 try{
  const task=makeCheckpoint(device,()=>{});
  await task.receive({batches:[['the first five test words']]});
  assert.deepEqual(actions,['status','results','remove']);
  assert.equal(task.stats().backgroundUsed,1);
  assert.equal(parts.get('cp:remote-finished'),true);
  assert.deepEqual(await task.lookup(0,0),{sources:[],records:0});
 }finally{globalThis.fetch=oldFetch}
});
