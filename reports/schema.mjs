export const defaults=Object.freeze({
 brand:'PakCheck AI', school:'', course:'', byline:'Powered by Fazal ur Rehman',
 similarityTitle:'Similarity Report', aiTitle:'AI Writing Report',
 footer:'Independent PakCheck AI report. Review the evidence before making an academic decision.',
 note:'', accent:'#006553', ink:'#172D40', layout:'left', size:74, headerSize:18, titleSize:25,
 logo:'', showLogo:true, showHeader:true, showFooter:true, line:true, filePrefix:''
});
export const perReport={title:'',author:'',reviewer:'',reference:''};
export const lengths={brand:48,school:90,course:85,byline:100,similarityTitle:60,aiTitle:60,footer:150,note:200,filePrefix:40,title:180,author:75,reviewer:68,reference:50};
export const limits={size:[28,120],headerSize:[10,32],titleSize:[15,32]};
export const reportId=id=>typeof id==='string'&&/^PKC-(?:[A-F0-9]{32}|[A-F0-9]{8}-(?:[A-F0-9]{4}-){3}[A-F0-9]{12})$/.test(id);
export function checkStyle(data,individual=false){
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Choose valid report settings.');
 const out={};
 for(const [key,v] of Object.entries(data)){
  const bad=()=>{throw Error('Invalid value for '+key+'.')};
  if(!Object.hasOwn(defaults,key)&&!(individual&&Object.hasOwn(perReport,key)))bad();
  if(Object.hasOwn(lengths,key)){
   if(typeof v!=='string'||v.length>lengths[key]||/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/u.test(v))bad();
   if(['brand','similarityTitle','aiTitle'].includes(key)&&!v.trim())bad();
   if(key==='filePrefix'&&/[^\p{L}\p{N} _.-]/u.test(v))bad();
   out[key]=v.trim();continue;
  }
  if(Object.hasOwn(limits,key)){
   if(!Number.isInteger(v)||v<limits[key][0]||v>limits[key][1])bad();
  }else if(key==='accent'||key==='ink'){
   if(typeof v!=='string'||!/^#[0-9a-f]{6}$/i.test(v))bad();
  }else if(key==='layout'){
   if(!['left','center','right'].includes(v))bad();
  }else if(key==='logo'){
   if(typeof v!=='string'||v.length>240000)bad();
   if(v){
    if(!/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(v)||v.length<80)bad();
    const buf=Uint8Array.from(atob(v.split(',')[1]),c=>c.charCodeAt(0)),dv=new DataView(buf.buffer);
    const w=dv.getUint32(16),h=dv.getUint32(20);
    if(dv.getUint32(8)!==13||dv.getUint32(12)!==0x49484452||!w||!h||w>600||h>600||dv.getUint32(buf.length-8)!==0x49454e44)bad();
   }
  }else if(typeof v!=='boolean')bad();
  out[key]=v;
 }
 return out;
}
export function diffStyle(settings,base){
 return Object.fromEntries(Object.entries(settings).filter(([k,v])=>v!==base[k]));
}
export const filename=(meta,style,suffix='')=>[style.filePrefix,meta.id,meta.mode,suffix].filter(Boolean).join('-')+'.pdf';
