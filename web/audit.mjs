export const KINDS=['web','publication','social','file','excerpt'];
export const kindNames={en:['Internet sources','Publications','Social posts','Comparison files','Supplied excerpts'],
  ur:['انٹرنیٹ','مطبوعات','سوشل میڈیا','موازنے کی فائلیں','فراہم کردہ اقتباسات']};
export const groupNames={en:['Not Cited or Quoted','Missing Quotations','Missing Citation','Cited and Quoted'],
  ur:['اقتباس یا حوالہ نہیں ملا','صرف حوالہ','صرف اقتباس','اقتباس اور حوالہ دونوں']};
export const GROUP_COLORS=['#C6264A','#C1570D','#906300','#087362'];
export function sourceKind(s) {
  const cat=(s.category||'')+' '+(s.provider||'');
  if (/user-provided|supplied excerpt/i.test(cat))return 'excerpt';
  if (/private comparison|comparison file/i.test(cat))return 'file';
  if (/social|Mastodon|Bluesky|Hacker News|Facebook|Lemmy/i.test(cat))return 'social';
  if (s.category==='Public web article')return 'web';
  if (s.doi||/article|journal|PLOS|PubMed|publication|preprint|conference/i.test(cat))return 'publication';
  return s.url||/website|wiki|stack exchange/i.test(cat)?'web':'file';
}
export function auditMatches(text,tokens,covered,applied) {
  const types=new Map();
  for (const row of applied) {
    const key=sourceKind(row.source);
    if(!types.has(key))types.set(key,{key,documents:0,seen:new Uint8Array(tokens.length)});
    const group=types.get(key);
    group.documents++;
    let i=0;
    for(const [start,end] of row.ranges) {
      while(i<tokens.length&&tokens[i].end<=start)i++;
      while(i<tokens.length&&tokens[i].start<end)group.seen[i++]=1;
    }
  }
  const categories=[...types.values()].map(({key,documents,seen})=>({key,documents,words:seen.reduce((a,b)=>a+b,0)}));
  const state=new Uint8Array(tokens.length);
  const flags={mixedAlphabetWords:0,hiddenSeparators:(text.match(/[\u200B\u2060\uFEFF]/gu)||[]).length};
  for(const token of tokens){
    const word=text.slice(token.start,token.end);
    if(/\p{Script=Latin}/u.test(word)&&/[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(word))flags.mixedAlphabetWords++;
  }
  function paint(pattern,mask,near=false) {
    let cursor=0;
    for (const m of text.matchAll(pattern)) {
      let a=m.index,b=m.index+m[0].length;
      if(near) {
        const before=text.slice(Math.max(0,a-160),a), after=text.slice(b,b+120);
        const stop=/[.!?۔؟]\s+(?=[\p{Lu}\p{Script=Arabic}])|\n\s*\n|\f/gu;
        const prior=Array.from(before.matchAll(stop)).at(-1),next=after.search(stop);
        a-=before.length-(prior?prior.index+prior[0].length:0);
        b+=next===-1?after.length:next;
      }
      while(cursor<tokens.length&&tokens[cursor].end<=a)cursor++;
      for(let i=cursor;i<tokens.length&&tokens[i].start<b;i++)if(covered[i])state[i]|=mask;
    }
  }
  paint(/“[^”\f]+”|‘[^’\f]+’|«[^»\f]+»|"[^"\f]+"/gu,2);
  paint(/\([\p{L}][^()\f]{0,85}(?:18|19|20)\d{2}[a-z]?[^()\f]{0,28}\)|\[(?:\d{1,4}\s*[,–-]?\s*){1,10}\]|\b[\p{Lu}][\p{L}'’-]+(?:\s+et al\.?)?\s*\((?:19|20)\d{2}[a-z]?\)|\b10\.\d{4,9}\/[a-zA-Z0-9._\-/:]+|https?:\/\/[^\s]+/gu,1,true);
  const groups=['plain','citation','quotation','both'].map(key=>({key,words:0,runs:0}));
  for(let i=0;i<tokens.length;){
    if(!covered[i]){i++;continue;}
    const start=i;
    let marker=state[i];
    while(i<tokens.length&&covered[i]&&(state[i]&2)===(marker&2)
      &&(i===start||!/\f|\n\s*\n/.test(text.slice(tokens[i-1].end,tokens[i].start))))marker|=state[i++];
    groups[marker].runs++;groups[marker].words+=i-start;
  }
  return {flags,groups,categories};
}
export function screenSummary(ai) {
  if(ai?.status!=='screened'||!ai.screenedWords||!Array.isArray(ai.passages))return null;
  const rows=['ai_signal','uncertain','low_signal'].map(band=>{
    const selected=ai.passages.filter(p=>p.band===band);
    return {band,blocks:selected.length,words:selected.reduce((n,p)=>n+p.words,0)};
  });
  if(rows.reduce((n,r)=>n+r.words,0)!==ai.screenedWords||rows[0].words!==ai.flaggedWords)return null;
  // No headline 0% when at least one passage is undecided. A missed
  // generation cannot be distinguished from low-signal human text.
  const unresolved=!rows[0].words&&rows[1].words>0;
  return {rows,rate:unresolved?null:100*rows[0].words/ai.screenedWords};
}
