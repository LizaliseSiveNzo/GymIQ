const accountReads=new Set(['get_training_data','get_nutrition_data','get_food_diary']);

export async function executeLiveCoachTool({client,name,args,offset,requestId,directActions,isActive=()=>true}){
 if(!isActive())return {type:'cancelled'};
 const {data,error}=await client.functions.invoke('gymiq-coach-tool',{body:{name,args,offset,request_id:requestId,review_version:1}});
 if(!isActive())return {type:'cancelled'};
 let message=data?.error;
 if(error){try{message=(await error.context?.clone?.().json())?.error||message;}catch{/* Use a friendly fallback. */}message ||= 'Could not complete that action. Please try again.';}
 if(message)return {type:'error',message};
 if(accountReads.has(name))return data&&typeof data==='object'?{type:'account',data}:{type:'error',message:'The coach could not load that information.'};
 if(!data?.id||!data?.kind)return {type:'error',message:'The coach could not prepare that change.'};
 return {type:'proposal',data:{...data,status:data.status||'draft'},applyError:''};
}

