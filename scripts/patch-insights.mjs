// Integration points inside the verified PakCheck 1.18 report renderer.
// Use the original fonts, source IDs, word offsets and PDF destinations.
export function patchInsights(sub,span){
 span('function T(O,V,fu,lu){let su=u==="ur"','if(L){Mu("sim"',`
 const pcIndex=pcReports.insights({
  report:e,original:n?.text||'',sourcePages:bu,sourceKind:rc,pageAt:tu,palette:Or,
  limited:L&&Mr(L),breakdown:j,aiInfo:G&&Ho(G,u),
  text:(value,x,y,size,bold,color,width,align,target)=>J(value,x,y,size,bold,vt(color),width,align,target),
  rect:(x,y,width,height,color)=>U(x,y,width,height,vt(color)),
  dot:(x,y,size,color)=>S.drawCircle({x,y:792-y,size,color:vt(color)}),
  split:(v,width,size,bold)=>ou(v,width,q=>Q(cu(q,bold,Ir.test(q)),size)),
  next:(key,label,nav)=>{if(key)Mu(key,label,nav);else{R=label;hu()}},
  link:(target,x,y,width,height)=>$(S,target,x,792-y-height,width,height),
  open:(url,x,y,width,height)=>{if(oe(url))K6(A,S,url,x,792-y-height,width,height)},
  tag:key=>W.set(key,S),seek:Pu
 });
 let pcPass=0;
 `);
 sub('if(e.instructor)yu(),(c||h)&&!G&&await Nu();else','if(e.instructor)pcIndex.similarity();else');
 span('Mu("sources",','if(lu.length){e.instructor','let lu=pcIndex.sources();');
 sub('R=a.evidence,hu(),W.set("evidence",S),Ju(a.evidence)','Mu("evidence",a.evidence,"Evidence"),Ju(a.evidence)');
 sub('Mu("coverage",a.scope),Ju(a.scope)','Mu("coverage",a.scope,"Coverage"),Ju(a.scope)');
 sub('e.instructor)Hu();else','e.instructor)pcIndex.ai();else');
 sub('eu(L.engine+"   \\xB7   "+k("Up to 12 sample passages','eu((L.engine||"PakCheck AI")+"   \\xB7   "+k("Up to 12 sample passages');
 sub('Pu(wu+19),eu(k("Only matching word sequences',`Pu(wu+19),pu(94),gu("Matching method"),
   eu("Continuous matches   "+Z(L.strictWords??L.exactWords)+"     /     Single edit   "+Z(L.singleEditWords??L.linkedWords??0)+"     /     Two edits   "+Z(L.twoEditWords??0)+"     /     Urdu spacing   "+Z(L.spacingWords??0),{size:9.2,strong:true,color:ne,gap:5}),
   eu(L.config?.doubleEdit&&L.config.minimum===8?"PakCheck compares 8 consecutive words, 12 around a single edit or 15 around two edits. Only unchanged words count.":"Minimum continuous match   "+Z(L.config?.minimum||8)+" words.",{size:8.9,gap:4}),
   eu(k("Only matching word sequences`);
 // Mark passage destinations once text has reflowed. PDF page destinations
 // come from the original layout. Word rendering may fall back to plain text.
 sub('pu(Tu);let Wu=Eu(xu)',`pu(Tu);
   while(pcPass<(G?.passages?.length||0)&&G.passages[pcPass].start<mu){
    W.set('passText'+G.passages[pcPass++].start,S);
   }
   let Wu=Eu(xu)`);
 sub('function zu(qu,mt){let nt=Math.max(wu,qu.start)',`function zu(qu,mt){
   if(qu.number&&!W.has('sourceText'+qu.number))W.set('sourceText'+qu.number,S);
   let nt=Math.max(wu,qu.start)`);
 sub('qu.number?"src"+qu.number:"ai"', 'qu.number?"src"+qu.number:W.has("aiPassage"+qu.start)?"aiPassage"+qu.start:"ai"');
 sub('$(O,V.number?"src"+V.number:"ai",fu,lu,su,Eu)','$(O,V.number?"src"+V.number:W.has("aiPassage"+V.start)?"aiPassage"+V.start:"ai",fu,lu,su,Eu)');
 // Keep the highlight jump and add a second, numbered margin target only
 // where the margin is empty. Leave rotated and tightly cropped text alone.
 sub('!c.has(B.start)&&Math.abs(E)<.01&&h.length<180&&(o?.(e,B,p,F,C,A),c.add(B.start),h.push(F));continue',`if(!c.has(B.start)&&Math.abs(E)<.01&&c.size<250){
   o?.(e,B,p,F,C,A);c.add(B.start);
   let pos=F+A/2-5;
   if(!(e.getRotation().angle%360)&&pos>a.y&&pos<a.y+a.height-12&&!h.some(v=>Math.abs(v-pos)<12)
    &&!u.runs.some(v=>v.x<a.x+28&&Math.abs(v.y-pos)<v.height+7)){
    let label=String(B.number||"AI"),size=Math.min(7.5,16/Math.max(1,n.widthOfTextAtSize(label,1)));
    e.drawRectangle({x:a.x+4,y:pos,width:20,height:11,color:vt(B.ink)});
    e.drawText(label,{font:n,size,x:a.x+14-n.widthOfTextAtSize(label,size)/2,y:pos+2.8,color:bt(1,1,1)});
    o?.(e,B,a.x+4,pos,20,11);h.push(pos);
   }
  }continue`);
 sub('let m=A.getPages(),Du=',`
 if(W.has('paper')){
  (L?.sources||[]).forEach((_,i)=>{if(!W.has('sourceText'+(i+1)))W.set('sourceText'+(i+1),W.get('paper'))});
  for(const p of G?.passages||[])if(!W.has('passText'+p.start))W.set('passText'+p.start,W.get('paper'))
 }
 let m=A.getPages(),Du=`);
 span('let O=Uu.filter(([V,fu])=>vu[fu])','}else Uu.forEach',`const sections=Uu.filter(([label,key])=>vu[key]).sort((a,b)=>vu[a[1]]-vu[b[1]]);
 const jumpWidth=540/Math.max(1,sections.length);
 for(const [pos,[label,key]] of sections.entries()){
  const linkName=({paper:'Submission',ai:'AI overview',sim:'Overview',sources:'Sources',evidence:'Evidence',coverage:'Coverage',passages:'Passages'})[key]||label;
  U(36+pos*jumpWidth,679,jumpWidth-3,20,vt('#EFF5F5'));
  J(linkName+'   '+vu[key],38+pos*jumpWidth,692.5,8.3,true,He,jumpWidth-7,'center',key)
 }`);
}
