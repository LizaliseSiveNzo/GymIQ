import {it,expect} from 'vitest';
import {trainingPatterns,windowFor} from '../trainingPatterns.js';
import {buildExerciseProgress} from '../exerciseProgress.js';
import {addDays} from '../../../../supabase/functions/_shared/workoutWeek.js';

const today='2026-12-14';
function data(){
  const rows=[],ratings=[],ids=new Map();
  for(let i=0;i<4;i++){
    const day=addDays(today,-23+7*i),log_id='L'+i;
    const row={exercise_id:'x',exercise_name:'Press',log_id,completed_at:day+'T12:00:00',weight:40,reps:8};
    rows.push({...row,id:log_id+'a'},{...row,id:log_id+'b',reps:6});
    ratings.push({log_id,exercise_key:'x',effort:i<2?'right':'hard'});
    ids.set(log_id,'legs');
  }
  const plan={ids,days:[{id:'legs',name:'Leg day'}],rest:[],
    versions:[{starts_on:'2026-10-01',slots:['','','','','legs','','']}]};
  return {rows,ratings,plan};
}
function report({rows,ratings,plan},weeks=4){
  return trainingPatterns({today,weeks,history:buildExerciseProgress(rows),ratings,plan});
}

it('uses completed calendar weeks with year rollover',()=>{
  expect(windowFor('2027-01-03',4)).toEqual({start:'2026-11-30',end:'2026-12-27'});
  expect(windowFor(today,8)).toEqual({start:'2026-10-19',end:'2026-12-13'});
});
it('counts distinct logs and links the planned workout to the actual log',()=>{
  const r=report(data());
  expect(r.count).toBe(4);
  expect(r.days[5].dates).toHaveLength(4);
  expect(r.moves[0]).toMatchObject({i:4,to:5,n:4});
  expect(r.moves[0].dates[0]).toEqual({planned:'2026-11-20',actual:'2026-11-21',log:'L0'});
});
it('resolves revisions and marked rest without applying the current plan backwards',()=>{
  const d=data();
  d.plan.versions.push({starts_on:'2026-12-01',slots:['','','','','','legs','']});
  expect(report(d).moves).toEqual([]);
  d.plan.versions.pop();d.plan.rest.push({rest_date:'2026-11-20'});
  expect(report(d).moves[0].dates).toHaveLength(3);
});
it('never calls a different programme day a reschedule or implies a missed workout',()=>{
  const d=data();
  d.plan.ids.set('L1','other');d.plan.ids.set('L2',null);
  expect(report(d).moves).toEqual([]);
  expect(report(d).consistent.name).toBe('Saturday');
  expect(report(d,8).consistent).toBeNull();
  expect(report(d,8).moves).toEqual([]);
});
it('ignores current, cancelled and warm-up sessions and requires three dates',()=>{
  const d=data();
  d.rows.forEach(row=>{
    if(row.log_id==='L1')row.cancelled_at='x';
    if(row.log_id==='L2')row.set_type='warmup';
    if(row.log_id==='L3')row.completed_at=today+'T09:00:00';
  });
  expect(report(d)).toMatchObject({count:1,consistent:null,lifts:[],moves:[]});
});
it('uses the top set and matches effort by exercise and workout together',()=>{
  const d=data();d.ratings[2].exercise_key='other';
  const lift=report(d).lifts[0];
  expect(lift.same).toBe(4);
  expect(lift.points.map(p=>p.reps)).toEqual([8,8,8,8]);
  expect(lift.rated).toHaveLength(3);
  expect(lift.hard).toBe(1);
});
it('breaks a run on a weight change even if the earlier weight was logged again',()=>{
  const d=data();d.rows[4].weight=45;
  expect(report(d).lifts).toEqual([]);
});
it('compares the best reps across dates and excludes assistance and split-side sets',()=>{
  const d=data();d.rows[6].reps=10;
  expect(report(d).lifts[0]).toMatchObject({delta:2,same:1});
  d.rows[6].reps_left=5;
  expect(report(d).lifts).toEqual([]);
  d.rows.forEach(r=>{r.exercise_name='Assisted dips';delete r.reps_left;});
  expect(report(d).lifts).toEqual([]);
});
it('keeps logged dates when the schedule or ratings are unavailable',()=>{
  const r=report({...data(),ratings:null,plan:null});
  expect(r).toMatchObject({missingRatings:true,missingPlan:true,count:4,moves:[]});
  expect(r.lifts[0].rated).toHaveLength(0);
});
