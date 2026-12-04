const accountReadsAndUpdates=new Set(['get_training_data','get_nutrition_data','get_food_diary','remove_logged_food','change_workout_targets','add_workout_exercise','replace_workout_exercise','remove_workout_exercise','create_workout_day']);
const safeApplyMessage=message=>/^(Your goals changed|Your meal plan changed|Your training programme changed|Finish or cancel|This daily plan|This proposal|Personal coach|Active membership|Proposal not found)/.test(message||'')?message:'The change could not be applied. Please review the proposal.';

export async function executeLiveCoachTool({client,name,args,offset,requestId,directActions,isActive=()=>true}){
 if(!isActive())return {type:'cancelled'};
 const {data,error}=await client.functions.invoke('gymiq-coach-tool',{body:{name,args,offset,request_id:requestId}});
 if(!isActive())return {type:'cancelled'};
 let message=data?.error;
 if(error){try{message=(await error.context?.clone?.().json())?.error||message;}catch{/* Use a friendly fallback. */}message ||= 'Could not complete that action. Please try again.';}
 if(message)return {type:'error',message};
 if(accountReadsAndUpdates.has(name))return data&&typeof data==='object'?{type:'account',data}:{type:'error',message:'The coach could not load that information.'};
 if(!data?.id||!data?.kind)return {type:'error',message:'The coach could not prepare that change.'};
 let status=data.status||'draft',applyError='';
 // Replacing a whole programme is substantially broader than an ordinary
 // edit. Keep it as a draft until the user reviews and applies it explicitly.
 if(status==='draft'&&directActions&&data.kind!=='workout'){
  if(!isActive())return {type:'cancelled'};
  const applied=await client.rpc('apply_coach_action',{p_id:data.id,p_discard:false});
  if(!isActive())return {type:'cancelled'};
  if(applied.error||applied.data?.status!=='applied')applyError=safeApplyMessage(applied.error?.message);
  else status='applied';
 }
 return {type:'proposal',data:{...data,status},applyError};
}

