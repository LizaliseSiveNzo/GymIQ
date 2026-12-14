import {it,expect} from 'vitest';
import {buildExerciseProgress} from '../exerciseProgress.js';
import {recapSummary,comparison,nextSession,nextLift,describeSets} from '../workoutRecap.js';

function sample(mode){
 const first=mode==='first',done=mode==='done',free=mode==='free',date='2026-12-14';
 const days=['Chest & triceps','Lower body','Back & core'].map((name,i)=>({id:'day'+i,name,label:'ABC'[i]}));
 const exercises=['Incline bench press','Cable fly','Triceps pushdown','Push-up','Goblet squat','Leg press','Step-up','Leg curl','Calf raise','Seated row'].map((name,i)=>({name,id:'pe'+i,exercise_id:'e'+i,day_id:i<4?'day0':i<9?'day1':'day2',target_sets:3,target_reps:'8-12'}));
 const log={id:'saved',client_id:'demo-user',programme_days:free?null:days[0],created_at:date+'T15:00:00',completed_at:date+'T15:42:10',duration_sec:2530,cancelled_at:mode==='cancelled'?date:null,sets:[]};
 const previous=[];
 for(let i=0;i<4;i++)for(let j=0;j<3;j++){
   const reps=[8,10,9,12][i],weight=[60,15,25,0][i];
   const set={id:'s'+i+j,log_id:log.id,completed:true,exercise_name:exercises[i].name,exercise_id:'e'+i,programme_exercise_id:'pe'+i,weight,reps,set_number:j+1,set_type:'normal',completed_at:log.completed_at};
   log.sets.push(set);
   if(!first)previous.push({...set,id:'old'+i+j,log_id:'past',completed_at:'2026-12-07T16:30:00',reps:reps-[1,0,2,1][i]});
 }
 const week={programme:{id:'p',session_minutes:40},week_start:date,days,exercises,rest_dates:[],next_day:done?null:'day1',statuses:Object.fromEntries(days.map((d,i)=>[d.id,{complete:i===0||done}]))};
 const rows=[{starts_on:date,slots:['day0','rest','day1','rest','day2','rest','rest']}];
 const ratings=first?{}:{e0:'right',e1:'easy',e2:'hard'};
 return {log,week,previous,ratings,rows};
}

const now=Date.parse('2026-12-14T16:00:00');
function fixture(mode='normal'){
  const {log,week,previous}=sample(mode);
  const history=buildExerciseProgress([...log.sets,...previous]);
  const lift=recapSummary(log).lifts[0];
  return {history,log,exercise:week.exercises[0],lift};
}
it('sums working sets once and includes both sides in logged volume',()=>{
  const s={id:'one',exercise_name:'Curl',reps:10,weight:10,weight_left:9,reps_left:8};
  const copy=extra=>({...s,id:'ignore',...extra});
  const summary=recapSummary({sets:[s,s,copy({completed:false}),copy({set_type:'warmup'}),copy({excluded:true})]});
  expect(summary).toMatchObject({sets:1,volume:172,duration:'—'});
  expect(describeSets([s])).toContain('L 9 kg');
});
it('shows a baseline on first use and never invents a comparison when loading fails',()=>{
  const {lift,log,history}=fixture('first');
  expect(comparison(lift,log,history)).toBe('Baseline saved');
  expect(comparison(lift,log,null)).toContain('unavailable');
  expect(comparison(lift,{id:'older'},history)).toBe('Saved sets');
});
it('compares best reps at the same weight, not assistance or separate sides',()=>{
  const {lift,log,history}=fixture();
  expect(comparison(lift,log,history)).toContain('1 rep more at 60 kg');
  expect(comparison({...lift,name:'Assisted dips'},log,history)).toContain('individual');
  lift.rows[0].reps_left=5;
  expect(comparison(lift,log,history)).toContain('individual');
});
it('requires matching loads for a rep change',()=>{
  const {log,previous}=sample('normal');
  previous.forEach(s=>s.weight=45);
  expect(comparison(recapSummary(log).lifts[0],log,buildExerciseProgress([...log.sets,...previous]))).toContain('No matching');
});
it('suggests one rep per set only for an eligible rating and matching programme prescription',()=>{
  const {lift,log,exercise,history}=fixture();
  const suggest=(rating,ex=exercise,time=now)=>nextLift(lift,log,history,ex,rating,time);
  expect(suggest('right')).toContain('60 kg × 9, 9, 9');
  for(const v of [suggest(''),suggest('hard'),suggest('right',{...exercise,optional:true}),
    suggest('right',{...exercise,id:'other'}),suggest('easy',{...exercise,target_sets:4}),
    suggest('right',exercise,now+30*86400000)])expect(v).not.toContain('try 60');
  expect(lift.rows.map(r=>r.reps)).toEqual([8,8,8]);
});
it('respects planned rest and omits optional exercises from the preview',()=>{
  const {week,rows}=sample('normal');
  week.exercises[4].optional=true;
  expect(nextSession(week,rows,'2026-12-14')).toMatchObject({date:expect.stringMatching(/^Wednesday,? 16 Dec$/),title:'Lower body',text:'4 exercises · 40 min planned',to:'/workout/day/day1'});
  week.rest_dates=['2026-12-16'];
  expect(nextSession(week,rows,'2026-12-14').title).toBe('Back & core');
});
it('does not invent a date or recycle a completed programme day',()=>{
  const {week}=sample('normal');
  expect(nextSession(week,[],'2026-12-14').date).toBe('Flexible date');
  expect(nextSession({...week,next_day:'day0'},[],'2026-12-14').to).toBe('/workout?plan=current');
});
it('sends completed weeks to the report and new members to setup',()=>{
  const {week,rows}=sample('done');
  expect(nextSession(week,rows,'2026-12-14')).toMatchObject({to:'/workout/report',plan:'next'});
  expect(nextSession({},[],'2026-12-14').to).toContain('/onboarding');
});
