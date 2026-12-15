import {it,expect} from 'vitest';
import {weekly,awards} from '../stepMilestones.js';
import {workoutOptions,matchesChoice,sessionChoice,hiddenForSession} from '../workoutOption.js';

const rows=Array.from({length:5},(_,i)=>({id:String(i),name:'Lift '+i,target_sets:3,exercise_id:String(i)}));
const options=workoutOptions(rows,45);
const pending={id:'confirm',day:'d',date:'2026-12-15',signature:options.signature};
const items=rows.map(r=>({peId:r.id,key:'pe_'+r.id,name:r.name,exerciseId:r.id,scheme:{sets:r.target_sets}}));
const input={pending,day:'d',date:pending.date,ticket:pending.id,items,log:{id:'log1'}};
it('keeps the first 3 of 5 with their existing targets and keeps the full workout intact',()=>{
  expect(options.keep).toEqual(rows.slice(0,3));
  expect(options.skipped).toEqual(rows.slice(3));
  expect(options.brief).toBe(25);
  expect(options.sets).toBe(9);
  expect(rows).toHaveLength(5);
  expect(workoutOptions(rows.slice(0,2))).toBeNull();
  expect(workoutOptions([...rows,{name:'Make up',optional:true}]).skipped.length).toBe(3);
});
it('does not apply a stale, unconfirmed or changed selection',()=>{
  expect(matchesChoice(null,options,input.day,input.date)).toBe(false);
  for(const patch of [{date:'2026-12-16'},{day:'different'},{ticket:null},{ticket:'wrong'},{pending:null},
    {resume:true},{log:{id:'prior',duration_sec:90}},{hasSets:true},{items:items.slice(1)},{items:[...items].reverse()},{log:{id:'l',session_plan:[]}}])
    expect(sessionChoice({...input,...patch})).toBeNull();
});
it('binds a confirmation to one open log and never hides recorded sets',()=>{
  const running=sessionChoice(input);
  expect(running.omit).toEqual(['pe_3','pe_4']);
  const resume={...input,running,ticket:null,pending:null,resume:true,hasSets:true};
  expect(sessionChoice(resume)).toEqual(running);
  expect(sessionChoice({...resume,log:{id:'log2'}})).toBeNull();
  expect(hiddenForSession(items,running.omit,{pe_3:[{reps:8}]})).toEqual(['pe_4']);
  expect(hiddenForSession(items,[],{})).toEqual([]);
});
it('separates missing days from zero and breaks a streak on a gap',()=>{
  const sample=[null,5600,0,null,10400,8200,4206];
  expect(weekly(sample)).toMatchObject({count:5,avg:5681});
  expect(awards(sample)).toHaveLength(1);
  expect(weekly([10000,11000,null,13000]).streak).toBe(2);
  expect(awards([])).toEqual([]);
  expect(weekly([null,null]).avg).toBeNull();
});
it('only awards steps actually earned in the snapshot',()=>{
  const list=awards([6310,10860,8450,5240,10120,11260,11840]);
  expect(list.map(a=>a.dates)).toEqual([[1,4,5,6],[4,5,6],[6]]);
});
