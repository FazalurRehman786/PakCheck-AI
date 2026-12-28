import {execute} from './instructor-engine.mjs?v=1.18.0';
self.onmessage=async ({data})=>{
 const {seq}=data;
 try{
  const result=await execute(data,progress=>self.postMessage({seq,progress}));
  self.postMessage({seq,result});
 }catch(error){self.postMessage({seq,error:error.message});}
};
self.postMessage({ready:true});
