// Self-contained illustration. The sources are excerpts of the fictional
// exercise below. No stored documents or member information are accessed.
import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const a='the soil beneath a layer of straw remained damp for longer than the soil in the bare plots after each irrigation';
const b='a single measurement taken near the inlet can give a misleading picture of the water available to plants at the lower end of the field';
const c='the same observer returned to each marked point before sunrise and recorded the depth at which the soil first felt moist';
const d='the distance between the sampling point and the nearest plant was kept constant throughout the observation period';
const exercise=[
 ['Field observations',[
 'At six on the first morning I found our plot labels in the irrigation ditch. A goat had pulled the string loose. The farmer knew which beds we had covered with chopped straw, but he could not remember where the first row of bare soil ended. We walked back to the pump and counted eighteen paces from the concrete post. That was where I had taken the photograph the evening before.',
 'The notebook records that '+a+'. We first noticed the difference by touch. On the third morning the exposed surface broke into thin plates under my thumb. When I lifted the straw on the next bed, I could still roll the earth into a short thread. I put both samples into tins, marked the lids with a pencil and took them back to the shed.',
 'Our instructions warned that "'+b+'." The warning mattered most in the west corner. Water reached that bed twelve minutes after it reached the bed beside the pump. The first two readings came from the upper end, so I crossed them out and drew a fresh pair of columns on the facing page.',
 'For the remainder of the week, '+c+' [1]. Each wooden peg had a blue band at ground level. If the peg had shifted overnight, we entered a dash in the book. Two such gaps occurred on the morning after the rain. We kept them in the record because an empty cell tells a different story from a dry sample.'
 ]],
 ['Interpreting the observations',[
 'The effective management of soil moisture is an important consideration in the development of sustainable agricultural practices, particularly in regions where the availability of irrigation water is limited. Organic mulches can influence the exchange of heat and water between the soil surface and the surrounding atmosphere. By reducing direct exposure to solar radiation and limiting the movement of air across the surface, these materials may help to reduce evaporation and maintain favourable conditions for plant growth.',
 'To ensure consistency, the field protocol stated that "'+d+'" [2]. This procedure was intended to minimise variation associated with the distribution of roots across the experimental area. However, a consistent sampling distance alone cannot account for differences in soil texture, field elevation or the timing of water delivery. Those factors must also be considered when interpreting differences between treatments.',
 'The observations illustrate the importance of combining direct field measurements with a clear description of the conditions under which the measurements were obtained. Although the covered plots appeared to retain moisture for a longer period, the small number of observations limits the conclusions that can be drawn. Future investigations could include replicated plots, measurements at several depths and a longer observation period to determine whether the initial pattern persists across different stages of crop development.',
 'On the last day we dug out the short wooden pegs. One had a patch of wet clay at its tip, just below the depth we had measured. I sealed the peg in a spare bag and wrote a question in the margin of the book. How much water had we missed by stopping at the first dry layer?'
 ]]
];
async function submission(){
 const doc=await PDFDocument.create();
 const body=await doc.embedFont(StandardFonts.TimesRoman),bold=await doc.embedFont(StandardFonts.HelveticaBold);
 let text='';const layout=[];
 for(const [index,[title,paragraphs]] of exercise.entries()){
  const sheet=doc.addPage([595,842]),start=text.length,runs=[];
  let y=763;
  const print=(line,font,size)=>{
   sheet.drawText(line,{x:62,y,size,font,color:rgb(.09,.15,.19)});
   runs.push({x:62,y,start:text.length,end:text.length+line.length,width:font.widthOfTextAtSize(line,size),angle:0,height:size,ascent:.79,font:'serif'});
   text+=line+'\n';
  };
  print(title,bold,18);text+='\n';y-=36;
  for(const para of paragraphs){
   let line='';
   for(const word of para.split(' ')){
    if(line&&body.widthOfTextAtSize(line+' '+word,12)>470){print(line,body,12);y-=17;line=''}
    line+=(line?' ':'')+word;
   }
   if(line){print(line,body,12);y-=17}
   y-=11;text+='\n';
  }
  if(y<32)throw Error('Sample page overflows');
  sheet.drawText('FIELD NOTEBOOK     /     ILLUSTRATIVE EXERCISE                                          '+(index+1),{x:62,y:38,size:8,font:bold,color:rgb(.2,.36,.37)});
  layout.push({start,end:text.length,runs,artwork:[]});text+='\f';
 }
 return {text,layout,file:new File([await doc.save()],'example-field-notebook.pdf',{type:'application/pdf'})};
}
export async function samples(code){
 const temp=mkdtempSync(join(tmpdir(),'pakcheck-design-'));
 try{
  const entry=join(temp,'preview.mjs'),end=code.indexOf('H6();q6();var Zu=');
  if(end<1)throw Error('Missing report build entry');
  writeFileSync(entry,code.slice(0,end)+'H6();q6();LD();ai();DD();export {RD,aA,AD,Lt,dD};');
  const {RD,aA,AD,Lt,dD}=await import(pathToFileURL(entry));
  const input=await submission(),{text,file}=input;
  const sources=[
   {id:'ex1',provider:'Example 1',category:'Comparison file',title:'Observation book / Morning readings',text:a+'. '+c+'.'},
   {id:'ex2',provider:'Example 2',category:'Supplied excerpt',title:'Sampling instructions / Irrigation channels',text:b+'.'},
   {id:'ex3',provider:'Example 3',category:'Comparison file',title:'Plot layout / Measurement protocol',text:d+'.'}
  ];
  const similarity=aA(text,sources,{minimum:8,singleEdit:true,doubleEdit:true,lexical:false});
  const ai=AD(text,JSON.parse(readFileSync('orig/ai-model.json','utf8')),()=>{},{format:'pdf'});
  if(similarity.sources.length!==3||!ai.passages?.length)throw Error('Sample detector output is incomplete');
  const options={pcSample:true,latin:readFileSync('orig/pdf-latin.ttf'),arabic:readFileSync('orig/pdf-arabic.ttf'),logo:readFileSync('orig/icon192.png')};
  for(const mode of ['similarity','ai']){
   const report={mode,instructor:true,id:'PKC-00000000-0000-4000-8000-000000000000',date:new Date().toISOString(),
    name:file.name,details:{title:'Soil moisture under straw mulch',author:'Sample author',course:'Field methods',school:'Illustrative exercise'},
    words:Lt(text).length,characters:[...text].length,inputFormat:'pdf',originalPages:input.layout.length,fileBytes:file.size,
    onlinePhrases:0,onlineLinks:0,coverage:[],notes:[]};
   if(mode==='ai')report.ai=ai;
   else{
    report.similarity=similarity;
    report.coverage=[{provider:'Example comparison files',state:'Compared',sources:2,detail:'Observation book and measurement protocol'},{provider:'Example excerpt',state:'Compared',sources:1,detail:'Sampling instructions'}];
    report.notes=['This example compares a fictional paper with three illustrative source texts. No online search was performed.'];
   }
   report.digest=await dD(report);
   const bytes=await RD(report,'en',options,undefined,input);
   writeFileSync('public/example-'+mode+'.pdf',bytes);
  }
 }finally{rmSync(temp,{recursive:true,force:true})}
}
