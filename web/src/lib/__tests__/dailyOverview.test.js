import {describe,it,expect} from 'vitest';
import {dayOverview,exerciseBrief,focusExercise} from '../dailyOverview.js';
import {buildExerciseProgress} from '../exerciseProgress.js';

const today='2026-12-16';
const planned={today,days:[{id:'a'},{id:'b'}],completed:1,sessions:[],premium:true,plan:{next:'b',nextDate:today}};
const item=focusExercise({name:'Incline bench press',exercise_id:'incline',target_reps:'8-12',target_sets:3});
const now=Date.parse('2026-12-16T09:00:00Z');
const rows=[1,2,3].map(set_number=>({log_id:'l',exercise_id:'incline',exercise_name:'Incline bench press',completed_at:'2026-12-09T11:00:00Z',set_number,weight:60,reps:8,completed:true}));
const feedback=[{log_id:'l',exercise_key:'incline',effort:'right'}];
const brief=(data=rows,rating=feedback)=>exerciseBrief(item,buildExerciseProgress(data),rating,now);

describe('daily overview',()=>{
 it('opens the workout review without starting a session',()=>{
  expect(dayOverview(planned)).toMatchObject({state:'train',to:'/workout/day/b'});
  expect(dayOverview({...planned,plan:{next:'a'}})).toMatchObject({state:'train',to:'/workout/day/a'});
 });
 it('distinguishes scheduled rest, later training, and no scheduled sessions',()=>{
  const next={next:'b',nextDate:'2026-12-18'};
  expect(dayOverview({...planned,plan:{...next,resting:true}})).toMatchObject({state:'rest',action:'Preview workout'});
  expect(dayOverview({...planned,plan:next}).state).toBe('later');
  expect(dayOverview({...planned,plan:{}}).state).toBe('open');
 });
 it('prioritises a finished workout and a completed programme',()=>{
  const logged={...planned,sessions:[{day:today,id:'saved'}]};
  expect(dayOverview(logged).to).toBe('/workout/history/saved');
  expect(dayOverview({...logged,completed:2}).to).toBe('/coach?checkin=1');
  expect(dayOverview({...logged,sessions:[...logged.sessions,{day:today,id:'later'}]}).to).toBe('/workout/history');
 });
 it('keeps freestyle access and offers programme setup for premium',()=>{
  const empty={...planned,days:[],completed:0,plan:{}};
  expect(dayOverview({...empty,premium:false}).to).toBe('/workout/session/free');
  expect(dayOverview(empty).to).toBe('/onboarding?new=1');
 });
 it('uses only completed working sets for the same movement and caps reps at the prescribed limit',()=>{
  const result=brief([...rows,{...rows[0],weight:120,exercise_id:'other',exercise_name:'Other'},{...rows[0],set_type:'warmup'},{...rows[0],completed:false}]);
  expect(result).toMatchObject({last:[8,8,8],target:[9,9,9],weight:60});
  expect(brief([rows[0],rows[1],{...rows[2],reps:12}]).target).toEqual([9,9,12]);
  expect(brief(rows.map(r=>({...r,reps:12}))).target).toBeUndefined();
 });
 it('withholds targets on new, stale, mixed, assisted, uneven or incomplete records',()=>{
  expect(brief([]).last).toBeUndefined();
  for(const group of [rows.slice(1),rows.map(r=>({...r,completed_at:'2026-10-01'})),
    rows.map(r=>({...r,reps_left:7})),rows.map(r=>({...r,weight:0})),
    [...rows.slice(1),{...rows[0],weight:70}]]){
    expect(brief(group).target).toBeUndefined();
  }
  expect(exerciseBrief({...item,name:'Assisted pull up'},buildExerciseProgress(rows),feedback,now).target).toBeUndefined();
 });
 it('requires a matching effort rating and respects a hard session',()=>{
  for(const rating of [[],[{...feedback[0],log_id:'past'}],[{...feedback[0],exercise_key:'different'}],[{...feedback[0],effort:'hard'}]]){
    expect(brief(rows,rating).target).toBeUndefined();
  }
 });
});
