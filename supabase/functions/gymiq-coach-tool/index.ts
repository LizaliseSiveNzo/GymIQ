// Authenticated, bounded account reads and validated actions for Coach Live.
import { createClient } from 'npm:@supabase/supabase-js@2.45.0';
import { admin, authenticate, json } from '../_shared/launch.ts';
import { buildCoachContext } from '../_shared/coachContext.js';
import { validateTool } from '../_shared/coach.js';
import { LIVE_ACCOUNT_TOOL_NAMES, validLiveUuid, replacePlannedMeal, workoutEditRequest, sameWorkoutRequest } from '../_shared/liveCoachTools.js';
import { executeLiveDiary } from '../_shared/liveCoachDiary.js';
import { signLiveChange, verifyLiveChange } from '../_shared/liveChangeToken.js';

const DRAFTS: Record<string,string> = {draft_meal:'meal',log_food:'log_food',draft_meal_plan:'meal_plan',replace_planned_meal:'meal_plan',draft_workout:'workout'};
const EXTRA_READS = new Set(['get_weekly_checkin']);
const WORKOUT_EDITS = new Set(['add_workout_exercise','replace_workout_exercise','remove_workout_exercise','change_workout_targets','create_workout_day','rename_workout_day']);

Deno.serve(async (req:Request) => {
  if (req.method === 'OPTIONS') return json({});
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const user = await authenticate(req);
  if (!user) return json({ error: 'Sign in to use your coach.' }, 401);
  try {
    const raw = await req.text();
    if (raw.length > 60000) return json({ error: 'That request is too large.' }, 400);
    const body = JSON.parse(raw);
    const name=body?.name, args=body?.args||{};
    const confirming=body.action==='confirm_reviewed_change';
    if (!confirming&&(typeof name !== 'string' || (!DRAFTS[name] && !LIVE_ACCOUNT_TOOL_NAMES.has(name) && !EXTRA_READS.has(name)))) return json({ error: 'That action is not supported.' }, 400);
    if (typeof args !== 'object' || Array.isArray(args)) return json({ error: 'Please retry that request.' }, 400);
    const offset=body.offset===undefined?0:body.offset;
    if (!Number.isInteger(offset)||Math.abs(offset)>840) return json({error:'Please check your device time zone.'},400);
    if (body.request_id!==undefined&&!validLiveUuid(body.request_id)) return json({error:'Please retry that request.'},400);
    const scoped = createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:req.headers.get('Authorization')!}},auth:{persistSession:false}});
    const today=new Date(Date.now()-offset*60000).toISOString().slice(0,10);
    if (!confirming && name==='get_weekly_checkin') {
      const {facts}=await buildCoachContext(scoped,{userId:user.id,day:today,offset});
      return json({status:'ok',day:today,coverage:facts.personal_history.coverage,training:facts.personal_history.training,nutrition:facts.personal_history.nutrition,weight:facts.personal_history.weight});
    }
    const [membership,access]=await Promise.all([
      scoped.rpc('has_active_membership'),
      scoped.from('personal_coach_access').select('enabled').eq('user_id',user.id).maybeSingle(),
    ]);
    if (membership.error||membership.data!==true) return json({ error:'The voice coach requires active premium access.' },403);
    if (access.error||!access.data?.enabled) return json({ error:'The personal coach is not enabled for this account.' },403);
    if(!confirming&&(name==='remove_logged_food'||WORKOUT_EDITS.has(name))&&body.review_version!==1)return json({error:'Update GymIQ to review coach changes.',code:'update_required'},403);

    if(confirming){
      const change=await verifyLiveChange(body.token,user.id,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));
      if(!change)return json({error:'This review expired or is unavailable. Ask the coach to prepare it again.'},400);
      if(change.operation==='remove_logged_food'){
        const confirmationDay=new Date(Date.now()-change.offset*60000).toISOString().slice(0,10);
        const result=await executeLiveDiary({db:scoped,userId:user.id,name:'remove_logged_food',args:change.args,offset:change.offset,today:confirmationDay,expected:change.expected});
        return json(result.body,result.status);
      }
      if(!WORKOUT_EDITS.has(change.operation)||!change.rpc)return json({error:'This review is unavailable.'},400);
      const result=await admin().rpc(change.operation==='rename_workout_day'?'rename_live_workout_day':'apply_live_workout_edit',change.rpc);
      if(result.error){const detail=typeof result.error.message==='string'?result.error.message:'';return json({error:/^(Choose |Your |Use |Keep |That |Finish )/.test(detail)?detail:'Could not update that workout. Please try again.'},409);}
      return json(result.data);
    }

    if(name==='get_food_diary'||name==='remove_logged_food') {
      const result=await executeLiveDiary({db:scoped,userId:user.id,name:name==='remove_logged_food'?'prepare_remove_logged_food':name,args,offset,today});
      if(name==='get_food_diary'||result.body.status!=='ready')return json(result.body,result.status);
      const token=await signLiveChange({userId:user.id,operation:name,args,offset,expected:result.snapshot},Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));
      return json({id:body.request_id||crypto.randomUUID(),kind:'review_change',status:'draft',token,payload:{title:'Remove food from diary',details:`${result.body.entry.name} · ${result.body.entry.kcal} kcal · ${result.body.entry.slot||'meal'} · ${args.day}`}});
    }

    const db=admin();
    const actionId=body.request_id||crypto.randomUUID();
    if(WORKOUT_EDITS.has(name)){
      const prior=await db.from('coach_workout_edit_receipts').select('operation,args,result').eq('user_id',user.id).eq('request_id',actionId).maybeSingle();
      if(prior.error)throw Error('Could not check the request. Please try again.');
      if(prior.data){
        if(prior.data.operation!==name||!sameWorkoutRequest(prior.data.args,args))return json({error:'Your request already has different details.'},409);
        return json(prior.data.result);
      }
    }
    if(DRAFTS[name]) {
      const prior=await db.from('coach_actions').select('id,kind,payload,status').eq('id',actionId).eq('user_id',user.id).maybeSingle();
      if(prior.error)throw Error('Could not check the request. Please try again.');
      if(prior.data){if(prior.data.kind!==DRAFTS[name])return json({error:'Please retry that request.'},400);return json(prior.data);}
    }
    const {context,facts,baseline,plan,programme}=await buildCoachContext(scoped,{userId:user.id,day:today,offset});
    if(name==='get_training_data')return json({status:'ok',day:today,coverage:facts.personal_history.coverage,current_programme:facts.current_programme,training:facts.personal_history.training});
    if(name==='get_nutrition_data')return json({status:'ok',day:today,coverage:facts.personal_history.coverage,goal:facts.personal_history.goal,nutrition:facts.personal_history.nutrition,weight:facts.personal_history.weight});
    if(WORKOUT_EDITS.has(name)){
      const selected=workoutEditRequest(name,args,programme,context);
      if(name==='rename_workout_day'){
        const rpc={p_user:user.id,p_request:actionId,p_programme:programme.id,p_day:selected.day.id,p_expected_name:selected.day.name,p_focus_areas:args.focus_areas};
        const token=await signLiveChange({userId:user.id,operation:name,rpc},Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));
        return json({id:actionId,kind:'review_change',status:'draft',token,payload:{title:'Rename workout',details:`${selected.day.name} → ${selected.workout_name}`}});
      }
      const existing=selected.existing;
      const expected=existing?Object.fromEntries(['target_sets','target_reps','rep_min','rep_max','rest_seconds'].map(key=>[key,existing[key]??null])):null;
      const rpc={
        p_user:user.id,p_request:actionId,p_operation:name,p_args:args,p_programme:programme.id,p_day:selected.day?.id||null,
        p_existing:existing?.id||null,p_expected_exercise:existing?.exercise_id||null,p_exercise:selected.exercise?.id||null,
        p_sets:args.sets??null,p_rep_min:args.rep_min??null,p_rep_max:args.rep_max??null,p_rest:args.rest_seconds??null,
        p_patch:selected.patch||null,p_expected:expected,p_effective:today,
      };
      const targets=[args.sets!=null?`${args.sets} sets`:null,args.rep_min!=null?`${args.rep_min}–${args.rep_max} reps`:null,args.rest_seconds!=null?`${args.rest_seconds}s rest`:null].filter(Boolean).join(' · ');
      const title=name==='create_workout_day'?'Add workout':name==='add_workout_exercise'?'Add exercise':name==='replace_workout_exercise'?'Replace exercise':name==='remove_workout_exercise'?'Remove exercise':'Change exercise targets';
      const oldTargets=existing?`${existing.target_sets} sets · ${existing.target_reps} reps · ${existing.rest_seconds}s rest`:null;
      const details=name==='create_workout_day'?`${args.name}: ${args.exercises.map((e:any)=>{const ex=context.exercises.find((x:any)=>x.id===e.exercise_id);return `${ex?.name||'Exercise'} (${e.sets} sets · ${e.rep_min}–${e.rep_max} reps · ${e.rest_seconds}s rest)`;}).join('; ')}`:[selected.day?.name,existing?.name,oldTargets?`Current: ${oldTargets}`:null,selected.exercise?.name?`New: ${selected.exercise.name}`:null,targets?`Proposed: ${targets}`:null].filter(Boolean).join(' · ');
      const token=await signLiveChange({userId:user.id,operation:name,rpc},Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));
      return json({id:actionId,kind:'review_change',status:'draft',token,payload:{title,details}});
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


