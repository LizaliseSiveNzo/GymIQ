import {it,expect} from 'vitest';
import {addDays} from '../../../../supabase/functions/_shared/workoutWeek.js';
import {healthValues,mergeHistory} from '../phoneHealth.js';
import {compare,liftOptions} from '../performancePatterns.js';

const today='2026-12-15';
const series=[1,0,3,4,5,6,7];
const snapshot=(day=today,hour=15,steps=series,sleep=series)=>
  healthValues([1,new Date(day+'T'+hour+':00:00').getTime(),day,steps,sleep,null]);
it('merges by date, replaces readings, drops unshared categories and never carries partial days forward',()=>{
  const first=mergeHistory([],snapshot('2026-12-10',10),'2026-12-10');
  expect(first).toHaveLength(6);
  expect(first[1].steps).toBe(0);
  const next=mergeHistory(first,snapshot(today,15,[1,2,null,4,5,6,7],null),today);
  expect(next.every(r=>r.sleep===null)).toBe(true);
  expect(next.find(r=>r.day==='2026-12-09').steps).toBe(1);
  expect(next.find(r=>r.day==='2026-12-11')).toBeUndefined();
  expect(next.at(-1).day).toBe('2026-12-14');
  const current=mergeHistory(next,snapshot(),today);
  expect(current.at(-1)).toEqual({day:today,steps:null,sleep:7});
  expect(mergeHistory(current,snapshot(today,15,null,series),today).some(r=>r.steps!=null)).toBe(false);
});
it('rolls off at 56 calendar days, including across year and month boundaries',()=>{
  let h=[];
  for(let i=0;i<80;i++){
    const d=addDays(today,i);
    h=mergeHistory(h,snapshot(d),d);
  }
  expect(h.length).toBe(56);
  expect(h[0].day).toBe(addDays(today,24));
  expect(h.at(-1).day).toBe(addDays(today,79));
});
const set={exercise_name:'Bench',exercise_id:'abc',weight:60,reps:8,completed:true};
const logs=Array.from({length:8},(_,i)=>({id:i,created_at:addDays(today,-i)+(i%2?'T14:00':'T08:00'),
  logged_sets:[set,{...set,reps:i%2?10:7},{...set,reps:100,set_type:'warmup'},
    {...set,reps:20,reps_left:20},{...set,weight:75},{...set,reps:80,completed:false}]}));
it('compares one best set per workout at the same load and excludes incomplete evidence',()=>{
  const history=logs.map((_,i)=>({day:addDays(today,-i-1),steps:i%2?10000:0,sleep:480}));
  const lifts=liftOptions(logs,history);
  expect(lifts).toHaveLength(2);
  const lift=lifts.find(l=>l.kg===60);
  expect(compare(lift,0,8,today).avg).toEqual([8,10]);
  expect(compare(lift,1,8,today).avg).toEqual([8,10]);
  expect(compare(lift,0,1,today).avg).toBeNull();
  expect(compare(lift,2,8,today).included).toHaveLength(4);
  expect(compare(lift,2,8,today).enough).toBe(false);
  expect(compare(liftOptions(logs,[])[0],1,8,today).included).toHaveLength(0);
  expect(liftOptions([{...logs[0],excluded_exercises:['nm_Bench']}],[])).toEqual([]);
  expect(compare(lift,0,8,today).bins.flatMap(b=>b.rows)).toHaveLength(8);
});
