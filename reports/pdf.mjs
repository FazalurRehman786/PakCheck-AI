import {PDFDocument,PDFName,StandardFonts,rgb} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {paint,getManifest} from './paint.mjs';
import {reportId} from './schema.mjs';

const asset=async path=>{
 const response=await fetch('/'+path);
 if(!response.ok)throw Error('Could not load report fonts.');
 return new Uint8Array(await response.arrayBuffer());
};
let assets,pdfjs;
async function engine(){
 if(!pdfjs){
  pdfjs=await import('/pc-pdf-reader.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc='/pc-pdf-worker.mjs';
 }
 return pdfjs;
}
async function readPdf(bytes){
 const js=await engine();
 return js.getDocument({data:bytes.slice(),isEvalSupported:false,useSystemFonts:true,disableAutoFetch:true,disableStream:true,enableXfa:false}).promise;
}
export async function renderPreview(bytes,canvas,current,number=1){
 const pdf=await readPdf(bytes);
 try{
  const index=Math.min(pdf.numPages,Math.max(1,Math.floor(number)||1));
  const page=await pdf.getPage(index),base=page.getViewport({scale:1});
  const view=page.getViewport({scale:Math.min(1050/base.width,1500/base.height)});
  const frame=document.createElement('canvas');frame.width=view.width;frame.height=view.height;
  await page.render({canvasContext:frame.getContext('2d'),viewport:view}).promise;
  if(current()){canvas.width=frame.width;canvas.height=frame.height;canvas.getContext('2d').drawImage(frame,0,0)}
  return {index,total:pdf.numPages};
 }finally{await pdf.destroy()}
}
export async function inspectPdf(bytes){
 const doc=await PDFDocument.load(bytes,{updateMetadata:false});
 if(doc.getPageCount()>1500)throw Error('Select a report of up to 1,500 pages.');
 const original=getManifest(doc,PDFName);
 if(original)return original;
 if(!/^PakCheck AI/i.test(doc.getAuthor()||'')||!/^PakCheck AI/i.test(doc.getTitle()||''))throw Error('Choose an original PakCheck similarity or AI report PDF.');
 const pdf=await readPdf(bytes);
 const meta={legacy:true,pages:[],mode:/AI (writing|content)|screening|artificial intelligence/i.test(doc.getTitle())?'ai':'similarity'};
 try{
  for(let index=0;index<pdf.numPages;index++){
   const page=await pdf.getPage(index+1);
   const vp=page.getViewport({scale:1});if(Math.abs(vp.width-612)>.1||Math.abs(vp.height-792)>.1)continue;
   const pieces=(await page.getTextContent()).items.filter(p=>p.str?.trim());
   const strip=(lo,hi)=>pieces.filter(p=>792-p.transform[5]>=lo&&792-p.transform[5]<=hi).map(p=>p.str).join(' ').trim();
   const top=strip(17,45),bottom=strip(741,774);
   const id=top.match(/PKC-[0-9A-F-]{32,36}/i)?.[0]?.toUpperCase();
   if(!id||!reportId(id)||!top.includes('PakCheck AI')||!bottom.includes(id))continue;
   if(index===0){
    meta.id=id;const first=strip(255,328),second=strip(342,360);
    const named=!/^(AI Writing|Similarity) Report$/i.test(second);
    meta.author=named?first:'';meta.title=named?second:first;
    meta.course=strip(379,393).split('·')[0].trim();meta.school=strip(397,413).replace(/^PakCheck AI.*$/,'');
    if(/AI Writing Report/i.test(strip(335,376)))meta.mode='ai';
   }
   if(id===meta.id)meta.pages.push({page:index,label:top.split(/\s-\s/).pop().split('Submission ID')[0].trim().slice(0,45)});
  }
 }finally{await pdf.destroy()}
 if(!meta.id||meta.pages[0]?.page!==0)throw Error('This PDF has a different layout. Open the saved check to download the current report format.');
 return {meta,style:null};
}
const samples=new Map();
export async function createPDF(source,style,mode='similarity'){
 if(!source?.bytes){
  const path=mode==='ai'?'example-ai.pdf':'example-similarity.pdf';
  if(!samples.has(path))samples.set(path,asset(path).catch(e=>{samples.delete(path);throw e}));
  source={bytes:await samples.get(path)};
 }
 const doc=await PDFDocument.load(source.bytes,{updateMetadata:false});
 const meta=source.meta||getManifest(doc,PDFName)?.meta;
 if(!meta)throw Error('The report layout could not be loaded.');
 doc.registerFontkit(fontkit);
 const [p,f,icon]=await (assets??=Promise.all(['pdf-latin.ttf','pdf-arabic.ttf','icon192.png'].map(asset)).catch(e=>{assets=null;throw e}));
 const [regular,arabic,bold]=await Promise.all([doc.embedFont(p,{subset:true}),doc.embedFont(f,{subset:true}),doc.embedFont(StandardFonts.HelveticaBold)]);
 await paint(doc,meta,style,{PDFName,rgb,bold,regular,arabic,icon});
 return doc.save();
}
