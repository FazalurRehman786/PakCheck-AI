// Index only lawfully obtained public articles. No body text is distributed.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {readArticle} from '../worker/press.mjs';
import {articleLink,pressKeys,proofWidth,lookupCode} from '../worker/lib/press-list.mjs';
import {tokenize} from '../worker/lib/engine.mjs';
const [dir,dest,observed,studies]=process.argv.slice(2);
if(observed&&!/^20\d\d-\d\d-\d\d$/.test(observed))throw Error('Use an ISO retrieval date');
function archive(data,stride=1){
 const words=tokenize(data.text).map(t=>t.word);
 const n=Math.floor((words.length-proofWidth)/stride)+1;
 if(n<1)return;
 const bytes=Buffer.alloc(n*36);
 for(let i=0;i<n;i++){
  const value=words.slice(i*stride,i*stride+proofWidth).join(' ');
  bytes.writeUInt32LE(lookupCode(value),i*36);
  createHash('sha256').update(value,'utf8').digest().copy(bytes,i*36+4);
 }
 return {title:data.title,authors:data.authors,year:data.year,stride,observed,windows:bytes.toString('base64')};
}
const rows=[],seen=new Set(),counts={};
for(const f of readdirSync(dir).sort().filter(n=>n.endsWith('.url'))){
 const link=articleLink(readFileSync(dir+'/'+f,'utf8').trim());
 if(!link||seen.has(link.url))continue;
 const raw=readFileSync(dir+'/'+f.slice(0,-4)+'.html','utf8');
 const data=readArticle(raw,link);
 if(!data)continue;
 const marks=[...pressKeys(tokenize(data.text),6)];
 if(!marks.length)continue;
 const bytes=Buffer.alloc(marks.length*4);marks.forEach((n,i)=>bytes.writeUInt32LE(n,i*4));
 const record=[link.url,bytes.toString('base64')];
 if(observed)record.push(archive(data));
 rows.push(record);seen.add(link.url);
 counts[link.key]=(counts[link.key]||0)+1;
}
// Optionally supply approved journal main texts, without abstracts or reference lists.
if(studies&&observed)for(const f of readdirSync(studies).filter(n=>n.endsWith('.json')).sort()){
 const data=JSON.parse(readFileSync(studies+'/'+f,'utf8'));
 const link=articleLink(data.url);
 if(!['pjms','sas'].includes(link?.key)||seen.has(link.url)||!data.title||!data.text)continue;
 const marks=[...pressKeys(tokenize(data.text),8)];
 const bytes=Buffer.alloc(marks.length*4);marks.forEach((n,i)=>bytes.writeUInt32LE(n,i*4));
 rows.push([link.url,bytes.toString('base64'),archive(data,5)]);
 counts[link.key]=(counts[link.key]||0)+1;seen.add(link.url);
}
if(!rows.length)throw Error('No article text was retrieved.');
writeFileSync(dest,gzipSync(JSON.stringify(rows),{level:9,mtime:0}));
console.log(rows.length,counts);
