import {it,expect} from 'vitest';
import {partnerWeek,preferences,partnerMessage} from '../trainingPartners.js';

const source={week_start:'2026-12-14',sessions:[13,14,14,16,19,21].map(n=>({day:'2026-12-'+n,id:'private'}))};
const week=partnerWeek(source,'2026-12-17');
const friend={role:'Friend',name:'Alex',goal:4,target:5,start:week.start,progress:3};
it('counts distinct training days in this week through today',()=>{
  expect(week.total).toBe(2);
  expect(week.elapsed).toBe(4);
  expect(week.dates.at(-1)).toBe('2026-12-20');
});
it('does not present a missing or mismatched week as zero workouts',()=>{
  expect(()=>partnerWeek(null,'2026-12-17')).toThrow();
  expect(()=>partnerWeek(source,'2026-12-21')).toThrow();
  expect(partnerWeek({...source,sessions:[],fromDevice:true},'2026-12-17')).toMatchObject({total:0,offline:true});
});
it('resets partner progress on Monday while retaining goals',()=>{
  const next=partnerWeek({sessions:[],week_start:'2026-12-21'},'2026-12-21');
  expect(preferences(friend,next)).toMatchObject({goal:4,target:5,name:'Alex',progress:null});
  expect(preferences(friend,week)).toEqual(friend);
});
it('rejects invalid counts, nonexistent partners and trainer totals',()=>{
  for(const patch of [{progress:6},{progress:-1},{progress:1.2},{name:''},{role:'Trainer'}]){
    expect(preferences({...friend,...patch},week).progress).toBeNull();
  }
  expect(preferences({goal:0,target:100},week)).toMatchObject({goal:3,target:3});
});
it('shares only selected totals and excludes names and friend details',()=>{
  const msg=partnerMessage(week,friend,'update',true);
  expect(msg).toContain('2 days');
  expect(msg).toContain('4 days');
  expect(msg).not.toMatch(/Alex|private|3 days|5 days|2026-12/);
  expect(partnerMessage(week,friend,'update',false)).not.toContain('4 days');
});
it('invites without disclosing activity and asks trainers for feedback',()=>{
  expect(partnerMessage(week,friend,'invite',false)).not.toMatch(/trained|goal is/);
  expect(partnerMessage(week,{...friend,role:'Trainer'},'update',true)).toContain('suggest');
});
