export const TOPICS=['strength','cardio','nutrition','longevity','supplements','medical','recovery','mobility'];
export function mergeFeedIds(newIds,existingIds,limit=12){return [...new Set([...newIds,...existingIds].filter(id=>typeof id==='string'&&id))].slice(0,limit)}
export const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const HOSTS=['nature.com','nih.gov','pubmed.ncbi.nlm.nih.gov','who.int','cdc.gov','bmj.com','jamanetwork.com','science.org','thelancet.com'];
export function sourceUrl(value){
 try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.port||!HOSTS.some(h=>u.hostname===h||u.hostname.endsWith('.'+h)))return null;u.hash='';u.search='';return u.href}catch{return null}
}
export function searchQueries(value){
 const rows=Array.isArray(value?.queries)?value.queries:[];
 return [...new Set(rows.filter(x=>typeof x==='string').map(x=>x.replace(/[\r\n]/g,' ').trim()).filter(x=>x.length>3&&Array.from(x).length<=128&&/\blang:en\b/i.test(x)))].slice(0,4);
}
export function verifiedCandidates(items,now=Date.now()){
 const seen=new Set();return (Array.isArray(items)?items:[]).flatMap(x=>{
  const url=sourceUrl(x?.url),date=Date.parse(x?.date),title=typeof x?.title==='string'?x.title.trim():'';
  if(!url||seen.has(url)||!title||!Number.isFinite(date)||date>now||date<now-180*86400000)return [];
  seen.add(url);return [{url,title:title.slice(0,200),date:new Date(date).toISOString().slice(0,10)}];
 }).slice(0,12);
}
const text=(x,max)=>typeof x==='string'&&x.trim().length>0?x.trim().slice(0,max):null;
export function selectStories(output,candidates){
 const rows=Array.isArray(output?.stories)?output.stories:[],allowed=new Map(candidates.map(x=>[x.candidate_id,x])),seen=new Set();
 return rows.flatMap(x=>{const candidate=Number.isInteger(x?.candidate_id)?allowed.get(x.candidate_id):null,url=candidate?.url;const title=text(x?.headline,180),summary=text(x?.summary,700),note=text(x?.evidence_note,220),topic=x?.topic_image,type=x?.evidence_type,quote=text(x?.evidence_quote,300);
  if(!candidate||seen.has(url)||!title||!summary||!note||!quote||quote.length<8||!candidate.content?.includes(quote)||!TOPICS.includes(topic)||!['human_trial','observational','systematic_review','animal','cells','preprint','reporting','other'].includes(type)||x?.requires_review!==false)return [];
  seen.add(url);return [{source_url:url,source_name:candidate.source_name,title,summary,evidence_note:note,evidence_type:type,topic,published_date:candidate.date}];
 }).slice(0,12);
}
export function supportedStories(stories,review){
 const checked=Array.isArray(review?.reviews)?review.reviews:[];
 const passed=new Set(checked.filter(x=>x?.supported===true&&typeof x.source_url==='string').map(x=>sourceUrl(x.source_url)).filter(Boolean));
 return stories.filter(s=>passed.has(s.source_url));
}
