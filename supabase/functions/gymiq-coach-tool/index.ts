// Authenticated, bounded account reads and validated actions for Coach Live.
import { createClient } from 'npm:@supabase/supabase-js@2.45.0';
import { admin, authenticate, json } from '../_shared/launch.ts';
import { buildCoachContext } from '../_shared/coachContext.js';
import { validateTool } from '../_shared/coach.js';
import { LIVE_ACCOUNT_TOOL_NAMES, validLiveUuid, replacePlannedMeal, workoutTargetPatch } from '../_shared/liveCoachTools.js';
import { executeLiveDiary } from '../_shared/liveCoachDiary.js';

const DRAFTS: Record<string,string> = {draft_meal:'meal',log_food:'log_food',draft_meal_plan:'meal_plan',replace_planned_meal:'meal_plan',draft_workout:'workout'};
const EXTRA_READS = new Set(['get_weekly_checkin']);

Deno.serve(async (req:Request) => {
  if (req.method === 'OPTIONS') return json({});
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const user = await authenticate(req);
  if (!user) return json({ error: 'Sign in to use your coach.' }, 401);
  try {
    const raw = await req.text();
    if (raw.length > 40000) return json({ error: 'That request is too large.' }, 400);
    const body = JSON.parse(raw);
    const name=body?.name, args=body?.args||{};
    if (typeof name !== 'string' || (!DRAFTS[name] && !LIVE_ACCOUNT_TOOL_NAMES.has(name) && !EXTRA_READS.has(name))) return json({ error: 'That action is not supported.' }, 400);
    if (typeof args !== 'object' || Array.isArray(args)) return json({ error: 'Please retry that request.' }, 400);
    const offset=body.offset===undefined?0:body.offset;
    if (!Number.isInteger(offset)||Math.abs(offset)>840) return json({error:'Please check your device time zone.'},400);
    if (body.request_id!==undefined&&!validLiveUuid(body.request_id)) return json({error:'Please retry that request.'},400);
    const scoped = createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:req.headers.get('Authorization')!}},auth:{persistSession:false}});
    const [membership,access]=await Promise.all([
      scoped.rpc('has_active_membership'),
      scoped.from('personal_coach_access').select('enabled').eq('user_id',user.id).maybeSingle(),
    ]);
    if (membership.error||membership.data!==true) return json({ error:'The voice coach requires active premium access.' },403);
    if (access.error||!access.data?.enabled) return json({ error:'The personal coach is not enabled for this account.' },403);
    const today=new Date(Date.now()-offset*60000).toISOString().slice(0,10);

    if(name==='get_food_diary'||name==='remove_logged_food') {
      const result=await executeLiveDiary({db:scoped,userId:user.id,name,args,offset,today});
      return json(result.body,result.status);
    }

    const db=admin();
    const actionId=body.request_id||crypto.randomUUID();
    if(DRAFTS[name]) {
      const prior=await db.from('coach_actions').select('id,kind,payload,status').eq('id',actionId).eq('user_id',user.id).maybeSingle();
      if(prior.error)throw Error('Could not check the request. Please try again.');
      if(prior.data){if(prior.data.kind!==DRAFTS[name])return json({error:'Please retry that request.'},400);return json(prior.data);}
    }
    const {context,facts,baseline,plan,programme}=await buildCoachContext(scoped,{userId:user.id,day:today,offset});
    if(name==='get_training_data')return json({status:'ok',day:today,coverage:facts.personal_history.coverage,current_programme:facts.current_programme,training:facts.personal_history.training});
    if(name==='get_nutrition_data')return json({status:'ok',day:today,coverage:facts.personal_history.coverage,goal:facts.personal_history.goal,nutrition:facts.personal_history.nutrition,weight:facts.personal_history.weight});
    if(name==='get_weekly_checkin')return json({status:'ok',day:today,coverage:facts.personal_history.coverage,training:facts.personal_history.training,nutrition:facts.personal_history.nutrition,weight:facts.personal_history.weight});
    if(name==='change_workout_targets'){
      if(!validLiveUuid(args.programme_exercise_id))return json({error:'Choose a specific exercise from your current programme.'},400);
      const workoutDay=programme?.programme_days?.find((day:{programme_exercises?:Array<{id:string}>})=>day.programme_exercises?.some(item=>item.id===args.programme_exercise_id));
      if(!workoutDay)return json({error:'Choose an exercise from your current programme.'},400);
      const {exercise,patch}=workoutTargetPatch(args,workoutDay.programme_exercises);
      const active=await scoped.from('workout_logs').select('id').eq('client_id',user.id).is('completed_at',null).is('cancelled_at',null).limit(1);
      if(active.error)return json({error:'Could not check your active workout. Please try again.'},503);
      if(active.data?.length)return json({error:'Finish or cancel your current workout before changing your programme.'},400);
      const currentProgramme=await scoped.from('workout_programmes').select('id').eq('id',programme.id).eq('client_id',user.id).eq('is_active',true).maybeSingle();
      if(currentProgramme.error)return json({error:'Could not check your current programme. Please try again.'},503);
      if(!currentProgramme.data)return json({error:'Your training programme changed. Please try again.'},409);
      let update=scoped.from('programme_exercises').update(patch).eq('id',exercise.id).eq('client_id',user.id).eq('day_id',workoutDay.id);
      for(const field of ['exercise_id','target_sets','target_reps','rep_min','rep_max','rest_seconds'])update=exercise[field]==null?update.is(field,null):update.eq(field,exercise[field]);
      const changed=await update.select('id,name,target_sets,target_reps,rest_seconds').maybeSingle();
      if(changed.error)return json({error:'Could not update that exercise. Please try again.'},503);
      if(!changed.data)return json({error:'Your exercise changed. Check the programme and try again.'},409);
      return json({status:'updated',workout:workoutDay.name,exercise:changed.data});
    }

    const proposal=name==='replace_planned_meal'?replacePlannedMeal(args,context,plan):validateTool(name,args,context);
    const turn=await db.from('coach_turns').upsert({id:actionId,user_id:user.id,prompt:'[voice]',status:'done'},{onConflict:'id',ignoreDuplicates:true});
    if(turn.error)throw Error('Could not save this request. Please try again.');
    const owner=await db.from('coach_turns').select('user_id').eq('id',actionId).maybeSingle();
    if(owner.error||owner.data?.user_id!==user.id)throw Error('Could not save this request. Please try again.');
    const ins=await db.from('coach_actions').insert({id:actionId,user_id:user.id,turn_id:actionId,kind:proposal.kind,payload:proposal.payload,baseline});
    if(ins.error){
      if(ins.error.code==='23505'){
        const existing=await db.from('coach_actions').select('id,kind,payload,status').eq('id',actionId).eq('user_id',user.id).maybeSingle();
        if(existing.data?.kind===proposal.kind)return json(existing.data);
      }
      throw Error('Could not save the proposal. Please try again.');
    }
    return json({id:actionId,kind:proposal.kind,payload:proposal.payload,status:'draft'});
  } catch (error) {
    const message=error instanceof Error?error.message:'';
    // Record only a coarse category; never log requests, meal data or account information.
    console.error('live-coach-tool failed',/^(Use |Choose |This |Mixed |Please |Save |A |Meal |Could |Plan |Keep |That |Your |Unsupported |Invalid )/.test(message)?'validation_or_save':'unexpected');
    const safe=/^(Use |Choose |This |Mixed |Please |Save |A |Meal |Could |Plan |Keep |That |Your |Unsupported |Invalid )/.test(message)?message:'Your coach could not complete that action. Please try again.';
    return json({error:safe},400);
  }
});


