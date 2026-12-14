import {expect,it} from 'vitest';
import {buildExerciseProgress} from '../exerciseProgress.js';
import {coachBrief,coachContext,focusForToday} from '../adaptiveCoach.js';

import {addDays} from '../../../../supabase/functions/_shared/workoutWeek.js';
const today='2026-12-14';
const programmeDays=['Upper body','Back & arms','Legs & core'].map((name,i)=>({id:'d'+i,name}));
function sample(key){
 const rows=[],feedback=[],logs=[];
 const slots=['d0','','d1','','d2','','rest'];
 const versions=[{starts_on:'2026-10-19',slots}];
 function log(day,index,reps,effort){
   const name=['Incline bench press','Seated row','Leg press'][index],kg=[60,40,100][index];
   const id='log'+day,exercise_id='lift'+index;
   logs.push({id,day_id:'d'+index});
   for(let j=0;j<3;j++)rows.push({id:id+j,log_id:id,exercise_id,exercise_name:name,weight:kg,reps:reps-j,
     set_number:j+1,completed:true,completed_at:day+'T12:00:00'});
   feedback.push({log_id:id,exercise_key:exercise_id,effort});
 }
 if(key==='new')log('2026-12-07',1,9,'right');
 else if(key!=='empty'){
   for(let i=0;i<8;i++){
     const start=addDays(today,7*(i-8));
     log(start,0,[6,7,7,8,8,8,8,8][i],i>5?'hard':'right');
     if(i!==5)log(addDays(start,2),1,8+Math.floor(i/2),'right');
     log(addDays(start,key==='steady'||i<5?4:5),2,i<6?10:11,'easy');
   }
 }
 return {rows,feedback,logs,versions};
}
function trainingWeek(key){
 const exercises=['Incline bench press','Seated row','Shoulder press','Cable curl'].map((name,i)=>({day_id:'d0',name,exercise_id:'lift'+(i>1?i+2:i)}));
 return {week_start:today,days:programmeDays,programme:{id:'p',session_minutes:45},sessions:[],exercises,statuses:{},next_day:'d0',rest_dates:key==='rest'?[today]:[]};
}
const check={energy:'Low',soreness:'Strong',motivation:'Steady'};


function context(key='normal'){
 const {versions,rows,logs,feedback}=sample(key);
 const plan={versions,days:programmeDays,ids:new Map(logs.map(l=>[l.id,l.day_id])),rest:[]};
 return coachContext({today,week:trainingWeek(key),schedule:versions,history:buildExerciseProgress(rows),ratings:feedback,plan});
}
it('identifies the relevant lift in the planned workout and gives dated evidence',()=>{
 const c=context(),card=coachBrief(c);
 expect(card.body).toContain('Incline bench press');
 expect(card.prompt).toContain('30 Nov');
 expect(card.facts[1].points.at(-1).effort).toBe('hard');
 expect(card.to).toBe('/workout/day/d0');
});
it('adjusts the question for shorter and lighter alternatives without changing the plan',()=>{
 const c=context(),before=JSON.stringify(c);
 const prompts=['normal','short','light'].map(choice=>coachBrief(c,null,'today',choice).prompt);
 expect(new Set(prompts).size).toBe(3);
 expect(prompts[1]).toContain('20 minutes');
 expect(prompts[2]).toContain('leave out');
 expect(JSON.stringify(c)).toBe(before);
});
it('keeps raw check-in values and identifiers out of all generated requests',()=>{
 const c=context();
 expect(coachBrief(c,check).body).toMatch(/soreness/);
 for(const topic of ['today','strength','schedule']){
   const p=coachBrief(c,check,topic).prompt;
   expect(p).not.toMatch(/soreness|motivation|low energy|log2026|lift0|sore|tired/i);
   expect(p.length).toBeLessThan(2000);
 }
});
it('calculates comparisons for the selected exercise',()=>{
 const gain=coachBrief(context(),null,'strength','normal','lift1');
 expect(gain.body).toContain('10 to 11 reps');
 expect(gain.prompt).toContain('Seated row');
 expect(gain.prompt).not.toContain('Incline');
});
it('uses verified schedule matches and avoids guessing a cause',()=>{
 const s=coachBrief(context(),null,'schedule');
 expect(s.body).toContain('Saturday in 3 of 4');
 expect(s.to).toBe('/workout?plan=next');
 expect(coachBrief(context('steady'),null,'schedule').title).toContain('Monday');
});
it('gives a first-session starting point without inventing a trend',()=>{
 expect(coachBrief(context('new'),null,'strength').title).toBe('Build a comparison');
 expect(coachBrief(context('empty'),null,'schedule').title).toBe('Choose one day to protect');
});
it('respects rest, completed sessions, incomplete data and unfinished workouts',()=>{
 const week=trainingWeek('normal'),slots=sample('normal').versions;
 expect(coachBrief(context('rest')).title).toBe('Keep today open');
 expect(focusForToday(week,null,today).state).toBe('unknown');
 expect(focusForToday({...week,fromDevice:true},slots,today).state).toBe('unknown');
 expect(focusForToday({...week,unfinished:{id:'1'}},slots,today).state).toBe('resume');
 expect(focusForToday({...week,sessions:[{day:today}]},slots,today).state).toBe('logged');
 expect(focusForToday({...week,programme:null},slots,today).state).toBe('free');
 const statuses=Object.fromEntries(week.days.map(d=>[d.id,{complete:true}]));
 expect(focusForToday({...week,statuses},slots,today).state).toBe('complete');
});
