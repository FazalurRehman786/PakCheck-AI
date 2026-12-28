// Each source is assigned the same number and color in the viewer and both file types.
const PALETTE = [
  ['#AE2141','#FFC4D0'],['#155DAD','#B7D8FF'],['#047360','#A3EDDB'],
  ['#A44910','#FFD39A'],['#7F3692','#EBC5F7'],['#40579F','#C6CBFF'],
  ['#687316','#E3ED99'],['#A62172','#F9B6DF']
];

export function sourceColor(number) {
  const [ink,tint]=PALETTE[(number-1)%PALETTE.length];
  return {ink,tint};
}

export const aiColor={ink:'#006D7F',tint:'#8BEAF2'};
export const reviewColor={ink:'#885916',tint:'#FFE4AA'};

export function reportPart(report,mode) {
  if (mode===report.mode) return report;
  if (mode==='ai' && report.ai) {
    const {similarity,coverage,...data}=report;
    return {...data,mode,coverage:[],notes:report.documentNotes || []};
  }
  if (mode==='similarity' && report.similarity) {
    const {ai,...data}=report;
    return {...data,mode,notes:(report.notes || []).filter(note=>!note.includes('screening model'))};
  }
  throw new Error('This report does not contain the requested check.');
}

export function matchRanges(source) {
  return source.ranges || (source.exact || []).map(hit=>[hit.start,hit.end]);
}

// Sweep interval boundaries so that overlapping sources get one visual highlight.
// The index still lists the complete total and evidence for each individual source.
export function highlights(report,mode=report.mode) {
  if (mode==='ai') {
    const rows=report.ai?.passages || report.ai?.evidence || [];
    return rows.filter(r=>r.band==='ai_signal' && Number.isInteger(r.start) && r.end>r.start)
      .map(({start,end})=>({start,end,number:0,...aiColor}));
  }
  const events=[];
  for (const [i,source] of (report.similarity?.sources || []).entries()) {
    for (const [start,end] of matchRanges(source)) {
      if (!Number.isInteger(start) || end<=start) continue;
      events.push({at:start,number:i+1,delta:1},{at:end,number:i+1,delta:-1});
    }
  }
  events.sort((a,b)=>a.at-b.at);
  let last=0;
  const active=new Map();
  const result=[];
  for (const event of events) {
    if (active.size && last<event.at) {
      const number=Math.min(...active.keys());
      const prev=result[result.length-1];
      if (prev && prev.number===number && prev.end===last) prev.end=event.at;
      else result.push({start:last,end:event.at,number,...sourceColor(number)});
    }
    const count=(active.get(event.number) || 0)+event.delta;
    if (count) active.set(event.number,count);
    else active.delete(event.number);
    last=event.at;
  }
  return result;
}

// Binary search also handles non-linear document order, such as appended footnotes.
export function overlapping(ranges,start,end) {
  let lo=0, hi=ranges.length;
  while (lo<hi) {
    const mid=(lo+hi)>>>1;
    if (ranges[mid].end<=start) lo=mid+1;
    else hi=mid;
  }
  const found=[];
  while (lo<ranges.length && ranges[lo].start<end) found.push(ranges[lo++]);
  return found;
}

export function sourcePages(source,layout) {
  if (!layout) return [];
  const ranges=matchRanges(source).map(([start,end])=>({start,end})).sort((a,b)=>a.start-b.start);
  return layout.flatMap((page,index)=>overlapping(ranges,page.start,page.end).length?[index+1]:[]);
}

export function limitedScope(match) {
  if (match.considered < match.config?.minimum) return 'short';
  if (!match.searched) return 'none';
  if (match.bundledOnly && !match.exactWords) return 'local';
  return null;
}

export function percentage(value) {
  if (value==null || !Number.isFinite(value)) return '—';
  return value>0 && value<.05 ? '<0.1%' : Number(value.toFixed(1))+'%';
}
