import {trainingPatterns,dayNames,dateText,ratingNames} from './trainingPatterns.js';
import {resolveSchedule} from './trainingSchedule.js';
import {exerciseScene} from './scenes.js';
import {readinessGuide} from './dailyReadiness.js';

export function focusForToday(week,rows,today){
  if(!week||week.fromDevice)return {state:'unknown'};
  const {days=[],statuses={},sessions=[],exercises=[],programme}=week;
  if(week.unfinished)return {state:'resume'};
  if(!days.length||!programme)return {state:'free'};
  if(days.every(d=>statuses[d.id]?.complete))return {state:'complete'};
  if(sessions.some(s=>s.day===today))return {state:'logged'};
  if(!rows)return {state:'unknown'};
  const plan=resolveSchedule({rows,week:week.week_start,days,today,marked:week.rest_dates,statuses,fallback:week.next_day});
  const next=days.find(d=>d.id===plan.next&&!statuses[d.id]?.complete);
  if(plan.resting||plan.nextDate>today)return {state:'rest',date:plan.nextDate,name:next?.name};
  if(!next)return {state:'open'};
  return {state:'train',name:next.name||next.label||'Your workout',id:next.id,scheduled:plan.nextDate===today,
    minutes:Number(programme.session_minutes)||null,exercises:exercises.filter(e=>e.day_id===next.id&&!e.optional)};
}

const factName=s=>String(s||'').replace(/[\r\n\t]/g,' ').slice(0,80);
const pointText=p=>dateText(p.day)+' · '+p.reps+' reps'+(p.effort?' · '+ratingNames[p.effort]:'');
const pointFacts=l=>l.points.slice(-4).map(pointText).join(' / ');
const recentHard=l=>l?.points.slice(-2).every(p=>p.effort==='hard');
function liftText(lift){
  if(recentHard(lift))return 'You rated '+lift.name+' “Too hard” on the last two dates shown. Review the target before adding more.';
  if(lift.same>=3)return 'Your best set stayed at '+lift.points.at(-1).reps+' reps on '+lift.same+' dates. Compare the other sets before changing your target.';
  if(lift.delta>0)return 'Your best set rose from '+lift.points[0].reps+' to '+lift.points.at(-1).reps+' reps at the same weight.';
  return 'Your last best set was '+lift.points.at(-1).reps+' reps. Check the rest of your sets before adjusting the target.';
}
function liftFact(lift){
  return {label:factName(lift.name)+' · '+lift.kg+' kg',value:pointFacts(lift),points:lift.points.slice(-4)};
}

export function coachContext(data){
  const patterns=trainingPatterns({...data,weeks:4});
  const focus=focusForToday(data.week,data.schedule,data.today);
  return {patterns,focus};
}

// Build a local observation first. The model only receives the reviewable
// request below after an explicit tap and the normal AI sharing check.
export function coachBrief(context,answers,topic='today',option='normal',liftId=''){
  const {patterns:r,focus:f}=context;
  const guide=readinessGuide(answers),hold=guide&&guide.value!=='ready';
  const lift=r.lifts.find(l=>l.id===liftId)||r.lifts[0];
  const move=r.moves[0];
  const period=dateText(r.start)+' – '+dateText(r.end);
  const activity={label:'Last 4 full weeks',value:r.count+' '+(r.count===1?'workout':'workouts')+' · '+r.activeWeeks+' active '+(r.activeWeeks===1?'week':'weeks')};
  let title,body,task,scene='coach-terrace',label='Today',to='/workout',action='Open workouts';
  let facts=[activity];
  if(topic==='schedule'){
    scene='drills';label='Weekly routine';
    if(move){
      const from=dayNames[move.i],dest=dayNames[move.to];
      title='Would '+dest+' work better?';
      body='You planned '+move.name+' for '+from+' but logged it on '+dest+' in '+move.n+' of '+move.dates.length+' planned weeks.';
      facts=[{label:factName(move.name)+' · '+from+' to '+dest,value:move.dates.filter(d=>d.actual&&dayNames[(new Date(d.actual+'T12:00:00').getDay()+6)%7]===dest)
        .map(d=>dateText(d.planned)+' → '+dateText(d.actual)).join(' / ')},activity];
      task='Help me decide whether to move this workout next week. Give one trade-off and a fallback. Do not infer why the date changed.';
    }else if(r.consistent){
      title='Build around '+r.consistent.name;
      body='You trained on '+r.consistent.dates.length+' of the last four '+r.consistent.name+'s. Would keeping that day fixed help next week?';
      facts=[{label:r.consistent.name+' workouts',value:r.consistent.dates.map(dateText).join(' · ')},activity];
      task='Help me plan around my most consistent day. Leave room for changes.';
    }else{
      title='Choose one day to protect';
      body='No weekday stands out yet. Start with a day you can keep and a backup if your plans change.';
      task='Ask which day I can protect and help me make a flexible plan. Do not guess my availability.';
    }
    if(r.hasProgramme){to='/workout?plan=next';action='Plan next week';}
  }else if(topic==='strength'){
    label='Strength review';scene=exerciseScene(lift)||'form-study';
    if(lift){
      title=recentHard(lift)?'Review your target':lift.same>=3?'Look beyond the best set':lift.delta>0?'More reps at the same weight':'Compare your recent sets';
      body=liftText(lift);facts=[liftFact(lift)];
      task='Explain my recent best sets for this exercise. Give one check for next time without assuming a plateau or a cause.';
    }else{
      title='Build a comparison';
      body='We need three training dates in a row with the same top weight for one lift. You can still ask Coach what to track.';
      task='Give me one useful thing to record on my next lift. Do not claim a trend.';
    }
    to='/workout/stats';action='Review targets';
  }else if(f.state==='train'){
    const matches=r.lifts.filter(l=>f.exercises.some(e=>e.exercise_id===l.id));
    const match=matches.find(recentHard)||matches[0];
    const short=option==='short',easy=option==='light'||hold||recentHard(match);
    label=f.scheduled?'Today · '+f.name:'Next up · '+f.name;
    title=short?'Make 20 minutes count':easy?'Keep this session steady':match?.same>=3?'Check your target first':'Start with your plan';
    const names=f.exercises.map(e=>factName(e.name)).filter(Boolean);
    facts=[{label:factName(f.name)+(f.minutes?' · '+f.minutes+' min planned':''),value:names.slice(0,6).join(' · ')||'Exercise list unavailable'},match?liftFact(match):activity];
    body=short?'Choose one priority from '+f.name+' and leave the rest optional.'+(easy?' Keep the effort manageable.':''):
      hold?guide.reason:option==='light'?'Keep the same focus and ask Coach which work can wait.':match?liftText(match):
      'Review the exercises in '+f.name+' and decide what matters most today.';
    task=short?'I have 20 minutes. Pick a priority from this session and explain what to leave out without rushing.':
      option==='light'?'Suggest one optional exercise to leave out for a lighter session, and explain the trade-off.':easy?'Help me keep this workout steady using my planned exercises.':'Help me prioritise this session based on my recent training. Explain one adjustment.';
    if(short)scene='coach-garden';
    to='/workout/day/'+f.id;action='Preview workout';
  }else{
    const states={
      complete:['Week complete','All your planned sessions are logged. Choose one thing to carry into next week.','Help me review the week and pick one thing to keep.','/workout/report','Review my week'],
      logged:['Today’s work is logged','Review what you did before changing the next session.','Help me reflect on my last workout. Do not suggest another workout today.','/workout/history','Review history'],
      rest:['Keep today open',f.name&&f.date?'Your next scheduled session is '+f.name+' on '+dateText(f.date)+'.':'There is no session due today.','Help me prepare for the next session without adding training today.'],
      resume:['Pick up where you left off','You have an unfinished workout. Review it before planning another one.','Help me decide what to review in my open workout.'],
      free:['Start with one session','You have no active programme. Choose a training day and tell Coach what equipment you have.','Ask me about my goals, equipment and available time before proposing a plan.','/onboarding?new=1','Build a programme'],
      open:['Choose your next day','There is no confirmed upcoming date this week. Review the schedule before choosing a session.','Help me choose my next training day without assuming my availability.','/workout?plan=current','Review schedule'],
      unknown:['Check your schedule','Your current training week couldn’t load. You can still discuss the completed weeks below.','Help me review my training history. Do not assume a workout is due today.'],
    };
    [title,body,task,to='/workout',action='Open workouts']=states[f.state];scene='mobility-falls';
  }
  const prompt=[task,topic==='schedule'||topic==='today'&&f.state!=='train'?body.slice(0,280):'',
    'Completed weeks from '+r.start+' to '+r.end+'.',...facts.map(x=>x.label+' — '+x.value),
    'Give one practical next step and a short reason. Do not increase load or reps, infer recovery, create a new programme or change any records.'].filter(Boolean).join('\n');
  return {title,body,label,scene,to,action,facts,prompt,period};
}
