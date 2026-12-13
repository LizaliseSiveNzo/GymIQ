import {addDays} from '../../../supabase/functions/_shared/workoutWeek.js';

export const weekdays = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
export const isWorkout = slot => Boolean(slot && slot !== 'rest');

// A draft only. Nothing repeats until the user saves their pattern.
export function suggestedPattern(days, week, marked = []) {
  const available = weekdays.map((_,i)=>i).filter(i=>!marked.includes(addDays(week,i)));
  const pattern = Array(7).fill('rest');
  const count = Math.min(days.length,available.length);
  for (let i=0;i<count;i++) {
    pattern[available[Math.floor(i*available.length/count)]] = days[i].id;
  }
  return pattern;
}

export function assignSlot(pattern,index,value) {
  const draft = [...pattern];
  const previous = isWorkout(value) ? draft.indexOf(value) : -1;
  if (previous >= 0) draft[previous] = draft[index];
  draft[index] = value;
  return draft;
}

// Rows are newest first. A removed day becomes flexible, never another
// workout that happens to have the same name or sort order.
export function patternAt(rows,date,days) {
  const row = rows.find(r=>r.starts_on<=date);
  return row?.slots.map(slot=>!isWorkout(slot)||days.some(d=>d.id===slot)?slot:'');
}

export function resolveSchedule({rows,days,week,today,marked=[],statuses={},fallback}) {
  const slots = weekdays.map((_,i)=>{
    const date=addDays(week,i);
    if(marked.includes(date)) return 'rest';
    return patternAt(rows,date,days)?.[i] || '';
  });
  const upcoming = slots.map((slot,i)=>({slot,date:addDays(week,i)})).filter(s=>s.date>=today);
  const planned = upcoming.find(s=>isWorkout(s.slot)&&!statuses[s.slot]?.complete);
  const flexible = upcoming.some(s=>!s.slot);
  const next = planned?.slot ?? (flexible && !statuses[fallback]?.complete ? fallback : null);
  return {
    slots, next, nextDate:planned?.date,
    resting:upcoming[0]?.date===today && upcoming[0]?.slot==='rest',
    restDates:slots.flatMap((slot,i)=>slot==='rest'?[addDays(week,i)]:[]),
  };
}
