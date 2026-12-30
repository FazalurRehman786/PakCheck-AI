import {getUser} from '@netlify/identity';
let timer;
async function verify(){
 try{
   await getUser();
   const r=await fetch('/api/account',{cache:'no-store'});const a=await r.json();
   if(!r.ok&&r.status!==401&&r.status!==403)throw Error();
   if(!r.ok||!a.pro){location.replace('/membership');return}
   document.getElementById('adminLink').hidden=!a.issuer;
   if(a.issuer&&document.documentElement.dataset.pcOwner!=='yes'){
    document.documentElement.dataset.pcOwner='yes';
    window.dispatchEvent(new Event('pc-owner'));
   }
   clearTimeout(timer);timer=setTimeout(verify,Math.max(500,Math.min(300000,a.expires*1000-Date.now()+200)));
 }catch{
   // A transient outage must not discard an open check. Starting a new
   // check and generating a PDF still require fresh server authorization.
   clearTimeout(timer);timer=setTimeout(verify,15000);
 }
}
window.addEventListener('pageshow',verify);
window.addEventListener('focus',verify);
