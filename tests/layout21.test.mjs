import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hnRecords,lemmyRecords,tagRecords,socialTopics,webRecords,urduPostRecords,englishOutlets,scheduleWorldwide} from '../web/world.mjs';
import {sourceKind} from '../web/audit.mjs';
import {publicQueries} from '../web/academic.mjs';
import {postComparison} from '../web/post-input.mjs';
import {compare} from '../web/instructor-engine.mjs';
import {appendOriginal} from '../web/pdf-markup.mjs';
import {PDFDocument,PDFName} from '../web/assets/vendor/pdf-export.mjs';

const line='Every meter in our workshop indicates the same amount of current';
test('additional search terms respect selection and omit personal fields',()=>{
 const text='Student ID: 123456 Unknown Topic\nMy own address secret private somebody@example.org\nForest cover is increasing as forest cover regenerates. #TreeCare';
 const q=publicQueries(text,{includeNotes:true,urduOutlets:true});
 assert.equal(q.social.topics[0],'forest cover');
 assert.deepEqual(q.social.tags,['treecare']);
 assert.doesNotMatch(JSON.stringify(q.social),/private|secret|address|unknown|somebody|123456/);
 assert.equal(publicQueries(text).social,undefined);
});
test('public posts are attributed, exclude sensitive or deleted records and retain no HTML',()=>{
 const row={objectID:'7',author:'Test',comment_text:'<p>'+line+'</p>',created_at:'2019-03-01'};
 const comments=hnRecords({hits:[row,{...row,deleted:true},{...row,objectID:'?'}]});
 assert.equal(comments.sources.length,1);assert.equal(comments.sources[0].text,line);
 assert.equal(sourceKind(comments.sources[0]),'social');
 const post={name:'Test',ap_id:'https://example.org/post/7',body:line};
 assert.equal(lemmyRecords({posts:[{post},{post:{...post,nsfw:true}},{post:{...post,deleted:true}},{post,community:{visibility:'Private'}}]}).sources.length,1);
 const status={id:'12',visibility:'public',account:{acct:'test'},url:'https://example.org/12',content:line,created_at:'2014-12-31'};
 assert.equal(tagRecords([status,{...status,visibility:'unlisted'},{...status,sensitive:true}]).sources.length,1);
});
test('an indexed Facebook excerpt requires an actual Facebook hostname',()=>{
 const row={title:'Facebook',content:line,url:'https://facebook.com.example.org/test'};
 const docs=webRecords({results:[row,{...row,url:'https://www.facebook.com/test/posts/7?fbclid=test'}]});
 assert.equal(docs.sources[0].provider,'Mwmbl');assert.equal(docs.sources[1].provider,'Facebook via Mwmbl');
 assert.equal(docs.sources[1].url,'https://www.facebook.com/test/posts/7');
 assert.equal(sourceKind(docs.sources[1]),'social');
});
test('supplied material is optional, cleaned and counted only once with a live match',()=>{
 assert.equal(postComparison('',''),null);
 assert.throws(()=>postComparison('https://www.facebook.com/','test'));
 for(const url of ['https://127.0.0.1/file','javascript:alert(1)','https://example.org/?token=x','https://localhost/file'])assert.throws(()=>postComparison(url,line));
 const supplied=postComparison('https://www.facebook.com/example/posts/7?fbclid=x',line);
 assert(supplied.local&&supplied.provided);
 assert.match(supplied.sources[0].title,/link unverified/);
 assert.equal(sourceKind(supplied.sources[0]),'excerpt');
 const web=hnRecords({hits:[{objectID:'12',comment_text:line}]});
 const sim=compare(line,[],[web,supplied]);
 assert.equal(sim.sources.length,2);assert.equal(sim.exactWords,line.split(' ').length);
 assert.equal(sim.similarity,100);
});
test('only allowlisted WordPress sites and public article bodies are accepted',()=>{
 const host=Object.keys(englishOutlets)[0];
 const article={link:'https://'+host+'/test',id:1,content:{rendered:line},title:{rendered:'Test'}};
 assert.equal(urduPostRecords(host,[article,{...article,content:{protected:true,rendered:line}},{...article,link:'https://example.org/test'}]).sources.length,1);
 assert.throws(()=>urduPostRecords('bad.invalid',[article]));
 const providers=[];
 scheduleWorldwide(name=>providers.push(name),[line.toLowerCase()],true,[],socialTopics(line));
 for(const name of ['Hacker News','Lemmy','mastodon.social','mastodon.online',...Object.values(englishOutlets)])assert(providers.includes(name),name);
 assert(!providers.includes('Facebook'));
 const home=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
 for(const host of ['hn.algolia.com','mastodon.online','lemmy.world',...Object.keys(englishOutlets)])assert(home.includes('https://'+host));
});
test('PDF artwork survives without active annotations, actions or a second header',async()=>{
 const source=await PDFDocument.create(),p=source.addPage([612,792]),c=source.context;
 const art=c.register(c.flateStream('0 .4 .3 rg 0 0 20 20 re f',{Type:'XObject',Subtype:'Form',BBox:[0,0,20,20]}));
 const seal=c.register(c.obj({Type:'Annot',Subtype:'Stamp',Rect:[12,750,32,770],F:4,AP:{N:art}}));
 const hidden=c.register(c.obj({Type:'Annot',Subtype:'Stamp',Rect:[32,750,52,770],F:2,AP:{N:art}}));
 p.node.set(PDFName.of('Annots'),c.obj([seal,hidden]));
 const out=await PDFDocument.create();
 const pages=await appendOriginal(out,{instructor:true,mode:'ai',ai:{}},{file:new Blob([await source.save()]),layout:[{start:0,end:0}],text:''});
 assert.equal(pages.length,1);
 const page=pages[0];assert.equal(page.node.has(PDFName.of('Annots')),false);
 assert.equal(page.node.Resources().lookup(PDFName.of('XObject')).keys().length,1);
 assert.deepEqual(page.getSize(),{width:612,height:792});
});
