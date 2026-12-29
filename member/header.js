import {getUser} from '@netlify/identity';
let timer;
async function verify(){
 try{
   await getUser();
   const r=await fetch('/api/account',{cache:'no-store'});const a=await r.json();
   if(!r.ok||!a.pro)throw Error();
   document.getElementById('adminLink').hidden=!a.issuer;
   clearTimeout(timer);timer=setTimeout(verify,Math.max(500,Math.min(300000,a.expires*1000-Date.now()+200)));
 }catch{location.replace('/membership')}
}
window.addEventListener('pageshow',verify);
window.addEventListener('focus',verify);
