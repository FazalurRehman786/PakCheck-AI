import { unzipSync } from './assets/vendor/fflate.mjs';
import { pageText, ocrText, protectedImages } from './pdf-layout.mjs?v=1.19.0';

const MAX_FILE = 26 * 1024 * 1024;
const MAX_XML = 24 * 1024 * 1024;
const MAX_TEXT = 3_200_000;
const decoder = new TextDecoder();

function parseXML(raw) {
  const xml = decoder.decode(raw);
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('Unsafe XML declarations in document.');
  const dom = new DOMParser().parseFromString(xml, 'application/xml');
  if (dom.querySelector('parsererror')) throw new Error('The file contains invalid document XML.');
  return dom;
}

const WORD_PART=/^word\/(?:(?:document|footnotes|endnotes|header\d+|footer\d+)\.xml|_rels\/document\.xml\.rels)$/;
export function checkZip(bytes, wholeArchive=false) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = bytes.byteLength - 22;
  while (eocd >= Math.max(0, bytes.byteLength - 65557) && view.getUint32(eocd, true) !== 0x06054b50) eocd--;
  if (eocd < 0 || view.getUint32(eocd, true) !== 0x06054b50) throw new Error('The office document archive is invalid.');
  const count = view.getUint16(eocd + 10, true);
  if (count > 3000 || view.getUint16(eocd + 4, true) || view.getUint16(eocd + 6, true)) {
    throw new Error('The office document archive exceeds safe processing limits.');
  }
  let pos = view.getUint32(eocd + 16, true);
  let expanded = 0;
  const entries = new Set();
  for (let i = 0; i < count; i++) {
    if (pos + 46 > eocd || view.getUint32(pos, true) !== 0x02014b50) throw new Error('Invalid office archive directory.');
    const flags = view.getUint16(pos + 8, true);
    const size = view.getUint32(pos + 24, true);
    const n = view.getUint16(pos + 28, true);
    if (pos + 46 + n > eocd || flags & 1) throw new Error('Encrypted or malformed office archive.');
    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + n));
    if (entries.has(name)) throw new Error('Duplicate entries in office archive.');
    entries.add(name);
    if (wholeArchive && (/(?:^|\/)\.\.(?:\/|$)|^\/|\\|^_xmlsignatures\/|vbaProject\.bin$/i.test(name))) {
      throw new Error('This archive cannot be exported as a marked copy. Use a PDF export of the original.');
    }
    if (wholeArchive || WORD_PART.test(name) || name==='content.xml' || name==='mimetype') {
      expanded += size;
      if (expanded > (wholeArchive?96*1024*1024:MAX_XML)) throw new Error('The office document exceeds safe archive limits.');
      const local = view.getUint32(pos + 42, true);
      if (local + 30 > view.byteLength || view.getUint32(local, true) !== 0x04034b50) throw new Error('Invalid archive entry.');
      if (!(flags & 8) && view.getUint32(local + 22, true) !== size) throw new Error('Inconsistent archive entry sizes.');
    }
    pos += 46 + n + view.getUint16(pos + 30, true) + view.getUint16(pos + 32, true);
  }
}

function wordPiece(parts, kind, track) {
  const result = [];
  const nodes=[];
  let length=0;
  function add(str,node) {
    if (node && track && str.length) nodes.push({node,start:length,end:length+str.length});
    result.push(str);
    length+=str.length;
  }
  const walk = node => {
    if (['del','instrtext','movefrom','deltext','fallback'].includes(node.localName.toLowerCase())) return;
    if(node.localName==='r'){
      const hidden=node.getElementsByTagNameNS('*','vanish')[0];
      if(hidden&&!['0','false','off'].includes(hidden.getAttribute('w:val')))return;
    }
    if (node.localName === 't') add(node.textContent,node);
    else if (node.localName === 'tab') add('\t');
    else if (node.localName === 'br') {
      const type = [...node.attributes].find(a => a.localName === 'type')?.value;
      add(type === 'page' ? '\f' : '\n');
    } else for (const child of node.children) walk(child);
  };
  for (const [index,part] of parts.entries()) {
    if (index) add('\t');
    walk(part);
  }
  return {value:result.join(''),kind,nodes};
}

export function readOffice(bytes, ext, tracking) {
  checkZip(bytes);
  const keep = name=>ext==='docx'?WORD_PART.test(name):['content.xml','mimetype'].includes(name);
  const records = unzipSync(bytes, { filter: file => keep(file.name) && file.originalSize <= MAX_XML });
  const pieces = [];
  if (ext === 'docx') {
    if (!records['word/document.xml']) throw new Error('The file has no Word document XML.');
    const dom = parseXML(records['word/document.xml']);
    tracking?.parts.set('word/document.xml',dom);
    const body = dom.getElementsByTagNameNS('*', 'body')[0];
    if (!body) throw new Error('Missing Word document body.');
    // Only internal parts referenced by this document, once per linked part.
    // Never resolve external relationships or scan orphaned archive entries.
    const headers=[],footers=[],relPath='word/_rels/document.xml.rels';
    if(records[relPath]){
      const rels=parseXML(records[relPath]);
      const ids=new Set();
      for(const key of ['headerReference','footerReference']){
        for(const ref of body.getElementsByTagNameNS('*',key))ids.add(ref.getAttribute('r:id'));
      }
      const seen=new Set();
      for(const rel of rels.getElementsByTagNameNS('*','Relationship')){
        const name=rel.getAttribute('Target')||'';
        if(!rel.getAttribute('Id')||!ids.has(rel.getAttribute('Id'))||rel.getAttribute('TargetMode')==='External')continue;
        if(!/^(?:\/word\/)?(?:header|footer)\d+\.xml$/.test(name))continue;
        const path=name.startsWith('/')?name.slice(1):'word/'+name;
        if(seen.has(path)||!records[path])continue;
        seen.add(path);
        const part=parseXML(records[path]);
        tracking?.parts.set(path,part);
        const isHeader=path.startsWith('word/header');
        for(const p of part.getElementsByTagNameNS('*','p')){
          (isHeader?headers:footers).push(wordPiece([p],isHeader?'header':'footer',tracking));
        }
      }
    }
    for(const entry of headers)pieces.push(entry);
    for (const item of body.children) {
      if (item.localName === 'p') {
        const style = item.getElementsByTagNameNS('*', 'pStyle')[0];
        const kind = /^heading|^title/i.test(style?.getAttributeNS(
          'http://schemas.openxmlformats.org/wordprocessingml/2006/main', 'val') || '') ? 'heading' : 'paragraph';
        pieces.push(wordPiece([item],kind,tracking));
      }
      if (item.localName === 'tbl') {
        for (const row of item.getElementsByTagNameNS('*', 'tr')) {
          const cells=[...row.children].filter(child=>child.localName==='tc');
          pieces.push(wordPiece(cells,'table',tracking));
        }
      }
      if (item.localName === 'sdt') {
        for (const paragraph of item.getElementsByTagNameNS('*', 'p')) pieces.push(wordPiece([paragraph],'toc',tracking));
      }
    }
    for(const entry of footers)pieces.push(entry);
    for (const path of ['word/footnotes.xml', 'word/endnotes.xml']) {
      if (!records[path]) continue;
      const notes = parseXML(records[path]);
      tracking?.parts.set(path,notes);
      const kind=path.includes('endnotes')?'endnote':'footnote';
      const refs=new Set([...body.getElementsByTagNameNS('*',kind+'Reference')].map(v=>v.getAttribute('w:id')));
      for(const note of notes.getElementsByTagNameNS('*',kind)){
       if(!refs.has(note.getAttribute('w:id')))continue;
       for(const block of note.getElementsByTagNameNS('*','p'))pieces.push(wordPiece([block],'footnote',tracking));
      }
    }
  } else {
    if (!records['content.xml']) throw new Error('The file has no OpenDocument content XML.');
    if (records.mimetype && decoder.decode(records.mimetype).trim() !== 'application/vnd.oasis.opendocument.text') {
      throw new Error('The archive is not an OpenDocument text file.');
    }
    const dom = parseXML(records['content.xml']);
    const body = dom.getElementsByTagNameNS('urn:oasis:names:tc:opendocument:xmlns:office:1.0', 'text')[0];
    if (!body) throw new Error('Missing OpenDocument text body.');
    for (const block of body.getElementsByTagName('*')) {
      if (!['h', 'p'].includes(block.localName)) continue;
      const ancestor = block.parentElement;
      const kind = block.localName === 'h' ? 'heading' :
        ancestor?.localName === 'table-cell' ? 'table' : ancestor?.localName === 'note-body' ? 'footnote' : 'paragraph';
      // Ignore comments and tracked deletions. Read a nested note separately
      // instead of counting it both here and inside its enclosing paragraph.
      let hidden=false;
      for(let n=ancestor;n&&n!==body;n=n.parentElement)if(['annotation','tracked-changes','deletion'].includes(n.localName))hidden=true;
      if(hidden)continue;
      const plain=block.cloneNode(true);
      for(const name of ['annotation','note-body','deletion'])for(const node of [...plain.getElementsByTagNameNS('*',name)])node.remove();
      for(const name of ['tab','s','line-break'])for(const node of [...plain.getElementsByTagNameNS('*',name)])node.replaceWith(name==='line-break'?'\n':' ');
      pieces.push({ value: plain.textContent, kind });
    }
  }
  let text = '';
  const structure = [];
  for (const { value, kind, nodes } of pieces) {
    if (!value.trim()) continue;
    if (text.length + value.length > MAX_TEXT) throw new Error('Extracted document is too large.');
    if (text) text += '\n\n';
    const start = text.length;
    if (tracking) {
      for (const entry of nodes) tracking.nodes.push({node:entry.node,start:start+entry.start,end:start+entry.end});
    }
    text += value;
    structure.push({ kind, start, end: text.length });
  }
  return { text, structure, notes: [] };
}

function readRTF(raw) {
  if (!/^\{\\rtf[0-9]/i.test(raw)) throw new Error('The file is not readable RTF.');
  const ignored = new Set(['fonttbl','colortbl','stylesheet','info','pict','object','filetbl','annotation','generator','fldinst','datastore']);
  const groups = [{ hidden: false, uc: 1 }];
  const output = [];
  let skip = 0;
  const controls = /[{}]|\\(?:'[0-9a-f]{2}|[a-z]+-?\d* ?|.)|[^{}\\]+/gis;
  for (const match of raw.matchAll(controls)) {
    const value = match[0];
    const state = groups[groups.length - 1];
    if (value === '{') {
      if (groups.length >= 256) throw new Error('RTF nesting exceeds the safe limit.');
      groups.push({ ...state,section:false });
    } else if (value === '}') {
      if (groups.length <= 1) throw new Error('RTF groups are malformed.');
      if(state.section)output.push('\n');
      groups.pop();
    } else if (value === '\\*') state.hidden = true;
    else if (value.startsWith('\\')) {
      const word = /^\\([a-z]+)(-?\d+)?/i.exec(value);
      const command = word?.[1]?.toLowerCase();
      if (ignored.has(command)) state.hidden = true;
      if (state.hidden) continue;
      if(command==='v'){state.invisible=word[2]!=='0';continue;}
      if(state.invisible)continue;
      if(['header','footer','headerl','headerr','headerf','footerl','footerr','footerf','footnote'].includes(command)){state.section=true;output.push('\n');}
      if (command === 'bin') throw new Error('RTF binary content is unsupported.');
      if (command === 'uc') state.uc = Math.max(0, Math.min(8, Number(word[2])));
      else if (command === 'u') {
        output.push(String.fromCharCode(Number(word[2]) & 0xffff));
        skip = state.uc;
      } else if (value.startsWith("\\'")) {
        if (skip) skip--;
        else output.push(new TextDecoder('windows-1252').decode(new Uint8Array([parseInt(value.slice(2), 16)])));
      } else if (['par', 'line', 'row'].includes(command)) output.push('\n');
      else if (['tab', 'cell'].includes(command)) output.push('\t');
      else if (command === 'page') output.push('\f');
      else if (['\\{', '\\}', '\\\\'].includes(value)) {
        if (skip) skip--; else output.push(value[1]);
      }
    } else if (!state.hidden&&!state.invisible) {
      const plain = value.replace(/[\r\n]/g, '');
      output.push(plain.slice(skip));
      skip = Math.max(0, skip - plain.length);
    }
  }
  if (groups.length !== 1) throw new Error('RTF groups are malformed.');
  return output.join('');
}

async function makeOCR(language, progress) {
  const { createWorker } = await import('./assets/vendor/ocr.mjs');
  const lang = language === 'ur' ? ['eng', 'urd'] : ['eng'];
  const path = asset => new URL('./assets/ocr/' + asset, import.meta.url).href;
  return createWorker(lang, 1, {
    workerPath: path('worker.min.js'),
    corePath: path('tesseract-core-lstm.wasm.js'), langPath: path(''),
    workerBlobURL: false, gzip: false, cacheMethod: 'none',
    logger: message => { if (message.status === 'recognizing text') progress(message.progress); }
  });
}

async function readPDF(bytes, options) {
  if (new TextDecoder().decode(bytes.subarray(0, 1024)).indexOf('%PDF-') === -1) throw new Error('Invalid PDF signature.');
  const pdfjs = await import('./assets/vendor/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('./assets/vendor/pdf.worker.mjs', import.meta.url).href;
  const task = pdfjs.getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: false, disableFontFace: true,
    useWasm: false, stopAtErrors: true, maxImageSize: 20_000_000 });
  // Dispose the loading task so the worker cannot accumulate when scanning several files.
  let recognizer, current = 0, total = 0;
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 1400) throw new Error('PDFs with more than 1,400 pages exceed the processing limit.');
    total = pdf.numPages;
    const pages = [];
    const layout = [];
    let ocrPages = 0, unread = 0, chars = 0, repairedPages = 0;
    for (current = 1; current <= total; current++) {
      const page = await pdf.getPage(current);
      const content = await page.getTextContent();
      if (current>1) chars+=3;
      const start=chars;
      let {raw,runs,repaired}=pageText(content,start,!!options.layout);
      if(repaired)repairedPages++;
      if (raw.trim().length < 25) {
        if (options.ocr && ocrPages < 60) {
          if (!recognizer) recognizer = await makeOCR(options.language, value =>
            options.onStage?.({ key: 'ocr', done: current - 1 + value, total }));
          const view = page.getViewport({ scale: 1.65 });
          if (view.width * view.height > 10_000_000) throw new Error('A scanned page exceeds OCR image limits.');
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(view.width); canvas.height = Math.ceil(view.height);
          await page.render({ canvasContext: canvas.getContext('2d'), viewport: view }).promise;
          const result=await recognizer.recognize(canvas,{}, {text:true,blocks:true});
          const read=ocrText(result.data,view,start);
          if (read.raw.length>raw.trim().length) { raw=read.raw; runs=read.runs; }
          canvas.width = canvas.height = 0;
          ocrPages++;
        }
        if (!raw.trim()) unread++;
      }
      chars += raw.length;
      if (chars > MAX_TEXT) throw new Error('Extracted document is too large.');
      pages.push(raw);
      if (options.layout){
        let artwork=[];
        if(options.ocr||typeof document!=='undefined'){
         try{
          const list=await page.getOperatorList();
          artwork=protectedImages(list,pdfjs.OPS,page.view);
         }catch{/* The original PDF streams are still copied on export. */}
        }
        layout.push({start,end:chars,runs,artwork});
      }
      page.cleanup();
      options.onStage?.({ key: 'pages', done: current, total });
    }
    const notes = [];
    if (repairedPages) notes.push('PDF_LAM_REPAIR:'+repairedPages);
    if (ocrPages) notes.push('OCR used on ' + ocrPages + ' page(s). Review names and quoted passages against the original.');
    if (unread) notes.push(unread + ' page(s) had no readable text. Enable OCR to read scanned pages (up to 60 per file).');
    return { text: pages.join('\n\f\n'), structure: [], notes, layout };
  } finally {
    if (recognizer) await recognizer.terminate();
    await task.destroy();
  }
}

export async function extract(file, options = {}) {
  if (!file.size || file.size > MAX_FILE) throw new Error('Choose a readable file up to 26 MB.');
  const ext = file.name.split('.').pop().toLowerCase();
  const bytes = new Uint8Array(await file.arrayBuffer());
  let result;
  if (ext === 'docx' || ext === 'odt') result = readOffice(bytes, ext);
  else if (ext === 'pdf') result = await readPDF(bytes, options);
  else if (ext === 'txt' || ext === 'rtf') {
    const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' :
      bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
    const initial = new TextDecoder(encoding, { fatal: true }).decode(bytes);
    const raw = ext === 'rtf' ? readRTF(initial) : initial;
    if (raw.includes('\0') || raw.length > MAX_TEXT) throw new Error('The text file is invalid or too large.');
    result = { text: raw, structure: [], notes: [] };
  } else throw new Error('Supported files are PDF, DOCX, ODT, TXT and RTF.');
  if (!result.text.trim()) throw new Error('No readable text found. Enable OCR if your PDF is scanned.');
  return result;
}
