import {expect,it} from 'vitest';
import {cardContent} from '../achievementCards.js';
import {period,review,sessionsForReview} from '../progressReviews.js';

const today='2026-12-14',now=Date.parse(today+'T15:00:00');
const row=(id,d,weight=25,extra={})=>({id,log_id:'private'+id,completed_at:d+'T12:00:00',reps:6,weight,...extra});
const group=(sets,props={})=>({sets,exerciseId:'press',key:'press',name:'Incline press',...props});
const report=(sets,annual=false)=>review(sessionsForReview([group(sets)],now),today,annual,today);

it('matches elapsed calendar dates and clamps leap and short months',()=>{
  expect(period('2024-03-31',false,'2024-03-31').previousEnd).toBe('2024-02-29');
  expect(period('2024-02-29',true,'2024-02-29').previousEnd).toBe('2023-02-28');
  expect(period('2026-01-01',false,'2026-01-03').previousEnd).toBe('2025-12-03');
  expect(period('2026-11-01',false,today).previousEnd).toBe('2026-10-31');
  expect(period('2025-11-01',true,today).previousEnd).toBe('2024-12-31');
});
it('compares partial periods but checks the whole earlier history for weight bests',()=>{
  const rows=[row(1,'2026-11-14',20),row(2,'2026-11-30',40),row(3,today,35)];
  expect(report(rows)).toMatchObject({total:1,previousTotal:1,records:[]});
  expect(report([...rows,row(4,today,45)]).records).toEqual([{day:today,name:'Incline press',kg:45,was:40}]);
});
it('deduplicates rows and sessions while keeping separate workouts on a day',()=>{
  const r=report([row(1,today),row(1,today),row(2,today),row(3,today,30,{log_id:'private2'})]);
  expect(r).toMatchObject({total:2,sets:3,exercises:1,records:[]});
  expect(r.days.size).toBe(1);
});
it('ignores missing, excluded, future and warm-up entries',()=>{
  const rows=[{set_type:'warmup'},{cancelled_at:today},{excluded:true},{reps:0},{completed:false},{log_id:null},
    {completed_at:'no date'},{completed_at:today+'T16:00:00'}].map((props,i)=>row(i,today,25,props));
  expect(report(rows)).toMatchObject({total:0,sets:0,previousTotal:0});
});
it('keeps assisted and split movements out of weight records',()=>{
  const sets=[row(1,'2026-01-01',25),row(2,today,35,{reps_left:10})];
  expect(report(sets).records).toEqual([]);
  const history=[group([...sets,row(3,today,40)],{name:'Assisted pull-up'})];
  expect(review(sessionsForReview(history,now),today,false,today).records).toEqual([]);
});
it('shows only milestones earned in range and shares only aggregates',()=>{
  const rows=[row(1,'2025-12-15'),row(2,'2026-01-02'),row(3,'2026-01-30'),row(4,'2026-02-01'),row(5,today,35)];
  const r=report(rows,true);
  expect(r.months).toEqual([2,1,0,0,0,0,0,0,0,0,0,1]);
  expect(r.previousTotal).toBe(0);
  expect(r.milestone.title).toBe('5 workouts');
  for(const card of [r.card,r.milestone])expect(JSON.stringify(cardContent(card))).not.toMatch(/private|Incline|kg/);
  expect(report(rows.slice(0,4)).milestone).toBeUndefined();
});
