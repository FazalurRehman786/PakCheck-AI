import { unzipSync,zipSync } from './assets/vendor/fflate.mjs';
import { checkZip, readOffice } from './extract.mjs?v=1.18.0';
import { highlights, overlapping } from './markings.mjs?v=1.18.0';

const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const XML='http://www.w3.org/XML/1998/namespace';

function splitText(entry,marks) {
  const parts=[];
  let position=entry.start;
  const value=entry.node.textContent;
  function emit(until,tint) {
    if (until<=position) return;
    const node=entry.node.cloneNode(false);
    node.setAttributeNS(XML,'xml:space','preserve');
    node.textContent=value.slice(position-entry.start,until-entry.start);
    parts.push({node,tint});
    position=until;
  }
  for (const mark of marks) {
    emit(Math.max(position,mark.start));
    emit(Math.min(entry.end,mark.end),mark.tint);
  }
  emit(entry.end);
  return parts;
}

// Only split affected Word runs. Keep every child (tabs, breaks, drawings and
// field markers) exactly once, along with the original run formatting.
function markRun(run,changes) {
  const doc=run.ownerDocument;
  const props=[...run.children].find(node=>node.localName==='rPr');
  const fragment=doc.createDocumentFragment();
  let current,activeColor;
  for (const child of run.childNodes) {
    if (child===props) continue;
    if (child.nodeType===3 && !child.textContent.trim()) continue;
    const parts=changes.get(child) || [{node:child.cloneNode(true)}];
    for (const {node,tint} of parts) {
      if (!current || activeColor!==tint) {
        current=run.cloneNode(false);
        activeColor=tint;
        const style=props?.cloneNode(true) || doc.createElementNS(W,'w:rPr');
        if (tint) {
          for (const existing of [...style.children]) {
            if (['highlight','shd'].includes(existing.localName)) existing.remove();
          }
          const shading=doc.createElementNS(W,'w:shd');
          shading.setAttributeNS(W,'w:val','clear');
          shading.setAttributeNS(W,'w:fill',tint.slice(1));
          const later=[...style.children].find(el=>['fitText','vertAlign','rtl','cs','em','lang','eastAsianLayout','rPrChange'].includes(el.localName));
          style.insertBefore(shading,later || null);
        }
        if (props || tint) current.appendChild(style);
        fragment.appendChild(current);
      }
      current.appendChild(node);
    }
  }
  run.replaceWith(fragment);
}

export async function markedWord(report,mode,submission,options={}) {
  const bytes=new Uint8Array(await submission.file.arrayBuffer());
  checkZip(bytes,true);
  const tracking={parts:new Map(),nodes:[]};
  if (readOffice(bytes,'docx',tracking).text!==submission.text) throw new Error('The Word document changed. Run a fresh check.');
  const ranges=highlights(report,mode);
  const protectedParts=new Set([...tracking.parts.entries()].filter(([name])=>/^word\/(header|footer)\d+\.xml$/i.test(name)).map(([,dom])=>dom));
  const runs=new Map();
  const touched=new Set();
  for (const entry of tracking.nodes) {
    if(protectedParts.has(entry.node.ownerDocument))continue;
    const marks=overlapping(ranges,entry.start,entry.end);
    if (!marks.length) continue;
    const run=entry.node.parentElement;
    if (run.localName!=='r' || run.namespaceURI!==W) continue;
    if([...run.children].some(n=>['drawing','pict','object'].includes(n.localName)))continue;
    if (!runs.has(run)) runs.set(run,new Map());
    runs.get(run).set(entry.node,splitText(entry,marks));
    touched.add(run.ownerDocument);
  }
  if (!runs.size && options.allowUnmarked) return bytes;
  if (!runs.size) throw new Error('There are no flagged Word passages to highlight.');
  for (const [run,changes] of runs) markRun(run,changes);
  const entries=unzipSync(bytes);
  for (const [path,dom] of tracking.parts) {
    if (!touched.has(dom)) continue;
    entries[path]=new TextEncoder().encode(new XMLSerializer().serializeToString(dom));
  }
  const output=zipSync(entries,{level:4});
  if (readOffice(output,'docx').text!==submission.text) {
    throw new Error('The document has complex Word fields. Use the original PDF for layout-preserving highlights.');
  }
  return output;
}
