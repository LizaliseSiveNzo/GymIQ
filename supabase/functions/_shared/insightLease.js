// A database lease coordinates searches across edge-function instances.
export async function withInsightLease(db,key,readCache,search,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
 const token=crypto.randomUUID();
 const claimed=await db.rpc('claim_insight_search',{p_key:key,p_token:token});
 if(claimed.error)throw Error('lease unavailable');
 if(!claimed.data){
  for(let i=0;i<15;i++){
   await wait(1000);
   const cached=await readCache();
   if(cached!==null)return cached;
  }
  throw Error('search pending');
 }
 try{
  // Another request may have populated the cache just before this claim.
  const cached=await readCache();
  return cached!==null?cached:await search();
 }finally{
  await db.rpc('release_insight_search',{p_key:key,p_token:token});
 }
}
