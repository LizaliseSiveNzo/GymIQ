import {describe,it,expect} from 'vitest';
import {reportPeriod,weeklyReport} from '../weeklyReport.js';
import {buildExerciseProgress} from '../exerciseProgress.js';

const period=reportPeriod('2026-12-16'),now=Date.parse('2026-12-16T16:00:00');
const set=(day,weight,reps,overrides={})=>({
  exercise_id:'row',exercise_name:'Row',log_id:day,completed_at:day+'T09:00:00',
  weight,reps,completed:true,...overrides,
});
const report=(rows,options={})=>weeklyReport({period,now,history:buildExerciseProgress(rows),
  muscles:[{id:'back',name:'Back'}],catalogue:[{id:'row',name:'Row',primary_muscle_id:'back'}],...options});
const previous=set('2026-12-08',40,8),current=set('2026-12-14',40,10);

describe('weekly progress',()=>{
  it('compares the elapsed weekdays, including across month and year boundaries',()=>{
    expect(period).toMatchObject({start:'2026-12-14',end:'2026-12-16',priorStart:'2026-12-07',priorEnd:'2026-12-09'});
    expect(reportPeriod('2027-01-04',true)).toMatchObject({start:'2026-12-28',end:'2027-01-03',priorEnd:'2026-12-27'});
    expect(reportPeriod('2026-12-14').priorEnd).toBe('2026-12-07');
  });
  it('separates programme completions and total workouts, including manual activity',()=>{
    const week={days:[{id:1},{id:2,name:'Legs'}],statuses:{1:{complete:true}},
      sessions:[{day:period.start},{day:period.start,manual:true}]};
    const r=report([current],{week});
    expect(r).toMatchObject({logged:2,completed:1,goal:2,manual:1,sets:1,records:[]});
    expect(r.recommendation).toMatchObject({to:'/workout?plan=next',title:'Make room for Legs'});
  });
  it('compares best reps at the heaviest weight in common and counts heavier records once',()=>{
    const r=report([previous,current,set('2026-12-09',30,12),set('2026-12-14',30,14),set('2026-12-16',45,6),set('2026-12-16',45,7)]);
    expect(r.matches).toEqual([{id:'row',name:'Row',from:8,to:10,load:40}]);
    expect(r.records).toEqual([{id:'row',name:'Row',bestBefore:40,best:45,bestReps:7}]);
  });
  it('checks all earlier loads for PRs but compares only the same elapsed weekdays for volume',()=>{
    const r=report([previous,current,set('2026-12-12',50,5),set('2026-12-15',45,6)]);
    expect(r.records).toEqual([]);
    expect(r.priorSets).toBe(1);
    expect(r.parts[0]).toMatchObject({name:'Back',primary:2,prior:1});
  });
  it('ignores invalid sessions, excluded sets, warmups and future timestamps',()=>{
    const invalid=[{completed:false},{excluded:true},{cancelled_at:'cancelled'},{set_type:'warmup'},{completed_at:'2026-12-16T20:00:00'}];
    const r=report([previous,...invalid.map(x=>({...current,weight:80,...x}))]);
    expect(r).toMatchObject({sets:0,records:[],matches:[]});
  });
  it('avoids records for baseline, assisted, unnamed and paired sets',()=>{
    for(const overrides of [{exercise_name:'Assisted row'},{exercise_id:null},{reps_left:7,weight_left:30}]){
      expect(report([{...previous,...overrides},{...current,weight:50,...overrides}]).records).toEqual([]);
    }
    expect(report([current]).records).toEqual([]);
  });
  it('averages only complete days with entries and leaves unavailable data unknown',()=>{
    const food=period.dates.slice(0,3).map((day,i)=>({day,kcal:1800+500*i,entries:i===2?0:2,complete:i!==1}));
    expect(report([],{food}).nutrition).toMatchObject({days:3,complete:1,average:1800,marks:['complete','partial','empty','future','future','future','future']});
    expect(report([],{food:food.slice(1)}).nutrition).toBeNull();
    expect(report([]).nutrition).toBeNull();
  });
});
