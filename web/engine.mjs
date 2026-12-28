import {matchSpacing} from './urdu-match.mjs?v=1.18.0';
import {auditMatches} from './audit.mjs?v=1.18.0';
export const VERSION = 'pakcheck-match/1.18.0';
export const MAX_WORDS = 150_000;
// Keep the offsets of discretionary hyphenation, including the line break.
const WORD = /[\p{L}\p{Nd}](?:[\p{L}\p{M}\p{Nd}\u200b-\u200f\u2060\ufeff]|\u00ad|[-\u2010][ \t]*\r?\n[ \t]*(?=\p{Ll}))*/gu;
const GRAIN = 5;
const EVIDENCE_LIMIT = 36;
const EXCERPT = 760;

export function normalize(word) {
  return word.normalize('NFKC').toLowerCase()
    .replace(/\u00ad|[-\u2010][ \t]*\r?\n[ \t]*/g,'')
    .replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640\u200b-\u200f\u2060\ufeff]/g, '')
    .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/ه/g,'ہ')
    .replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) - (digit.charCodeAt(0) >= 0x6f0 ? 0x6f0 : 0x660)));
}

const joinedScript=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Khmer}\p{Script=Lao}\p{Script=Myanmar}]/u;
let segmenter;
export function tokenize(text) {
 const out=[];
 for(const part of text.matchAll(WORD)){
  const raw=part[0],offset=part.index;
  if(joinedScript.test(raw)&&typeof Intl.Segmenter==='function'){
   segmenter??=new Intl.Segmenter('und',{granularity:'word'});
   for(const word of segmenter.segment(raw)){
    if(!word.isWordLike)continue;
    const start=offset+word.index;
    out.push({word:normalize(word.segment),start,end:start+word.segment.length});
   }
  }else{
   const word=normalize(raw);
   if(word)out.push({word,start:offset,end:offset+raw.length});
  }
 }
 return out;
}

function sentenceSpans(text) {
  const parts = [];
  let start = 0;
  // Keep punctuation and offsets so a reviewer can inspect the original text.
  for (const match of text.matchAll(/(?:[.!?۔؟]+(?=\s|$)|\n+|\f)/gu)) {
    const end = match.index + match[0].length;
    if (text.slice(start, end).trim()) parts.push([start, end]);
    start = end;
  }
  if (text.slice(start).trim()) parts.push([start, text.length]);
  return parts;
}

// Whole-line headings only. Never rewrite displayed text or move offsets.
export function bibliographyRanges(text){
 const cuts=[];
 let from=null;
 const start=/^(?:references(?: cited)?|list of references|bibliography|works cited|literature cited|reference list|sources cited|bibliographical references|کتابیات|حوالہ(?: جات)?|حوالہجات|حوالے|مراجع|مآخذ|ماخذ|مصادر|(?:فہرست )?(?:حوالہ جات|مصادر|مآخذ|ماخذ|مراجع|کتب)(?: (?:و|اور) (?:حوالہ جات|مصادر|مآخذ|ماخذ|مراجع|کتب|کتابیات|حوالے))+)$/iu;
 const stop=/^(?:appendix|appendices|annex(?:ure)?s?|chapter [\da-z]+|supplement(?:ary material)?|ضمیمہ|ضمائم|باب [\p{L}\d]+)(?:$|[ \-:])/iu;
 for(const line of text.matchAll(/[^\r\n\f]+/gu)){
   if(line[0].length>200)continue;
   const title=normalize(line[0]).replace(/^[ #\t]*(?:[0-9]+(?:\.[0-9]+)*[.)\s:-]+)?/u,'')
     .replace(/[.:۔：\s]+$/u,'').replace(/\s+/gu,' ').trim();
   if(from!==null&&stop.test(title)){cuts.push([from,line.index]);from=null;}
   if(from===null&&start.test(title))from=line.index;
 }
 if(from!==null)cuts.push([from,text.length]);
 return cuts;
}
export function maskBibliography(text){
 const pieces=[];let at=0;
 for(const [a,b] of bibliographyRanges(text)){
  pieces.push(text.slice(at,a),text.slice(a,b).replace(/[^\r\n\f]/g,' '));
  at=b;
 }
 return pieces.join('')+text.slice(at);
}

function cutRanges(text, filters, structure) {
  const cuts = filters.bibliography ? bibliographyRanges(text) : [];
  for (const part of structure || []) {
    if ((filters.references && part.kind === 'footnote') ||
        (filters.cover && part.kind === 'cover') || (filters.toc && part.kind === 'toc')) {
      cuts.push([part.start, part.end]);
    }
  }
  if (filters.references) {
    const bibliography = /^(?:[\s#]*)(?:references|bibliography|works cited|literature cited|مراجع|حوالہ[ \t]*جات|کتابیات|مصادر)(?:[\s:]*)$/imu.exec(text);
    if (bibliography) {
      const following = /^(?:[ \t#]*)(?:appendix(?:\s+\w+)?|annex(?:\s+\w+)?|ضمیمہ(?:\s+\w+)?)[ \t]*$/imu;
      const suffix = text.slice(bibliography.index + bibliography[0].length);
      const end = following.exec(suffix);
      cuts.push([bibliography.index, end ? bibliography.index + bibliography[0].length + end.index : text.length]);
    }
  }
  if (filters.cover && text.indexOf('\f') >= 0) cuts.push([0, text.indexOf('\f')]);
  if (filters.toc) {
    const heading = /^[ \t#]*(?:table of contents|فہرست[ِ ]+(?:مضامین|مندرجات))[ \t]*$/imu.exec(text);
    if (heading) {
      const start = heading.index + heading[0].length;
      const suffix = text.slice(start);
      const end = /\f|\n[ \t#]*(?:abstract|introduction|chapter\s+(?:1|one)|باب\s+(?:اول|اوّل)|خلاصہ)[ \t]*(?:\n|$)/imu.exec(suffix);
      if (end) cuts.push([heading.index, start + end.index]);
    }
  }
  if (filters.quotes) {
    for (const m of text.matchAll(/“[^”\f]+”|‘[^’\f]+’|«[^»\f]+»|"[^"\f]+"/gu)) {
      cuts.push([m.index, m.index + m[0].length]);
    }
  }
  if (filters.cited) {
    for (const [start, end] of sentenceSpans(text)) {
      if (/(?:\([\p{L}][^()]{0,75}\b(?:19|20)\d{2}[a-z]?[^()]{0,25}\)|\[\d{1,4}(?:\s*[,–-]\s*\d{1,4})*\])/u.test(text.slice(start, end))) {
        cuts.push([start, end]);
      }
    }
  }
  return cuts.sort((a, b) => a[0] - b[0]);
}

function eligibleTokens(text, tokens, filters, structure) {
  const eligible = new Uint8Array(tokens.length).fill(1);
  let cursor = 0;
  for (const [start, end] of cutRanges(text, filters, structure)) {
    while (cursor < tokens.length && tokens[cursor].end <= start) cursor++;
    let i = cursor;
    while (i < tokens.length && tokens[i].start < end) eligible[i++] = 0;
  }
  const terms = (filters.terms || []).slice(0, 60).map(term => tokenize(term).map(t => t.word))
    .filter(term => term.length && term.length <= 16);
  for (const term of terms) {
    for (let i = 0; i + term.length <= tokens.length; i++) {
      if (term.every((word, offset) => tokens[i + offset].word === word)) {
        eligible.fill(0, i, i + term.length);
      }
    }
  }
  return eligible;
}

// A suffix automaton indexes every substring of a source. first is a real
// end position in that source, also for cloned states. No repeated prefix is
// discarded. The empty sentinel between alternative excerpts never matches.
function sourceIndex(tokens,withAlternates) {
  const states=[{length:0,link:-1,first:-1,go:new Map()}];
  let last=0;
  for(let i=0;i<tokens.length;i++) {
    const word=tokens[i].word, cur=states.length;
    states.push({length:states[last].length+1,link:0,first:i,go:new Map()});
    let p=last;
    while(p>=0&&!states[p].go.has(word)) {
      states[p].go.set(word,cur);
      p=states[p].link;
    }
    if(p>=0) {
      const q=states[p].go.get(word);
      if(states[p].length+1===states[q].length)states[cur].link=q;
      else {
        const clone=states.length;
        states.push({...states[q],length:states[p].length+1,go:new Map(states[q].go)});
        while(p>=0&&states[p].go.get(word)===q){
          states[p].go.set(word,clone);
          p=states[p].link;
        }
        states[q].link=states[cur].link=clone;
      }
    }
    last=cur;
  }
  if(withAlternates){
    // Suffix links form a tree. Propagate a second, real end position from
    // leaves toward the root. An earlier duplicate can lack a later continuation.
    const children=new Uint32Array(states.length);
    for(let i=1;i<states.length;i++)children[states[i].link]++;
    for(let i=1;i<states.length;i++)if(!children[i]){
      let child=i;
      while(child){
        const parent=states[child].link;
        const t=states[parent],q=states[child];
        t.latest=Math.max(t.latest??t.first,q.latest??q.first);
        if(--children[parent])break;
        child=parent;
      }
    }
  }
  return states;
}

function evidence(text, tokens, start, end, source, other, at, kind, score) {
  const first = tokens[start].start;
  const last = tokens[end - 1].end;
  const sourceFirst = other[at].start;
  const sourceLast = other[at + (end - start) - 1].end;
  return {
    start: first, end: last, sourceStart: sourceFirst, sourceEnd: sourceLast,
    words: end - start, kind, score, ...(source.indexVerified?{indexVerified:true}:{}),
    text: text.slice(first, Math.min(first + EXCERPT, last)),
    sourceText: source.text.slice(sourceFirst, Math.min(sourceFirst + EXCERPT, sourceLast)),
    clipped: last - first > EXCERPT || sourceLast - sourceFirst > EXCERPT
  };
}

function keepBest(items, match) {
  if (items.length < EVIDENCE_LIMIT) items.push(match);
  else {
    let small = 0;
    for (let i = 1; i < items.length; i++) if (items[i].words < items[small].words) small = i;
    if (match.words > items[small].words) items[small] = match;
  }
}

// The source index uses literal normalized words. The coverage bitmap is
// shared between sources, so a token appearing in several sources counts once.
function exactMatch(text, tokens, allowed, source, other, minimum, covered, edited, allowTwo, spacing) {
  const perSource = new Uint8Array(tokens.length);
  const excerpts = [];
  let skippedAnchors = 0;
  const same = tokens.length === other.length && tokens.every((token, i) => token.word === other[i].word);
  let paintedUntil=0;
  function mark(start, at, end) {
    if (end - start < minimum) return;
    const uncovered=Math.max(start,paintedUntil);
    perSource.fill(1, uncovered, end);
    covered.fill(1, uncovered, end);
    paintedUntil=end;
    // Suppress repetitive evidence at the same primary interval.
    if (excerpts.some(match => match.start === tokens[start].start && match.end === tokens[end - 1].end)) return;
    if (excerpts.length >= EVIDENCE_LIMIT && !excerpts.some(match => match.words < end - start)) return;
    keepBest(excerpts, evidence(text, tokens, start, end, source, other, at, 'exact', 1));
  }
  const linked=[];
  // Only literal runs have weight. Each discontinuity represents exactly
  // one substitution, insertion or omission. No crossing of blocked tokens
  // or the empty sentinel separating independent search snippets.
  const shifts=[[1,1],[1,0],[0,1]];
  function joinRuns(end,sourceEnd,length) {
    if(!edited||!allowed[end]||!other[sourceEnd]?.word)return false;
    const left=Math.min(length,12);
    let best;
    function step(at,pos,runs,gaps,total){
      if(!allowed[at]||!other[pos]?.word)return;
      for(const [a,b] of shifts){
        const i=at+a,j=pos+b;
        let n=0;
        while(n<12&&allowed[i+n]&&other[j+n]?.word===tokens[i+n].word)n++;
        if(n<4)continue;
        const next=[...runs,[i,j,n]],words=total+n;
        const edits=[...gaps,a&&b?'replacement':a?'insertion':'omission'];
        const twice=edits.length===2;
        // With two changes require three well-spaced runs and more lexical
        // variety. A simpler alignment takes precedence in the final count.
        const qualifies=twice?words>=15:left>=5&&n>=5&&words>=12;
        if(qualifies&&(!best||words>best.words)&&next.some(r=>r[2]<minimum)){
          const distinct=new Set();
          for(const [k,,count] of next)for(let t=k;t<k+count;t++)distinct.add(tokens[t].word);
          if(distinct.size>=(twice?10:7))best={runs:next,edits,words};
        }
        if(allowTwo&&!twice&&n<12)step(i+n,j+n,next,edits,words);
      }
    }
    step(end,sourceEnd,[[end-left,sourceEnd-left,left]],[],left);
    if(!best)return false;
    const {runs,edits,words}=best;
    const twice=edits.length===2;
    const [i,j,n]=runs.at(-1);
    const start=tokens[end-left].start,finish=tokens[i+n-1].end;
    const p=other[sourceEnd-left].start,q=other[j+n-1].end;
    for(const [k,,count] of runs){
      perSource.fill(1,k,k+count);
      for(let t=k;t<k+count;t++)edited[t]|=twice?2:1;
    }
    const changes=edits.map((mode,index)=>{
      const [l,r,span]=runs[index];
      const a=tokens[l+span],b=other[r+span];
      return {mode,submitted:mode==='omission'?'':text.slice(a.start,a.end).slice(0,62),
        original:mode==='insertion'?'':source.text.slice(b.start,b.end).slice(0,62)};
    });
    keepBest(linked,{changes,kind:twice?'double-edit':'single-edit',mode:edits.join(' + '),start,end:finish,sourceStart:p,sourceEnd:q,
      words,flanks:runs.map(r=>r[2]),text:text.slice(start,Math.min(finish,start+EXCERPT)),
      sourceText:source.text.slice(p,Math.min(q,p+EXCERPT)),clipped:finish-start>EXCERPT||q-p>EXCERPT});
    return true;
  }
  if (same) {
    let start = 0;
    while (start < tokens.length) {
      if (!allowed[start]) { start++; continue; }
      let end = start + 1;
      while (allowed[end]) end++;
      mark(start, start, end);
      start = end;
    }
  } else {
    const states=sourceIndex(other,edited);
    let state=0,length=0;
    // Emit the previous suffix only when it cannot extend. All shorter
    // matching suffixes end at the same word and add no new coverage.
    for(let i=0;i<=tokens.length;i++){
      const word=allowed[i]?tokens[i].word:null;
      if(!word||!states[state].go.has(word)){
        if(length>=minimum)mark(i-length,states[state].first-length+1,i);
        if(edited&&length>=(allowTwo?4:5)){
          const {first,latest}=states[state];
          if(!joinRuns(i,first+1,length)&&latest>first)joinRuns(i,latest+1,length);
        }
        if(!word){state=length=0;continue;}
        while(state&&!states[state].go.has(word)){
          state=states[state].link;
          length=states[state].length;
        }
      }
      const next=states[state].go.get(word);
      if(next!==undefined){state=next;length++;}
    }
  }
  if(!same&&spacing&&edited)matchSpacing(tokens,other,allowed,perSource,edited,hit=>{
    const start=tokens[hit.start].start,end=tokens[hit.end-1].end;
    const p=other[hit.sourceStart].start,q=other[hit.sourceEnd-1].end;
    keepBest(linked,{kind:'urdu-spacing',start,end,words:hit.end-hit.start,sourceStart:p,sourceEnd:q,
     text:text.slice(start,Math.min(end,start+EXCERPT)),sourceText:source.text.slice(p,Math.min(q,p+EXCERPT)),
     clipped:end-start>EXCERPT||q-p>EXCERPT});
  });
  // Display excerpts are bounded. Keep every qualifying interval for the marked copy.
  const ranges = [];
  let count=0;
  for (let i=0; i<perSource.length;) {
    if (!perSource[i]) { i++; continue; }
    const first=i;
    while (perSource[i]) i++;
    count+=i-first;
    ranges.push([tokens[first].start,tokens[i-1].end]);
  }
  return { count, ranges, excerpts, linked, same, skippedAnchors };
}

const STOP = new Set(('a an and are as at be been by can for from had has have in is it its of on or that the their these they this to was were will with would ' +
  'اور کے کا کی پر میں ہے ہیں سے کو بھی اس یہ کہ جو یا نے لیے تھی ہو').split(' '));

function sentences(text, tokens, allowed) {
  const output = [];
  let cursor = 0;
  for (const [start, end] of sentenceSpans(text)) {
    while (cursor < tokens.length && tokens[cursor].start < start) cursor++;
    const first = cursor;
    const counts = new Map();
    while (cursor < tokens.length && tokens[cursor].start < end) {
      const { word } = tokens[cursor];
      if ((!allowed || allowed[cursor]) && !STOP.has(word) && word.length > 1) {
        counts.set(word, (counts.get(word) || 0) + 1);
      }
      cursor++;
    }
    if (cursor - first >= 7 && counts.size >= 4) output.push({ start, end, counts, first, last: cursor });
  }
  return output;
}

function lexicalMatches(text, left, covered, source, right, maxPairs = 160_000) {
  const inverted = new Map();
  for (let i = 0; i < right.length; i++) {
    for (const term of right[i].counts.keys()) {
      if (!inverted.has(term)) inverted.set(term, []);
      inverted.get(term).push(i);
    }
  }
  const count = right.length + 1;
  const idf = term => Math.log(1 + count / (1 + (inverted.get(term)?.length || 0)));
  const weight = (term, freq) => (1 + Math.log(freq)) * idf(term);
  const length = row => Math.sqrt([...row.counts].reduce((sum, [t, f]) => sum + weight(t, f) ** 2, 0));
  const norms = right.map(length);
  const matches = [];
  let tried = 0;
  for (const row of left) {
    if (tried >= maxPairs) break;
    const span = row.last - row.first;
    let confirmed = 0;
    for (let i = row.first; i < row.last; i++) confirmed += covered[i];
    if (confirmed / span >= .6) continue;
    const candidates = new Set();
    for (const term of row.counts.keys()) {
      const list = inverted.get(term);
      if (list && list.length <= 80) for (const j of list) candidates.add(j);
    }
    const norm = length(row);
    let best = null;
    for (const j of candidates) {
      if (++tried > maxPairs) break;
      const other = right[j];
      if (other.counts.size / row.counts.size < 0.4 || row.counts.size / other.counts.size < 0.4) continue;
      let dot = 0, shared = 0;
      for (const [term, freq] of row.counts) {
        const b = other.counts.get(term);
        if (b) { dot += weight(term, freq) * weight(term, b); shared++; }
      }
      const score = dot / (norm * norms[j]);
      if (shared >= 4 && score >= .55 && (!best || score > best.score)) best = { other, score };
    }
    if (best) {
      matches.push({
        kind: 'lexical', start: row.start, end: row.end, words: span, score: Math.min(1, best.score),
        text: text.slice(row.start, Math.min(row.end, row.start + EXCERPT)),
        sourceText: source.text.slice(best.other.start, Math.min(best.other.end, best.other.start + EXCERPT))
      });
    }
    if (matches.length >= 300) break;
  }
  return matches.sort((a, b) => b.score - a.score).slice(0, 8);
}

export function scan(text, sources, filters = {}, structure = [], onStage = () => {}) {
  const tokens = tokenize(text);
  if (!tokens.length) throw new Error('No readable words were found.');
  if (tokens.length > MAX_WORDS) throw new Error('The document exceeds 150,000 words.');
  const minimum = Math.min(100, Math.max(GRAIN, Number(filters.minimum) || 8));
  const allowed = eligibleTokens(text, tokens, filters, structure);
  const considered = allowed.reduce((sum, flag) => sum + flag, 0);
  const covered = new Uint8Array(tokens.length);
  const edited=filters.singleEdit===true&&minimum===8?new Uint8Array(tokens.length):null;
  const found = [];
  let skippedAnchors = 0;
  let searched = 0;
  const applied = [];
  for (const source of sources) {
    if ((filters.sources || []).includes(source.id)) continue;
    onStage({ key: 'compare', done: searched, total: sources.length, name: source.title });
    const other = tokenize(source.text);
    let body=source;
    if(source.extraBodies?.length){
      const texts=[source.text];
      let offset=source.text.length;
      for(const fragment of source.extraBodies){
        const extra=tokenize(fragment);
        if(other.length+extra.length+1>MAX_WORDS)continue;
        // The sentinel cannot match a token from any submission.
        other.push({word:'',start:offset,end:offset+1});
        texts.push(fragment);
        offset++;
        for(const token of extra)other.push({...token,start:token.start+offset,end:token.end+offset});
        offset+=fragment.length;
      }
      body={...source,text:texts.join('\n')};
    }
    if (!other.length) continue;
    if (other.length > MAX_WORDS) throw new Error('A comparison source exceeds 150,000 words.');
    // Archived windows can contribute only uninterrupted exact matches.
    const exact = source.indexVerified
     ? exactMatch(text,tokens,allowed,body,other,Math.max(10,minimum),covered,null,false,false)
     : exactMatch(text, tokens, allowed, body, other, minimum, covered, edited, filters.doubleEdit===true,filters.urduSpacing);
    if(source.indexVerified)exact.same=false;
    skippedAnchors += exact.skippedAnchors;
    searched++;
    const { text: _body, extraBodies: _alt, ...metadata } = source;
    if(exact.count||filters.lexical!==false){
      applied.push({ source: metadata, other:filters.lexical===false?[]:other,body:filters.lexical===false?null:body,...exact });
    }
  }
  let linkedWords=0,twoEditWords=0,spacingWords=0;
  if(edited)for(let i=0;i<edited.length;i++){
    if(edited[i]&&!covered[i]){covered[i]=1;linkedWords++;if(edited[i]&4)spacingWords++;else if(edited[i]===2)twoEditWords++;}
  }
  if (filters.lexical !== false && considered && applied.length) {
    onStage({ key: 'review', done: 0, total: applied.length });
  }
  const leftSentences = filters.lexical === false ? [] : sentences(text, tokens, allowed);
  for (let i = 0; i < applied.length; i++) {
    const row = applied[i];
    const review = leftSentences.length && !row.same && !row.source.indexVerified
      ? lexicalMatches(text, leftSentences, covered, row.body, sentences(row.body.text, row.other))
      : [];
    if (row.count || review.length) {
      found.push({
        ...row.source, exactWords: row.count, percent: considered ? row.count / considered * 100 : null,
        duplicate: row.same, ranges:row.ranges, ...(edited?{linked:row.linked}:{}), exact: row.excerpts.sort((a, b) => a.start - b.start), review
      });
    }
    if (leftSentences.length) onStage({ key: 'review', done: i + 1, total: applied.length });
  }
  found.sort((a,b)=>b.exactWords-a.exactWords);
  if(edited){
    // Assign each highlighted token to its highest-ranked source once.
    // This reconciles overlapping publications with the displayed total.
    const byStart=new Map(tokens.map((t,i)=>[t.start,i]));
    const assigned=new Uint8Array(tokens.length);
    for(const src of found){
      let n=0;
      for(const [left,right] of src.ranges){
        for(let i=byStart.get(left);i<tokens.length&&tokens[i].start<right;i++){
          if(!assigned[i]){assigned[i]=1;n++;}
        }
      }
      src.primaryWords=n;
      src.overlapWords=src.exactWords-n;
    }
  }
  const exactWords = covered.reduce((sum, flag) => sum + flag, 0);
  return {
    audit:auditMatches(text,tokens,covered,applied),
    engine: VERSION, words: tokens.length, considered, exactWords, searched, skippedAnchors,
    ...(edited?{strictWords:exactWords-linkedWords,linkedWords,singleEditWords:linkedWords-twoEditWords-spacingWords,twoEditWords,spacingWords}:{}),
    bundledOnly: searched > 0 && sources.filter(s=>!(filters.sources||[]).includes(s.id)).every(s=>s.bundled===true),
    similarity: considered >= minimum && searched ? exactWords / considered * 100 : null,
    sources: found,
    config: { ...filters, minimum }
  };
}
