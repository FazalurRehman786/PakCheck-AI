import {screenSummary,sourceKind,kindNames,groupNames,GROUP_COLORS,KINDS} from './audit.mjs?v=1.18.0';
import { PDFDocument, PDFArray, PDFName, PDFString, StandardFonts, fontkit, makeBidi, rgb } from './assets/vendor/pdf-export.mjs';
import { QRCode } from './assets/vendor/qr.mjs';
import { safeUrl } from './sources.mjs?v=1.18.0';
import { appendOriginal, pdfColor } from './pdf-markup.mjs?v=1.18.0';
import { sourcePages, sourceColor, aiColor, highlights, overlapping, limitedScope, percentage } from './markings.mjs?v=1.18.0';
import { saveCopy } from './exports.mjs?v=1.18.0';
import { screeningView } from './screening-view.mjs?v=1.18.0';

const Black=pdfColor('#181C20'), Gray=pdfColor('#515A62');
const BOTTOM = 61;
const Navy=pdfColor("#17233B");
const Green=pdfColor("#006553");
const Slate=pdfColor("#4B607C");
const Line = rgb(.82,.88,.85);
const Mint = rgb(.91,.96,.93);
const Amber = rgb(.997,.94,.83);
const Cyan=pdfColor("#D9F7FA");
const White = rgb(1,1,1);
const ARABIC = /\p{Script=Arabic}/u;
const PERCENT = percentage;
const EVIDENCE_PER_SOURCE = 12;
const bidi = makeBidi();

const copy = {
  en: {
    titles:{similarity:'Similarity report',compare:'Document comparison report',combined:'Academic integrity report',ai:'AI writing report',references:'Reference verification report'},
    total:'Submission words',eligible:'Eligible words',sources:'Sources compared', label:'Overall similarity',
    matched:'Unique words matched', titlePages:'Original document pages', page:'Page',
    attachment:'The original pages follow this report. Colored highlights and margin numbers refer to the source list. Where sources overlap, the first listed source sets the color.',
    aiAttachment:'The original pages follow this report. Cyan highlights identify passages flagged for review.',
    short:'Too few eligible words to apply the minimum match length. Lower the threshold or supply more text.',
    localOnly:'No match in the bundled texts. Broaden the comparison before interpreting this result.',
    wordHint:'Download the separate marked Word copy from the results screen to review highlights in the original layout.',
    noOriginal:'To include the original pages, reopen this check and reattach the same submission.',
    manuscript:'Submitted text',flagged:'Words in flagged passages',screened:'Words screened',blocks:'Passages reviewed',
    aiMethod:'English screening uses character n-grams and writing-style models. Flagged word counts refer to whole passages and cannot identify who wrote individual words.',
    aiCaution:'The finding is experimental. A person should review the writing process and supporting evidence.',
    noFlagged:'The model identified no passages above its flagging threshold.',
    bundledLabel:'Bundled-source overlap', bundledLimit:'This check compared only the small bundled collection. Its findings apply to those texts.',
    evidence:'Matched passages',index:'Sources with confirmed matches',potential:'Sources for review',
    source:'Source passage',submission:'Submitted passage', words:'matched words',
    scope:'Search coverage',settings:'Settings and methodology',verification:'Report integrity',
    bounds:'Similarity counts each matched submitted word once, even if it matches several sources. Each source percentage uses the eligible submission words as its denominator.',
    caution:'Text overlap is evidence for review and does not establish plagiarism.',
    limited:'The report covers the texts retrieved, supplied, or bundled for this check. Some results may be inaccessible or available only as metadata.',
    extract:'Excerpts may be shortened for readability. The score uses the complete eligible matching ranges.',
    noMatches:'No qualifying verbatim matches were found in the compared sources.',
    noScope:'A similarity score requires eligible submission text and at least one comparison source.',
    reference:'Reference verification',open:'Open original source',
    reportID:'Report ID',generated:'Report time',document:'Submission', data:'Use the report JSON and this verification code to check integrity.'
  },
  ur:{
    titles:{similarity:'متنی مماثلت کی رپورٹ',compare:'دستاویزات کے موازنے کی رپورٹ',combined:'علمی دیانت کی مجموعی رپورٹ',ai:'مصنوعی ذہانت کے اشاروں کی ابتدائی رپورٹ',references:'حوالہ جات کی تصدیقی رپورٹ'},
    total:'کل الفاظ',eligible:'جانچ میں شامل الفاظ',sources:'موازنے میں شامل ماخذ',label:'مجموعی مماثلت',
    matched:'منفرد مماثل الفاظ',titlePages:'اصل دستاویز کے صفحات',page:'صفحہ',
    attachment:'اصل صفحات رپورٹ کے بعد درج ہیں۔ رنگ اور حاشیے کے نمبر ماخذ کی فہرست سے ملائیں۔ مشترک عبارت کے لیے پہلے ماخذ کا رنگ استعمال ہوا ہے۔',
    aiAttachment:'اصل صفحات رپورٹ کے بعد درج ہیں۔ جامنی رنگ سے نمایاں حصوں کا انسانی جائزہ لیں۔',
    short:'کم از کم مطلوبہ مماثلت سے کم الفاظ دستیاب ہیں۔ حد کم کریں یا مزید عبارت شامل کریں۔',
    localOnly:'محدود مقامی مجموعے میں مماثلت نہیں ملی۔ وسیع تلاش کے لیے مزید ماخذ شامل کریں۔',
    wordHint:'اصل ترتیب میں نشان زدہ عبارت دیکھنے کے لیے نتائج سے ورڈ کی الگ نقل ڈاؤن لوڈ کریں۔',
    noOriginal:'اصل صفحات شامل کرنے کے لیے رپورٹ کھولیں اور وہی دستاویز دوبارہ منسلک کریں۔',
    manuscript:'زیرِ جانچ متن',flagged:'نشان زدہ حصوں کے الفاظ',screened:'جانچے گئے الفاظ',blocks:'جانچے گئے حصے',
    aiMethod:'انگریزی نثر میں حروف اور اسلوب کے نمونے جانچے گئے۔ نمایاں حصوں میں تمام الفاظ شمار ہوئے ہیں۔',
    aiCaution:'جانچ تجرباتی ہے۔ تحریر کے پس منظر اور شواہد کا انسانی جائزہ ضروری ہے۔',
    noFlagged:'کسی حصے میں مقررہ حد سے زیادہ اشارے نہیں ملے۔',
    bundledLabel:'مقامی ماخذ سے مماثلت', bundledLimit:'اس جانچ میں محدود مقامی مجموعے سے موازنہ ہوا۔ نتائج کا اطلاق انہی متون پر ہوتا ہے۔',
    evidence:'مماثل اقتباسات',index:'تصدیق شدہ مماثلت والے ماخذ',potential:'جائزے کے لیے تجویز کردہ ماخذ',
    source:'اصل ماخذ کا اقتباس',submission:'دستاویز کا مماثل اقتباس',words:'مماثل الفاظ',
    scope:'تلاش کا دائرۂ کار',settings:'ترتیبات اور طریقۂ کار',verification:'رپورٹ کی تصدیق',
    bounds:'ہر اہل مماثل لفظ مجموعی اسکور میں ایک بار شمار ہوتا ہے، چاہے وہ کئی ماخذ میں موجود ہو۔',
    caution:'متنی مماثلت انسانی جائزے کے لیے شواہد فراہم کرتی ہے۔',
    limited:'رپورٹ صرف ان عبارتوں پر مبنی ہے جو اس جانچ کے لیے حاصل یا فراہم کی گئیں۔ بعض ماخذ کی صرف معلومات دستیاب ہو سکتی ہیں۔',
    extract:'اقتباسات مختصر کیے جا سکتے ہیں۔ مماثلت کی شرح تمام اہل مماثل الفاظ پر مبنی ہے۔',
    noMatches:'زیرِ جانچ ماخذ میں مطلوبہ حد کی عین متنی مماثلت نہیں ملی۔',
    noScope:'مماثلت کا اسکور نکالنے کے لیے اہل عبارت اور کم از کم ایک ماخذ درکار ہے۔',
    reference:'حوالہ جات کی تصدیق',open:'اصل ماخذ دیکھیں',
    reportID:'رپورٹ کی شناخت',generated:'تاریخ و وقت',document:'دستاویز', data:'تصدیق کے لیے رپورٹ کا ڈیٹا اور یہ کوڈ استعمال کریں۔'
  }
};

const clean = value => String(value ?? '').normalize('NFC')
  .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ')
  .replace(/\r\n?/g,'\n').trim();
const asset = async name => {
  const response = await fetch(new URL('./assets/' + name, import.meta.url));
  if (!response.ok) throw new Error('The PDF export asset could not be loaded.');
  return response.arrayBuffer();
};
const defaultCode = report => 'PAKCHECK1:' + report.id + ':' + report.digest;

function annotation(doc, page, url, x, y, w, h) {
  const href = safeUrl(url);
  if (!href || href.length > 8000) return;
  const link = doc.context.register(doc.context.obj({
    Type:'Annot', Subtype:'Link', Rect:[x,y,x+w,y+h], Border:[0,0,0],
    A:{Type:'Action', S:'URI', URI:PDFString.of(href)}
  }));
  let annotations = page.node.lookupMaybe(PDFName.of('Annots'),PDFArray);
  if (!annotations) {
    annotations = doc.context.obj([]);
    page.node.set(PDFName.of('Annots'),annotations);
  }
  annotations.push(link);
}

function coverDate(value, lang) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(lang==='ur'?'ur-PK':'en-PK',{
    dateStyle:'medium',timeStyle:'short'
  }).format(date);
}

export async function buildPDF(report, language = 'en', resources = {}, verification = defaultCode(report), submission = null) {
  if(report.instructor)language='en';
  const PAGE=report.instructor?[612,792]:[595.28,841.89];
  const LEFT=report.instructor?36:37,WIDTH=PAGE[0]-2*LEFT;
  const dated=value=>{
    const d=new Date(value);
    return Number.isNaN(+d)?'':new Intl.DateTimeFormat(language==='ur'?'ur-PK':'en-US',{year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'shortOffset'}).format(d);
  };
  const labels = {...(copy[language] || copy.en)};
  if(report.instructor){
    labels.bundledLabel=language==='ur'?'مقامی مماثلت':'Local similarity';
    labels.localOnly=language==='ur'?'دستیاب مقامی متون میں مماثلت نہیں ملی۔':'No match in the local texts. No live comparison text could be retrieved.';
    labels.bundledLimit=language==='ur'?'موازنہ مقامی مواد تک محدود ہے۔':'Only the on-device collection was available for comparison.';
  }
  const original=report.mode!=='references' && submission?.file && submission?.layout?.length ? submission : null;
  const office=!!(report.instructor&&report.inputFormat==='docx'&&submission?.file&&!original);
  let officeIssue='';
  const [latinBytes,arabicBytes,logoBytes] = await Promise.all([
    resources.latin || asset('pdf-latin.ttf'), resources.arabic || asset('pdf-arabic.ttf'), resources.logo || asset('icon192.png?v=1.18.0')
  ]);
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle('PakCheck AI · ' + (labels.titles[report.mode] || labels.titles.similarity));
  doc.setAuthor('PakCheck AI · Powered by Fazal ur Rehman');
  doc.setSubject(labels.titles[report.mode] || labels.titles.similarity);
  const [latin,arabic,bold,logo] = await Promise.all([
    doc.embedFont(latinBytes,{subset:true}), doc.embedFont(arabicBytes,{subset:true}),
    doc.embedFont(StandardFonts.HelveticaBold), doc.embedPng(logoBytes)
  ]);
  const supported = new Map([[latin,new Set(latin.getCharacterSet())],[arabic,new Set(arabic.getCharacterSet())]]);
  const choose = (text, strong) => ARABIC.test(text) ? arabic : strong && /^[\x20-\x7e]+$/.test(text) ? bold : latin;
  const encode = (font,text) => {
    const glyphs = supported.get(font);
    if (!glyphs) return text;
    return [...text].map(ch => glyphs.has(ch.codePointAt(0)) ? ch : ' ').join('');
  };
  let page,y,sectionName;
  const newPages=[],dest=new Map(),links=[];
  const t=(en,ur)=>language==='ur'?ur:en;
  const type=labels.titles[report.mode]||labels.titles.similarity;
  const match=report.similarity,ai=report.ai,screen=screenSummary(ai);
  const inkAI=pdfColor(aiColor.ink);
  const paper=!!(submission?.text||original)&&report.mode!=='references';
  const score=!match||limitedScope(match)?'—':PERCENT(match.similarity);
  const tab=(from,target,x,y,w,h)=>links.push({from,target,x,y,w,h});
  const fmt=n=>Number(n).toLocaleString('en-US');
  sectionName=t('Cover sheet','سرورق');
  const fresh = () => {
    page = doc.addPage(PAGE);
    newPages.push({page,label:sectionName});
    y = PAGE[1] - 88;
  };
  const ensure = height => { if (y - height < BOTTOM) fresh(); };
  function glyphRuns(text, strong, rtl) {
    if (!ARABIC.test(text)) {
      const font=choose(text,strong);
      return [{font,text:encode(font,text)}];
    }
    const levels=bidi.getEmbeddingLevels(text,rtl?'rtl':'ltr');
    const indices=Array.from({length:text.length},(_,i)=>i);
    for (const [a,b] of bidi.getReorderSegments(text,levels)) {
      for (let x=a,z=b;x<z;x++,z--) [indices[x],indices[z]]=[indices[z],indices[x]];
    }
    const ordered=[];
    for (let pos=0;pos<indices.length;) {
      const start=indices[pos];
      const isArabic = j => /[\p{Script=Arabic}\p{M}\u200c\u200d]/u.test(text[j]);
      const useArabic=isArabic(start);
      const step=levels.levels[start]%2 ? -1 : 1;
      let end=pos+1;
      while (end<indices.length && indices[end]===indices[end-1]+step &&
             levels.levels[indices[end]]%2===levels.levels[start]%2 && isArabic(indices[end])===useArabic) end++;
      const last=indices[end-1];
      const value=text.slice(Math.min(start,last),Math.max(start,last)+1);
      const font=useArabic?arabic:choose(value,strong);
      ordered.push({font,text:encode(font,value)});
      pos=end;
    }
    return ordered;
  }
  const widthOfRuns = (runs,size) => runs.reduce((sum,run)=>sum+run.font.widthOfTextAtSize(run.text,size),0);
  function wrapping(item,span,measure) {
    const lines=[];
    for (const paragraph of clean(item).split('\n')) {
      let row='';
      for (const word of paragraph.split(/\s+/u)) {
        if (!word) continue;
        const combined=row ? row+' '+word : word;
        if (measure(combined)<=span) {row=combined;continue;}
        if (row) lines.push(row);
        row=word;
        while (measure(row)>span && row.length>1) {
          const points=Array.from(row);
          let take=Math.max(1,Math.floor(points.length*span/measure(row)));
          while (take>1 && measure(points.slice(0,take).join(''))>span) take--;
          lines.push(points.slice(0,take).join(''));
          row=points.slice(take).join('');
        }
      }
      if (row) lines.push(row);
    }
    return lines;
  }
  const write = (value, options = {}) => {
    const text=clean(value);
    if (!text) return;
    const {size=10,x=LEFT,width=WIDTH,color=Navy,strong=false,shade,url,gap=6}=options;
    const rtl=ARABIC.test(text) && (language==='ur' || ARABIC.test(text.match(/\p{L}/u)?.[0] || ''));
    const leading=options.leading || (ARABIC.test(text) ? size*1.65 : size*1.42);
    const runs=row=>glyphRuns(row,strong,rtl);
    for (const row of wrapping(text,width,row=>widthOfRuns(runs(row),size))) {
      const visual=runs(row);
      ensure(leading);
      const measured=widthOfRuns(visual,size);
      const start=rtl?x+width-measured:x;
      if (shade) page.drawRectangle({x:start-2,y:y-4,width:Math.max(1,measured)+4,height:size+6,color:shade});
      let at=start;
      for (const run of visual) {
        page.drawText(run.text,{x:at,y,size,font:run.font,color});
        at+=run.font.widthOfTextAtSize(run.text,size);
      }
      if (url) annotation(doc,page,url,start,y-3,measured,size+6);
      y-=leading;
    }
    y-=gap;
  };
  const section = title => {
    ensure(59);
    y -= 8;
    page.drawLine({start:{x:LEFT,y:y+15},end:{x:LEFT+WIDTH,y:y+15},color:Line,thickness:.6});
    write(title,{size:14,strong:true,gap:7});
  };
  function comparePassages(hit,tint,n,loc) {
    const twice=hit.kind==='double-edit';
    const spacing=hit.kind==='urdu-spacing';
    const linked=hit.kind==='single-edit'||twice||spacing;
    const kind=hit.kind==='exact'||linked;
    const shade=linked?pdfColor('#F2F5F7'):kind?tint:Amber;
    const values=[hit.text,hit.sourceText].map(value=>value+(hit.clipped?' …':''));
    const labelsForPair=[labels.submission,hit.indexVerified?'Indexed words (normalized, SHA-256)':labels.source];
    const size=9.5;
    const width=(WIDTH-36)/2;
    const height=Math.max(...values.map(value=>{
      const rtl=ARABIC.test(value);
      return wrapping(value,width,row=>widthOfRuns(glyphRuns(row,false,rtl),size)).length*size*(rtl?1.65:1.42);
    }));
    const sideBySide=height<440;
    ensure(sideBySide?height+57+(linked?21:0):88);
    const editNote=spacing?' · identical Urdu letters, different spacing':twice?t(' across two edits · unchanged words only',' ۔ دو تبدیلیوں کے گرد صرف یکساں الفاظ'):linked?t(' around one '+hit.mode+' · unchanged words only',' ۔ ایک لفظ کی تبدیلی کے گرد صرف یکساں الفاظ'):'';
    write(n+'  /  '+(kind ? hit.words+' '+labels.words+editNote : t('Review only','صرف جائزہ')+' · '+hit.kind)+(loc?'    '+labels.page+' '+loc:''),{strong:true,size:9,color:kind?pdfColor(sourceColor(n).ink):Slate,gap:4});
    if(report.instructor){
      if(!dest.has('evidence'+n))dest.set('evidence'+n,page);
      tab(page,'src'+n,LEFT,y,30,16);
      if(loc)tab(page,'pg'+loc,LEFT+35,y,WIDTH-35,16);
    }
    const top=y;
    let bottom=y;
    for (let i=0;i<2;i++) {
      const column=language==='ur'?1-i:i;
      const left=sideBySide?LEFT+5+column*(width+26):LEFT+5;
      if (sideBySide) y=top;
      write(labelsForPair[i],{size:8.5,x:left,width:sideBySide?width:WIDTH-10,strong:true,color:Slate,gap:4});
      write(values[i],{x:left,width:sideBySide?width:WIDTH-10,shade,size,leading:ARABIC.test(values[i])?size*1.65:size*1.42,gap:10});
      bottom=Math.min(bottom,y);
    }
    if (sideBySide) y=bottom;
    if(linked&&hit.changes?.length&&sideBySide){
      for(const i of [0,1]){
        const column=language==='ur'?1-i:i;
        const words=hit.changes.map(v=>(i?v.original:v.submitted)||'—');
        const note=t('Changed words','بدلے ہوئے الفاظ')+'   ·   '+words.join('   /   ');
        put(note,LEFT+5+column*(width+26),PAGE[1]-y+1,8.5,true,pdfColor('#913F17'),width);
      }
      y-=21;
    }
  }

  function put(value,x,base,size=10,strong=false,color=Navy,width=WIDTH,align='auto',target) {
    let text=clean(value).replace(/\s+/gu,' ');
    if(!text)return;
    const rtl=ARABIC.test(text.match(/\p{L}/u)?.[0]||'');
    const parts=v=>glyphRuns(v,strong,rtl);
    let runs=parts(text),length=widthOfRuns(runs,size);
    if(length>width){
      const chars=Array.from(text);
      let low=0,high=chars.length;
      while(low<high){
        const mid=Math.ceil((low+high)/2);
        if(widthOfRuns(parts(chars.slice(0,mid).join('')+'…'),size)<=width)low=mid;
        else high=mid-1;
      }
      runs=parts(chars.slice(0,low).join('')+'…');
      length=widthOfRuns(runs,size);
    }
    if(align==='right'||(align==='auto'&&rtl))x+=width-length;
    if(align==='center')x+=(width-length)/2;
    const bottom=PAGE[1]-base;
    if(target)tab(page,target,x,bottom-3,length,size+6);
    for(const run of runs) {
      page.drawText(run.text,{x,y:bottom,size,font:run.font,color});
      x+=run.font.widthOfTextAtSize(run.text,size);
    }
  }
  const top=()=>PAGE[1]-y;
  const at=n=>{y=PAGE[1]-n;};
  const x=LEFT,w=WIDTH,right=x+w;
  const box=(l,b,width,h,color)=>{if(width>0)page.drawRectangle({x:l,y:PAGE[1]-b-h,width,height:h,color});};
  const rule=(l,b,width=w)=>box(l,b,width,.65,Line);
  const label=(v,l,b,span=w)=>put(v,l,b,13,true,Navy,span);
  const info=(v,opts={})=>write(v,{size:9.4,color:Slate,gap:5,...opts});
  const nav=[];
  let originals=[];
  async function insertPaper(){
    if(office){
      try{
        const {renderOfficePages}=await import('./office-pages.mjs?v=1.18.0');
        originals=await renderOfficePages(report,submission,doc,(pg,r,scale,height)=>{
          let left=r.x/scale;
          const text=r.text.replace(/[\r\n\t]/g,' ').slice(0,5000);
          const parts=glyphRuns(text,false,ARABIC.test(text.match(/\p{L}/u)?.[0]||''));
          const size=Math.min(r.fontSize/scale,r.w/scale/Math.max(.01,widthOfRuns(parts,1)));
          const baseline=height-r.y/scale-Math.min(size,r.h/scale)*.83;
          for(const part of parts){
            pg.drawText(part.text,{font:part.font,size,x:left,y:baseline,opacity:0});
            left+=part.font.widthOfTextAtSize(part.text,size);
          }
        },resources.onWordPage);
      }catch(e){
        officeIssue='Word preview unavailable. Only extracted text is shown. Download the Word copy to keep the original layout.';
        resources.onWordError?.(e);
      }
    }else originals=original?await appendOriginal(doc,report,original,bold,(from,mark,l,base,width,h)=>{
      tab(from,mark.number?'src'+mark.number:'ai',l,base,width,h);
    }):[];
    if(originals.length){
      dest.set('paper',originals[0]);
      originals.forEach((p,i)=>dest.set('pg'+(i+1),p));
      nav.push([labels.titlePages,'paper']);
    }
  }
  function start(id,name,caption=name){
    sectionName=name;
    fresh();dest.set(id,page);
    if(id!=='cover')nav.push([caption,id]);
  }
  function topTitle(name){put(name,x,95,21,true,Navy,w);at(128);}
  const brief=(v,limit)=>String(v||'').length>limit?String(v).slice(0,limit).trimEnd()+'…':String(v||'');
  const row=(name,val,l,base,span)=>{
    put(name,l,base,9.2,false,Slate,span);
    put(val,l,base+19,11.7,true,Navy,span);
  };
  if(report.instructor)sectionName=t('Cover Page','سرورق');
  start('cover',sectionName);
  const meta=report.details||{};
  const title=meta.title||report.name;
  const accent=report.mode==='ai'?inkAI:Green;
  const size=report.fileBytes?report.fileBytes<1048576?(report.fileBytes/1024).toFixed(1)+' KB':(report.fileBytes/1048576).toFixed(2)+' MB':'—';
  function integrityCode(l,base,span){
    const qr=QRCode.create(verification,{errorCorrectionLevel:'M'}).modules;
    const unit=span/(qr.size+8);
    for(let r=0;r<qr.size;r++){
      for(let c=0;c<qr.size;){
        if(!qr.get(r,c)){c++;continue;}
        const first=c;
        while(c<qr.size&&qr.get(r,c))c++;
        box(l+(first+4)*unit,base+(r+4)*unit,(c-first)*unit,unit,Navy);
      }
    }
  }
  // Compact page furniture, generous title space and a two-column metadata
  // block. Never invent a student, a course, an institution or a vendor ID.
  if(report.instructor){
    const primary=meta.author||String(title).replace(/\.(pdf|docx|rtf|txt|odt)$/i,'').replaceAll('_',' ');
    const lines=wrapping(brief(primary,260),w,z=>widthOfRuns(glyphRuns(z,true,language==='ur'),20.5));
    const show=lines.slice(0,3);
    show.forEach((v,i)=>put(v+(i===2&&lines.length>3?'…':''),x,321-(show.length-i-1)*28,20.5,true,Black,w));
    const docLabel=String(title).replace(/\.(pdf|docx|rtf|txt|odt)$/i,'').replaceAll('_',' ');
    const reportType=report.mode==='ai'?t('AI Writing Report','اے آئی تحریر کی رپورٹ'):t('Similarity Report','مماثلت کی رپورٹ');
    put(meta.author?docLabel:reportType,x,351,16.5,true,Black,w);
    const rows=[
     meta.author?reportType:t('Instructor review','استاد کا جائزہ'),
     (meta.course||t('Document submission','جمع شدہ دستاویز'))+'  ·  '+String(report.inputFormat||'').toUpperCase(),
     meta.school||t('PakCheck AI  ·  Powered by Fazal ur Rehman','پاک چیک اے آئی  ·  فضل الرحمٰن')
    ];
    rows.forEach((v,i)=>{
      const baseline=372+16*i,left=language==='ur'?right-10:x;
      const muted=pdfColor('#939899');
      if(i===0){
        box(left,baseline-7,10,8,muted);box(left+2,baseline-9,6,2,muted);
        box(left+2,baseline-5,6,1,White);box(left+2,baseline-3,4,1,White);
      }else if(i===1){
        box(left+1,baseline-9,8,10,muted);box(left+3,baseline-6,4,1,White);box(left+3,baseline-3,4,1,White);
      }else{
        page.drawCircle({x:left+5,y:PAGE[1]-baseline+3,size:4.85,color:muted});
        box(left+3,baseline-4,4,1,White);
      }
      put(v,x+(language==='ur'?0:18),baseline,8.8,false,Gray,w-18,language==='ur'?'right':'left');
    });
    rule(x,424);
    put(t('Document Details','دستاویز کی تفصیلات'),x,454,10.7,true,Black,w);
    const data=[
      [t('Submission ID','شناختی نمبر'),report.id],
      [t('Submission Date','تاریخِ ارسال'),dated(report.date)],
      [t('Download Date','تاریخِ ڈاؤن لوڈ'),dated(new Date())],
      [t('File Name','فائل کا نام'),report.name],
      [t('File Size','فائل کا حجم'),size]
    ];
    const rtl=language==='ur';
    const infoX=rtl?x+166:x,allot=w-166,card=rtl?x:right-162;
    data.forEach(([key,val],i)=>{
      put(key,infoX,480+i*36,8,false,Gray,allot,rtl?'right':'left');
      put(val,infoX,494+i*36,8.5,true,Black,allot,rtl?'right':'left');
    });
    box(card,470,128,80,pdfColor('#F6F7F7'));
    const stats=[
      original?fmt(original.layout.length)+' '+t(original.layout.length===1?'Page':'Pages','صفحات'):office?'Word document':t('Extracted text','اخذ کردہ متن'),
      fmt(report.words)+' '+t('Words','الفاظ'),
      fmt(report.characters||0)+' '+t('Characters','حروف')];
    stats.forEach((v,i)=>put(v,card+12,492+i*22,8.5,true,Black,104,rtl?'right':'left'));
    integrityCode(card+2,568,65);
    put(t('Report ID and digest','شناختی کوڈ'),card,648,7.4,false,Gray,125,rtl?'right':'left');
    if(report.fullSearch?.interim)put(t('Preliminary copy · online search in progress','ابتدائی رپورٹ ۔ مکمل تلاش ابھی جاری ہے'),x,673,9,true,pdfColor('#8D4100'),w);
    put('Independent PakCheck AI report. Review the evidence before making an academic decision.',x,719,8.1,false,Gray,w);
  }else{
    put(type,x,112,25,true,accent);
    const lines=wrapping(brief(title,280),w,row=>widthOfRuns(glyphRuns(row,true,language==='ur'),19));
    lines.slice(0,3).forEach((line,i)=>put(line+(i===2&&lines.length>3?'…':''),x,155+27*i,19,true,Navy,w));
    let b=235;
    if(meta.author){put(meta.author,x,b,13,true,Navy,w);b+=24;}
    if(meta.school){put(meta.school,x,b,11,false,Slate,w);b+=21;}
    if(meta.course)put(meta.course,x,b,11,false,Slate,w);
    rule(x,312);
    label(t('Document details','دستاویز کی تفصیلات'),x,343);
    row(t('Submission ID','شناختی نمبر'),report.id,x,373,350);
    row(t('Submission date','تاریخِ ارسال'),coverDate(report.date,language),x,428,230);
    row(t('Download date','تاریخِ ڈاؤن لوڈ'),coverDate(new Date(),language),x+264,428,252);
    row(t('File name','فائل کا نام'),report.name,x,483,335);
    row(t('File size','فائل کا حجم'),size,x+367,483,150);
    box(x,530,w,62,pdfColor('#F2F6F9'));
    row(t('Original pages','اصل صفحات'),original?.layout.length||report.originalPages||'—',x+14,550,118);
    row(t('Words','الفاظ'),fmt(report.words),x+146,550,110);
    row(t('Characters','حروف'),report.characters?fmt(report.characters):'—',x+272,550,121);
    row(t('File type','قسم'),report.inputFormat?.toUpperCase()||'—',x+400,550,111);
    label(t('Report contents','رپورٹ کے حصے'),x,629,360);
    integrityCode(right-94,625,94);
    put(t('Integrity code','تصدیقی کوڈ'),right-103,733,8.3,true,Slate,111,'center');
    put(t('Academic Integrity. Authentic Research.','علمی دیانت۔ مستند تحقیق۔'),x,773,9.3,true,Green,w);
  }

  const exact=match?.sources.filter(s=>s.exactWords>0)||[];
  const rangePages=source=>sourcePages(source,original?.layout);
  const pageOf=offset=>original?.layout.findIndex(p=>p.start<=offset&&p.end>offset)+1||0;
  function coverage(){
    ensure(52);
    section(labels.scope);
    if(!report.coverage?.length)info(labels.limited);
    if(report.instructor)info(t('Search used '+report.onlinePhrases+' selected phrases and '+report.onlineLinks+' public references. Only accessible texts could be compared.','منتخب فقروں کی تعداد '+report.onlinePhrases+' اور عوامی حوالوں کی تعداد '+report.onlineLinks+' ہے۔ صرف دستیاب متن کا موازنہ ہوا۔'),{size:8.7});
    for(const e of report.coverage||[]) {
      ensure(33);
      info([e.provider,e.state,e.sources!=null?e.sources+' '+t(e.sources===1?'text':'texts','متن'):''].filter(Boolean).join(' · '),
        {size:8.95,strong:true,color:Navy,url:e.url,gap:1});
      const d=[e.failedFullText?e.failedFullText+' '+t('full text unavailable','مکمل متن دستیاب نہیں'):'',e.detail].filter(Boolean).join(' · ');
      if(d)info(d,{x:x+10,width:w-10,size:8.35,gap:4});
    }
  }
  // The short first section is readable at a glance. Verified counts and
  // interpretation remain separate, including on inconclusive AI checks.
  function reviewSummary(heading,body,caution,disclaimer){
    const rtl=language==='ur';
    const textX=rtl?x+285:x,callX=rtl?x:x+270;
    const callWidth=270;
    rule(x,60);
    put(heading,textX,96,17.3,true,Black,254);
    at(110);
    info(body,{x:textX,width:253,color:Black,size:8.5,leading:rtl?14:11,gap:0});
    const leftEnd=top();
    const h=rtl?82:69;
    const radius=9,blue=pdfColor('#D1E9F9');
    box(callX+radius,76,callWidth-radius*2,h,blue);
    box(callX,76+radius,callWidth,h-2*radius,blue);
    for(const dx of [radius,callWidth-radius])for(const dy of [radius,h-radius])
      page.drawCircle({x:callX+dx,y:PAGE[1]-76-dy,size:radius,color:blue});
    put(t('Caution  ·  Human review required','احتیاط ۔ انسانی جائزہ ضروری ہے'),callX+13,94,8.3,true,Black,callWidth-26);
    at(109);
    info(caution,{x:callX+13,width:callWidth-26,color:Black,size:8,leading:rtl?13:10.1,gap:0});
    const separator=Math.max(76+h+13,leftEnd+6,top()+7);
    rule(x,separator);
    put(t('Disclaimer','وضاحت'),x,separator+18,8.2,true,Gray,w);
    at(separator+30);
    info(disclaimer,{size:8.4,leading:rtl?14:11,gap:4,color:Gray});
    rule(x,top()+2);
    at(top()+28);
  }
  function similarityOverview(){
    const c=report.fullSearch;
    const limited=limitedScope(match);
    const findings=limited==='local'?labels.localOnly:limited==='short'?labels.short:limited?labels.noScope:
      t(fmt(match.exactWords)+' of '+fmt(match.considered)+' words match '+exact.length+' '+(exact.length===1?'source.':'sources.')+' Each submitted word counts once.',
      'کل '+fmt(match.considered)+' الفاظ میں سے '+fmt(match.exactWords)+' مماثل ہیں۔ ہر لفظ ایک بار شمار ہوا۔');
    reviewSummary(limited?t('Limited comparison','محدود موازنہ'):score+' '+(match.bundledOnly?labels.bundledLabel:t('Overall Similarity','مجموعی مماثلت')),findings,
      t('Check the highlighted wording, the source and the citation together. Correct quotations, standard terms and references can match.',
        'نشان زدہ عبارت، اصل ماخذ اور حوالہ ایک ساتھ دیکھیں۔ درست اقتباسات اور عام اصطلاحات میں بھی مماثلت ہو سکتی ہے۔'),
      t('Similarity alone cannot establish plagiarism. This report covers readable text from available sources. Access limits, missed sources and extraction errors can affect the result.',
        'صرف مماثلت سرقے کا ثبوت نہیں۔ اس رپورٹ میں دستیاب ماخذ کا قابلِ مطالعہ متن شامل ہے۔ رسائی اور اخذِ متن کی حدود نتیجے پر اثر انداز ہو سکتی ہیں۔'));
    // The four citation groups partition the matched words. The unfilled
    // part is the share without an identified match.
    const rowTop=top()+10;
    if(!limited&&match.considered){
      box(x,rowTop-27,w,5,pdfColor('#E5EDF0'));
      let cursor=x;
      for(const [i,g] of (match.audit?.groups||[]).entries()){
        if(!g.words)continue;
        const span=w*g.words/match.considered;
        box(cursor,rowTop-27,span,5,pdfColor(GROUP_COLORS[i]));
        cursor+=span;
      }
    }
    put(t('Match Groups','مماثلت کی اقسام'),x,rowTop,11.5,true,Black,250);
    put(t('Source Types','ماخذ کی اقسام'),x+284,rowTop,11.5,true,Black,256);
    const share=n=>!limited&&match.considered?PERCENT(n*100/match.considered):'—';
    const audit=match.audit;
    const types=(audit?.categories||[]).filter(r=>r.words).sort((a,b)=>b.words-a.words);
    const groups=audit?.groups||[];
    groups.forEach((g,i)=>{
      const base=rowTop+25+i*29;
      page.drawCircle({x:x+4.8,y:PAGE[1]-base+3,size:4.4,color:pdfColor(GROUP_COLORS[i])});
      put(groupNames[language][i],x+17,base,9.4,true,Black,176);
      put(share(g.words),x+195,base,10,true,pdfColor(GROUP_COLORS[i]),56,'right');
      put(fmt(g.words)+' '+t('words','الفاظ')+'  ·  '+g.runs+' '+t(g.runs===1?'passage':'passages','حصے'),x+17,base+11,8,false,Gray,206);
    });
    if(!types.length)put(limited?findings:labels.noMatches,x+285,rowTop+26,9,false,Gray,251);
    types.forEach((g,i)=>{
      const base=rowTop+25+i*29;
      put(kindNames[language][KINDS.indexOf(g.key)],x+284,base,9.4,true,Black,183);
      put(share(g.words),right-59,base,10,true,Green,59,'right');
      put(g.documents+' '+t(g.documents===1?'source':'sources','ماخذ')+'  ·  '+fmt(g.words)+' '+t('words','الفاظ'),x+284,base+11,8,false,Gray,223);
    });
    at(rowTop+Math.max(4,types.length)*29+31);
    info(t('Match groups are estimates from nearby citations and quotation marks. Check each passage in context.',
      'گروپ قریبی حوالوں اور واوین پر مبنی ہیں۔ ایک عبارت ایک سے زیادہ اقسام کے ماخذ میں ہو سکتی ہے۔'),{size:8.3,color:Gray});
    const m=top()+3;
    rule(x,m);
    put(t('Matched words','مماثل الفاظ'),x,m+21,11.2,true,Black,w);
    const counts=[
      [match.spacingWords?'Continuous or respaced':t('Continuous','مسلسل'),(match.strictWords??match.exactWords)+(match.spacingWords||0)],
      [t('Around one edit','ایک تبدیلی کے گرد'),match.singleEditWords??match.linkedWords??0],
      [t('Around two edits','دو تبدیلیوں کے گرد'),match.twoEditWords??0]
    ];
    counts.forEach(([name,count],i)=>{
      const l=x+(language==='ur'?2-i:i)*183;
      put(name,l,m+41,9.3,true,Black,136);
      put(fmt(count),l+135,m+41,10.3,true,Green,34,'right');
    });
    at(m+58);
    info(match.config?.doubleEdit&&match.config.minimum===8?
      t('Minimum 8 continuous words, 12 across one edit or 15 across two. Changed words are omitted.'+(match.spacingWords?' Urdu spacing variants account for '+fmt(match.spacingWords)+' words.':'')+'',
        'مسلسل مماثلت کم از کم آٹھ الفاظ کی ہے۔ ایک تبدیلی کے گرد بارہ اور دو تبدیلیوں کے گرد پندرہ یکساں الفاظ درکار ہیں۔ بدلے الفاظ شمار نہیں ہوتے۔'):
      t('Minimum continuous match length','مسلسل مماثلت کی کم از کم حد')+'  '+match.config.minimum+' '+t('words','الفاظ'),{size:8.7,color:Gray});
    info((match.config?.bibliography?'Exclude bibliography   On':'Exclude bibliography   Off')+'   ·   '+fmt(report.words-match.considered)+' '+t('words excluded','مستثنیٰ الفاظ')+'  ·  '+fmt(match.searched)+' '+t('texts compared','متون کا موازنہ'),{size:8.8,color:Black});
    if(audit)info(t('Flags for review  ·  Mixed alphabets','جائزے کے نکات  ۔  ملے جلے حروف')+'  '+audit.flags.mixedAlphabetWords+'    ·    '+t('Invisible separators','غیر مرئی فاصلہ')+'  '+audit.flags.hiddenSeparators,{size:8.6,color:Gray});
    if(c)info(c.interim?t('Preliminary copy. Download again after the full search.','ابتدائی رپورٹ۔ مکمل تلاش کے بعد دوبارہ ڈاؤن لوڈ کریں۔'):
       t('Words in successful phrase searches','کامیاب تلاش میں الفاظ')+'   '+fmt(c.onlineWords)+' / '+fmt(c.words)+(c.articles!=null?'    ·    Online article bodies checked   '+fmt(c.articles):''),{size:9,strong:true,color:Green});
    if(paper)info(t('Open highlighted submission','نشان زدہ دستاویز دیکھیں'),{size:9,strong:true,color:Green});
    if(paper)tab(page,'paper',x,y,w,14);
    const base=top()+5;
    rule(x,base);
    put(t('Top Sources','اہم مماثل ماخذ'),x,base+22,11.4,true,Black,245);
    put(t('All sources and evidence','تمام ماخذ اور شواہد'),right-232,base+22,9,true,Green,232,'right','sources');
    if(!exact.length){at(base+45);info(limited?findings:labels.noMatches);}
    exact.slice(0,3).forEach((s,i)=>{
      const num=match.sources.indexOf(s)+1,col=pdfColor(sourceColor(num).ink);
      const line=base+45+i*23;
      if(line>721)return;
      box(x,line-11,20,15,col);
      put(num,x,line,8.4,true,White,20,'center','src'+num);
      put(s.title||s.url,x+28,line,9.3,false,Black,w-100,'auto','src'+num);
      put(PERCENT(s.percent),right-65,line,10,true,col,65,'right','src'+num);
    });
  }
  function aiOverview(){
    const view=screeningView(ai,language);
    const hasScore=screen?.rate!=null;
    const heading=hasScore?t(PERCENT(screen.rate)+' flagged as AI-like','نشان زدہ عبارت '+PERCENT(screen.rate)):view.finding;
    const about=hasScore?t(fmt(ai.flaggedWords)+' of '+fmt(ai.screenedWords)+' screened words are in flagged passages. The percentage describes these passages only.',
      'جانچے گئے '+fmt(ai.screenedWords)+' الفاظ میں سے '+fmt(ai.flaggedWords)+' الفاظ نشان زدہ عبارت میں ہیں۔'):
      t('No score available. ','اسکور دستیاب نہیں۔ ')+view.reason;
    reviewSummary(heading,about,t('A detector can flag human writing and miss generated writing. Discuss the result with the author and check drafts before making a decision.',
      'انسانی تحریر پر غلط نشان لگ سکتا ہے۔ کسی فیصلے سے پہلے مصنف سے بات کریں اور مسودے دیکھیں۔'),
      t('PakCheck AI uses an experimental English model. A flag concerns the writing patterns in a passage. It cannot establish authorship, show which tool was used or measure the probability that a person used AI.',
        'پاک چیک اے آئی کا انگریزی ماڈل تجرباتی ہے۔ تحریری انداز کی بنیاد پر مصنف کا فیصلہ یا کسی خاص آلے کا استعمال ثابت نہیں کیا جا سکتا۔'));
    if(!screen){
      if(ai.status==='unsupported_language')info(t('An independently validated Urdu AI detector is unavailable. The submitted text follows for human review.',
        'اردو تحریر کے لیے قابلِ اعتماد اے آئی اسکور دستیاب نہیں۔ انسانی جائزے کے لیے اصل متن اگلے صفحات پر موجود ہے۔'),{size:9.3,color:Gray});
      return;
    }
    const m=top();
    put(t('Detection breakdown','جانچ کی تفصیل'),x,m,10.7,true,Black,w);
    const groups=[t('AI-like patterns','مصنوعی تحریر جیسے انداز'),t('Inconclusive','غیر فیصلہ کن'),t('Low signal','کمزور اشارے')];
    const colors=[pdfColor(aiColor.tint),pdfColor('#D8DDE3'),pdfColor('#EFF1F3')];
    screen.rows.forEach((r,i)=>{
      const b=m+24+i*19;
      box(x,b-7,8,8,colors[i]);
      put(groups[i],x+15,b,9,true,Black,189);
      put(r.blocks+' '+t(r.blocks===1?'passage':'passages','حصے'),x+206,b,8.8,false,Gray,110,'right');
      put(fmt(r.words)+' '+t('words','الفاظ'),x+318,b,8.8,false,Gray,113,'right');
      if(hasScore)put(PERCENT(100*r.words/ai.screenedWords),right-81,b,9.1,true,Black,81,'right');
    });
    rule(x,m+78);
    put(t('Words screened','جانچے گئے الفاظ')+'  '+fmt(ai.screenedWords)+' / '+fmt(report.words),x,m+97,9,true,Black,257);
    put(t('Outside screening','جانچ سے باہر')+'  '+fmt(ai.unscreenedWords??report.words-ai.screenedWords),x+280,m+97,9,true,Black,260,'right');
    const pages=[...new Set(ai.passages.filter(p=>p.band==='ai_signal').map(p=>pageOf(p.start)).filter(Boolean))];
    if(pages.length)put(t('Flagged submission pages','نشان زدہ صفحات')+'   '+pages.join(', '),x,m+117,9,true,inkAI,w,'auto','pg'+pages[0]);
    at(m+(pages.length?137:120));
    info(t('At least 300 eligible English words in blocks of 160 or more are required. Cyan highlights identify flagged passages. Unmarked text can include words that were outside screening.',
      'کم از کم ۱۶۰ الفاظ کی مسلسل انگریزی عبارت درکار ہے۔ نیلا رنگ توجہ طلب حصے دکھاتا ہے۔ بغیر رنگ کی عبارت میں غیر جانچا گیا متن بھی شامل ہو سکتا ہے۔'),{size:8.7,color:Gray});
    if(view.sampled)info(view.sampled,{size:8.7});
    if(!hasScore)info(fmt(screen.rows[1].words)+' words were inconclusive. No percentage is assigned. Low signal does not establish human authorship.',{size:9.2,strong:true,color:Black});
    if(view.model)info(view.model,{size:8.2,strong:true,color:Gray});
    if(view.benchmark)info(view.benchmark,{size:8.7,color:Gray});
  }

  if(match){
    start('sim',t('Integrity Overview','مماثلت کا جائزہ'));
    const opt=match.config||{};
    const scope=limitedScope(match);
    const message=scope==='local'?labels.localOnly:scope==='short'?labels.short:scope?labels.noScope:
      t(fmt(match.exactWords)+' of '+fmt(match.considered)+' eligible words match '+exact.length+' '+(exact.length===1?'source.':'sources.')+' Each word counts once.',
        'اہل الفاظ '+fmt(match.considered)+' میں سے '+fmt(match.exactWords)+' مماثل ہیں۔ ماخذ '+exact.length+' ہیں۔');
    if(report.instructor){
      similarityOverview();
      if((original||office)&&!ai)await insertPaper();
    }
    else{
    topTitle(score+' '+(match.bundledOnly?labels.bundledLabel:labels.label));
    put(message,x,116,10.2,false,Slate,w);
    box(x,133,w,6,pdfColor('#F2F6F9'));
    if(!scope)box(x,133,w*match.similarity/100,6,Green);
    label(t('Filters','ترتیبات'),x,169,241);
    label(t('Exclusions','مستثنیٰ متن'),x+274,169,246);
    const filters=[['references',t('References and footnotes','حوالہ جات')],['quotes',t('Quotes','اقتباسات')],['cited',t('Cited text','حوالہ دار متن')],['cover',t('Cover','سرورق')],['toc',t('Contents','فہرست')]].filter(([k])=>opt[k]).map(r=>r[1]);
    put(t('Minimum match length','کم از کم مماثلت')+' '+opt.minimum+' '+t('words','الفاظ'),x,191,10,false,Navy,255);
    put(filters.join(' · ')||t('No section filters','کوئی استثنا نہیں'),x,209,9.1,false,Slate,259);
    if(opt.terms?.length)put(opt.terms.length+' '+t('excluded terms','مستثنیٰ اصطلاحات'),x,226,9,false,Slate,259);
    [fmt(report.words-match.considered)+' '+t('words excluded','مستثنیٰ الفاظ'),(opt.sources?.length||0)+' '+t('sources excluded','مستثنیٰ ماخذ'),match.searched+' '+t('texts compared','متون کا موازنہ')].forEach((v,i)=>put(v,x+274,191+i*18,9.7,false,i?Slate:Navy,246));
    rule(x,244);
    const audit=match.audit;
    if(audit) {
      label(t('Match groups','مماثلت کی اقسام'),x,270,251);
      label(t('Source types','ماخذ کی اقسام'),x+274,270,248);
      const cols=[audit.groups,audit.categories.filter(c=>c.words>0).sort((a,b)=>b.words-a.words)];
      if(!cols[1].length)cols[1]=audit.categories;
      const share=n=>!scope&&match.considered?PERCENT(n*100/match.considered):'—';
      for(const [j,rows] of cols.entries()){
        rows.forEach((item,i)=>{
          const name=j?kindNames[language][KINDS.indexOf(item.key)]:groupNames[language][i];
          const base=297+i*40,left=x+(j?274:19);
          const color=j?Green:pdfColor(GROUP_COLORS[i]);
          if(!j)page.drawCircle({x:x+6,y:PAGE[1]-base+3,size:5.5,color});
          put(name,left,base,10.1,true,Navy,j?183:179);
          put(share(item.words),x+(j?467:199),base,10.3,true,color,54,'right');
          const lead=j?item.documents+' '+t(item.documents===1?'text':'texts','متن'):item.runs+' '+t(item.runs===1?'passage':'passages','حصے');
          put(lead+' · '+fmt(item.words)+' '+t('words','الفاظ'),left,base+14,8.85,false,Slate,214);
        });
      }
      at(297+Math.max(...cols.map(c=>c.length))*40+3);
      info(t('Groups use quotation marks and nearby citation patterns. Check the attribution in context. A word may match several source types.','گروپ میں اقتباسی نشانات اور قریبی حوالوں کو دیکھا گیا ہے۔ نسبت کی تصدیق خود کریں۔ ایک لفظ کئی ماخذ میں آ سکتا ہے۔'));
      const q=top()+6;
      rule(x,q);
      label(t('Integrity flags','جائزے کے اشارے'),x,q+26,242);
      put(audit.flags.mixedAlphabetWords+' '+t('words with mixed alphabets','ملے جلے حروف والے الفاظ'),x,q+49,10,true,Navy,255);
      put(audit.flags.hiddenSeparators+' '+t('invisible separators','غیر مرئی فاصلہ'),x,q+67,10,true,Navy,255);
      at(q+86);
      info(t('Checks mixed Latin and Greek or Cyrillic letters and selected invisible characters.','لاطینی حروف کے ساتھ یونانی یا سیریلک حروف اور منتخب پوشیدہ نشان چیک کیے گئے۔'),{width:248,size:9});
      box(x+270,q+13,251,99,pdfColor('#EDF4FA'));
      put(t('Review the marked text','نشان زدہ متن کا جائزہ'),x+283,q+34,10.5,true,Navy,221);
      at(q+54);
      info(match.bundledOnly?labels.bundledLimit:t('A match may be a quotation or standard terminology. Similarity alone cannot establish plagiarism. Check the original source before drawing a conclusion.','کوئی عبارت اقتباس یا اصطلاح بھی ہو سکتی ہے۔ صرف مماثلت سرقے کا ثبوت نہیں۔ اصل ماخذ دیکھیں۔'),{x:x+283,width:219,size:9.25,color:Navy});
      at(q+130);
    } else {
      at(277);info(labels.caution);info(labels.bounds);
    }
    coverage();
    }
    start('sources',t('Top Sources','اہم ماخذ'));
    put(sectionName,x,91,21,true,Navy,320);
    put(exact.length+' '+t(exact.length===1?'matched source':'matched sources','مماثل ماخذ'),right-166,91,10,true,Slate,166,'right');
    at(115);
    info(exact.length?t('Select a number for the highlighted page or Compare for the two passages. The total counts each word once. The first source listed for a word receives credit and later sources show it as overlap.',
      'نشان زدہ صفحے کے لیے نمبر یا عبارتوں کے موازنے کے لیے موازنہ منتخب کریں۔ ہر لفظ صرف پہلے ماخذ میں شمار ہوتا ہے۔ دوسرے ماخذ میں وہ مشترک دکھایا جاتا ہے۔'):labels.noMatches,{size:9.8});
    y-=16;
    const hits=[];
    for(const [i,source] of match.sources.entries()){
      const n=i+1,confirmed=source.exactWords>0;
      const pageList=rangePages(source),target=pageList.length?'pg'+pageList[0]:paper?'paper':null;
      const colors=sourceColor(n);
      const color=confirmed?pdfColor(colors.ink):Slate;
      const kind=kindNames[language][KINDS.indexOf(sourceKind(source))];
      const category=confirmed?(source.bodyVerified?'Article body':source.snippetOnly?t('Web excerpt','ویب اقتباس'):source.descriptionOnly?t('Description','تفصیل'):source.abstractOnly?t('Abstract','خلاصہ'):kind):t('For review only','صرف جائزے کے لیے');
      const details=[source.provider,source.date||source.year,(source.authors||[]).join(', ')].filter(Boolean).join(' · ');
      const titleLines=wrapping(brief(source.title||source.url,450),w-103,row=>widthOfRuns(glyphRuns(row,true,language==='ur'),11.2));
      const ccStory=source.provider?.startsWith('Global Voices');
      const ccWiki=source.provider==='Urdu Wikipedia';
      ensure((ccStory||ccWiki?109:94)+Math.min(4,titleLines.length)*16);
      dest.set('src'+n,page);
      const base=top();
      rule(x,base-12);
      box(x,base,26,17,color);
      put(n,x,base+12.2,10,true,White,26,'center');
      if(target)tab(page,target,x,PAGE[1]-base-17,26,17);
      box(x+32,base,98,17,confirmed?pdfColor(colors.tint):Amber);
      put(category,x+34,base+12,9,true,Navy,94,'center');
      if(pageList.length)put(labels.page+' '+pageList.slice(0,15).join(', ')+(pageList.length>15?'…':''),x+142,base+12,9,true,color,267,'auto',target);
      put(confirmed?PERCENT(source.percent):'—',right-98,base+13,16,true,Navy,98,'right');
      put(fmt(source.exactWords)+' '+labels.words,right-106,base+33,8.35,false,Slate,106,'right');
      titleLines.slice(0,4).forEach((v,k)=>put(v+(k===3&&titleLines.length>4?'…':''),x,base+33+k*15,11.2,true,Navy,w-108,'auto',target));
      let below=base+34+15*Math.max(1,Math.min(4,titleLines.length));
      if(report.instructor&&Number.isInteger(source.primaryWords)){
        put(t('Counted here','یہاں شمار ہوئے')+'  '+fmt(source.primaryWords)+'     ·     '+t('Overlap','مشترک')+'  '+fmt(source.overlapWords),x,below,8.85,true,Gray,w-114);
        if(source.linked?.length||source.exact?.length)put(t('Compare','موازنہ'),right-102,below,9.2,true,color,102,'right','evidence'+n);
        below+=15;
      }
      if(details){put(details,x,below,9.25,false,Slate,w);below+=14;}
      if(source.url&&safeUrl(source.url)){
        let displayURL=source.url;
        if(ccWiki&&source.id?.startsWith('wiki-ur-'))displayURL='https://ur.wikipedia.org/?curid='+source.id.slice(8);
        else if(source.category==='Public web article'&&source.url.length>92){
          const url=new URL(source.url);
          displayURL=url.origin+'   ·   Open original article';
        }
        put(displayURL,x,below,8.85,false,color,w,'left');
        annotation(doc,page,source.url,x,PAGE[1]-below-3,w,13);
        below+=14;
      }
      if(ccWiki){
        put('Urdu Wikipedia contributors · Plain-text excerpt · CC BY-SA 4.0 · creativecommons.org/licenses/by-sa/4.0/',x,below,8.2,false,Green,w,'left');
        annotation(doc,page,'https://creativecommons.org/licenses/by-sa/4.0/',x,PAGE[1]-below-3,w,13);below+=14;
      }
      if(ccStory){
        put('Global Voices · CC BY 3.0 · Plain-text excerpt · creativecommons.org/licenses/by/3.0/',x,below,8.4,false,Green,w,'left');
        annotation(doc,page,'https://creativecommons.org/licenses/by/3.0/',x,PAGE[1]-below-3,w,13);below+=14;
      }
      at(below+11);
      for(const hit of [...[...(source.linked||[]),...(source.exact||[])].slice(0,EVIDENCE_PER_SOURCE),...(source.review||[]).slice(0,4)])hits.push({hit,n});
    }
    if(hits.length){
      if(report.instructor){
        sectionName=labels.evidence;
        fresh();dest.set('evidence',page);
        topTitle(labels.evidence);
      }else{
        ensure(164);
        section(labels.evidence);
      }
      for(const {hit,n} of hits)comparePassages(hit,pdfColor(sourceColor(n).tint),n,pageOf(hit.start));
    }
    if(report.instructor){
      start('coverage',labels.scope);
      topTitle(labels.scope);
      const c=report.fullSearch;
      if(c){
        const ratio=n=>fmt(n)+' / '+fmt(c.words);
        box(x,110,w,52,pdfColor('#EDF7F3'));
        row(t('Compared locally','مقامی موازنہ'),ratio(c.localWords),x+12,128,145);
        row(t('Eligible for phrase search','آن لائن تلاش کے قابل'),ratio(c.eligible),x+169,128,162);
        row(t('In successful online queries','کامیاب آن لائن تلاش میں'),c.interim?'—':ratio(c.onlineWords),x+347,128,w-353);
        at(180);
        if(c.interim)info(t('Preliminary results. This copy excludes the ongoing phrase search. Download again after it finishes.','یہ ابتدائی نتائج ہیں۔ تلاش مکمل ہونے پر رپورٹ دوبارہ ڈاؤن لوڈ کریں۔'),{size:9.4,strong:true});
        else {
          const message=c.offline?t('Offline. No phrases sent.','آف لائن۔ کوئی فقرہ نہیں بھیجا گیا۔'):
           t(fmt(c.phrases)+' distinct phrases · '+fmt(c.successful)+' of '+fmt(c.total)+' batches returned a valid response.','منفرد فقرے '+fmt(c.phrases)+'۔ تلاش کے کل '+fmt(c.total)+' حصوں میں سے '+fmt(c.successful)+' کے جواب ملے۔');
          info(message+' '+t(fmt(c.words-c.eligible)+' words outside the phrase search.', 'خارج الفاظ '+fmt(c.words-c.eligible)+'۔'),{size:8.8,gap:2});
          if(c.words>c.eligible||c.eligible>c.onlineWords)info('Bibliography '+fmt(c.bibliographyWords||0)+'   ·   Other filtered words '+fmt(Math.max(0,c.protectedWords-(c.bibliographyWords||0)))+'   ·   '+t('Short passages','مختصر حصے')+' '+fmt(c.shortWords)+'   ·   '+t('Eligible words without a reply','جن الفاظ کا جواب نہیں ملا')+' '+fmt(c.eligible-c.onlineWords),{size:8.6,gap:2});
          if(!c.offline&&c.phrases)info(t('NCBI, Europe PMC and PLOS receive overlapping phrases. A successful query may have no hits. Other indexes use selected terms and links.','آخری خانے میں صرف ان الفاظ کا شمار ہے جن کی تلاش کا جواب ملا، خواہ مماثلت نہ ملی ہو۔ دیگر ذرائع پر منتخب الفاظ اور روابط تلاش کیے گئے۔'),{size:8.8,gap:2});
        }
      }else info(t('Search phrases and public references','تلاش کے فقرے اور عوامی حوالے')+'   '+report.onlinePhrases+' / '+report.onlineLinks,{size:10});
      if(c?.articles!=null){
        info('Online article bodies checked   '+fmt(c.articles)+'   ·   Excluded metadata and search excerpts   '+fmt(c.leads||0),{size:9.1,strong:true,color:Green,gap:3});
        info('Journal matches require article body text. Abstracts, descriptions and search snippets alone are excluded. Query limits, licences and retrieval failures can leave papers unchecked. Some very long texts are truncated.',{size:8.5,gap:7});
      }
      if(c?.backgroundUsed||c?.restored)info('Background replies used   '+fmt(c.backgroundUsed||0)+'    ·    Saved replies reused   '+fmt(c.restored||0),{size:8.6,gap:5});
      const topRow=Math.max(160,top());
      box(x,topRow,w,28,pdfColor('#EEF3F6'));
      const spans=[0,148,245,302,w];
      [t('Collection','ذخیرہ'),t('Status','حالت'),t('Texts','متن'),t('Details','تفصیل')].forEach((h,i)=>put(h,x+spans[i]+5,topRow+18,9.5,true,Navy,spans[i+1]-spans[i]-10));
      let next=topRow+28;
      for(const e of report.coverage||[]){
        const detail=[e.failedFullText?e.failedFullText+' '+t('full text unavailable','مکمل متن دستیاب نہیں'):'',e.detail].filter(Boolean).join(' · ');
        const span=w-spans[3]-10;
        const detailLines=wrapping(detail,span,z=>widthOfRuns(glyphRuns(z,false,language==='ur'),8.5));
        const dense=(report.coverage?.length||0)>10;
        const visible=Math.min(4,detailLines.length);
        const h=(visible>1?(dense?25:36):(dense?15.3:25))+12*Math.max(0,visible-2);
        if(next+h>666){
          fresh();next=86;
          put(labels.scope,x,next,12,true,Green,w);
          next+=12;
          box(x,next,w,23,pdfColor('#EEF3F6'));
          ['Collection','Status','Texts','Details'].forEach((h,i)=>put(h,x+spans[i]+5,next+15,9.5,true,Navy,spans[i+1]-spans[i]-10));
          next+=23;
        }
        const cy=next+(dense?11.1:17);
        put(e.provider,x+5,cy,9.2,true,Navy,138,'left');
        put(e.state,x+153,cy,8.8,false,Slate,87);
        put(fmt(e.sources),x+250,cy,9.3,true,Green,47,'center');
        detailLines.slice(0,visible).forEach((v,i)=>put(v,x+307,cy+i*12,8.5,false,Slate,span));
        next+=h;
        rule(x,next);
      }
      at(next+19);
      info(t('Only matching word sequences count. Supplied excerpts are unverified. Sources can overlap. Focused searches retry selected phrases when results are truncated.',
        'صرف یکساں الفاظ شمار ہوئے۔ اگر نتائج محدود ہوں تو منتخب فقرے دوبارہ تلاش کیے جاتے ہیں۔'),{size:9.1,gap:3});
      info(t('This search cannot cover every journal, subscription archive, private submission or social network.',
        'تمام جرائد، نجی تحریریں، محدود رسائی والے ذخائر اور سوشل میڈیا کی تمام پوسٹس شامل نہیں ہیں۔'),{size:9.1,gap:3});
      info(match.engine+'   ·   '+t('Up to 12 sample passages per source. Each submitted word counts once.','ہر ماخذ کے بارہ تک نمونے۔ ہر لفظ ایک بار شمار ہوا۔'),{size:8.7,gap:4});
    } else {
      section(t('Method and limits','طریقہ اور حدود'));
      info(t('Each eligible word counts once. Overlapping highlights use the highest ranked source color. Only exact sequences of normalized words qualify.','صرف یکساں الفاظ کی ترتیب شمار ہوئی ہے۔ ایک سے زائد مماثلت میں پہلے ماخذ کا رنگ ظاہر ہوتا ہے۔ ممکنہ مماثلت اسکور میں شامل نہیں۔'));
      info(labels.limited+' '+labels.extract);
      info(match.engine+'   ·   '+t('Up to 12 exact excerpts and 4 review candidates per source.','ہر ماخذ کے زیادہ سے زیادہ ۱۲ اقتباس اور ۴ تجاویز۔'),{size:8.6});
    }
    if(opt.terms?.length)info(t('Excluded terms','مستثنیٰ الفاظ')+' · '+opt.terms.join(', '));
    if(match.skippedAnchors)info(t('Repeated candidate positions skipped','دہرائے گئے مقامات')+' · '+match.skippedAnchors);
  }
  if(ai){
    start('ai',t('AI Writing Overview','اے آئی تحریر کا جائزہ'));
    if(report.instructor)aiOverview();
    else{
    const view=screeningView(ai,language);
    const isRate=screen?.rate!=null;
    put(isRate?PERCENT(screen.rate):view.finding,x,112,isRate?34:16,true,inkAI,259);
    put(isRate?t('of screened words flagged','جانچے گئے الفاظ میں نشان زدہ'):t('No score available','انسانی جائزہ درکار ہے'),x,135,14,true,Navy,262);
    at(156);
    info(isRate?t(fmt(ai.flaggedWords)+' of '+fmt(ai.screenedWords)+' words in qualifying English passages.','اہل انگریزی عبارت کے '+fmt(ai.screenedWords)+' میں سے '+fmt(ai.flaggedWords)+' الفاظ۔'):view.reason,{width:247});
    box(x+268,77,w-268,107,pdfColor('#EDF4FA'));
    put(t('Human review required','انسانی جائزہ ضروری ہے'),x+281,100,11,true,Navy,224);
    at(120);
    info(t('The model can flag human writing and miss generated text. It flags whole passages. This number cannot establish who wrote the words or the probability of AI authorship.','ماڈل انسانی تحریر کو نشان زد کر سکتا ہے اور مشینی تحریر کو چھوڑ بھی سکتا ہے۔ نتیجہ مصنف کی شناخت یا مشینی تصنیف کا امکان ثابت نہیں کرتا۔'),{x:x+281,width:225,color:Navy,size:9.3});
    at(223);
    if(screen){
      label(t('Detection breakdown','جانچ کی تفصیل'),x,222);
      const colors=[pdfColor(aiColor.tint),pdfColor('#B9730D'),pdfColor('#8796AA')];
      let left=x;
      screen.rows.forEach((r,i)=>{
        const width=w*r.words/ai.screenedWords;
        box(left,241,width,6,i?colors[i]:inkAI);left+=width;
      });
      const names=[t('AI-like writing patterns','مشینی تحریر جیسے انداز'),t('Inconclusive','غیر فیصلہ کن'),t('Low signal','کمزور اشارے')];
      const titles=[t('Screened text','جانچا گیا متن'),t('Passages','حصے'),t('Words','الفاظ'),t('Share','تناسب')];
      titles.forEach((v,i)=>put(v,i?x+167+(i-1)*96:x,271,9.2,true,Slate,i?162:190,i?'right':'auto'));
      rule(x,279);
      screen.rows.forEach((row,i)=>{
        const baseline=297+i*28;
        box(x,baseline-8,9,9,colors[i]);
        put(names[i],x+17,baseline,10.1,true,Navy,203);
        [row.blocks,fmt(row.words),PERCENT(100*row.words/ai.screenedWords)].forEach((v,j)=>put(v,x+240+j*96,baseline,10,false,Navy,89,'right'));
        rule(x,baseline+10);
      });
      put(labels.screened+'   '+fmt(ai.screenedWords)+' / '+fmt(report.words),x,384,10.3,true,Navy,259);
      put(t('Outside screening','جانچ سے باہر')+'   '+fmt(ai.unscreenedWords??report.words-ai.screenedWords),x+260,384,10.3,true,Navy,261,'right');
      const numbers=[...new Set(ai.passages.filter(p=>p.band==='ai_signal').map(p=>pageOf(p.start)).filter(Boolean))];
      box(x,405,w,56,Cyan);
      put(numbers.length?t('Flagged pages','نشان زدہ صفحات')+'  '+numbers.join(', '):view.finding,x+12,425,10.5,true,inkAI,w-22,'auto',numbers.length?'pg'+numbers[0]:'paper');
      put(match?t('Cyan underlines mark flagged passages. Source colors belong to the similarity check.','فیروزی لکیر مشینی اشارے کی نشانی ہے۔'):t('Cyan highlights identify passages for review. Unmarked text can include unscreened words.','فیروزی رنگ جائزے کی نشانی ہے۔ بے رنگ عبارت میں غیر جانچا گیا متن بھی ہو سکتا ہے۔'),x+12,445,9.2,false,Navy,w-22);
      at(488);
      const item=view.evidence.find(e=>e.band==='ai_signal')||view.evidence[0];
      if(item){
        info(t('Passage preview','عبارت کی جھلک')+'  /  '+view.band(item.band),{color:Navy,strong:true,size:10.5});
        info(brief(item.text,235),{size:9.6});
      }
    }
    if(langIsUnsupported()){
      at(255);
      section(t('Screening availability','اردو کی جانچ'));
      info(t('An English model cannot reliably assess Urdu writing. This report provides the submission for human review without assigning an AI score.','انگریزی کے لیے تیار کردہ ماڈل سے اردو تحریر کی قابلِ اعتماد جانچ نہیں ہوتی۔ اس رپورٹ میں اصل متن جائزے کے لیے شامل ہے۔ اے آئی کا کوئی فیصد مقرر نہیں کیا گیا۔'),{size:11});
    }
    function langIsUnsupported(){return ai.status==='unsupported_language';}
    section(t('How to read this report','رپورٹ کو سمجھیں'));
    if(!screen&&view.coverage)info(view.coverage);
    info(t('Only continuous sections of at least 160 words of readable English prose qualify. Page breaks, headings, tables and reference lists can reduce coverage. The flagged share divides words in flagged passages by screened words.','کم از کم ۱۶۰ الفاظ کی مسلسل انگریزی نثر ضروری ہے۔ عنوانات، صفحے کی تبدیلی، جدول اور حوالوں کے باعث کم الفاظ جانچے جا سکتے ہیں۔'));
    if(view.benchmark)info(view.benchmark);
    info(t('The experimental model compares writing style and character patterns. It has no validated measure of paraphrasing or human editing. Review drafts and the writing process with the author.','تجرباتی ماڈل اسلوب اور حروف کے نمونوں کا موازنہ کرتا ہے۔ مسودے اور طریقۂ تحریر مصنف سے چیک کریں۔'));
    if(view.sampled)info(view.sampled);
    if(view.model)info(view.model,{color:inkAI,strong:true});
    }
  }
  if (report.references) {
    start("refs",labels.reference);topTitle(labels.reference);
    const refs=report.references;
    write(refs.count + ' bibliography entries · ' + refs.checks.length + ' DOI checks');
    for (const record of refs.checks) {
      write([record.doi,record.status,record.record?.title].filter(Boolean).join(' · '),{url:record.record?.url});
      for (const finding of record.findings || []) write(finding,{size:9,color:Slate});
    }
    for (const [label,values] of [['Malformed DOI',refs.malformed],['Possible missing citation',refs.missing],
      ['Possible uncited entry',(refs.uncited || []).map(x=>x.text)]]) {
      for (const value of values || []) write(label + ' · ' + value,{size:9,color:Slate});
    }
  }

  if(report.notes?.length){
    if(!(report.instructor&&match))section(t('Processing notes','جانچ کی تفصیل'));
    for(const message of report.notes)info(message.startsWith('PDF_LAM_REPAIR:')?t('Arabic Lam glyphs were recovered on '+message.split(':')[1]+' page(s).','حرف ل کی درستگی کی گئی۔'):message);
  }
  if(office&&!originals.length&&!officeIssue)await insertPaper();
  if(paper&&!original&&!originals.length){
    start('paper',labels.manuscript);
    topTitle(labels.manuscript);
    if(officeIssue)info(officeIssue,{color:Black});
    else info(t('Full extracted text. Use a PDF upload to keep the original page layout.','مکمل اخذ کردہ متن۔ اصل ترتیب کے لیے پی ڈی ایف فائل دیں۔'));
    if(!report.instructor&&report.inputFormat==='docx')info(labels.wordHint);
    const ranges=highlights(report),second=match&&ai?highlights(report,'ai'):[];
    const text=submission.text;
    let offset=0;
    const size=10.8;
    const measure=v=>widthOfRuns(glyphRuns(v,false,ARABIC.test(v)),size);
    function line(l,r){
      if(r<=l)return;
      const part=text.slice(l,r),rtl=ARABIC.test(part.match(/\p{L}/u)?.[0]||'');
      const leading=ARABIC.test(part)?21:16;
      ensure(leading);
      const width=measure(part),left=rtl?right-width:x;
      function shade(mark,under){
        const a=Math.max(l,mark.start),b=Math.min(r,mark.end);
        const pre=measure(text.slice(l,a)),extent=measure(text.slice(a,b));
        const from=rtl?right-pre-extent:left+pre;
        box(from,top()-(under?-2:10),extent,under?2:14,pdfColor(mark.tint));
        if(l<=mark.start||a===offset){
          box(x-24,top()-9,19,12,pdfColor(mark.ink));
          put(mark.number||'AI',x-24,top(),7.5,true,White,19,'center',mark.number?'src'+mark.number:'ai');
        }
      }
      for(const mark of overlapping(ranges,l,r))shade(mark,false);
      for(const mark of overlapping(second,l,r))shade(mark,true);
      let drawAt=left;
      for(const run of glyphRuns(part,false,rtl)){
        page.drawText(run.text,{font:run.font,x:drawAt,y,size,color:Navy});
        drawAt+=run.font.widthOfTextAtSize(run.text,size);
      }
      y-=leading;
    }
    for(const para of text.split(/[\n\f]/)){
      let l=-1,r=0,len=0;
      for(const m of para.matchAll(/\S+/gu)){
        let start=offset+m.index,end=start+m[0].length;
        const tokenWidth=measure(m[0]);
        const space=l<0?0:measure(text.slice(r,start));
        if(l>=0&&len+space+tokenWidth>w-3){line(l,r);l=-1;len=0;}
        if(tokenWidth>w-3){
          while(end-start>1){
            let low=1,high=Math.min(200,end-start);
            while(low<high){
              let n=Math.ceil((low+high)/2);
              if(measure(text.slice(start,start+n))<=w-4)low=n;else high=n-1;
            }
            if(start+low===end)break;
            line(start,start+low);start+=low;
          }
        }
        if(l<0){l=start;len=measure(text.slice(l,end));}else len+=space+tokenWidth;
        r=end;
      }
      if(l>=0)line(l,r);
      y-=5;offset+=para.length+1;
    }
  }
  if(!paper&&report.mode!=='references')info(labels.noOriginal);
  if(original&&!originals.length)await insertPaper();
  const pages=doc.getPages();
  const pos=new Map(pages.map((pg,i)=>[pg,i+1]));
  const index=Object.fromEntries([...dest].map(([key,pg])=>[key,pos.get(pg)]));
  resources.onIndex?.(index);
  page=dest.get('cover');
  function band(pg,number,caption,width,base,footer,margin=36,small=false){
    page=pg;
    const h=small?12:15;
    const yMid=PAGE[1]-base;
    page.drawImage(logo,{x:margin,y:base-h/2,width:h,height:h});
    put('PakCheck AI',margin+h+4,yMid+2.9,small?7.9:9.1,true,Green,62,'left','cover');
    const count=labels.page+' '+number+t(' of ',' / ')+pages.length;
    const id=report.id;
    const left=margin+(small?76:88);
    const split=width-margin-221;
    put(count+'   -   '+caption,left,yMid+2.6,small?6.55:7.1,false,Black,Math.max(42,split-left-5),'left','cover');
    const start=split;
    const span=width-margin-start;
    const value=span>177?t('Submission ID','شناختی نمبر')+'   '+id:id;
    put(value,start,yMid+2.3,Math.min(7.15,span*1.63/value.length),false,Black,span,'right');
  }
  if(report.instructor){
    const slots=nav.filter(([_,k])=>index[k]).sort((a,b)=>index[a[1]]-index[b[1]]);
    for(const [i,[name,key]] of slots.entries()){
      const per=w/slots.length;
      const linkName=(key==='paper'?t('Submission','دستاویز'):name)+'  ·  '+index[key];
      put(linkName,x+i*per,692,8.4,true,Green,per-7,language==='ur'?'right':'left',key);
    }
  }else{
    nav.forEach(([name,key],i)=>{
      const base=656+i*24;
      const stat=key==='sim'?score:key==='ai'&&screen?fmt(ai.flaggedWords)+' / '+fmt(ai.screenedWords)+' '+t('flagged','نشان زدہ'):'';
      put(name,x,base,10.3,true,accent,207,'auto',key);
      put(stat,x+201,base,9.3,true,Navy,124,'right',key);
      put(labels.page+' '+index[key],x+328,base,9.6,false,Slate,65,'right',key);
      rule(x,base+6,393);
    });
  }

  for(const [i,entry] of newPages.entries()){
    page=entry.page;
    if(report.instructor){
      band(page,pos.get(page),entry.label,PAGE[0],PAGE[1]-32,false);
      band(page,pos.get(page),entry.label,PAGE[0],34,true);
      continue;
    }
    page.drawImage(logo,{x,y:PAGE[1]-43,width:21,height:21});
    put('PakCheck AI',x+27,37,12.4,true,Green,83,'left','cover');
    put(entry.label,x+115,36.5,8.5,true,Navy,155,'left','cover');
    put(t('Submission ID','شناختی نمبر')+'   '+report.id,right-248,36.5,7.6,false,Slate,248,'right');
    rule(x,56);rule(x,795);
    put('Powered by Fazal ur Rehman',x,815,8.2,false,Slate,156,'left');
    put(type,x+154,815,8.4,true,Slate,209,'center','cover');
    put(labels.page+' '+(i+1)+t(' of ',' / ')+pages.length,right-90,815,8.4,true,Navy,90,'right');
  }
  // Keep submitted headers, logos and footers untouched. All report
  // branding and navigation belongs on the report pages.
  if(!report.instructor)for(const [i,pg] of originals.entries()){
    const crop=pg.getCropBox(),layout=original.layout[i];
    if(pg.getRotation().angle%360||crop.x||crop.y||crop.width<482||crop.height!==pg.getHeight()||crop.height<310||!layout.runs?.length)continue;
    const draw=(text,l,b,size=7.8,font=latin)=>{
      if(!ARABIC.test(text)){pg.drawText(encode(font,text),{font,size,x:l,y:b,color:Slate});return;}
      for(const item of glyphRuns(text,false,true)){
        pg.drawText(item.text,{font:item.font,size,x:l,y:b,color:Slate});
        l+=item.font.widthOfTextAtSize(item.text,size);
      }
    };
    if(layout.runs.every(a=>a.y+a.height<crop.height-24)){
      draw('PakCheck AI',32,crop.height-16,8,bold);
      draw(type,101,crop.height-16);
      draw(report.id,crop.width-239,crop.height-16,7.1);
      tab(pg,'cover',30,crop.height-21,150,16);
    }
    if(layout.runs.every(a=>a.y-a.height*.3>24)){
      draw(t('Submission page ','اصل صفحہ ')+(i+1),32,11);
      draw(labels.page+' '+pos.get(pg)+t(' of ',' / ')+pages.length,crop.width-88,11,7.8);
      tab(pg,'cover',31,7,122,14);
    }
  }
  for(const {from,target,x,y,w,h} of links){
    const pg=dest.get(target);
    if(!pg||!from||from===pg||w<=0)continue;
    const link=doc.context.register(doc.context.obj({Type:'Annot',Subtype:'Link',Rect:[x,y,x+w,y+h],Border:[0,0,0],Dest:[pg.ref,'Fit']}));
    let annotations=from.node.lookupMaybe(PDFName.of('Annots'),PDFArray);
    if(!annotations){annotations=doc.context.obj([]);from.node.set(PDFName.of('Annots'),annotations);}
    annotations.push(link);
  }
  return doc.save();
}

export async function downloadPDF(report,language,verification,submission){
  const bytes=await buildPDF(report,language,{},verification||defaultCode(report),submission);
  saveCopy(bytes,report,'pdf');
}
