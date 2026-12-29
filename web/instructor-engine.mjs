import {addUrduAnchors,hasUrduAnchor} from './urdu-match.mjs?v=1.19.0';
import {tokenize,scan} from './engine.mjs?v=1.19.0';
import {detectAI} from './ai.mjs?v=1.19.0';
import {gunzipSync} from './assets/vendor/fflate.mjs';
import {doajRecord,distinct} from './academic.mjs?v=1.19.0';

const gram=5;
function key(ts,i){return ts[i].word+' '+ts[i+1].word+' '+ts[i+2].word+' '+ts[i+3].word+' '+ts[i+4].word;}
function indexFor(ts){
  const index=new Set();
  for(let i=0;i<=ts.length-gram;i++)index.add(key(ts,i));
  addUrduAnchors(index,ts);
  return index;
}
// Every exact match of at least five words contains an identical normalized
// shingle. Only candidate sources progress to the positional comparison.
function hasAnchor(index,text){
  const t=tokenize(text);
  for(let i=0;i<=t.length-gram;i++)if(index.has(key(t,i)))return true;
  return hasUrduAnchor(index,t);
}
export function screenLibrary(text,bytes,progress=()=>{},evidenceOnly=false){
 const data=JSON.parse(new TextDecoder().decode(gunzipSync(bytes)));
 if(evidenceOnly)data.records=data.records.filter(row=>!row.abstractOnly&&!row.descriptionOnly&&!row.snippetOnly&&!Array.isArray(row));
 const index=indexFor(tokenize(text));
 const candidates=[];
 const isHal=!!data.regions;
 let count=0;
 for(const row of data.records){
  if(data.stories||data.urduOpen){
    if(hasAnchor(index,row.text))candidates.push({...row,bundled:true});
  }else if(hasAnchor(index,row[5])){
    const item=doajRecord(row);
    if(isHal)Object.assign(item,{id:'hal:'+row[0],provider:'HAL',url:row[1]?item.url:row[6],license:'https://about.hal.science/en/principles/',licenseLabel:'CC0 metadata'});
    candidates.push({...item,bundled:true});
  }
  if(++count%125===0)progress({key:'library',done:count,total:data.records.length});
 }
 progress({key:'library',done:count,total:count});
 return {urduOpen:!!data.urduOpen,provider:data.urduOpen?'Urdu open texts':data.stories?'Global Voices · Urdu':(isHal?'HAL':'DOAJ')+' · '+data.date,stories:!!data.stories,local:true,state:'indexed',screened:count,sources:candidates};
}
export function compare(text,structure,rows,progress=()=>{},settings={}){
 const unique=distinct(rows);
 const index=indexFor(tokenize(text));
 const usable=unique.filter(a=>a.text?.length>=20);
 const candidates=[];
 for(const row of usable){
  const {otherFragments=[],...src}=row;
  const bodies=[src.text,...otherFragments].filter(body=>hasAnchor(index,body));
  if(bodies.length)candidates.push({...src,text:bodies[0],extraBodies:bodies.slice(1),bundled:false});
 }
 const threshold=tokenize(text).length<8?5:8;
 const sim=scan(text,candidates,{minimum:threshold,singleEdit:true,doubleEdit:true,urduSpacing:true,bibliography:!!settings.bibliography,references:false,quotes:false,lexical:false,sources:[],terms:[]},structure,progress);
 const skipped=rows.reduce((n,r)=>n+Math.max(0,(r.screened||0)-r.sources.length),0);
 sim.searched=usable.length+skipped;
 sim.bundledOnly=!!sim.searched&&!rows.some(r=>(r.fileComparison||!r.local)&&(r.sources.length||r.screened));
 sim.similarity=sim.considered>=threshold&&sim.searched?100*sim.exactWords/sim.considered:null;
 sim.candidates=candidates.length;
 sim.candidateMethod='normalized 5-word or 18-letter Urdu anchor';
 return sim;
}
export function screening({text,structure,format,model},progress=()=>{}){
 return detectAI(text,model,progress,{minimumProse:300,format,structure});
}
export async function execute(message,progress){
 switch(message.kind){
  case 'library':return screenLibrary(message.text,message.data,progress,message.evidenceOnly);
  case 'ai':return screening(message,progress);
  case 'compare':return compare(message.text,message.structure,message.rows,progress,message.settings);
  default:throw new Error('Unrecognized check.');
 }
}
