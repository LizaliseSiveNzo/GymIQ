import {coachKey, progressionSuggestion} from './progressionCoach.js';

// The overview never applies a target. Readiness is collected inside the player.
export function focusExercise(row) {
  if (!row?.name) return null;
  const [low,high] = String(row.target_reps || '8-12').split('-').map(v=>parseInt(v,10));
  return {
    exerciseId:row.exercise_id || null, name:row.name,
    scheme:{sets:row.target_sets || 3, repMin:low || 8, repMax:high || 12},
    unilateral:row.exercises?.laterality?.startsWith('unilateral'),
  };
}

export function exerciseBrief(item, progress, feedback, now=Date.now()) {
  const recent = progress.find(group=>group.key===coachKey(item))?.last;
  if (!recent) return {message:'Log your working sets and rate the effort to give your next session a starting point.'};
  const sets = recent.sets;
  const weight = Number(sets[0]?.weight);
  if (item.unilateral || !weight || !Number.isFinite(weight) || weight<0 ||
      sets.length>6 || sets.some(s=>s.reps_left!=null || !Number.isInteger(Number(s.reps)) || Number(s.weight)!==weight || !(Number(s.reps)>0))) {
    return {message:'Open Records during your workout to compare your previous sets individually.'};
  }
  const last = sets.map(s=>Number(s.reps));
  const result = {weight,last};
  const effort = feedback.find(r=>r.log_id===recent.id && r.exercise_key===coachKey(item))?.effort;
  if (!Number.isFinite(Date.parse(recent.date)) || Date.parse(recent.date)>now ||
      now-Date.parse(recent.date)>21*86400000) {
    return {...result,message:'This is an older session. Check your starting point again before setting a target.'};
  }
  if (sets.length!==item.scheme.sets) {
    return {...result,message:'You logged a different number of sets last time. Review each set in your workout.'};
  }
  if (effort==='hard') return {...result,message:'You rated this too hard last time. Review your load with the progression coach.'};
  if (!['easy','right'].includes(effort)) return {...result,message:'Rate the effort after your sets to help plan your next session.'};
  const suggestion = progressionSuggestion({item,progress,feedback,now});
  if (suggestion.kind==='reps' && suggestion.rowReps.every((n,i)=>n>=last[i])) {
    return {...result,target:suggestion.rowReps,message:'You rated it '+(effort==='easy'?'“Too easy”':'“About right”')+'. If you feel ready, try one more rep within your range.'};
  }
  return {...result,message:'Check your readiness and review the progression coach’s suggestion in your session.'};
}

export function dayOverview({days,completed,sessions,today,plan,premium}) {
  const next = days.find(d=>d.id===plan.next);
  const finished = sessions.filter(s=>s.day===today);
  const allDone = days.length>0 && completed===days.length;
  const later = plan.nextDate>today;
  const state = allDone ? 'complete' : finished.length ? 'logged' : !days.length ? 'freestyle'
    : plan.resting ? 'rest' : later ? 'later' : next ? 'train' : 'open';
  const last = finished.find(s=>s.id);
  const history = last ? '/workout/history/'+last.id : '/workout/history';
  const route = next ? '/workout/day/'+next.id : null;
  switch (state) {
    case 'complete': return {state,title:'Week complete',message:'Every workout in your programme is logged. See how this week compares with last week.',to:'/coach?checkin=1',action:'Review my week'};
    case 'logged': return {state,title:'Workout logged',message:finished.length>1 ? 'You logged '+finished.length+' workouts today. Check your history for the details.' : 'Your session is saved. Review it in workout history.',to:finished.length>1?'/workout/history':history,action:finished.length>1?'View history':'View saved workout'};
    case 'freestyle': return {state,title:premium?'Plan your training':'Freestyle workout',message:premium?'Choose your training days, goals and equipment to get a personal programme.':'Choose your exercises and log your sets. Open Records to see previous sessions as you train.',to:premium?'/onboarding?new=1':'/workout/session/free',action:premium?'Build my programme':'Start freestyle workout'};
    case 'rest':
    case 'later':
    case 'open':
      return {state,title:state==='rest'?'Rest day':state==='later'?'A day between sessions':'No more sessions planned',
        message:next?'Preview the next session or adjust your week below.':'Review your week or update the schedule if your plans have changed.',
        to:route || '/coach?checkin=1',action:route?'Preview workout':'Review my week'};
    default: return {state,to:route,action:'Review workout'};
  }
}
