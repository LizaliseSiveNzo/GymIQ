// The provider is called only after the server has atomically reserved a scan.
export async function reservePhotoScan(client,userId,isPremium){
 if(isPremium!==true)return {status:'membership_required'};
 const {data,error}=await client.rpc('reserve_photo_scan',{p_user:userId,p_premium:isPremium});
 if(error||!data||!['reserved','rate_limit','user_limit','app_limit'].includes(data.status))return {status:'unavailable'};
 if(data.status==='reserved'&&(!data.id||typeof data.id!=='string'))return {status:'unavailable'};
 return data;
}
