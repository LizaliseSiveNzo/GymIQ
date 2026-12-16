import {pilotMode} from './livePilot.js';

export async function ownerReview(db,user,body,json){
  const deny=()=>json({error:'Owner review unavailable.'},403);
  if(!await pilotMode(db,user.id,body))return deny();
  const table='live_owner_call_review';
  if(body.action==='delete_review'){
    const result=await db.from(table).delete().eq('user_id',user.id);
    return result.error?json({error:'Could not delete the review.'},503):json({deleted:true});
  }
  if(body.action!=='save_review'||body.consent!=='one-call-review-v1')return deny();
  const {review,lease_id}=body;
  if(!review||!Array.isArray(review.events)||!review.events.length||review.events.length>1200||
     !review.events.every(e=>Number.isSafeInteger(e?.ms)&&e.ms>=0&&['user','coach','lookup','event'].includes(e.kind)&&typeof e.text==='string'&&e.text.length<=8000)||
     typeof lease_id!=='string'||!/^[a-f0-9-]{36}$/i.test(lease_id)||!['focused','standard'].includes(review.mode))
    return json({error:'Invalid review.'},400);
  const trace={mode:review.mode,events:review.events.map(({ms,kind,text})=>({ms,kind,text}))};
  if(new TextEncoder().encode(JSON.stringify(trace)).length>300000)return json({error:'Review too large.'},413);
  const [lease,access]=await Promise.all([
    db.from('live_coach_leases').select('created_at,expires_at').eq('id',lease_id).eq('user_id',user.id).eq('issued',true).maybeSingle(),
    db.from('live_coach_unlimited_access').select('user_id').eq('user_id',user.id).maybeSingle()
  ]);
  if(lease.error||access.error||!access.data||!lease.data||
     !(Date.parse(lease.data.expires_at)-Date.parse(lease.data.created_at)>=290000)||
     !(Date.now()-Date.parse(lease.data.created_at)<86400000))return deny();
  const result=await db.from(table).upsert({user_id:user.id,lease_id,saved_at:new Date().toISOString(),review:trace},{onConflict:'user_id'});
  return result.error?json({error:'Could not save this review.'},503):json({saved:true});
}
