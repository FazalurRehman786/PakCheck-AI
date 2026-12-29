import {build} from 'esbuild';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const read=p=>fs.readFileSync(p,'utf8');
const write=(p,s)=>fs.writeFileSync(p,s);
const client='public/';
for(const dir of [client,'private']){fs.rmSync(dir,{force:true,recursive:true});fs.mkdirSync(dir,{recursive:true})}
for(const [n,sz,oid] of JSON.parse(read('orig-hashes.json'))){
 const b=fs.readFileSync('orig/'+n);assert.equal(b.length,sz,n);
 assert.equal(createHash('sha1').update('blob '+sz+'\0').update(b).digest('hex'),oid,n);
}
const files=JSON.parse(read('orig/sw.js').match(/const paths=(\[.*?\]);/)[1]).map(s=>s.split('?')[0]);
for(const s of [...files,'THIRD_PARTY_NOTICES.txt'])if(!['index.html','pakcheck-a7657512f524.js'].includes(s))fs.copyFileSync('orig/'+s,client+s);
for(const file of ['membership.css','header.css'])fs.copyFileSync('member/'+file,client+file);
function once(s,a,b){assert.equal(s.split(a).length,2,a);return s.replace(a,()=>b)}
let code=read('orig/pakcheck-a7657512f524.js');
for(const [path,sym] of [['press','rW'],['v1','dW']]){
 code=once(code,'https://pakcheck-ai.fazal-ur-reh-4234.chatgpt.site/api/pakcheck/'+path,'/api/pakcheck/'+path);
 const i=code.indexOf('fetch('+sym+',{');
 assert(i>=0);let segment=code.slice(i,code.indexOf('signal:',i));
 code=once(code,segment,once(once(segment,'credentials:"omit"','credentials:"same-origin"'),'referrerPolicy:"no-referrer"','referrerPolicy:"same-origin"'));
}
code=once(code,'async function HD(e,u=null,t=null){if(!e||qe)return;',`async function HD(e,u=null,t=null){if(!e||qe)return;
try{const res=await fetch('/api/account',{cache:'no-store'});if(!res.ok||!(await res.json()).pro)throw Error()}catch{location.replace('/membership');return}`);
code=once(code,';"serviceWorker"in navigator&&!window.PakNative&&navigator.serviceWorker.register("./sw.js").catch(()=>{});',';');
write('private/checker.js',code);
let html=read('orig/index.html').replace(/  <link rel="canonical".*\n/,'').replaceAll('https://pakcheck-ai.fazal-ur-reh-4234.chatgpt.site ','');
html=once(html,'</head>','<link rel="stylesheet" href="/header.css"></head>');
html=once(html,'<button type="button" id="new-file"','<a id="adminLink" href="/admin" hidden>Admin</a><a href="/membership" id="accountLink">My account</a><button type="button" id="new-file"');
html=once(html,'<script type="module" src="./pakcheck-a7657512f524.js">','<script type="module" src="/header.js"></script><script type="module" src="/checker.js">');
html=html.replace(/<a href="https:\/\/github.com[^"]*apk">[^<]*<\/a>/g,'');
write('private/check.html',html);
const template=read('member/membership.html');
const membership=template.replace(/  <form id="redeemForm"[\s\S]*?<\/form>/,'');
const redeem=template.replace('<title>Membership','<title>Redeem code')
 .replace('<body>','<body class="code-only">')
 .replace(/<section aria-labelledby="plan-heading"[\s\S]*?<\/section>/,'')
 .replace(/  <a class="action primary" id="openCode"[^\n]*\n/,'')
 .replace('Redeem a code','PakCheck Pro · One month');
const admin=template.replace('<title>Membership','<title>Admin dashboard')
 .replace(/<div class="plans"[\s\S]*?<div id="dashboard"/,'<div id="dashboard"');
assert(!/Stripe|id="subscribe"|id="openCode"/.test(redeem));
assert(redeem.includes('id="redeemForm"')&&!membership.includes('id="redeemForm"'));
for(const [file,s] of Object.entries({index:membership,admin,redeem,membership})){
 assert(!/chatgpt|free account|free check/i.test(s));
 write(client+file+'.html',s);
}
await build({entryPoints:['member/membership.js','member/header.js'],outdir:'public',bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,legalComments:'inline'});
