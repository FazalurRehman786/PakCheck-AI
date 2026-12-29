import {screenSummary} from './audit.mjs?v=1.19.0';
import { QRCode } from './assets/vendor/qr.mjs';
import { safeUrl } from './sources.mjs?v=1.19.0';
import { reportPart, highlights, sourceColor, sourcePages, limitedScope, percentage } from './markings.mjs?v=1.19.0';
import { saveCopy } from './exports.mjs?v=1.19.0';
import { screeningView } from './screening-view.mjs?v=1.19.0';

export function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
const safePercent = percentage;
const normalizedBody = value => {
  if (Array.isArray(value)) return value.map(normalizedBody);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, normalizedBody(value[key])]));
  return value;
};
export async function digest(report) {
  const { digest: _discard, ...base } = report;
  const bytes = new TextEncoder().encode(JSON.stringify(normalizedBody(base)));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
export const verificationCode = report => 'PAKCHECK1:' + report.id + ':' + report.digest;
const button = (label, fn, style = 'secondary') => {
  const node = el('button', label, style);
  node.type = 'button';
  node.addEventListener('click', fn);
  return node;
};
export function downloadButtons(report,language,actions={},verification=()=>verificationCode(report)) {
  const t = dict[language] || dict.en;
  const area=document.createDocumentFragment();
  const modes=report.mode==='combined'?['similarity','ai','combined']:[report.mode];
  function download(mode,extension,caption,style) {
    area.append(button(caption,async event=>{
      const node=event.currentTarget;
      node.disabled=true;
      node.textContent=t.downloading;
      try {
        const part=reportPart(report,mode);
        if (extension==='docx') {
          const {markedWord}=await import('./word-export.mjs?v=1.19.0');
          saveCopy(await markedWord(part,mode,actions.submission),part,'docx');
        } else {
          const {downloadPDF}=await import('./download-pdf.mjs?v=1.19.0');
          await downloadPDF(part,language,verification(),actions.submission);
        }
      } catch (error) {
        actions.error?.(error.message || 'The report could not be downloaded.');
      } finally {
        node.disabled=false;
        node.textContent=caption;
      }
    },style));
  }
  for (const mode of modes) {
    const caption=mode==='similarity' || mode==='compare'?t.downloadSimilarity:
      mode==='ai'?t.downloadAI:mode==='combined'?t.downloadCombined:t.download;
    download(mode,'pdf',!actions.submission&&mode!=='references'?caption+(language==='ur'?' · صرف خلاصہ':' · summary only'):caption,mode==='combined'?'secondary':'primary');
  }
  if (report.inputFormat==='docx' && actions.submission?.file) {
    for (const mode of modes) {
      if (mode==='combined' || mode==='references' || !highlights(report,mode).length) continue;
      download(mode,'docx',mode==='ai'?t.aiWord:t.similarityWord,'secondary');
    }
  }
  return area;
}
const link = (title, url) => {
  const node = el('a', title);
  const allowed = safeUrl(url);
  if (allowed) { node.href = allowed; node.target = '_blank'; node.rel = 'noopener noreferrer'; }
  return node;
};
const dict = {
  en:{
    similarity:'Overall similarity', count:'Words in document', unique:'Unique matched words',
    limitedLocal:'No local match',insufficientLength:'Too few eligible words to apply this match length. Lower the minimum or enter more text.',
    downloadSimilarity:'Download similarity PDF',downloadAI:'Download AI PDF',downloadCombined:'Combined PDF',
    aiWord:'AI highlights · Word',similarityWord:'Similarity highlights · Word',pages:'Original pages',
    pdfNote:'The separate PDFs include your original pages with the relevant highlights. Review the copy before sharing it.',
    wordNote:'The PDFs include the full extracted text. For Word formatting, download the highlighted Word copies. For exact PDF pages, upload a PDF exported from Word.',
    reattach:'Reattach original for marked copies',pdfPreview:'Preview highlighted PDF pages',
    flaggedWords:'Words in flagged passages',noOnline:'No additional public text was available. See Source coverage for details.',
    wordsConsidered:'Eligible words', found:'Matched sources', docs:'Sources compared',
    bundledOverlap:'Bundled-source overlap', findArticles:'Find article matches',
    bundledLimit:'This check compared the small bundled collection. To check public articles or posts, add an approved web search or a source link and run it again.',
    integrity:'Academic integrity report', similarityReport:'Similarity report', aiReport:'AI writing report',
    referencesReport:'Reference verification report', original:'Submitted passage', source:'Source passage',
    download:'Download PDF', downloading:'Preparing file…', export:'Print report', json:'Download report data', limits:'Method and limitations', data:'Source coverage',
    fields:'Applied settings', noMatches:'No qualifying textual overlap was found within the sources compared.',
    noneSearched:'Similarity is unavailable because no comparison text was searched.', duplicate:'Normalized duplicate',
    review:'Potential lexical similarity', semantic:'Potential semantic similarity', local:'Bundled open-source corpus',
    disclaimer:'Textual similarity calls for review. The score does not determine whether material was plagiarized.',
    reg:'Register report digest', verification:'Report integrity QR', assisted:'External registry lookups',
    checked:'DOIs checked', extracted:'Extraction notes', exclude:'Exclude and recalculate', scope:'Report scope',
    localEvidence:'Show highlighted submission',
    limited:'Limited', matching:'matched words', lexicalMatch:'TF-IDF cosine', semanticMatch:'Embedding cosine',
    notLive:'No external lookups requested.', countVerify:'Bibliography entries', unverified:'Unverified', off:'Off', on:'On',
    footer:'Academic Integrity. Authentic Research. · Powered by Fazal ur Rehman',
    current:'Submission', checkGuidance:'Check the source and surrounding context before drawing a conclusion.',
    savedCloud:'Report digest registered. Its contents were not sent.',
    verHint:'Scan or save this code and check it against the downloaded report data.',
    extractWarn:'Text extraction can change layout and reading order, especially in PDF and OCR.',
    scopeHint:'Open, locally supplied and authorized sources only. Each search is bounded by available provider results.',
    methods:'Normalized 5-word indexing, exact runs and unique-token coverage. Sentence TF-IDF cosine and optional embedding matches are review signals and are excluded from confirmed overlap.',
    hitsCapped:'Repeated anchors were capped in highly repetitive source text. The overlap can be underestimated.'
  },
  ur:{
    similarity:'مجموعی مماثلت',count:'دستاویز کے کل الفاظ',unique:'منفرد مماثل الفاظ',
    limitedLocal:'مقامی مماثلت نہیں ملی',insufficientLength:'اہل الفاظ کی تعداد مقررہ حد سے کم ہے۔ حد کم کریں یا مزید متن شامل کریں۔',
    downloadSimilarity:'مماثلت کی پی ڈی ایف ڈاؤن لوڈ کریں',downloadAI:'اے آئی کی پی ڈی ایف ڈاؤن لوڈ کریں',downloadCombined:'مجموعی پی ڈی ایف',
    aiWord:'اے آئی کی نشان زدہ ورڈ فائل',similarityWord:'مماثلت کی نشان زدہ ورڈ فائل',pages:'اصل صفحات',
    pdfNote:'دونوں رپورٹس میں متعلقہ نشان دہی کے ساتھ اصل صفحات شامل ہیں۔ شیئر کرنے سے پہلے نقل دیکھیں۔',
    wordNote:'پی ڈی ایف میں مکمل اخذ کردہ متن ہے۔ نشان زدہ ورڈ فائل میں اصل فارمیٹ برقرار رکھا گیا ہے۔',
    reattach:'نشان زدہ نقل کے لیے اصل فائل دوبارہ منسلک کریں',pdfPreview:'نشان زدہ پی ڈی ایف کے صفحات دیکھیں',
    flaggedWords:'نشان زدہ حصوں کے الفاظ',noOnline:'مزید عوامی متن دستیاب نہیں ہوا۔ ماخذ کی تفصیل دیکھیں۔',
    wordsConsidered:'جانچ میں شامل الفاظ',found:'مماثل ماخذ',docs:'موازنہ کیے گئے ماخذ',
    bundledOverlap:'مقامی ماخذ سے مماثلت',findArticles:'مضامین میں مماثلت تلاش کریں',
    bundledLimit:'یہ موازنہ محدود مقامی مجموعے سے ہوا ہے۔ عوامی مضامین یا پوسٹس کی جانچ کے لیے مجاز ویب تلاش یا ماخذ کا لنک شامل کریں۔',
    integrity:'علمی دیانت کی مجموعی رپورٹ',similarityReport:'متنی مماثلت کی رپورٹ',aiReport:'مصنوعی ذہانت کی ابتدائی جانچ',
    referencesReport:'حوالہ جات کی تصدیقی رپورٹ',original:'دستاویز کا اقتباس',source:'اصل ماخذ کا اقتباس',
    download:'پی ڈی ایف ڈاؤن لوڈ کریں',downloading:'پی ڈی ایف تیار ہو رہی ہے…',export:'رپورٹ پرنٹ کریں',json:'رپورٹ کا ڈیٹا ڈاؤن لوڈ کریں',limits:'طریقۂ کار اور حدود',data:'تلاش میں شامل ماخذ',
    fields:'استعمال شدہ ترتیبات',noMatches:'زیرِ جانچ ماخذ میں مطلوبہ حد کی متنی مماثلت نہیں ملی۔',
    noneSearched:'مماثلت کے موازنے کے لیے کوئی متن دستیاب نہیں۔',duplicate:'یکساں متن',review:'ممکنہ لفظی مماثلت',
    semantic:'ممکنہ معنوی مماثلت',local:'مقامی آزاد ماخذ',disclaimer:'مماثلت کی تشریح کے لیے انسانی جائزہ ضروری ہے۔',
    reg:'رپورٹ کا ڈیجیٹل خلاصہ درج کریں',verification:'رپورٹ کی تصدیقی کیو آر علامت',assisted:'بیرونی رجسٹری میں تلاش',
    checked:'جانچے گئے ڈی او آئی',extracted:'متن اخذ کرنے کی تفصیل',exclude:'ماخذ نکال کر دوبارہ حساب کریں',scope:'رپورٹ کا دائرۂ کار',
    localEvidence:'نمایاں عبارت سمیت متن دیکھیں',
    limited:'محدود',matching:'مماثل الفاظ',lexicalMatch:'لفظی مماثلت',semanticMatch:'معنوی مماثلت',
    notLive:'بیرونی تلاش نہیں کی گئی۔',countVerify:'کتابیات کے اندراجات',unverified:'غیر تصدیق شدہ',off:'بند',on:'فعال',
    footer:'پاک چیک اے آئی · فضل الرحمٰن',current:'دستاویز',checkGuidance:'نتیجہ اخذ کرنے سے پہلے اصل ماخذ اور سیاق کا جائزہ لیں۔',
    savedCloud:'رپورٹ کا ڈیجیٹل خلاصہ درج ہوگیا۔',verHint:'رپورٹ کے ڈیٹا کی تصدیق کے لیے یہ علامت یا کوڈ محفوظ کریں۔',
    extractWarn:'پی ڈی ایف اور او سی آر میں متن کی ترتیب اصل دستاویز سے مختلف ہو سکتی ہے۔',
    scopeHint:'جانچ شامل شدہ آزاد اور مجاز ماخذ تک محدود ہے۔',
    methods:'پانچ الفاظ پر مبنی اشاریہ، عین متنی مماثلت اور منفرد مماثل الفاظ کا شمار۔ لفظی و معنوی اشارے عین مماثلت کے اسکور میں شامل نہیں ہوتے۔',
    hitsCapped:'بار بار آنے والی عبارت کی تلاش محدود تھی۔ اسکور اصل مماثلت سے کم ہو سکتا ہے۔'
  }
};

function measure(container, value, label) {
  const box = el('div', null, 'metric');
  box.append(el('strong', value), el('small', label));
  container.append(box);
}
function note(container, text) { container.append(el('p', text, 'info-panel')); }
function pair(a, b, match, kind) {
  const area = el('div', null, 'comparison');
  for (const [label, value] of [[a, match.text], [b, match.sourceText]]) {
    const col = el('div');
    col.append(el('label', label));
    const highlight = el('mark', value + (match.clipped ? ' …' : ''), kind);
    highlight.dir = 'auto';
    col.append(highlight);
    area.append(col);
  }
  return area;
}

function renderSimilarity(region, report, t, actions) {
  const data = report.similarity;
  const measures = el('div', null, 'metrics');
  const scope=limitedScope(data);
  const value=scope==='local'?t.limitedLocal:scope?'—':safePercent(data.similarity);
  measure(measures,value,data.bundledOnly?t.bundledOverlap:t.similarity);
  measure(measures,data.exactWords,t.unique);
  measure(measures, data.considered, t.wordsConsidered);
  measure(measures, data.searched, t.docs);
  region.append(measures);
  if (scope==='short') note(region,t.insufficientLength);
  const webRequests=report.coverage.filter(row=>!row.state?.startsWith('bundled') && row.state!=='compared locally');
  if (webRequests.length && webRequests.every(row=>!row.sources)) note(region,t.noOnline);
  if (data.bundledOnly || !data.searched) {
    if (data.bundledOnly) note(region, t.bundledLimit);
    if (actions.findArticles) region.append(button(t.findArticles,actions.findArticles));
  }
  note(region, t.disclaimer);
  if (data.skippedAnchors) note(region, t.hitsCapped);
  if (!data.sources.length && scope!=='short') note(region, data.searched ? t.noMatches : t.noneSearched);
  if (data.sources.length) region.append(el('h3', t.found));
  for (const [i,source] of data.sources.entries()) {
    const box = el('details', null, 'card source-card');
    const header = el('summary', source.title + ' · ' + safePercent(source.percent));
    const color=sourceColor(i+1);
    const key=el('span',i+1,'source-key');
    key.style.backgroundColor=color.ink;
    header.prepend(key);
    const pages=sourcePages(source,actions.submission?.layout);
    const pageInfo=pages.length?t.pages+' '+pages.join(', '):'';
    const metadata = el('p', [source.authors?.join(', '), source.year, source.category, source.id, pageInfo].filter(Boolean).join(' · '), 'meta');
    const details = el('div', null, 'source-detail');
    if (source.url) details.append(link(source.url.startsWith('https://doi.org/') ? 'DOI' : 'Open source', source.url), document.createTextNode(' '));
    if (source.license) details.append(link(source.licenseLabel || 'License', source.license));
    if (source.duplicate) details.append(el('p', t.duplicate, 'pill'));
    if (actions.exclude) details.append(button(t.exclude, () => actions.exclude(source.id), 'quiet no-print'));
    for (const match of source.exact || []) {
      const comparison=pair(t.original,t.source,match);
      comparison.querySelectorAll('mark').forEach(mark=>mark.style.backgroundColor=color.tint);
      details.append(el('p', match.words + ' ' + t.matching, 'pill'),comparison);
    }
    for (const match of source.review || []) {
      const semantic = match.kind === 'semantic';
      details.append(el('p', (semantic ? t.semantic : t.review) + ' · ' + (semantic ? t.semanticMatch : t.lexicalMatch) + ' ' + match.score.toFixed(2), 'pill review'));
      details.append(pair(t.original, t.source, match, 'amber'));
    }
    box.append(header, metadata, details);
    region.append(box);
  }
  if (actions.text && !actions.submission?.layout?.length && !actions.submission?.file) {
    const details = el('details', null, 'card source-card no-print');
    details.append(el('summary', t.localEvidence));
    const excerpt = el('div', null, 'report-text');
    excerpt.dir = 'auto';
    const body = actions.text;
    const bounds=highlights(report,'similarity');
    let at = 0;
    for (const hit of bounds) {
      if (hit.end <= at) continue;
      if (hit.start > at) excerpt.append(document.createTextNode(body.slice(at, hit.start)));
      const mark=el('mark', body.slice(Math.max(at,hit.start),hit.end));
      mark.style.backgroundColor=hit.tint;
      mark.title='#'+hit.number;
      excerpt.append(mark);
      at = hit.end;
    }
    excerpt.append(document.createTextNode(body.slice(at)));
    details.append(excerpt);
    region.append(details);
  }
}

function renderAI(region, ai, language) {
  const view=screeningView(ai,language);
  region.append(el('h3',view.title),el('h4',view.finding));
  note(region,view.reason);
  if (view.screened) {
    const measures = el('div', null, 'metrics');
    if (Number.isInteger(ai.flaggedWords)) measure(measures,ai.flaggedWords,dict[language].flaggedWords);
    const share=screenSummary(ai)?.rate;
    if (share!=null)measure(measures,safePercent(share),language==='ur'?'جانچے گئے الفاظ میں نشان زدہ':'Flagged share of screened words');
    measure(measures,ai.screenedWords,view.words);
    measure(measures,ai.blocks,view.passages);
    region.append(measures);
    for (const line of [view.coverage,view.model,view.limit,view.benchmark,view.sampled]) {
      if (line) region.append(el('p',line,'muted'));
    }
  }
  if (view.evidence.length) {
    const details = el('details', null, 'card source-card');
    details.append(el('summary', view.excerpts));
    for (const piece of view.evidence) {
      details.append(el('p', view.band(piece.band), 'pill ai'));
      const quote = el('div', null, 'excerpt');
      quote.dir = 'auto';
      quote.append(el(piece.band==='ai_signal'?'mark':'span',piece.text,piece.band==='ai_signal'?'purple':null));
      details.append(quote);
    }
    region.append(details);
  }
}

function renderRefs(region, result, t) {
  const metrics = el('div', null, 'metrics');
  measure(metrics, result.count, t.countVerify);
  measure(metrics, result.checks.length, t.checked);
  measure(metrics, result.duplicate.length, 'Duplicate entry pairs');
  region.append(metrics);
  if (!result.hasHeading) note(region, 'No recognizable bibliography heading was found. DOI detection included the whole submission.');
  if (!result.live) note(region, t.notLive);
  const list = el('ul', null, 'row-list');
  for (const hit of result.checks) {
    const row = el('li');
    const line = el('div');
    line.append(link(hit.doi, 'https://doi.org/' + hit.doi.split('/').map(encodeURIComponent).join('/')));
    if (hit.record) line.append(el('p', [hit.record.title, hit.record.authors.join(', '), hit.record.year].filter(Boolean).join(' · '), 'hint'));
    if (hit.detail) line.append(el('p', hit.detail, 'hint'));
    for (const issue of hit.findings || []) line.append(el('p', issue, 'hint'));
    row.append(line, el('span', hit.status, 'pill'));
    list.append(row);
  }
  region.append(list);
  const findings = [
    ['Malformed DOI identifiers', result.malformed], ['Duplicate bibliography entries', result.duplicate.map(x => x.join(' and '))],
    ['In-text citation with no recognized entry', result.missing],
    ['Bibliography entries not matched to in-text citations', result.uncited.map(x => x.number + '. ' + x.text)]
  ];
  for (const [label, items] of findings) if (items.length) {
    const details = el('details', null, 'card source-card');
    details.append(el('summary', label + ' · ' + items.length));
    for (const item of items) details.append(el('p', item, 'hint'));
    region.append(details);
  }
  note(region, 'Structural citation flags use recognizable author–year and numbered patterns. Confirm them against your required citation style.');
}

export async function renderReport(region, report, language, actions = {}) {
  const t = dict[language];
  region.hidden = false;
  region.replaceChildren();
  const header = el('div', null, 'report-header');
  const title = el('div');
  const reportName = report.mode === 'ai' ? t.aiReport : report.mode === 'combined' ? t.integrity : report.mode === 'references' ? t.referencesReport : t.similarityReport;
  const badge = el('div', 'PakCheck AI', 'print-only');
  badge.prepend(Object.assign(el('img'), { src:'./assets/icon192.png', width:32, height:32, alt:'' }));
  title.append(badge);
  const heading = el('h2', reportName);
  heading.id = 'report-title';
  title.append(heading, el('p', report.name + ' · ' + new Date(report.date).toLocaleString(language === 'ur' ? 'ur-PK' : 'en-PK') + ' · ' + report.id, 'muted'));
  const controls = el('div', null, 'report-actions');
  let verificationValue = verificationCode(report);
  controls.append(downloadButtons(report,language,actions,()=>verificationValue),button(t.export, () => {
    document.querySelectorAll('#output details:not(.no-print)').forEach(node => {node.open = true;});
    if (window.PakNative?.printReport) window.PakNative.printReport();
    else window.print();
  }), button(t.json, () => {
    if (window.PakNative?.saveData) window.PakNative.saveData(JSON.stringify(report, null, 2), report.id + '.json');
    else {
      const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type:'application/json' }));
      const save = Object.assign(el('a'), { href:url, download:report.id + '.json' });
      save.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }
  }));
  if (actions.register) controls.append(button(t.reg, async event => {
    const current = event.currentTarget;
    current.disabled = true;
    try {
      const url = await actions.register(report);
      current.textContent = t.savedCloud;
      qr.src = await QRCode.toDataURL(url, { errorCorrectionLevel:'M', margin:1, width:160 });
      qrLabel.textContent = url;
      verificationValue = url;
    } catch (error) { current.disabled = false; actions.error(error.message); }
  }));
  header.append(title, controls);
  region.append(header);
  if (report.mode!=='references' && ['pdf','docx'].includes(report.inputFormat)) {
    if (actions.submission) {
      note(region,report.inputFormat==='pdf'?t.pdfNote:t.wordNote);
    } else if (actions.attach) {
      const label=el('label',t.reattach,'field-label no-print');
      const input=el('input');
      input.type='file';
      input.accept='.'+report.inputFormat;
      input.addEventListener('change',async ()=>{
        if (!input.files[0]) return;
        input.disabled=true;
        try {await actions.attach(input.files[0]);}
        catch (err) {actions.error?.(err.message);input.disabled=false;input.value='';}
      });
      label.append(el('br'),input);
      region.append(label);
    }
  }
  if(report.mode!=='references'&&actions.submission) {
    const local=(en,ur)=>language==='ur'?ur:en;
    const choices=el('div',null,'reader-options no-print');
    const reader=el('div',null,'no-print');
    const parts=report.mode==='combined'?['similarity','ai']:[report.mode];
    const entries=[];
    let visible=null;
    const close=()=>{
      for(const ctrl of entries)ctrl.setAttribute('aria-expanded','false');
      visible?.dispatchEvent(new Event('close-reader'));
      visible=null;reader.replaceChildren();
    };
    for(const mode of parts) {
      const part=reportPart(report,mode),ai=mode==='ai',sum=ai&&screenSummary(part.ai);
      const value=ai?sum?.rate:limitedScope(part.similarity)?null:part.similarity.similarity;
      const caption=ai?local('View AI writing report','اے آئی رپورٹ دیکھیں'):local('View similarity report','مماثلت کی رپورٹ دیکھیں');
      const current=button('',async()=>{
        const opened=current.getAttribute('aria-expanded')==='true';
        close();
        if(opened)return;
        current.setAttribute('aria-expanded','true');
        const panel=el('div',null,'reader');
        visible=panel;reader.append(panel);
        panel.append(el('p',local('Preparing preview…','رپورٹ تیار ہو رہی ہے…'),'muted'));
        try{
          const {renderPreview}=await import('./preview.mjs?v=1.19.0');
          if(panel!==visible||!panel.isConnected)return;
          panel.replaceChildren();
          await renderPreview(panel,part,actions.submission,language,verificationValue);
        }catch(error){if(visible===panel)note(panel,error.message);}
      },'reader-open '+(ai?'reader-ai':'reader-sim'));
      const headline=ai?value==null?screeningView(part.ai,language).finding:
        local('Flagged words / screened words','نشان زدہ / جانچے گئے الفاظ'):part.similarity.bundledOnly?t.bundledOverlap:t.similarity;
      current.setAttribute('aria-expanded','false');
      current.setAttribute('aria-label',caption);
      const metric=value==null?'—':ai?part.ai.flaggedWords+' / '+part.ai.screenedWords:safePercent(value);
      current.append(el('strong',metric),el('span',headline),el('b',caption));
      entries.push(current);choices.append(current);
    }
    region.append(choices,reader);
  }
  const stats = el('div', null, 'metrics');
  measure(stats, report.words, t.count);
  region.append(stats);
  if (report.similarity) renderSimilarity(region, report, t, actions);
  if (report.ai) renderAI(region, report.ai, language);
  if (report.references) renderRefs(region, report.references, t);
  const limits = el('div', null, 'card source-card');
  limits.append(el('h3', t.limits));
  if (report.similarity) {
    limits.append(el('p', t.methods + ' ' + report.similarity.engine, 'hint'));
    const opts = Object.entries(report.similarity.config).filter(([,v]) => typeof v === 'boolean' ? v : Array.isArray(v) ? v.length : true)
      .map(([k,v]) => k + ' = ' + (Array.isArray(v) ? v.join(', ') : v === true ? t.on : v));
    limits.append(el('p', t.fields + ' · ' + opts.join(' · '), 'hint'));
  }
  limits.append(el('p', t.scopeHint + ' ' + t.extractWarn, 'hint'));
  for (const item of report.notes || []) limits.append(el('p', item, 'hint'));
  const coverage = el('details', null, 'card source-card');
  coverage.append(el('summary', t.data));
  for (const entry of report.coverage || []) {
    coverage.append(el('p', [entry.provider, entry.state, entry.sources !== undefined ? entry.sources + (entry.sources===1?' comparison text':' comparison texts') : '', entry.failedFullText ? entry.failedFullText + (entry.failedFullText===1?' full text unavailable':' full texts unavailable') : '', entry.detail].filter(Boolean).join(' · '), 'hint'));
    if (entry.url) coverage.append(link(entry.url,entry.url));
    for (const record of (entry.metadata || []).slice(0, 6)) {
      const row = el('div');
      row.append(link(record.title, record.url));
      coverage.append(row);
    }
  }
  if (!report.coverage?.length) coverage.append(el('p', t.notLive, 'hint'));
  const qr = el('img');
  qr.className = 'qr';
  qr.alt = t.verification;
  const verification = el('div', null, 'card source-card');
  const qrLabel = el('div', verificationCode(report), 'verify-code');
  verification.append(el('h3', t.verification), qr, qrLabel, el('p', t.verHint, 'hint'));
  if (report.mode!=='ai') region.append(coverage);
  region.append(limits, verification, el('p', t.footer, 'print-only'));
  qr.src = await QRCode.toDataURL(verificationCode(report), { errorCorrectionLevel:'M', margin:1, width:160 });
}
