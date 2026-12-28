import {strict as assert} from 'node:assert';
import {readArticle,readFront,pressService} from '../worker/press.mjs';
import {articleLink} from '../worker/lib/press-list.mjs';
import worker from '../worker/index.js';
const url='https://jang.com.pk/news/1303029';
const headline='اردو کی کتابیں اور طلبہ کی تعلیم';
const text='طلبہ نے کتب خانے میں اپنی نئی کتابوں کا مطالعہ شروع کر دیا اور استاد کی بات سنی';
const page='<html><head><title>'+headline+'</title></head><body><div class="detail_view_content"><p>'+text+'</p></div><aside><p>غیر متعلقہ متن</p></aside></body></html>';
const target=articleLink(url);
assert.equal(readArticle(page,target).text,text);
assert.equal(readArticle('<html><title>'+headline+'</title><p>'+text+'</p></html>',target),null);
const feed='<rss version="2.0"><channel><item><title>'+headline+'</title><link>'+url+'</link><description>'+text+'</description></item><item><link>http://127.0.0.1</link><title>'+headline+'</title></item></channel></rss>';
const list=readFront(feed,'jang');
assert.equal(list.length,1);
assert.equal(list[0].text,undefined);
const previous=globalThis.fetch;
let calls=0;
const reply=(o,status=200)=>({o,status});
try{
 globalThis.fetch=async (u,opts)=>{
  calls++;
  assert.equal(opts.redirect,'manual'); assert.equal(opts.credentials,'omit');
  if(u===url)return new Response(page,{headers:{'content-type':'text/html'}});
  return new Response('',{status:302,headers:{location:'https://example.invalid/'}});
 };
 for(const unsafe of ['http://127.0.0.1/private','https://jang.com.pk@other.test/news/123456','https://www.jang.com.pk/news/123456?key=hidden','https://jang.com.pk/private/1234']){
   assert.equal((await pressService({action:'article',url:unsafe},reply)).status,400);
 }
 assert.equal(calls,0);
 assert.equal((await pressService({action:'article',url},reply)).o.item.text,text);
 assert.equal((await pressService({action:'article',url:'https://jang.com.pk/news/1303028'},reply)).status,422);
 assert.equal(calls,2);
 const r=await worker.fetch(new Request('https://app.test/api/pakcheck/press',{method:'POST',headers:{origin:'https://outside.invalid'},body:'{}'}),{DB:{}},{});
 assert.equal(r.status,403);
}finally{globalThis.fetch=previous}
console.log('Verified publisher restrictions, feed parsing, article text, blocked redirects, CORS');
const textEn='A team of experts reviewed several research papers and presented the findings to faculty members.';
const linkEn=articleLink('https://www.dawn.com/news/2054154');
const doc=(heading,content)=>'<html><head><title>'+heading+'</title></head><body>'+content+'</body></html>';
assert.equal(readArticle(doc('Research highlights','<p>'+textEn+'</p>'),linkEn),null);
assert.equal(readArticle(doc('Research highlights','<div class="story__content"><p>'+textEn+'</p><aside><p>Unrelated words</p></aside></div>'),linkEn).text,textEn);
const ban=articleLink('https://www.banuri.edu.pk/readquestion/144209201495/02-05-2021');
const bx='<article class="fq"><div class="fq-text"><p>'+text+'</p></div></article>';
const dated=n=>doc(headline,'<meta property="og:url" content="https://www.banuri.edu.pk/readquestion/'+n+'/02-01-2022">'+bx);
assert.equal(readArticle(dated('144209201495'),ban).text,text);
assert.equal(readArticle(dated('144209201496'),ban),null);
assert.equal((await pressService({action:'catalog',key:'jami',topic:'a private passage'},reply)).status,400);
assert.equal((await pressService({action:'catalog',key:'__proto__'},reply)).status,400);
console.log('Verified English body scope, Banuri question IDs and archive input restrictions');
assert.equal((await pressService({action:'catalogs',items:[{key:'we'},{key:'we'}]},reply)).status,400);
assert.equal((await pressService({action:'catalogs',items:[{key:'we'},{key:'aajEn',topic:'sentences from a submission'}]},reply)).status,400);
assert.equal((await pressService({action:'catalogs',items:[{key:'we'},{key:'aajEn'},{key:'ibc'},{key:'jas'}]},reply)).status,400);
assert.equal((await pressService({action:'catalogs',items:[{key:'__proto__'}]},reply)).status,400);
const oldFetch=globalThis.fetch;
try{
 const urls=[];
 globalThis.fetch=async url=>{
  urls.push(url);
  return new Response('<a href="/news/546179/">'+headline+'</a><a href="/news/330486704/">The weather report from the region</a>',{headers:{'content-type':'text/html'}});
 };
 const output=await pressService({action:'catalogs',items:[{key:'we'},{key:'aajEn'}]},data=>data);
 assert.equal(output.lists.length,2);
 assert.equal(output.lists[0].key,'we');assert.equal(output.lists[1].key,'aajEn');
 assert.deepEqual(urls.sort(),['https://english.aaj.tv/','https://wenews.pk/']);
}finally{globalThis.fetch=oldFetch;}
assert.equal((await worker.fetch(new Request('https://app.test/api/pakcheck/discover',{method:'POST'}),{},{})).status,410);
console.log('Grouped public listings, input validation and retired search endpoint passed');
