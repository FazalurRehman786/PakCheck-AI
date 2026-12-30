import {defaults,checkStyle,reportId} from './schema.mjs';
const bytes=str=>Uint8Array.from(atob(str.split(',')[1]),c=>c.charCodeAt(0));
const text=(s,n=220)=>String(s||'').replace(/[\s\x00-\x1F]+/g,' ').trim().slice(0,n);
function color(rgb,hex){return rgb(...[1,3,5].map(c=>parseInt(hex.slice(c,c+2),16)/255))}
export async function paint(doc,meta,settings,lib){
 const {PDFName:N,rgb,bold,regular,arabic,icon}=lib;
 const s={...defaults,...checkStyle(settings,true)},pages=doc.getPages();
 if(!reportId(meta.id)||!['similarity','ai'].includes(meta.mode)||!meta.pages?.length||meta.pages[0].page!==0)throw Error('Unsupported PakCheck report.');
 const accent=color(rgb,s.accent),ink=color(rgb,s.ink),muted=color(rgb,'#485e70'),white=rgb(1,1,1);
 const logo=s.showLogo?await doc.embedPng(s.logo?bytes(s.logo):icon):null;
 const type=meta.mode==='ai'?s.aiTitle:s.similarityTitle;
 const title=text(s.title||meta.title||meta.name||type),author=text(s.author||meta.author),
       school=text(s.school||meta.school),course=text(s.course||meta.course);
 const arabicText=t=>/[\u0600-\u06ff\u0750-\u077f]/.test(t);
 const sets=new Map();
 function run(value,heavy=false){
  let valueText=text(value,500);
  const font=arabicText(valueText)?arabic:heavy&&/^[\x20-\x7e]+$/.test(valueText)?bold:regular;
  if(!sets.has(font))sets.set(font,new Set(font.getCharacterSet()));
  const set=sets.get(font);
  valueText=[...valueText].map(c=>set.has(c.codePointAt(0))?c:' ').join('');
  return {font,value:valueText};
 }
 const width=(v,size,heavy=false)=>{const r=run(v,heavy);return r.font.widthOfTextAtSize(r.value,size)};
 const wrap=(v,size,room,count,heavy=false)=>{
  let left=text(v,500),lines=[];
  while(left&&lines.length<count){
   let end=left.length;
   if(width(left,size,heavy)>room){
    let low=1,high=end;
    while(low<high){const mid=Math.ceil((low+high)/2);if(width(left.slice(0,mid),size,heavy)<=room)low=mid;else high=mid-1}
    end=left.lastIndexOf(' ',low);if(end<low*.5)end=low;
   }
   let line=left.slice(0,end).trim();left=left.slice(end).trim();
   if(left&&lines.length===count-1)line=line.slice(0,-3).trimEnd()+'...';
   lines.push(line);
  }
  return lines;
 };
 const fit=(maxWidth,maxHeight)=>{const scale=Math.min(maxWidth/logo.width,maxHeight/logo.height);return {width:logo.width*scale,height:logo.height*scale}};
 const seen=new Set();
 for(const item of meta.pages){
  const page=pages[item.page];
  const frame=item.framed&&page?.getMediaBox();
  if(!page||seen.has(page)||(frame?(frame.width<420||frame.width>1300||frame.height<362||item.page===0):Math.abs(page.getWidth()-612)>.2||Math.abs(page.getHeight()-792)>.2))throw Error('This file uses a different report layout.');
  seen.add(page);
  const contents=page.node.Contents();
  if(contents?.size)for(let j=contents.size()-1;j>=0;j--){
   const ref=contents.get(j),stream=doc.context.lookup(ref);
   if(String(stream?.dict?.get(N.of('PakStyle')))==='/V1'){
    contents.remove(j);doc.context.delete(ref);
   }
  }
  page.getContentStream(false).dict.set(N.of('PakStyle'),N.of('V1'));
  const scale=frame?Math.min(1,frame.width/612):1;
  const dx0=frame?frame.x+(frame.width-612*scale)/2:0;
  const py=top=>!frame?792-top:top<396?frame.y+frame.height-top*scale:frame.y+(792-top)*scale;
  const line=(v,x,top,size,max,heavy=false,col=ink,align='left')=>{
   let r=run(v,heavy);if(!r.value)return;
   const measure=()=>r.font.widthOfTextAtSize(r.value,size);
   const w=measure();if(w>max)size=Math.max(size*.73,size*max/w);
   if(measure()>max)r=run(wrap(v,size,max,1,heavy)[0],heavy);
   const dx=align==='right'?max-measure():align==='center'?(max-measure())/2:0;
   page.drawText(r.value,{x:dx0+(x+dx)*scale,y:py(top),size:size*scale,font:r.font,color:col});
  };
  const box=(x,top,w,h,c)=>page.drawRectangle({x:dx0+x*scale,y:py(top)-h*scale,width:w*scale,height:h*scale,color:c});
  const image=(x,top,dim)=>page.drawImage(logo,{x:dx0+x*scale,y:py(top)-dim.height*scale,width:dim.width*scale,height:dim.height*scale});
  // Older downloads have fixed text. Repaint only the reserved report bands.
  if(meta.legacy&&!frame){
   box(30,11,551,40,white);box(30,739,551,39,white);
   if(item.page===0){box(30,60,552,357,white);box(30,705,552,20,white)}
  }
  const bar=bottom=>{
   const t=bottom?758:32,enabled=bottom?s.showFooter:s.showHeader;
   if(enabled&&logo){
    const size=fit(64,bottom?Math.min(24,s.headerSize):s.headerSize);
    image(36,t-size.height/2,size);
    line(s.brand,42+size.width,t+3,9,143-size.width,true,accent);
   }else if(enabled)line(s.brand,36,t+3,9,146,true,accent);
   line('Page '+(item.page+1)+' of '+pages.length+'   /   '+text(item.label,52),190,t+2.6,7.5,168,false,muted);
   line(meta.sample?'SAMPLE   /   Illustrative results only':'Submission ID   '+meta.id,359,t+2.6,meta.sample?8:7.1,217,!!meta.sample,meta.sample?color(rgb,'#974B19'):muted,'right');
   if(s.line&&enabled)box(36,bottom?(frame?738:735):54,540,.8,accent);
  };
  bar(false);bar(true);
  if(item.page!==0)continue;
  const align=s.layout;
  const ax=(w)=>align==='right'?576-w:align==='center'?(612-w)/2:36;
  const titleLines=wrap(title,s.titleSize,540,3,true);
  const noteLines=wrap(s.note,9.5,536,2);
  const lines=[author,[course,school].filter(Boolean).join('   /   '),[s.reviewer?'Reviewed by '+s.reviewer:'',s.reference].filter(Boolean).join('   /   '),s.byline].filter(Boolean);
  const titleHeight=titleLines.length*(s.titleSize+6);
  const available=Math.max(30,332-titleHeight-lines.length*17-noteLines.length*14-44);
  let top=74;
  if(logo){
   const d=fit(Math.min(275,s.size*2.1),Math.min(s.size,available));
   image(ax(d.width),top,d);
   if(align!=='center'&&d.height>=38){
    const area=540-d.width-17;
    line(s.brand,align==='left'?53+d.width:36,top+d.height/2+6,18,area,true,accent,align);
   }
   top+=d.height+16;
  }else top+=15;
  line(type,36,top+11,13.5,540,true,accent,align);top+=22;
  for(const part of titleLines){top+=s.titleSize+6;line(part,36,top,s.titleSize,540,true,ink,align)}
  top+=9;
  for(const part of lines){top+=17;line(part,36,top,part===author?12:10,540,part===author,part===author?ink:muted,align)}
  if(noteLines.length)top+=4;
  for(const note of noteLines){top+=14;line(note,36,top,9.5,540,false,muted,align)}
  if(s.showFooter)line(s.footer,36,719,8.1,540,false,muted,align);
 }
 const tag=N.of('PakCheckLayout'),old=doc.catalog.get(tag);
 if(old)doc.context.delete(old);
 const manifest={version:1,meta,style:s};
 doc.catalog.set(tag,doc.context.register(doc.context.stream(new TextEncoder().encode(JSON.stringify(manifest)))));
 doc.setTitle(s.brand+' - '+type+' - '+title);
 doc.setAuthor(s.byline||s.brand);
 doc.setCreator('PakCheck AI');
 return manifest;
}
export function getManifest(doc,N){
 const stream=doc.catalog.lookup(N.of('PakCheckLayout'));
 if(!stream)return null;
 const data=stream.getContents();
 if(!data?.length||data.length>1750000)throw Error('Invalid PakCheck report settings.');
 const obj=JSON.parse(new TextDecoder().decode(data));
 if(obj.version!==1||!reportId(obj.meta?.id)||!Array.isArray(obj.meta.pages))throw Error('Unrecognized PakCheck file.');
 obj.style=checkStyle(obj.style,true);
 return obj;
}

// Reserve branding space OUTSIDE the supplied sheet. Keep original text,
// images, highlights and link destinations in their existing coordinates.
export function addFrames(meta,sheets,positions){
 for(const [i,page] of sheets.entries()){
  const media=page.getMediaBox(),crop=page.getCropBox();
  if(page.getRotation().angle%360||media.width<420||media.width>1300||media.height<250||
    ['x','y','width','height'].some(k=>Math.abs(media[k]-crop[k])>.01))continue;
  const {x,y,width,height}=media;
  page.setMediaBox(x,y-56,width,height+112);page.setCropBox(x,y-56,width,height+112);
  meta.pages.push({page:positions.get(page)-1,label:'Submission '+(i+1),framed:true});
 }
}
