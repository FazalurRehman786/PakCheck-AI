import { PDFDocument, PDFName, rgb } from './assets/vendor/pdf-export.mjs';
import { highlights, overlapping } from './markings.mjs?v=1.19.0';

export function pdfColor(hex) {
  return rgb(...[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255));
}

function portion(run,text,start,end,measure) {
  if (start<=run.start && end>=run.end) return [0,run.width];
  const piece=text.slice(run.start,run.end);
  const first=Math.max(start-run.start,0);
  const last=Math.min(end-run.start,piece.length);
  let left=first/piece.length;
  let right=last/piece.length;
  if (measure) {
    measure.font='48px '+(run.font==='sans-serif'?'Arial, sans-serif':
      run.font==='monospace'?'monospace':'"Times New Roman",serif');
    const width=measure.measureText(piece).width;
    if (width>0) {
      left=measure.measureText(piece.slice(0,first)).width/width;
      right=measure.measureText(piece.slice(0,last)).width/width;
    }
  }
  return run.rtl ? [(1-right)*run.width,(1-left)*run.width] : [left*run.width,right*run.width];
}

export function* markedRectangles(layout,marks,text,measure) {
  for (const run of layout.runs) {
    for (const mark of overlapping(marks,run.start,run.end)) {
      const [first,last]=portion(run,text,mark.start,mark.end,measure);
      const {height,angle}=run;
      if (last<=first || !Number.isFinite(height) || !Number.isFinite(angle)) continue;
      const dx=Math.cos(angle), dy=Math.sin(angle);
      const drop=height*(1-run.ascent);
      const x=run.x+dx*first+dy*drop;
      const y=run.y+dy*first-dx*drop;
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const w=last-first;
      let left=Math.min(x,x+w*dx)-Math.max(0,height*dy);
      let right=Math.max(x,x+w*dx)-Math.min(0,height*dy);
      const bottom=Math.min(y,y+w*dy)+Math.min(0,height*dx);
      const top=Math.max(y,y+w*dy)+Math.max(0,height*dx);
      let spans=[[left,right]];
      for(const [l,b,r,t] of layout.artwork||[]){
       if(b>=top||t<=bottom||l>=right||r<=left)continue;
       if(Math.abs(angle)>.001){spans=[];break;}
       spans=spans.flatMap(([a,z])=>r<=a||l>=z?[[a,z]]:[[a,Math.min(z,l)],[Math.max(a,r),z]].filter(([i,j])=>j>i));
      }
      for(const [a,z] of spans)yield {x:Math.abs(angle)>.001?x:a,y,width:Math.abs(angle)>.001?w:z-a,height,angle,mark};
    }
  }
}

function drawPageMarks(page,layout,marks,text,bold,measure,link,lines=false,onText=false) {
  const box=page.getCropBox();
  const usedLabels=new Set();
  const labelPositions=[];
  for (const rect of markedRectangles(layout,marks,text,measure)) {
    const {x,y,width,height,angle,mark}=rect;
    page.drawRectangle({x,y,width,height:lines?Math.min(2,height):height,rotate:{type:'radians',angle},
      color:pdfColor(mark.tint),opacity:lines?.92:.74,blendMode:'Multiply'});
    if(onText){
      // Attach navigation directly to a highlighted run. Avoid adding any
      // marginal art over a logo, border or scanned signature.
      if(!usedLabels.has(mark.start)&&Math.abs(angle)<.01&&labelPositions.length<180){
        link?.(page,mark,x,y,width,height);
        usedLabels.add(mark.start);labelPositions.push(y);
      }
      continue;
    }
    const label=mark.number?String(mark.number):'AI';
    if (usedLabels.has(mark.start) || Math.abs(angle)>.01 || page.getRotation().angle%360) continue;
    const labelY=y+height/2-5;
    if (labelY<box.y || labelY>box.y+box.height-11 ||
        labelPositions.some(previous=>Math.abs(previous-labelY)<12)) continue;
    // Avoid placing source keys over text on full-bleed pages.
    if (layout.runs.some(item=>item.x<box.x+23 && Math.abs(item.y-labelY)<item.height+7)) continue;
    usedLabels.add(mark.start);
    labelPositions.push(labelY);
    const labelWidth=16;
    link?.(page,mark,box.x+3,labelY,labelWidth,11);
    page.drawRectangle({x:box.x+3,y:labelY,width:labelWidth,height:11,color:pdfColor(mark.ink)});
    page.drawText(label,{font:bold,size:7,x:box.x+3+(labelWidth-bold.widthOfTextAtSize(label,7))/2,
      y:labelY+3,color:rgb(1,1,1)});
  }
}

// Static PDF marks such as university seals are often stored separately
// from page content. Paint their visible appearance, never the annotation
// dictionary, actions, attachments or a link target.
function preserveArtwork(pdf,page){
 const key=s=>PDFName.of(s);
 const read=(o,s)=>o?.lookup?.(key(s));
 const vector=(v,n)=>{
  if(v?.size?.()!==n)return;
  const a=Array.from({length:n},(_,i)=>v.lookup(i)?.asNumber?.());
  return a.every(x=>Number.isFinite(x)&&Math.abs(x)<1e7)?a:null;
 };
 const list=read(page.node,'Annots');
 if(!list||typeof list.size!=='function')return;
 const commands=[];
 for(let i=0;i<Math.min(list.size(),2048);i++){
  try{
   const a=list.lookup(i);
   if(!/^\/(Stamp|Ink|Square|Circle|Line|Polygon|PolyLine|FreeText|Watermark|Highlight|Underline|StrikeOut|Squiggly|Caret)$/.test(read(a,'Subtype')?.toString()))continue;
   if((read(a,'F')?.asNumber?.()||0)&(1|2|32))continue;
   const rect=vector(read(a,'Rect'),4);
   const normal=read(read(a,'AP'),'N');
   const state=read(a,'AS');
   const art=normal?.dict?normal:(state&&normal?.lookup?.(state));
   if(!rect||read(art?.dict,'Subtype')?.toString()!=='/Form'||typeof art.getContents!=='function')continue;
   const box=vector(read(art.dict,'BBox'),4);
   if(!box)continue;
   const [a1,b1,c1,d1,e,f]=vector(read(art.dict,'Matrix'),6)||[1,0,0,1,0,0];
   const xs=[],ys=[];
   for(const u of [box[0],box[2]])for(const v of [box[1],box[3]]){
    xs.push(a1*u+c1*v+e);ys.push(b1*u+d1*v+f);
   }
   const left=Math.min(...xs),bottom=Math.min(...ys);
   const sx=(rect[2]-rect[0])/(Math.max(...xs)-left);
   const sy=(rect[3]-rect[1])/(Math.max(...ys)-bottom);
   const matrix=[sx,0,0,sy,rect[0]-sx*left,rect[1]-sy*bottom];
   if(!(sx>0&&sy>0)||matrix.some(x=>!Number.isFinite(x)||Math.abs(x)>1e7))continue;
   for(const k of ['A','AA','OpenAction','JS','JavaScript','Ref','OPI','AF'])art.dict.delete(key(k));
   const name=page.node.newXObject('Artwork',pdf.context.getObjectRef(art)||pdf.context.register(art));
   commands.push('q '+matrix.map(v=>v.toFixed(8)).join(' ')+' cm '+name.toString()+' Do Q');
  }catch{/* Skip malformed or unsupported artwork without losing the base page. */}
 }
 if(commands.length)page.node.addContentStream(pdf.context.register(pdf.context.flateStream('\n'+commands.join('\n')+'\n')));
}


export async function appendOriginal(doc,report,submission,bold,link) {
  const original=await PDFDocument.load(await submission.file.arrayBuffer(),{updateMetadata:false});
  if (original.getPageCount()!==submission.layout.length) throw new Error('The original PDF changed. Run the check again.');
  // Preserve existing visible field appearances before discarding live controls.
  if(original.catalog.has(PDFName.of('AcroForm'))){
    try{original.getForm().flatten({updateFieldAppearances:false});}catch{/* Some malformed forms lack appearance streams. */}
  }
  // Import the original content streams and page boxes. Discard external actions
  // and form controls when the pages leave their original PDF catalog.
  for (const page of original.getPages()) {
    preserveArtwork(original,page);
    for (const key of ['Annots','AA','OpenAction','PresSteps','Dur','Trans']) page.node.delete(PDFName.of(key));
  }
  const pages=await doc.copyPages(original,original.getPageIndices());
  const measure=typeof document==='undefined'?null:document.createElement('canvas').getContext('2d');
  const marks=highlights(report);
  const second=report.mode==="combined"?highlights(report,"ai"):[];
  for (const [i,page] of pages.entries()) {
    doc.addPage(page);
    const layout=submission.layout[i];
    const local=overlapping(marks,layout.start,layout.end);
    if (local.length) drawPageMarks(page,layout,local,submission.text,bold,measure,link,false,!!report.instructor);
    if(second.length)drawPageMarks(page,layout,overlapping(second,layout.start,layout.end),submission.text,bold,measure,link,true,!!report.instructor);
  }
  return pages;
}
