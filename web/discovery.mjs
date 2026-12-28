import { tokenize } from './engine.mjs?v=1.18.0';

const BOILERPLATE = /^(?:references|bibliography|works cited|literature cited|حوالہ[ \t]*جات|کتابیات|مراجع)[ \t:]*$/imu;
const COMMON = new Set('the a an in on at to for of from or and but that this is was are were as it with by which these those their can may be has have had will also may would authors study results paper research fig figure'.split(' '));
export const MAX_PHRASES = 8;
const WORDS_PER_PHRASE = 8;
const MAX_PHRASE_LENGTH = 112;

export function cleanPhrase(text) {
  const words=tokenize(String(text)).map(word=>word.word);
  return words.length>=5 && words.length<=12 && words.join(' ').length<=MAX_PHRASE_LENGTH ? words.join(' ') : null;
}

export function suggestPhrases(text,capacity=MAX_PHRASES) {
  capacity=Math.max(1, Math.min(24,capacity|0));
  const limit = BOILERPLATE.exec(text)?.index ?? text.length;
  const tokens=tokenize(text.slice(0,limit));
  if (tokens.length<5) return [];
  if (tokens.length<WORDS_PER_PHRASE) {
    const phrase=cleanPhrase(text.slice(0,limit));
    return phrase?[phrase]:[];
  }
  const words=tokens.map(token=>token.word);
  const freq=new Map();
  for (const word of words) freq.set(word,(freq.get(word)||0)+1);
  const candidates=[];
  const length=words.length-WORDS_PER_PHRASE+1;
  for (let first=0;first<length;first+=Math.max(1,Math.ceil(length/11_000))) {
    const last=first+WORDS_PER_PHRASE-1;
    const block=words.slice(first,last+1);
    const phrase=block.join(' ');
    if (phrase.length>MAX_PHRASE_LENGTH) continue;
    const raw=text.slice(tokens[first].start,tokens[last].end);
    if (/[?!.؛؟۔…\f\[\]@/:<>{}]|\n\s*\n/u.test(raw)) continue;
    // A new heading, a capitalized byline and a URL are poor sentence continuations.
    if (/\n[ \t]*(?:\p{Lu}|https?:)/u.test(raw) || /\d{5}/.test(raw)) continue;
    if (/\n/u.test(raw) && /\p{Script=Latin}/u.test(raw) && /\p{Script=Arabic}/u.test(raw)) continue;
    const distinctive=block.filter(word=>word.length>=4 && !COMMON.has(word) && /\p{L}/u.test(word));
    const inUrdu=/\p{Script=Arabic}/u.test(raw);
    if (distinctive.length<(inUrdu?1:3)) continue;
    const preceding=text.slice(Math.max(0,tokens[first].start-4),tokens[first].start);
    const opening=(!first || /(?:[.?!۔؟]|\n)\s*$/u.test(preceding)) && /^\p{Lu}/u.test(raw);
    const rarity=distinctive.reduce((acc,word)=>acc+Math.log(1+(word.length-2)/(freq.get(word)||1)),0)
      +(opening?2:0);
    candidates.push({first,phrase,rarity});
  }
  candidates.sort((a,b)=>b.rarity-a.rarity || a.first-b.first);
  const selected=[];
  const spacing=Math.max(WORDS_PER_PHRASE,Math.floor(length/(capacity*2)));
  // Choose the best local phrase per region before filling any unused slots.
  const regions=new Set();
  for (const candidate of candidates) {
    const region=Math.floor(capacity*candidate.first/length);
    if (regions.has(region) || selected.some(x=>x.phrase===candidate.phrase || Math.abs(x.first-candidate.first)<WORDS_PER_PHRASE)) continue;
    regions.add(region);
    selected.push(candidate);
  }
  for (const gap of [spacing,WORDS_PER_PHRASE]) {
    for (const candidate of candidates) {
      if (selected.length>=capacity) break;
      if (selected.some(other=>Math.abs(other.first-candidate.first)<gap || other.phrase===candidate.phrase)) continue;
      selected.push(candidate);
    }
  }
  return selected.sort((a,b)=>a.first-b.first).map(row=>row.phrase);
}
