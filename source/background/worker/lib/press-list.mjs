// Shared by browser and worker. Only canonical article routes reach a publisher.
// Feed identifiers map to specific public sections, never to user-provided URLs.
const urduSlug=/^\/[\p{Script=Arabic}][\p{Script=Arabic}\p{M}a-z0-9\u200c\u200d_-]{2,175}\/$/iu;
export const papers=Object.freeze({
 jang:['Daily Jang','jang.com.pk',/^\/news\/\d{4,9}\/?$/,['/rss/1/1','/rss/1/2','/rss/1/6','/rss/1/8','/rss/3/56','/category/today-newspaper/editorial','/rss/3/65','/rss/3/62','/rss/3/58','/rss/3/70','/rss/1/93']],
 express:['Express Urdu','www.express.pk',/^\/story\/\d{4,10}(?:\/[a-z0-9_-]{1,245})?\/?$/i,['/feed']],
 dawn:['Dawn News Urdu','www.dawnnews.tv',/^\/news\/\d{4,10}(?:\/[a-z0-9_-]{1,230})?\/?$/i,['/']],
 geo:['Geo Urdu','urdu.geo.tv',/^\/latest\/\d{4,9}(?:-[a-z0-9_-]{1,220})?\/?$/i,[]],
 pakistan:['Daily Pakistan','dailypakistan.com.pk',/^\/\d{1,2}-[a-z]{3}-\d{4}\/\d{4,10}\/?$/i,['/rss/top-stories','/rss/columns']],
 dunya:['Dunya News Urdu','urdu.dunyanews.tv',/^\/(?:index\.php\/)?ur\/[a-z0-9_-]{1,32}\/\d{4,10}(?:-[a-z0-9_-]{1,220})?\/?$/i,['/']],
 aaj:['Aaj News Urdu','www.aaj.tv',/^\/news\/\d{5,10}(?:\/[a-z0-9_-]{1,240})?\/?$/i,['/']],
 radio:['Radio Pakistan Urdu','urdu.radio.gov.pk',/^\/\d{2}-\d{2}-\d{4}\/[a-z0-9_-]{1,240}\/?$/i,['/']],
 point:['UrduPoint','www.urdupoint.com',/^\/daily\/livenews\/\d{4}-\d\d-\d\d\/news-\d{4,10}\.html$/,['/']],
 ary:['ARY News Urdu','urdu.arynews.tv',/^\/[a-z0-9]{1,65}(?:-[a-z0-9_]{1,70}){1,28}\/$/i,['/']],
 mashriq:['Mashriq TV','mashriqtv.pk',/^\/latest\/\d{4,10}\/$/,['/']],
 we:['WE News','wenews.pk',/^\/news\/\d{4,10}\/$/,['/']],
 hum:['HumSub','humsub.com.pk',/^\/n\/\d{3,10}\/20\d\d\/\d\d\/\d\d\/[a-z0-9_-]{2,210}\/$/i,['/n/']],
 jas:['Jasarat','jasarat.com',/^\/20\d\d\/\d\d\/\d\d\/[a-z0-9_-]{2,210}\/$/i,['/']],
 aus:['Daily Ausaf','dailyausaf.com',/^\/[a-z-]{2,45}\/20\d\d\/\d\d\/\d\d\/\d{4,10}\/$/i,['/']],
 qud:['Daily Qudrat','dailyqudrat.pk',/^\/\d{4,10}\/$/,['/']],
 appUr:['Associated Press of Pakistan Urdu','urdu.app.com.pk',/^\/urdu\/[\p{Script=Arabic}\p{M}a-z0-9\u200c\u200d_-]{4,190}\/$/iu,['/urdu/']],
 ibc:['IBC Urdu','ibcurdu.com',/^\/news\/\d{4,10}\/$/,['/']],
 aajEn:['Aaj English','english.aaj.tv',/^\/news\/\d{5,10}(?:\/[a-z0-9_-]{2,230})?\/?$/i,['/'],'en'],
 radioEn:['Radio Pakistan','www.radio.gov.pk',/^\/\d{2}-\d{2}-\d{4}\/[a-z0-9_-]{3,230}\/?$/i,['/'],'en'],
 profit:['Profit by Pakistan Today','profit.pakistantoday.com.pk',/^\/20\d\d\/\d\d\/\d\d\/[a-z0-9_-]{3,230}\/?$/i,['/'],'en'],
 propak:['ProPakistani','propakistani.pk',/^\/20\d\d\/\d\d\/\d\d\/[a-z0-9_-]{3,230}\/$/i,['/'],'en'],
 pjms:['Pakistan Journal of Medical Sciences','pjms.org.pk',/^\/index\.php\/pjms\/article\/view\/\d{1,8}$/,[],'en','journal'],
 sas:['South Asian Studies · University of the Punjab','sasj.pu.edu.pk',/^\/9\/article\/view\/\d{1,8}$/,[],'en','journal'],
 // English-language newspapers and agencies in Pakistan
 dawnEn:['Dawn','www.dawn.com',/^\/news\/\d{4,10}(?:\/[a-z0-9_-]{1,230})?\/?$/i,['/','/pakistan','/opinion'],'en'],
 trib:['The Express Tribune','tribune.com.pk',/^\/story\/\d{4,10}(?:\/[a-z0-9_-]{1,230})?\/?$/i,['/','/opinion'],'en'],
 news:['The News International','www.thenews.com.pk',/^\/(?:latest|print)\/\d{4,10}(?:-[a-z0-9_-]{1,230})?\/?$/i,['/'],'en'],
 nation:['The Nation','www.nation.com.pk',/^\/\d\d?-[a-z]{3}-20\d\d\/[a-z0-9_-]{4,225}\/?$/i,['/'],'en'],
 br:['Business Recorder','www.brecorder.com',/^\/news\/\d{4,10}(?:\/[a-z0-9_-]{1,230})?\/?$/i,['/'],'en'],
 geoEn:['Geo News','www.geo.tv',/^\/latest\/\d{4,10}(?:-[a-z0-9_-]{1,230})?\/?$/i,['/'],'en'],
 today:['Pakistan Today','www.pakistantoday.com.pk',/^\/20\d\d\/\d\d\/\d\d\/[a-z0-9_-]{3,220}\/?$/i,['/'],'en'],
 dailytimes:['Daily Times','dailytimes.com.pk',/^\/\d{4,10}\/[a-z0-9_-]{3,235}\/$/i,['/'],'en'],
 observer:['Pakistan Observer','pakobserver.net',/^\/[a-z0-9]{1,55}(?:-[a-z0-9_]{1,65}){2,34}\/$/i,['/'],'en'],
 app:['Associated Press of Pakistan','www.app.com.pk',/^\/[a-z-]{2,35}\/[a-z0-9]{1,55}(?:-[a-z0-9_]{1,65}){2,34}\/$/i,['/'],'en'],
 pak:['Daily Pakistan English','en.dailypakistan.com.pk',/^\/\d\d?-[a-z]{3}-20\d\d\/[a-z0-9_-]{4,225}\/?$/i,['/'],'en'],
 aryEn:['ARY News','arynews.tv',/^\/[a-z0-9]{1,55}(?:-[a-z0-9_]{1,65}){2,34}\/?$/i,['/'],'en'],
 // Publications, scholarly writing and religious questions in Urdu
 ban:['Banuri Town · Fatawa & Bayyinat','www.banuri.edu.pk',/^\/(?:readquestion\/(?:[\p{Script=Arabic}\p{M}a-z0-9-]{1,164}-)?\d{9,15}\/\d\d-\d\d-\d{4}|bayyinat-detail\/(?:BAY\d{3,10}|[\p{Script=Arabic}\p{M}a-zA-Z0-9\u200c\u200d-]{3,182})|maqalah-detail\/MAQ\d{3,9})\/?$/u,['/','/new-questions','/articles/topic/taleem-o-tarbiyat','/articles/topic/deeni-madaris'],'study'],
 fatwa:['Darul Ifta Ahle Sunnat','www.fatwaqa.com',/^\/ur\/fatawa\/[a-z0-9-]{1,75}\/[a-z0-9_-]{2,208}\/?$/i,['/ur'],'study'],
 ahle:['Urdu Fatwa','urdufatwa.com',/^\/view\/\d{1,4}\/\d{1,9}\/?$/,['/'],'study'],
 sist:['Sistani · Urdu Q&A','www.sistani.org',/^\/urdu\/qa\/\d{4,8}\/$/,['/urdu/qa/'],'study'],
 iqa:['Islam Question & Answer Urdu','islamqa.info',/^\/ur\/answers\/\d{1,9}\/?$/,['/ur'],'study'],
 min:['Minhaj Fatwa Online','www.thefatwa.com',/^\/urdu\/questionid\/\d{1,8}\/(?:[\p{Script=Arabic}\p{M}a-z0-9\u200c\u200d_-]{1,178}\/?)?$/iu,['/urdu/'],'study'],
 minhaj:['Minhaj-ul-Quran','www.minhaj.org',/^\/urdu\/tid\/\d{2,8}\/[\p{Script=Arabic}\p{M}a-z0-9\u200c\u200d_-]{2,179}\.html$/iu,['/urdu/'],'study'],
 moh:['Mohaddis Magazine','magazine.mohaddis.com',/^\/articledetail\/\d{1,9}\/?$/i,['/'],'study'],
 dawat:['Faizan-e-Madinah','www.dawateislami.net',/^\/magazine\/ur\/[a-z0-9-]{1,80}\/[a-z0-9-]{2,185}\/?$/i,['/magazine/ur'],'study'],
 shia:['Al-Shia Urdu','ur.al-shia.org',urduSlug,['/'],'study'],
 shia3:['WikiShia Urdu','ur.wikishia.net',/^\/view\/[\p{Script=Arabic}][\p{Script=Arabic}\p{M}\d\u200c\u200d_-]{1,132}$/u,['/view/'+encodeURIComponent('صفحۂ_اول')],'study'],
 jami:['Darul Uloom Deoband · Urdu Articles','darululoom-deoband.com',/^\/urduarticles\/archives\/\d{1,9}\/?$/,['/urduarticles/'],'study'],
 alam:['Monthly Al-Sharia','alsharia.org',/^\/(?:19|20)\d\d\/[a-z]{3,9}\/[a-z0-9-]{3,224}\/?$/i,['/'],'study'],
 mufti:['Al Mufti Online','almuftionline.com',/^\/fatwa\/\d{1,8}\/[a-z0-9_-]{2,205}\/?$/i,['/'],'study'],
 ikhlas:['Darul Ifta Al-Ikhlas','alikhlasonline.com',/^\/detail\.aspx\?id=\d{3,7}$/,['/'],'study'],
 shah:['Shahrah-e-Ilm · Fatawa','oldfatwa.shahraheilm.com',urduSlug,['/'],'study'],
 akk:['Jamia Akkalkuwa · Darul Ifta','darulifta.jamiaakkalkuwa.com',urduSlug,['/'],'study'],
 far:['Jamia Farooqia','farooqia.com',urduSlug,['/'],'study'],
 // Urdu reporting in India and worldwide
 ind:['The Wire Urdu','thewireurdu.com',/^\/\d{4,10}\/[a-z0-9_-]{3,232}\/$/i,['/'],'world'],
 inq:['Inquilab','www.inquilab.com',/^\/[a-z-]{1,45}\/articles\/[a-z0-9_-]{2,200}-\d{3,9}\/?$/i,['/'],'world'],
 siasat:['Siasat Daily Urdu','urdu.siasat.com',/^\/news\/[\p{Script=Arabic}\p{M}a-z0-9\u200c\u200d_-]{3,164}-\d{4,9}\/$/iu,['/'],'world'],
 base:['Baseerat Online Urdu','www.baseeratonline.com',/^\/archives\/\d{3,10}\/?$/,['/'],'world'],
 urdu:['VOA Urdu','www.urduvoa.com',/^\/a\/(?:[a-z0-9_-]{1,220}\/)?\d{4,10}\.html$/i,['/'],'world'],
 urdun:['Urdu News','www.urdunews.com',/^\/node\/\d{3,10}\/?$/,['/'],'world'],
 indurdu:['Independent Urdu','www.independenturdu.com',/^\/node\/\d{3,10}\/?$/,['/'],'world'],
 islt:['Islam Times Urdu','www.islamtimes.com',/^\/ur\/(?:news|article|report|interview)\/\d{3,10}\/[\p{Script=Arabic}\p{M}a-z0-9\u200c\u200d_-]{2,185}\/?$/iu,['/ur/'],'world'],
 bbc:['BBC Urdu','www.bbc.com',/^\/urdu\/articles\/[a-z0-9]{6,24}$/,['/urdu'],'world'],
 dw:['DW Urdu','www.dw.com',/^\/ur\/[\p{Script=Arabic}\p{M}a-z0-9\u200c\u200d_-]{2,178}\/a-\d{5,10}$/iu,['/ur/'+encodeURIComponent('عنوانات')+'/s-11933'],'world']
});
const byHost=new Map(Object.entries(papers).map(([key,[name,host,allowed]])=>[host.replace(/^www\./,''),{key,name,host,allowed}]));
export function articleLink(value){
 if(typeof value!=='string'||value.length>1450||!/^https?:\/\/[a-z0-9.-]+\//i.test(value)||
   /[\s\\@#\u0000-\u001f\u007f]/.test(value)||value.includes('..')||value.includes('/./')||/%[0-7]/i.test(value))return null;
 try{
  const u=new URL(value);
  const record=byHost.get(u.hostname.replace(/^www\./,''));
  if(!record||u.port||u.username||u.password||u.hash||u.pathname.length>1320)return null;
  const {key,name,host,allowed}=record;
  if(value.includes('?')&&(key!=='ikhlas'||!/^\/detail\.aspx\?id=\d{3,7}$/.test(value.slice(value.indexOf('/',value.indexOf('://')+3)))))return null;
  const path=decodeURIComponent(u.pathname);
  if(path.length>300||!allowed.test(path+u.search))return null;
  const url=new URL('https://'+host+path+u.search).href;
  return {key,url,name};
 }catch{return null}
}
export function scrapeLinks(s){
 const links=new Set();
 for(const match of s.matchAll(/https?:\/\/[a-z0-9.-]+\/[^\s<>"'()[\]{}]+/giu)){
  const link=articleLink(match[0].replace(/[.,;،۔]+$/gu,''));
  if(link)links.add(link.url);
  if(links.size===12)break;
 }
 return [...links];
}
// Fingerprints rank candidates only. Include English separately so an Urdu
// passage with English references cannot suppress either script.
export function pressKeys(tokens,step=1){
 const stream=tokens.map(t=>t.word).join(' ');
 const set=new Set();
 const add=(words,width)=>{
  for(let i=0;i+width<=words.length;i+=step){
   let h=2166136261;
   for(let j=0;j<width;j++)h=Math.imul(h^words.charCodeAt(i+j),16777619);
   set.add(h>>>0);
  }
 };
 add(stream.replace(/[^\p{Script=Arabic}]/gu,''),17);
 add(stream.replace(/[^a-z]+/g,' ').trim(),25);
 return set;
}

// Only public catalogue keywords or approved subject slugs, never a free-form
// publisher query. The browser chooses the highest scoring applicable topic.
export const topics={
 en:'climate education health agriculture economy energy sports cricket research flood water pollution weather inflation elections science environment food farming poverty law technology trade security literature policy taxes exports growth finance history rights school university wheat health politics conflict culture population development justice tourism internet judicial newspaper independence constitution'.split(' '),
 ur:'تعلیم زراعت سیاست موسم معاشرہ معیشت عدالت حقوق آزادی جماعت صحت سائنس پانی خواتین تبدیلی بچوں زبان تاریخ بارش تحریک مذہب تحقیق پاکستان ماحول آئین حکومت کرکٹ انتخابات ثقافت جنگ امن آلودگی کسان نصاب ادب شاعری کشمیر ہندوستان معاشی کتاب سیلاب اردو انصاف ترقی نوجوان اسکول'.split(' '),
 study:'نماز زکوۃ زکات روزہ رمضان حج قربانی طلاق نکاح شادی قسم کفارہ وراثت میراث وصیت علم سنت قرآن حدیث اسلام فقہ تعلیم مدرسہ مدارس عورت خواتین پردہ عبادت عقیدہ توحید تصوف معیشت اخلاق سود تجارت بینک روزے جمعہ طہارت غسل وضو مسافر خوراک حلال حرام شریعت صدقہ دین حقوق عید ایمان تربیت فتویٰ مسئلہ بیع عدت وقف مساجد مسجد جماعت حدیث سیرت'.split(' ')
};
const banuriTopics={قرآن:'quran-o-ulume-quran',حدیث:'hadees-o-ulume-hadees',سیرت:'seerat',تصوف:'tazkia-o-ehsan-u-tasawwuf',اخلاق:'adab-u-akhlaq',فقہ:'fiqh-o-usole-fiqh',وراثت:'meeras-o-wasiyat',میراث:'meeras-o-wasiyat',وصیت:'meeras-o-wasiyat',نکاح:'nikah-o-talaq-u-sahdi-biah',طلاق:'nikah-o-talaq-u-sahdi-biah',عقیدہ:'aqaid-u-falsafa-u-kalam',حلال:'fiqh-ul-halal-wal-haram',حرام:'fiqh-ul-halal-wal-haram',نماز:'ibadaat-u-arkan-e-islam',روزہ:'ibadaat-u-arkan-e-islam',حج:'ibadaat-u-arkan-e-islam',زکوۃ:'ibadaat-u-arkan-e-islam',زکات:'ibadaat-u-arkan-e-islam',عبادت:'ibadaat-u-arkan-e-islam'};
export const archives=Object.freeze({
 ban:'ban',fatwa:'study',jami:'study',shia:'study',ind:'ur',siasat:'ur',base:'ur',trib:'en',pak:'en',observer:'en'
});
export function topicList(key){
 const kind=Object.hasOwn(archives,key)&&archives[key];
 return kind==='ban'?Object.keys(banuriTopics):kind?topics[kind]:[];
}
export function archivePath(key,topic){
 if(!topicList(key).includes(topic))return '';
 if(key==='ban')return '/articles/topic/'+banuriTopics[topic];
 const path=key==='fatwa'?'/ur/search?text=':key==='trib'?'/search?q=':key==='jami'?'/urduarticles/?s=':'/?s=';
 return path+encodeURIComponent(topic);
}

// Fast rejection only. The archive path always requires an independent
// SHA-256 equality check over the entire normalized ten-word sequence.
export const proofWidth=10;
export function lookupCode(words){
 let h=2166136261;
 for(let i=0;i<words.length;i++)h=Math.imul(h^words.charCodeAt(i),16777619);
 return h>>>0;
}
