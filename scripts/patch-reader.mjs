export function patchReader(sub){
 sub('return{open:k,close:g,results:_}',`
  const panel=pcReports.reader({
   similarity:_,format:Dr,breakdown:nc,limited:Mr,
   pageOf:pos=>o?.layout?.findIndex(p=>p.start<=pos&&pos<p.end)+1||0,
   words:(from,to)=>o?.text?.slice(from,to)||'',
   show:(report,rows,selected)=>{
    if(!o)return;
    s=report;
    const target=rows[selected];l=target?.start??-1;A=target?selected+1:-1;
    a=rows.flatMap((p,i)=>{
     if(p.band!=='ai_signal'&&selected!==i)return [];
     const tint=p.band==='ai_signal'?da:p.band==='uncertain'?{ink:'#975112',tint:'#F7E5C6'}:{ink:'#476079',tint:'#DDE6EF'};
     return [{start:p.start,end:p.end,number:i+1,...tint}]
    });
    if(h==='docx')h='text';
    if(target){
     const page=c.findIndex(item=>item.start<=l&&item.end>l);
     if(page>=0)d=page;
    }
    w(!!target)
   }
  });
  return {open:k,close:g,results:panel.results,aiReport:panel.ai}
 `);
 sub('function g(){F++,C++,v(),o=s=null','function g(){panel.reset();F++,C++,v(),o=s=null');
 sub('i.hidden=!E&&!B,i.textContent=', 'i.hidden=(!E&&!B)||(s?.mode==="ai"&&!E),i.textContent=');
 sub('L.title="Source "+G.number','L.title=(s?.mode==="ai"?"Passage ":"Source ")+G.number');
 sub('G&&W(+G.dataset.source,!1)','G&&(s?.mode==="ai"?panel.select(+G.dataset.source-1,false):W(+G.dataset.source,!1))');
 sub('ur[ru]=bu,ru==="similarity"&&Xo.results(bu,!!du.fullSearch?.interim),','ur[ru]=bu,ru==="ai"&&Xo.aiReport(bu),ru==="similarity"&&Xo.results(bu,!!du.fullSearch?.interim),');
 sub('Xo.results(n.similarity);let i=n.similarity.similarity','Xo.results(n.similarity);Xo.aiReport(n.ai);let i=n.similarity.similarity');
}
