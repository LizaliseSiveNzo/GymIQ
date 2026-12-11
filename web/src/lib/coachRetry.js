// An uncertain response keeps the original ID. The server reserves each ID once.
export async function resolveCoachRequest({request,readTurn,send}){
 async function state(){try{return await readTurn(request.id)}catch{return null}}
 const existing=await state();
 if(existing?.status==='done')return 'done';
 if(existing?.status==='pending')return 'pending';
 if(existing?.status==='error')return 'failed';
 try{
  const result=await send(request);
  if(!result?.duplicate)return 'done';
 }catch{
  // The provider may have completed even though the response did not arrive.
 }
 const after=await state();
 if(after?.status==='done')return 'done';
 if(after?.status==='error')return 'failed';
 return 'pending';
}
