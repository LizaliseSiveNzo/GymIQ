import {validLiveDay,validLiveUuid,publicFoodEntry} from './liveCoachTools.js';

// Every operation uses the caller's authenticated client and an explicit owner filter.
export async function executeLiveDiary({db,userId,name,args,offset,today,expected}) {
 if(!validLiveDay(args.day,today))return {status:400,body:{error:'Choose a valid day within the past year.'}};
 if(name!=='get_food_diary'&&!validLiveUuid(args.entry_id))return {status:400,body:{error:'Choose a specific logged food from the diary first.'}};
 const found=await db.rpc('nutrition_food_entries',{p_day:args.day,p_offset:offset});
 if(found.error)return {status:503,body:{error:'Could not load your food diary. Please try again.'}};
 const entries=(Array.isArray(found.data)?found.data:[]).filter(row=>row.user_id===userId&&row.kind==='food');
 if(name==='get_food_diary')return {status:200,body:{status:'ok',day:args.day,entries:entries.slice(0,50).map(publicFoodEntry),truncated:entries.length>50}};
 const entry=entries.find(row=>row.id===args.entry_id&&row.user_id===userId&&row.kind==='food');
 if(!entry)return {status:200,body:{status:'not_found',message:'That food entry was not found on that day. Nothing was removed.'}};
 const snapshot=Object.fromEntries(['id','label','log_day','meal_slot','occurred_at','kcal'].map(key=>[key,entry[key]??null]));
 if(name==='prepare_remove_logged_food')return {status:200,body:{status:'ready',day:args.day,entry:publicFoodEntry(entry)},snapshot};
 if(expected&&JSON.stringify(snapshot)!==JSON.stringify(expected))return {status:409,body:{error:'That food entry changed. Ask the coach to prepare a new review.'}};
 let deletion=db.from('calorie_transactions').delete().eq('user_id',userId).eq('kind','food').eq('id',entry.id).eq('occurred_at',entry.occurred_at).eq('kcal',entry.kcal);
 for(const key of ['label','log_day','meal_slot'])deletion=entry[key]==null?deletion.is(key,null):deletion.eq(key,entry[key]);
 const removed=await deletion.select('id');
 if(removed.error)return {status:503,body:{error:'Could not remove that food entry. Please try again.'}};
 if(!removed.data?.length)return {status:200,body:{status:'not_found',message:'That entry is no longer available. Nothing was removed.'}};
 const reset=await db.from('nutrition_day_status').delete().eq('user_id',userId).eq('day',args.day);
 return {status:200,body:{status:'removed',day:args.day,entry:publicFoodEntry(entry),day_status_reset:!reset.error,...(reset.error?{message:'Food was removed, but the day status could not be refreshed.'}:{})}};
}

