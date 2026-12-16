import {it,expect,vi} from 'vitest';
import {completedSessions,trainingReport,historyWindow,lifetimeRecords,nutritionReport} from '../liveHistory.js';
import {liveMemory} from '../liveMemory.js';
import {prepareMove,confirmMove,upcoming} from '../liveSchedule.js';

const today='2026-03-18'; // Wednesday
const set={completed:true,exercise_name:'Row',weight:30,reps:8,set_number:1};
function log(date,name,reps=8){
  return {id:date+name,completed_at:date+'T12:00:00',programme_days:{name},
    logged_sets:[{...set,reps},{...set,set_type:'warmup'},{...set,completed:false}]};
}
const logs=[log('2026-03-17','Pull',10),log('2026-03-16','Push'),log('2026-03-14','Core'),log('2026-03-13','Pull'),
  log('2026-03-11','Legs'),log('2026-03-10','Upper')];
const history=completedSessions(logs);
it('returns all four named sessions and distinguishes calendar week from rolling week',()=>{
  const output=period=>trainingReport(history,historyWindow({period},today)).sessions.map(s=>s.workout);
  expect(output('last_week')).toEqual(['Core','Pull','Legs','Upper']);
  expect(output('last_7')).toEqual(['Pull','Push','Core','Pull']);
  expect(history[0].exercises).toEqual(['Row']);
  expect(history[0].working_sets).toBe(1);
});
it('keeps past months and leap days separate',()=>{
  expect(historyWindow({period:'month',day:'2024-02-08'},today)).toEqual({from:'2024-02-01',to:'2024-02-29'});
  expect(()=>historyWindow({day:'2025-02-29'},today)).toThrow();
  expect(()=>historyWindow({day:'2027-01-01'},today)).toThrow();
});
it('preserves multiple sessions, skips removed sets and avoids invented activity',()=>{
  const s=log(today,'A');s.excluded_exercises=['nm_Row'];
  expect(completedSessions([s,{...s,cancelled_at:today}])).toEqual([]);
  expect(completedSessions([log(today,'A'),log(today,'B')])).toHaveLength(2);
  expect(completedSessions([{...s,note:'GYMIQ_MANUAL_ACTIVITY:1'}])[0].working_sets).toBe(0);
});
it('compares performed sets and finds real lifetime bests',()=>{
  const summary=trainingReport(history,historyWindow({},today),{query:'row'});
  expect(summary.comparisons[0].matched_set).toMatchObject({previous_reps:8,latest_reps:10,delta:2});
  expect(summary.performed[0].sets[0].sets[0]).toEqual([30,10]);
  expect(lifetimeRecords(history,'row').records[0].heaviest.reps).toBe(10);
  expect(lifetimeRecords(history,'bench').records).toHaveLength(0);
});
it('ignores missing and partial days for the average and guide comparison',()=>{
 const rows=[{day:'2026-03-01',entries:0,kcal:0},{day:'2026-03-02',entries:1,kcal:15},{day:'2026-03-03',entries:3,kcal:1810,complete:true,target:1800}];
 expect(nutritionReport(rows,historyWindow({},today))).toMatchObject({days_logged:2,days_complete:1,average_complete_kcal:1810,mean_vs_guide_kcal:10});
 expect(nutritionReport(rows.slice(0,2),historyWindow({},today)).average_complete_kcal).toBeNull();
});
it('coalesces reads, suppresses immediate duplicate replies and invalidates on change',async()=>{
 const client={};for(const k of ['select','eq','is','not','gte','lt','order','from'])client[k]=()=>client;
 client.range=vi.fn(async()=>({data:logs}));
 const memory=liveMemory(client,'one',()=>true),args={area:'training',period:'last_week'};
 const [a,b]=await Promise.all([memory.read(args,today),memory.read({...args,period:'last_7'},today)]);
 expect(client.range).toHaveBeenCalledTimes(1);
 expect(memory.response('read',args,a)).toBe(a);
 expect(memory.response('read',args,b).already_returned).toBe(true);
 memory.clear();await memory.read(args,today);expect(client.range).toHaveBeenCalledTimes(2);
});
const base={programme:'p',today,patterns:[],days:[{id:'a',name:'Pull'},{id:'b',name:'Core'}],rest:[],done:[],active:[]};
const args={workout:'Pull',date:'2026-03-20',repeat:false};
it('can schedule an unassigned workout and restore next week without changing logs',()=>{
 expect(upcoming(base).schedule[0].plan).toBe('Flexible');
 const preview=prepareMove(base,args);
 expect(preview.changes[0].slots[4]).toBe('a');
 expect(preview.changes[1]).toEqual({starts_on:'2026-03-23',slots:Array(7).fill('')});
 expect(base.patterns).toEqual([]);
});
it('moves a planned day once and preserves the existing following Monday',()=>{
 const slots=['','','a','','','',''];
 const p={...base,patterns:[{starts_on:'2026-03-23',slots},{starts_on:today,slots}]};
 const result=prepareMove(p,{...args,from:today});
 expect(result.changes).toEqual([{starts_on:today,slots:['','','','','a','','']}]);
 expect(()=>prepareMove(p,{...args,repeat:true})).toThrow();
});
it('rejects conflicts, past dates, active sessions, implicit scope or stale consent',async()=>{
 for(const extra of [{active:['a']},{done:['a']},{rest:[args.date]},{patterns:[{starts_on:today,slots:['','','','','b','','']}]}])
   expect(()=>prepareMove({...base,...extra},args)).toThrow();
 expect(()=>prepareMove(base,{...args,repeat:undefined})).toThrow();
 expect(()=>prepareMove(base,{...args,date:'2026-03-17'})).toThrow();
 expect(()=>prepareMove(base,{...args,date:'2026-03-24'})).toThrow();
 expect(prepareMove(base,{...args,date:'2026-03-24',repeat:true}).changes.length).toBe(1);
 await expect(confirmMove({},'owner',base,args,()=>false)).rejects.toThrow();
});
