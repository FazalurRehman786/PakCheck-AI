// The checker is served only by the authenticated member site.
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
fetch('https://pakcheck-ai.fazal-ur-reh-4234.chatgpt.site/api/pakcheck/offer',{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'})
 .then(r=>r.ok?r.json():null)
 .then(v=>{if(v&&Number.isSafeInteger(v.price)&&v.price>=0)document.getElementById('price').textContent='PKR '+v.price.toLocaleString('en-US');})
 .catch(()=>{});
