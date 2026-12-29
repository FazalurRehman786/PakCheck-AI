// Draw the actual Word layout in a detached canvas. No Office file is
// uploaded for conversion. Keep a searchable layer below each painted page.
import {markedWord} from './word-export.mjs?v=1.19.0';
import {checkZip} from './extract.mjs?v=1.19.0';
let parser=null;
async function loadEngine(){
 const moduleURL=new URL('./assets/vendor/word-layout.mjs',import.meta.url);
 const {DocxDocument}=await import(moduleURL.href);
 if(!parser){
  const r=await fetch(new URL('./assets/vendor/docx-parser.bin',import.meta.url));
  if(!r.ok)throw Error('The Word renderer could not be loaded.');
  const bytes=await r.arrayBuffer();
  if(new DataView(bytes).getUint32(0)!==0x0061736d)throw Error('Missing Word renderer. Please refresh the site.');
  parser=URL.createObjectURL(new Blob([bytes],{type:'application/wasm'}));
 }
 return DocxDocument;
}
export async function wordCopy(report,submission){
 return markedWord(report,report.mode,submission,{allowUnmarked:true});
}
export async function openWord(report,submission){
 const bytes=report?await wordCopy(report,submission):new Uint8Array(await submission.file.arrayBuffer());
 checkZip(bytes,true);
 const Engine=await loadEngine();
 const word=await Engine.load(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),{
  mode:'main',wasmUrl:parser,progressiveLayout:false,showTrackedChanges:false,
  resourceLimits:{maxArchiveEntries:3000,maxArchiveEntryBytes:32*1024*1024,maxTotalInflatedBytes:96*1024*1024}
 });
 try{
  await word.waitUntilLayoutComplete();
  if(word.pageCount<1||word.pageCount>1400)throw Error('Could not paginate the Word file.');
  return word;
 }catch(error){word.destroy();throw error;}
}
export async function renderOfficePages(report,submission,doc,writeRun,step){
 const word=await openWord(report,submission);
 const pages=[],canvas=document.createElement('canvas');
 let volume=0;
 try{
  for(let n=0;n<word.pageCount;n++){
   step?.(n+1,word.pageCount);
   const size=word.pageSize(n);
   const w=size.widthPt,h=size.heightPt;
   if(!(w>0&&h>0&&w<4600&&h<4600))throw Error('Unsupported Word page size.');
   const cssWidth=Math.round(w*4/3),scale=cssWidth/w;
   const runs=[];
   const dpr=Math.min(n===0?2.25:word.pageCount>90?1.25:1.85,3200/(Math.max(w,h)*scale));
   await word.renderPage(canvas,n,{width:cssWidth,dpr,onTextRun:t=>{
    if(t.text?.trim()&&!t.inlineContent)runs.push({x:t.x,y:t.y,fontSize:t.fontSize,text:t.text,h:t.h,w:t.w});
   }});
   const ctx=canvas.getContext('2d');
   ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.restore();
   // Lossless for cover pages, seals and letterheads. JPEG compression
   // previously changed solid logo colours and softened small lettering.
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
   if(!blob||!blob.size)throw Error('The Word page is too large for this device.');
   volume+=blob.size;
   if(volume>85*1024*1024)throw Error('This document exceeds the local rendering memory limit.');
   const image=await doc.embedPng(await blob.arrayBuffer());
   const pg=doc.addPage([w,h]);pages.push(pg);
   for(const r of runs){
    if(![r.x,r.y,r.w,r.h,r.fontSize].every(Number.isFinite)||r.w<=0||r.fontSize<=0)continue;
    writeRun(pg,r,scale,h);
   }
   pg.drawImage(image,{x:0,y:0,width:w,height:h});
   canvas.width=canvas.height=1;
  }
  return pages;
 }catch(error){
  for(let i=0;i<pages.length;i++)doc.removePage(doc.getPageCount()-1);
  throw error;
 }finally{word.destroy();canvas.width=canvas.height=0;}
}
