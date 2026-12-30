import {getUser} from '@netlify/identity';
import {getStore} from '@netlify/blobs';
import {readFile} from 'node:fs/promises';
import {serve} from '../../worker/index.js';
import {resolveGoogle} from '../../worker/session.mjs';
import {blobDB} from '../../worker/store.mjs';
export const config={path:['/check','/checker.js','/api/*']};
export default async function portal(request,context){
 const url=new URL(request.url);
 const payment=url.pathname==='/api/stripe/webhook';
 const viewer=payment?null:await resolveGoogle(request,context,await getUser());
 const env={viewer,PUBLIC_ORIGIN:process.env.URL,PAKCHECK_WHATSAPP:'923010810571',
  getProtected:path=>readFile(path==='/check'?'private/check.html':'private/checker.js'),
  STRIPE_WEBHOOK_SECRET:process.env.STRIPE_WEBHOOK_SECRET,STRIPE_PRICE_ID:process.env.STRIPE_PRICE_ID,
  STRIPE_SECRET_KEY:process.env.STRIPE_SECRET_KEY,STRIPE_MODE:process.env.STRIPE_MODE};
 let db;
 Object.defineProperty(env,'reportStore',{get(){return getStore({name:'pakcheck-reports',consistency:'strong'})}});
 Object.defineProperty(env,'DB',{get(){return db??=blobDB(getStore({name:'pakcheck-data',consistency:'strong'}))}});
 const headers=new Headers(request.headers);
 headers.set('cf-connecting-ip',context.ip||'shared');
 const req=new Request(request,{headers});
 try{return await serve(req,env,context)}
 catch{return Response.json({error:'Please try again later.'},{status:503})}
}
