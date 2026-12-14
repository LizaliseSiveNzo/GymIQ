import {supabase} from './supabaseClient.js';
import {loadExerciseProgress} from './loadExerciseProgress.js';
import {dayKey} from '../../../supabase/functions/_shared/workoutWeek.js';
import {windowFor} from './trainingPatterns.js';

async function rows(request){
  const {data,error}=await request;
  if(error||!Array.isArray(data))throw Error('Pattern history unavailable');
  return data;
}

async function inBatches(ids,request){
  const result=[];
  for(let i=0;i<ids.length;i+=40){
    const page=await rows(request(ids.slice(i,i+40)));
    if(page.length>=1000)throw Error('Incomplete history');
    result.push(...page);
  }
  return result;
}

async function schedule(client,user,ids,start,end){
  const [active]=await rows(client.from('workout_programmes').select('id')
    .eq('client_id',user).eq('is_active',true).order('created_at',{ascending:false}).limit(1));
  if(!active)return {days:[],versions:[],rest:[],ids:new Map()};
  const [days,versions,rest,logs]=await Promise.all([
    rows(client.from('programme_days').select('id,label,name,effective_from').eq('client_id',user).eq('programme_id',active.id)),
    rows(client.from('training_schedules').select('starts_on,slots').eq('user_id',user).eq('programme_id',active.id)
      .lte('starts_on',end).order('starts_on',{ascending:false}).limit(57)),
    rows(client.from('workout_rest_days').select('rest_date').eq('user_id',user).eq('programme_id',active.id)
      .gte('rest_date',start).lte('rest_date',end)),
    inBatches(ids,batch=>client.from('workout_logs').select('id,day_id').eq('client_id',user)
      .is('cancelled_at',null).not('completed_at','is',null).in('id',batch)),
  ]);
  if(logs.length!==ids.length)throw Error('Partial schedule');
  return {days,versions,rest,ids:new Map(logs.map(l=>[l.id,l.day_id]))};
}

export async function loadPatterns(user,today,cancelled){
  const {start,end}=windowFor(today,8);
  const groups=await loadExerciseProgress(cancelled);
  if(cancelled())return;
  const history=groups.map(g=>({...g,sets:g.sets.filter(r=>{
    const d=dayKey(new Date(r.completed_at));
    return d>=start&&d<=end;
  })})).filter(g=>g.sets.length);
  const ids=[...new Set(history.flatMap(g=>g.sets.map(s=>s.log_id)))];
  const [plan,ratings]=await Promise.all([
    schedule(supabase,user,ids,start,end).catch(()=>null),
    inBatches(ids,batch=>supabase.from('exercise_coach_feedback').select('log_id,exercise_key,effort')
      .eq('user_id',user).in('log_id',batch)).catch(()=>null),
  ]);
  return {today,history,plan,ratings};
}
