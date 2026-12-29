import {tokenize} from './engine.mjs?v=1.19.0';
import {safeUrl} from './sources.mjs?v=1.19.0';
export function postComparison(link,excerpt){
 const text=String(excerpt||'').trim();
 const raw=String(link||'').trim();
 if(!raw&&!text)return null;
 if(text.length>160000||tokenize(text).length<8)throw Error('Paste at least eight words from the source, or clear both optional fields.');
 const target=safeUrl(raw);
 if(!target||target.length>1900)throw Error('Enter the full public https:// link for the post or page.');
 const url=new URL(target);
 if(url.protocol!=='https:'||url.port||!url.hostname.includes('.')||/\.local$|\.internal$|\.localhost$|^[\d.]+$/.test(url.hostname))
  throw Error('Use a public HTTPS address for the comparison.');
 url.hash='';
 for(const key of [...url.searchParams.keys()]){
   if(/^(utm_|fbclid|gclid|mibextid|ref$)/i.test(key))url.searchParams.delete(key);
   if(/token|password|secret|signature|authkey/i.test(key))throw Error('Use a public link without private credentials.');
 }
 const fb=/(^|\.)facebook\.com$|(^|\.)fb\.watch$|(^|\.)fb\.com$/i.test(url.hostname);
 const title=fb?'Facebook post':url.hostname;
 return {local:true,provided:true,provider:'Supplied excerpt',state:'local comparison',
   sources:[{id:'pasted:'+url.href,title:title+' · supplied text, link unverified',provider:'User-provided text',
     url:url.href,authors:[],text,category:'Supplied excerpt',provided:true}]};
}
