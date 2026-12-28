// Candidate terms start at a token boundary. A shared key alone never scores.
// Only a character-identical run with complete words at BOTH ends qualifies.
const isWord=word=>/^[\p{Script=Arabic}]+$/u.test(word);
function prefix(tokens,i){
 let value='';
 while(value.length<18){
  const t=tokens[i++];
  if(!t||!isWord(t.word))return '';
  value+=t.word;
 }
 return value.slice(0,18);
}
export function addUrduAnchors(index,ts){
 if(!ts.some(t=>isWord(t.word)))return;
 for(let i=0;i<ts.length;i++){
  const key=prefix(ts,i);
  if(key)index.add('#'+key);
 }
 index.urdu=true;
}
export function hasUrduAnchor(index,ts){
 if(!index.urdu)return false;
 for(let i=0;i<ts.length;i++){
  const key=prefix(ts,i);
  if(key&&index.has('#'+key))return true;
 }
 return false;
}
export function matchSpacing(ts,other,allowed,perSource,edited,emit){
 if(!other.some(t=>isWord(t.word)))return;
 const index=new Map();
 for(let j=0;j<other.length;j++){
  const key=prefix(other,j);
  if(!key)continue;
  const starts=index.get(key)||[];
  if(starts.length<6)starts.push(j);
  index.set(key,starts);
 }
 for(let i=0;i<ts.length;i++){
  if(!allowed[i])continue;
  const list=index.get(prefix(ts,i));
  if(!list)continue;
  let best=null;
  for(const at of list){
   let a=i,b=at,l=0,r=0,n=0,changed=false,uncovered=false;
   const unique=new Set();
   while(allowed[a]&&other[b]&&a-i<512){
    const x=ts[a].word,y=other[b].word;
    if(!isWord(x)||!isWord(y))break;
    const step=Math.min(x.length-l,y.length-r);
    if(!step||x.slice(l,l+step)!==y.slice(r,r+step))break;
    if(!perSource[a])uncovered=true;
    l+=step;r+=step;n+=step;
    if(l===x.length){l=0;a++;if(unique.size<5)unique.add(x);}
    if(r===y.length){r=0;b++;}
    if(l||r)changed=true;
    else if(changed&&uncovered&&n>=28&&a-i>=8&&b-at>=7&&unique.size>=5&&(!best||best.end<a)){
      best={start:i,end:a,sourceStart:at,sourceEnd:b};
    }
   }
  }
  if(!best)continue;
  for(let k=i;k<best.end;k++){
    perSource[k]=1;edited[k]|=4;
  }
  emit(best);
  i=best.end-1;
 }
}
