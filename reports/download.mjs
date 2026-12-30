import {paint} from './paint.mjs';
import {defaults,filename,checkStyle} from './schema.mjs';
export async function forDownload(id){
 const response=await fetch('/api/report-settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'read',id}),cache:'no-store'});
 if(!response.ok)throw Error('Could not load report settings. Check your sign-in and try downloading again. Your check is unchanged.');
 const result=await response.json();
 return {...defaults,...checkStyle(result.style,true)};
}
export {paint,filename};
export * from './guard.mjs';

export {insights} from './insights.mjs';
export {addFrames} from './paint.mjs';
export {reader} from './review.mjs';
