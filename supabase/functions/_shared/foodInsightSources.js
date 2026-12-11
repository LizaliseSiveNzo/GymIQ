const allowedDomains=['bbcgoodfood.com','eatingwell.com','allrecipes.com','simplyrecipes.com','taste.com.au'];
export function extractRecipeSources(results){
 const seen=new Set();
 return (Array.isArray(results)?results:[]).flatMap(result=>{
  try{
   const url=new URL(result?.url);
   if(url.protocol!=='https:'||url.username||url.password||!allowedDomains.some(domain=>url.hostname===domain||url.hostname.endsWith('.'+domain)))return [];
   const title=typeof result.title==='string'?result.title.trim().slice(0,160):'';
   if(!title||seen.has(url.href))return [];
   seen.add(url.href);
   return [{title,url:url.href,site:url.hostname.replace(/^www\./,'')}];
  }catch{return []}
 }).slice(0,5);
}
