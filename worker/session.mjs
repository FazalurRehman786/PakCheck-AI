import {googleAccount} from './access.mjs';

// Netlify can expose only session claims to the server SDK. Those omit
// confirmedAt. Ask the site's Identity service for the verified profile in
// that case. Never infer verification from browser-supplied profile fields.
export async function resolveGoogle(request,context,profile,send=fetch){
 const viewer=googleAccount(profile);
 if(viewer)return viewer;
 const raw=context.cookies?.get('nf_jwt')??request.headers.get('cookie')?.match(/(?:^|;\s*)nf_jwt=([^;]+)/)?.[1];
 if(!raw||raw.length>8192)return null;
 try{
   const token=decodeURIComponent(raw);
   if(!/^[A-Za-z0-9_.-]+$/.test(token))return null;
   const response=await send('https://pakcheck.netlify.app/.netlify/identity/user',{
     method:'GET',redirect:'error',headers:{Authorization:'Bearer '+token,'Cache-Control':'no-cache'},
     signal:AbortSignal.timeout(6000)
   });
   if(!response.ok){console.warn('Profile lookup failed',response.status);return null}
   const user=await response.json();
   if(profile?.id&&user.id!==profile.id)return null;
   const identity=googleAccount({id:user.id,email:user.email,confirmedAt:user.confirmed_at,provider:user.app_metadata?.provider});
   if(!identity)console.warn('Unable to verify profile',{google:user.app_metadata?.provider==='google',confirmed:!!user.confirmed_at});
   return identity;
 }catch{console.warn('Unable to contact Identity');return null}
}
