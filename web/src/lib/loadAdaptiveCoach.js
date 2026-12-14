import {supabase,storedSession} from './supabaseClient.js';
import {loadPatterns} from './loadPatterns.js';
import {weekStart,addDays,loadWorkoutWeek} from './workoutWeek.js';
import {hasAiConsent,requestAiConsent} from './aiConsent.js';
import {resolveCoachRequest} from './coachRetry.js';
import {coachContext} from './adaptiveCoach.js';

async function currentWeek(user,today){
  const monday=weekStart(today);
  const week=await loadWorkoutWeek({userId:user,week:monday});
  if(week.fromDevice||week.week_start!==monday)throw Error('Week unavailable');
  if(!week.programme)return {week,schedule:[]};
  const {data,error}=await supabase.from('training_schedules').select('starts_on,slots')
    .eq('user_id',user).eq('programme_id',week.programme.id).lte('starts_on',addDays(monday,6))
    .order('starts_on',{ascending:false}).limit(8);
  return {week,schedule:error?null:data};
}

export async function loadAdaptiveCoach(user,today,cancelled){
  const [patterns,current]=await Promise.all([
    loadPatterns(user,today,cancelled),
    currentWeek(user,today).catch(()=>({week:null,schedule:null})),
  ]);
  if(!cancelled())return coachContext({...patterns,...current});
}

// One request ID per question, even if the first response never arrives.
export async function askCoach(user,request){
  const authorised=()=>storedSession()?.user?.id===user&&hasAiConsent('chat');
  if(storedSession()?.user?.id!==user)throw Error('Sign in again to ask Coach.');
  if(!await requestAiConsent('chat')||!authorised())return null;
  let reply='',issue='';
  const readTurn=async id=>{
    const {data,error}=await supabase.from('coach_turns').select('status,reply')
      .eq('user_id',user).eq('id',id).maybeSingle();
    if(error)throw error;
    if(data?.status==='done')reply=data.reply;
    return data;
  };
  const outcome=await resolveCoachRequest({request,readTurn,send:async turn=>{
    if(!authorised())throw Error('Sharing unavailable');
    const {data,error}=await supabase.functions.invoke('gymiq-coach',{body:{
      action:'chat',message:turn.prompt,consent:true,privacy_consent:'chat-v1',
      request_id:turn.id,offset:new Date().getTimezoneOffset(),
    }});
    if(error){
      if(error.context?.status===429)issue='Coach is at its request limit. Try later.';
      if([401,403].includes(error.context?.status))issue='Check your membership and AI sharing settings in Chat Coach.';
      throw error;
    }
    reply=data?.reply||'';
    return data;
  }});
  if(outcome==='failed')return {failed:true};
  if(!reply||outcome!=='done')throw Error(issue||'No reply yet. Check again to reuse this request.');
  return {reply};
}
