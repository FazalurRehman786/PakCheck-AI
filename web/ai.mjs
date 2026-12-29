import { tokenize } from './engine.mjs?v=1.19.0';

export const FEATURE_VERSION = 'stylometry-1';
export const MIN_AI_WORDS = 160;
const MODEL_FORMAT = "pakcheck-screening-2";
const FUNCTION = new Set('the and to of a is in that with it for on as was are this by an or at not from have has be their they which but can were these its will one more than should may would some many both each also if so when what where how there only about into over while any other such'.split(' '));
const CONNECTORS = /\b(?:however|moreover|furthermore|therefore|consequently|additionally|nevertheless|overall|in addition|in conclusion|for instance|for example|on the other hand|as a result|in contrast)\b/gi;
const average = list => list.reduce((sum, x) => sum + x, 0) / Math.max(1, list.length);
const sd = list => {
  const center = average(list);
  return Math.sqrt(average(list.map(x => (x - center) ** 2)));
};

export function features(text) {
  const tokens = tokenize(text);
  const words = tokens.map(x => x.word);
  const count = Math.max(1, words.length);
  const freq = new Map();
  const triples = new Set();
  for (let i = 0; i < words.length; i++) {
    const token = words[i];
    freq.set(token, (freq.get(token) || 0) + 1);
    if (i >= 2) triples.add(words.slice(i - 2, i + 1).join(' '));
  }
  const sentenceLengths = text.split(/(?<=[.!?])(?:[)”"']*)\s+|\n+/u)
    .map(sentence => tokenize(sentence).length).filter(Boolean);
  const lengths = words.map(w => w.length);
  const paragraphs = text.split(/\n\s*\n/).filter(part => part.trim());
  const entropy = -[...freq.values()].reduce((sum, f) => sum + (f / count) * Math.log2(f / count), 0);
  const functionRatios = ['the', 'a', 'and', 'of', 'to', 'that', 'with', 'for', 'by', 'which', 'this', 'it', 'as', 'in', 'is', 'are', 'or', 'not', 'was', 'were']
    .map(word => (freq.get(word) || 0) / count);
  const punctuation = [/[,]/g, /[;:]/g, /[–—-]/g, /[!?]/g, /[()[\]]/g, /[“”"’']/g, /\d/g, /[A-Z]/g, /\n/g]
    .map(pattern => (text.match(pattern)?.length || 0) / count);
  return [
    freq.size / count, entropy, average(lengths), sd(lengths),
    [...freq.values()].filter(x => x === 1).length / count,
    Math.max(0, count - 2 - triples.size) / count,
    average(sentenceLengths), sd(sentenceLengths), Math.min(80, Math.max(0, ...sentenceLengths)),
    sentenceLengths.filter(x => x < 8).length / Math.max(1, sentenceLengths.length),
    words.filter(x => x.length >= 8).length / count,
    words.filter(x => FUNCTION.has(x)).length / count,
    (text.match(CONNECTORS)?.length || 0) / count, paragraphs.length / count,
    (text.match(/\b\p{L}+[’'](?:t|s|re|ve|ll|d|m)\b/gu)?.length || 0) / count,
    ...punctuation, ...functionRatios
  ];
}

const sigmoid = x => 1 / (1 + Math.exp(-x));
export function modelScore(model, input) {
  let linear = model.linear.intercept;
  for (let j = 0; j < input.length; j++) {
    linear += model.linear.coefficients[j] * ((input[j] - model.linear.center[j]) / model.linear.scale[j]);
  }
  let boosted = model.boost.base;
  for (const tree of model.boost.trees) {
    let i = 0;
    while (tree[i][0] >= 0) {
      const [feature, threshold, left, right] = tree[i];
      i = Math.fround(input[feature]) <= threshold ? left : right;
    }
    boosted += model.boost.rate * tree[i][1];
  }
  return sigmoid(model.calibration.intercept +
    linear * model.calibration.coefficients[0] + boosted * model.calibration.coefficients[1]);
}

// Use the same normalization for fitting, calibration, and browser inference.
export function prepareProse(text) {
  return text.normalize('NFKC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u00ad\u200b\u200e\u200f\u202a-\u202e\ufeff]/g, ' ')
    .replace(/Hello, users of CMV! This is a footnote from your moderators\.[\s\S]*$/i, '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

export function lexicalText(text) {
  return (text.toLowerCase().replace(/[‘’]/g, "'").match(/[a-z]+(?:'[a-z]+)*/g) || []).join(' ');
}

function lexicalMargin(text, branch) {
  const grams = new Map();
  for (const token of lexicalText(text).split(' ')) {
    const word = ' ' + token + ' ';
    for (let size = 3; size <= 5; size++) {
      if (word.length < size) break;
      for (let i = 0; i <= word.length - size; i++) {
        const gram = word.slice(i,i+size);
        if (Object.prototype.hasOwnProperty.call(branch.terms,gram)) grams.set(gram,(grams.get(gram) || 0)+1);
      }
    }
  }
  let dot=0, norm=0;
  for (const [gram,count] of grams) {
    const [idf,weight]=branch.terms[gram];
    const value=(1+Math.log(count))*idf;
    dot+=value*weight;
    norm+=value*value;
  }
  return branch.intercept + (norm ? dot / Math.sqrt(norm) : 0);
}

export function screeningScore(model, text) {
  const cleaned=prepareProse(text);
  const input=features(cleaned);
  const style=model.style;
  let margin=style.intercept;
  for (let j=0;j<input.length;j++) margin+=style.weights[j]*(input[j]-style.center[j])/style.scale[j];
  const { terms, intercept } = model.lexical;
  const language=lexicalMargin(cleaned,{terms,intercept});
  const prior = Math.min(.9999,Math.max(.0001,modelScore(model.prior,input)));
  const priorMargin=Math.log(prior/(1-prior));
  const [styleWeight,lexicalWeight,priorWeight]=model.combine.weights;
  const base=sigmoid(model.combine.intercept + margin*styleWeight + language*lexicalWeight + priorMargin*priorWeight);
  if(!model.essay)return base;
  // A second, separately fitted branch combines style, word pairs and the
  // earlier model. A document uses this continuous score only to assign bands.
  const b=model.essay;
  const normalized=cleaned.replace(/\s+/g,' ');
  const values=[...features(normalized),Math.log(Math.max(1e-6,base)/Math.max(1e-6,1-base))];
  let total=b.intercept;
  for(let i=0;i<values.length;i++)total+=b.weights[i]*(values[i]-b.center[i])/b.scale[i];
  const words=lexicalText(normalized).split(' '),counts=new Map();
  const add=token=>{if(Object.prototype.hasOwnProperty.call(b.terms,token))counts.set(token,(counts.get(token)||0)+1);};
  for(let i=0;i<words.length;i++){
   add(words[i]);if(i)add(words[i-1]+' '+words[i]);
  }
  let dot=0,norm=0;
  for(const [token,n] of counts){
    const [idf,w]=b.terms[token],v=(1+Math.log(n))*idf;
    dot+=w*v;norm+=v*v;
  }
  const specialist=sigmoid(total+(norm?dot/Math.sqrt(norm):0));
  // Both branches must support a strong signal. Send disagreements to
  // the inconclusive band. Do not infer human authorship from a low score.
  if(specialist>=model.thresholds.high&&base<model.essay.confirm)return .5;
  if(specialist<=model.thresholds.low&&base>.5)return .5;
  return specialist;
}

const referenceHeading=/^[ \t#]*(?:references|bibliography|works cited|literature cited|حوالہ[ \t]*جات|کتابیات|مراجع)[ \t:]*$/imu;
// Build continuous prose sections before inference. Keep original offsets so
// that a page footer, heading or Word table never gets a neighbouring score.
export function blocks(text,tokens=tokenize(text),structure=[],format='text') {
  const result=[];
  const boundary=referenceHeading.exec(text)?.index ?? text.length;
  const breaks=structure.filter(p=>p.kind!=='paragraph').map(p=>[p.start,p.end]);
  for (const match of text.matchAll(/\f/g)) breaks.push([match.index,match.index+1]);
  if (format==='pdf') {
    for (const match of text.matchAll(/[^\n\f]+/gu)) {
      const line=match[0].trim();
      if (!line) continue;
      const short=line.length<=80 && line.split(/\s+/u).length<=7;
      if (/^(?:https?:\/\/|doi\s*:|www\.|(?:page\s+)?\d+\s*(?:of|\/)\s*\d+$)/i.test(line)
          || /\bpage\s+\d+\b/i.test(line) && line.length<=90
          || (line.length<120 && /^[^a-z]*[A-Z]{3}[^a-z]*$/.test(line))
          || (short && /^[\dA-Z]/.test(line) && !/[.!?,;:"')\]]$/.test(line))) {
        breaks.push([match.index,match.index+match[0].length]);
      }
    }
  }
  breaks.sort((a,b)=>a[0]-b[0]);
  breaks.push([boundary,boundary]);
  let index=0;
  function consume(end) {
    let first=index;
    while (index<tokens.length && tokens[index].start<end) index++;
    while (index-first>=MIN_AI_WORDS) {
      let stop=index;
      if (index-first>365) {
        const upper=Math.min(index-MIN_AI_WORDS,first+330);
        stop=Math.min(first+280,upper);
        let cost=Infinity;
        for (let j=first+MIN_AI_WORDS;j<=upper;j++) {
          const between=text.slice(tokens[j-1].end,tokens[j].start);
          if (!/[.!?]|\n\s*\n/.test(between)) continue;
          const distance=Math.abs(j-first-280)-(/\n\s*\n/.test(between)?30:0);
          if (distance<cost) {cost=distance;stop=j;}
        }
      }
      const start=tokens[first].start;
      const finish=stop===index?end:tokens[stop].start;
      const last=tokens[stop-1].end;
      const punctuation=text.slice(last,finish).match(/^[.!?,;:’”'")\]]*/u)[0];
      result.push({start,end:last+punctuation.length,words:stop-first});
      first=stop;
    }
  }
  for (const [start,end] of breaks) {
    consume(Math.min(start,boundary));
    if (start>=boundary) break;
    while (index<tokens.length && tokens[index].start<end) index++;
  }
  return result;
}

export function supportsScreening(text, pretokenized = tokenize(text)) {
  const letters = text.match(/\p{L}/gu)?.length || 0;
  const latin = text.match(/\p{Script=Latin}/gu)?.length || 0;
  return letters>0 && latin/letters>=.94 && pretokenized.filter(x=>FUNCTION.has(x.word)).length >= 15;
}

export function detectAI(text, model, onStage = () => {},options={}) {
  const words=tokenize(text);
  const arabic=text.match(/\p{Script=Arabic}/gu)?.length || 0;
  const letters=text.match(/\p{L}/gu)?.length || 0;
  const minimum=Math.max(300,options.minimumProse||0);
  const base={minimumProse:minimum,format:MODEL_FORMAT, model:model?.version || null, evidence:[], blocks:0, screenedWords:0};
  if (letters && arabic/letters>.1) {
    return {...base,status:'unsupported_language',reason:'The experimental screening model supports English prose. Urdu and Arabic-script passages need human review.'};
  }
  const sections=blocks(text,words,options.structure,options.format);
  if (!sections.length) {
    return {...base,status:'insufficient',reason:'At least '+minimum+' readable words of English body text are required.'};
  }
  if (model?.format!==MODEL_FORMAT || !model.validation?.essay_test || !model.thresholds || !model.prior) {
    return {...base,status:'model_unavailable',reason:'The screening model could not be loaded. Reopen the updated app and run the check again.'};
  }
  const results=[];
  const limit=sections.length;
  for (let i=0;i<limit;i++) {
    const section=sections[i];
    const raw=text.slice(section.start,section.end);
    const excerpt=options.format==='pdf'?raw.replace(/[-\u2010][ \t]*\r?\n[ \t]*(?=\p{Ll})/gu,'').replace(/[ \t]*\r?\n[ \t]*/g,' '):raw;
    if (supportsScreening(excerpt)) {
      const score=screeningScore(model,excerpt);
      const band=score>=model.thresholds.high?'ai_signal':score<=model.thresholds.low?'low_signal':'uncertain';
      const clipped=excerpt.length>650;
      const preview=clipped ? excerpt.slice(0,650).replace(/\s+\S*$/u,'') + ' …' : excerpt;
      results.push({...section,band,text:preview});
    }
    onStage({key:'ai',done:i+1,total:limit});
  }
  if (!results.length) {
    return {...base,status:'unsupported_language',reason:'The extracted text did not contain enough recognizable English prose.'};
  }
  const flagged=results.filter(section=>section.band==='ai_signal').length;
  const low=results.filter(section=>section.band==='low_signal').length;
  const category=flagged && low?'mixed_signals':flagged>=Math.ceil(results.length/2)?'ai_signal':
    flagged?'uncertain':low===results.length?'low_signal':'uncertain';
  const screenedWords=results.reduce((sum,row)=>sum+row.words,0);
  if(screenedWords<minimum)return {...base,status:'insufficient',reason:'At least '+minimum+' qualifying English words are needed.'};
  return {...base,status:'screened',classification:category,blocks:results.length,
    screenedWords,unscreenedWords:words.length-screenedWords,segmentation:'continuous-prose-1',
    flaggedWords:results.reduce((count,row)=>count+(row.band==='ai_signal'?row.words:0),0),
    flaggedPassages:flagged,
    passages:results.map(({start,end,words,band})=>({start,end,words,band})),
    evidence:[...results.filter(row=>row.band==='ai_signal'),...results.filter(row=>row.band!=='ai_signal')]
      .slice(0,18).sort((a,b)=>a.start-b.start),
    validation:model.validation.essay_test, sampled:sections.length>limit,
    reason:category==='mixed_signals'
      ? 'Different passages received different screening signals. Review the passages individually.'
      : category==='ai_signal'
      ? 'The model found AI-like patterns in the screened English passages. Human writing can produce these patterns.'
      : category==='low_signal'
        ? 'The model found no strong AI-like pattern in the screened passages. Generated or edited text can still pass this check.'
        : 'The model could not distinguish the screened prose reliably. Review the writing context and source evidence.'};
}
