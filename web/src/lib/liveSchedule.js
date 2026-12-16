import {addDays,dayKey,weekStart} from '../../../supabase/functions/_shared/workoutWeek.js';
import {patternAt,assignSlot} from './trainingSchedule.js';
import {validDay} from './liveHistory.js';

const weekday=date=>(new Date(date+'T12:00Z').getUTCDay()+6)%7;
function scheduled(data,date){
  return patternAt(data.patterns,date,data.days)?.[weekday(date)]||'';
}
function name(data,id){
  return data.days.find(d=>d.id===id)?.name||(id==='rest'?'Rest':'Flexible');
}
export function upcoming(data){
  const {today,days,rest,done}=data;
  return {today,programme_days:days.map(d=>d.name),
    schedule:Array.from({length:14},(_,i)=>{
      const date=addDays(today,i),slot=scheduled(data,date);
      return {date,plan:rest.includes(date)?'Marked rest':name(data,slot),
        already_done_this_week:!!slot&&done.includes(slot)&&weekStart(date)===weekStart(today)};
    }),note:'Flexible means no assigned workout. Only saved slots are scheduled.'};
}

export function prepareMove(data,args){
  const {today,days,rest,patterns,done,active,programme}=data;
  const {date,from,workout,repeat}=args;
  if(!validDay(date)||date<today||typeof repeat!=='boolean')throw Error('Choose a future or current date and confirm whether to repeat weekly.');
  const monday=weekStart(today),next=addDays(monday,7);
  const targetWeek=weekStart(date);
  if(targetWeek!==monday&&!(targetWeek===next&&repeat))throw Error('One-time moves are available this week. Weekly changes can start this week or next Monday.');
  const day=days.filter(d=>d.name.toLowerCase()===String(workout||'').trim().toLowerCase());
  if(day.length!==1)throw Error('Choose one exact workout from your schedule.');
  const id=day[0].id;
  if(rest.includes(date))throw Error('Choose a date without a marked rest day.');
  if(active.includes(id)||(targetWeek===monday&&done.includes(id)))throw Error('Choose a workout that is not active or already completed this week.');
  const start=targetWeek===monday?today:next;
  const slots=patternAt(patterns,start,days)||Array(7).fill('');
  const prior=slots.indexOf(id);
  const source=prior<0?null:addDays(targetWeek,prior);
  if(source===date)throw Error('That workout is already scheduled there.');
  if(from&&from!==source)throw Error('The original date does not match your current schedule.');
  if(slots[weekday(date)]&&slots[weekday(date)]!=='rest')throw Error('That date already has a workout. Pick a free date.');
  if(patterns.some(r=>r.starts_on>start&&r.starts_on<addDays(targetWeek,7)))
    throw Error('There is another schedule change this week. Use the weekly planner.');
  if(repeat&&patterns.some(r=>r.starts_on>start))throw Error('A later saved schedule would supersede this change. Review the weekly planner.');
  const changes=[{starts_on:start,slots:assignSlot(slots,weekday(date),id)}];
  if(!repeat&&!patterns.some(r=>r.starts_on===next))changes.push({starts_on:next,slots});
  return {programme,changes,details:day[0].name+(source?' from '+source:'')+' to '+date+
    (repeat?' · Repeats weekly from '+start:' · This week only. Next week stays unchanged.')+
    (slots[weekday(date)]==='rest'?' Replaces scheduled rest.':'')};
}

export async function scheduleSnapshot(db,user,today=dayKey()){
  const p=await db.from('workout_programmes').select('id,programme_days(id,name,label,sort_order)').eq('client_id',user)
    .eq('is_active',true).order('created_at',{ascending:false}).limit(1).maybeSingle();
  if(p.error||!p.data)throw Error('Choose an active programme first.');
  const programme=p.data.id;
  const [patterns,rest,logs]=await Promise.all([
    db.from('training_schedules').select('starts_on,slots').eq('user_id',user).eq('programme_id',programme).order('starts_on',{ascending:false}).limit(10),
    db.from('workout_rest_days').select('rest_date').eq('user_id',user).gte('rest_date',today).lte('rest_date',addDays(today,13)),
    db.from('workout_logs').select('day_id,completed_at').eq('client_id',user).is('cancelled_at',null)
      .or('completed_at.is.null,completed_at.gte.'+new Date(weekStart(today)+'T00:00:00').toISOString())
  ]);
  if(patterns.error||rest.error||logs.error)throw Error('Could not verify the current schedule.');
  return {today,programme,patterns:patterns.data,
    days:p.data.programme_days.sort((a,b)=>a.sort_order-b.sort_order).map(d=>({id:d.id,name:d.name||d.label})),
    rest:rest.data.map(r=>r.rest_date).sort(),done:logs.data.filter(l=>l.completed_at).map(l=>l.day_id).sort(),
    active:logs.data.filter(l=>!l.completed_at).map(l=>l.day_id).sort()};
}

// Only a tap on the review card calls this function. The two rows for a
// one-week move are written by one transactional PostgREST statement.
export async function confirmMove(db,user,preview,args,active){
  if(!active())throw Error('This review is no longer active.');
  const current=await scheduleSnapshot(db,user);
  if(!active()||JSON.stringify(current)!==JSON.stringify(preview))throw Error('Your schedule changed. Please ask again.');
  const {programme,changes}=prepareMove(current,args);
  const rows=changes.map(change=>({...change,user_id:user,programme_id:programme}));
  const {error}=await db.from('training_schedules').upsert(rows,{onConflict:'user_id,programme_id,starts_on'});
  if(error)throw Error('Could not save your schedule. Please review the weekly planner.');
  window.dispatchEvent(new Event('gymiq-coach-updated'));
}
