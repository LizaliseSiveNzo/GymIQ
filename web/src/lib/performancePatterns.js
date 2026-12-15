import {addDays,dayKey} from '../../../supabase/functions/_shared/workoutWeek.js';

export const topics=[
 {label:'Training time',names:['Morning','Afternoon'],detail:'We compare local workout start times before noon with noon to 18:00. Evening sessions are excluded.'},
 {label:'Steps',names:['Under 10,000','10,000 or more'],detail:'We use the previous calendar day’s steps, so the workout itself doesn’t count towards the total. The split is a comparison point, not a goal.'},
 {label:'Sleep',names:['Under 7 hours','7 hours or more'],detail:'Sleep is measured from noon to noon. We include workouts starting after that window closes. Seven hours is a comparison point, not a goal.'}
];
export const num=n=>n.toLocaleString('en-GB',{maximumFractionDigits:2});
export const count=n=>n+' '+(n===1?'workout':'workouts');
export const dateLabel=day=>new Date(day+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'});

// The server supplies only workouts. Join to private phone readings in memory.
export async function fetchWorkouts(client,user,today){
  const {data,error}=await client.from('workout_logs')
    .select('id,created_at,excluded_exercises,logged_sets(exercise_id,exercise_name,programme_exercise_id,set_number,weight,reps,reps_left,completed,set_type)')
    .eq('client_id',user).is('cancelled_at',null).not('completed_at','is',null)
    .gte('created_at',new Date(addDays(today,-55)+'T00:00:00').toISOString())
    .lt('created_at',new Date(addDays(today,1)+'T00:00:00').toISOString())
    .order('created_at',{ascending:false});
  if(error||!data||data.length>=1000)throw Error('Workout history unavailable');
  return data;
}

export function liftOptions(logs,history){
  const readings=new Map(history.map(r=>[r.day,r])),lifts=new Map();
  for(const log of logs){
    if(!log.created_at||!Number.isFinite(Date.parse(log.created_at)))continue;
    const time=new Date(log.created_at),day=dayKey(time),hour=time.getHours();
    const start=time.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
    const steps=readings.get(addDays(day,-1))?.steps;
    const sleep=hour>=12?readings.get(day)?.sleep:null;
    const ordered=[...(log.logged_sets||[])].sort((a,b)=>a.set_number-b.set_number);
    for(const s of ordered){
      const name=s.exercise_name?.trim(),kg=Number(s.weight),reps=Number(s.reps);
      const excluded=s.programme_exercise_id?'pe_'+s.programme_exercise_id:'nm_'+s.exercise_name;
      if(!s.completed||s.set_type==='warmup'||log.excluded_exercises?.includes(excluded)||
         !name||/assist/i.test(name)||s.reps_left!=null||!Number.isFinite(kg)||kg<=0||
         !Number.isInteger(reps)||reps<=0)continue;
      const key=(s.exercise_id||'name:'+name.toLowerCase())+'/'+kg;
      if(!lifts.has(key))lifts.set(key,{name,kg,key,sessions:new Map()});
      const {sessions}=lifts.get(key);
      if(!sessions.has(log.id))sessions.set(log.id,{id:log.id,day,start,hour,steps,sleep,peak:0,sets:[]});
      const row=sessions.get(log.id);
      row.sets.push(reps);
      row.peak=Math.max(row.peak,reps);
    }
  }
  return [...lifts.values()].map(({sessions,...lift})=>({...lift,rows:[...sessions.values()]}))
    .sort((a,b)=>b.rows.length-a.rows.length||a.name.localeCompare(b.name));
}
function bucket(r,t){
  if(t===0)return r.hour>=18?null:Number(r.hour>=12);
  if(t===1)return r.steps==null?null:Number(r.steps>=10000);
  return r.sleep==null?null:Number(r.sleep>=420);
}
export function compare(lift,topic,weeks,today){
  const start=addDays(today,1-7*weeks);
  const rows=lift.rows.filter(r=>r.day>=start&&r.day<=today);
  const included=rows.map(r=>({...r,group:bucket(r,topic)})).filter(r=>r.group!=null);
  const groups=[0,1].map(g=>included.filter(r=>r.group===g));
  const enough=groups.every(g=>g.length>=4);
  const avg=enough?groups.map(g=>g.reduce((a,r)=>a+r.peak,0)/g.length):null;
  const bins=Array.from({length:weeks},(_,i)=>{
    const day=addDays(start,7*i);
    return {day,rows:included.filter(r=>r.day>=day&&r.day<addDays(day,7))};
  });
  const excluded=rows.length-included.length;
  const peak=Math.max(1,...included.map(r=>r.peak));
  let headline='A little more history first';
  let text=count(included.length)+' matched. We show averages once each group has at least four workouts.';
  let context=topics[topic].detail;
  if(enough){
    const delta=Number((avg[1]-avg[0]).toFixed(2)),higher=delta>0?1:0,gap=Math.abs(delta);
    const labels=[['in the morning','in the afternoon'],['after days below 10,000 steps','after days with 10,000+ steps'],['after less than 7 hours of sleep','after 7+ hours of sleep']][topic];
    headline=gap?num(gap)+' more '+(gap<=1?'rep':'reps')+' '+[labels[higher],higher?'after higher-step days':'after lower-step days',higher?'after more sleep':'after less sleep'][topic]:'Same average in both groups';
    text='Your best set averaged '+num(avg[higher])+' reps '+(gap?labels[higher]+', compared with '+num(avg[1-higher])+' '+labels[1-higher]+'.':'in both groups.');
    if(topic===0&&gap){
      const pairs=bins.map(b=>[0,1].map(i=>b.rows.filter(r=>r.group===i))).filter(p=>p.every(g=>g.length));
      const mean=g=>g.reduce((sum,r)=>sum+r.peak,0)/g.length;
      const wins=pairs.filter(p=>mean(p[higher])>mean(p[1-higher])).length;
      context=pairs.length?'Average reps were higher '+labels[higher]+' in '+wins+' of '+pairs.length+' weeks with both time slots.':'No week had both time slots. Your performance may have changed over time.';
    }
  }
  return {start,groups,avg,enough,included,bins,excluded,peak,headline,text,context};
}
