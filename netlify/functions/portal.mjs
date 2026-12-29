import {getUser} from '@netlify/identity';
import {getDatabase} from '@netlify/database';
import {readFile} from 'node:fs/promises';
import {serve} from '../../worker/index.js';
import {googleAccount} from '../../worker/access.mjs';
import {database} from '../../worker/pg.mjs';
export const config={path:['/check','/checker.js','/api/*']};
export default async function portal(request,context){
 const url=new URL(request.url);
 const payment=url.pathname==='/api/stripe/webhook';
 const viewer=payment?null:googleAccount(await getUser());
 const env={viewer,PUBLIC_ORIGIN:process.env.URL,PAKCHECK_WHATSAPP:'923010810571',
  getProtected:path=>readFile(path==='/check'?'private/check.html':'private/checker.js'),
  STRIPE_WEBHOOK_SECRET:process.env.STRIPE_WEBHOOK_SECRET,STRIPE_PRICE_ID:process.env.STRIPE_PRICE_ID,
  STRIPE_SECRET_KEY:process.env.STRIPE_SECRET_KEY,STRIPE_MODE:process.env.STRIPE_MODE};
 let db;
 Object.defineProperty(env,'DB',{get(){return db??=database(getDatabase().pool)}});
 const headers=new Headers(request.headers);
 headers.set('cf-connecting-ip',context.ip||'shared');
 const req=new Request(request,{headers});
 try{return await serve(req,env,context)}
 catch{return Response.json({error:'Please try again later.'},{status:503})}
}
