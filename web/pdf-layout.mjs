// PDF.js text items and PDF output share unrotated, bottom-left page coordinates.
// Extract text and its geometry in one pass, including empty page boundaries.
function separate(before,after) {
  if (before.hasEOL) return '\n';
  if (!before.str || !after.str || /\s$/u.test(before.str) || /^\s/u.test(after.str)) return '';
  const [a,b,,,x,y]=before.transform;
  const angle=Math.atan2(b,a);
  const dx=after.transform[4]-x;
  const dy=after.transform[5]-y;
  const line=Math.abs(dy*Math.cos(angle)-dx*Math.sin(angle));
  const size=Math.max(1,before.height,after.height);
  if (line>size*.7) return '\n';
  const shift=dx*Math.cos(angle)+dy*Math.sin(angle);
  const gap=shift<0 ? -shift-after.width : shift-before.width;
  return gap>size*.12?' ':'';
}

export function pageText(content,offset,withLayout=true) {
  const runs=[];
  let raw='', previous=null;
  for (const item of content.items) {
    if (typeof item.str!=='string') continue;
    if (!item.str) {
      if (item.hasEOL) { raw+='\n'; previous=null; }
      continue;
    }
    if (previous) raw+=separate(previous,item);
    previous=item;
    const start=offset+raw.length;
    raw+=item.str;
    if (!withLayout || !item.str.trim() || !item.width) continue;
    const [a,b,c,d,x,y]=item.transform;
    const font=content.styles[item.fontName] || {};
    const height=Math.hypot(c,d) || item.height || 10;
    const ascent=Number.isFinite(font.ascent) ? Math.min(1.1,Math.max(.65,font.ascent)) : .82;
    runs.push({start,end:offset+raw.length,x,y,height,width:item.width,ascent,
      angle:Math.atan2(b,a),rtl:item.dir==='rtl',font:font.fontFamily});
  }
  // Some Naskh PDFs expose contextual Lam / Lam-Alef glyph IDs as
  // non-Arabic Unicode. Require Arabic context and preserve UTF-16 length.
  let recovered=raw.replace(/(?<=[\ufb50-\ufdff\ufe70-\ufefc])[\u01c1\u01c4]|[\u01c1\u01c4](?=[\ufb50-\ufdff\ufe70-\ufefc])/gu,'ل');
  if(/[\ufb50-\ufdff\ufe70-\ufefc]/u.test(raw)){
    recovered=recovered.replace(/(?<=\p{Script=Arabic})[\u01c1\u01c4](?=\p{Script=Arabic})/gu,'ل')
     .replace(/(?<=\p{Script=Arabic})\u01c2ب(?=\p{Script=Arabic}|[۔،\s]|$)/gu,'لا');
  }
  return {raw:recovered,runs,repaired:raw!==recovered};
}

export function ocrText(data,viewport,offset) {
  const runs=[];
  let raw='';
  for (const block of data.blocks || []) {
    for (const paragraph of block.paragraphs || []) {
      for (const line of paragraph.lines || []) {
        if (raw) raw+='\n';
        for (const word of line.words || []) {
          const text=word.text?.trim();
          if (!text || !word.bbox) continue;
          if (raw && !raw.endsWith('\n')) raw+=' ';
          const start=offset+raw.length;
          raw+=text;
          const {x0,y0,x1,y1}=word.bbox;
          const [x,y]=viewport.convertToPdfPoint(x0,y1);
          const [right,base]=viewport.convertToPdfPoint(x1,y1);
          const [left,top]=viewport.convertToPdfPoint(x0,y0);
          runs.push({start,end:offset+raw.length,x,y,angle:Math.atan2(base-y,right-x),
            width:Math.hypot(right-x,base-y),height:Math.hypot(left-x,top-y),ascent:1});
        }
      }
    }
  }
  return runs.length?{raw,runs}:{raw:data.text.trim(),runs:[]};
}

// Track the transformation of image XObjects. Protect small placed artwork
// while allowing OCR highlights on a full-page scan. All coordinates are in
// the original PDF coordinate system, including rotated or flipped images.
export function protectedImages(list,ops,view){
 const regions=[],stack=[];
 let matrix=[1,0,0,1,0,0];
 function apply(t){
  if(!t||t.length!==6)return;
  const [a,b,c,d,e,f]=matrix,[A,B,C,D,E,F]=t;
  matrix=[a*A+c*B,b*A+d*B,a*C+c*D,b*C+d*D,a*E+c*F+e,b*E+d*F+f];
 }
 const area=Math.abs((view[2]-view[0])*(view[3]-view[1]));
 for(let i=0;i<list.fnArray.length&&regions.length<256;i++){
  const op=list.fnArray[i],v=list.argsArray[i];
  if(op===ops.save)stack.push(matrix);
  else if(op===ops.restore||op===ops.paintFormXObjectEnd)matrix=stack.pop()||matrix;
  else if(op===ops.transform)apply(v);
  else if(op===ops.paintFormXObjectBegin){stack.push(matrix);apply(v?.[0]);}
  else if(op===ops.paintImageXObject||op===ops.paintInlineImageXObject||op===ops.paintImageMaskXObject){
   const [a,b,c,d,e,f]=matrix;
   const left=e+Math.min(0,a)+Math.min(0,c),top=f+Math.max(0,b)+Math.max(0,d);
   const w=Math.abs(a)+Math.abs(c),h=Math.abs(b)+Math.abs(d);
   if(w>=5&&h>=5&&w*h<area*.46)regions.push([left-1,top-h-1,left+w+1,top+1]);
  }
 }
 return regions;
}
