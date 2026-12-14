// Fictional two-week series for the interaction preview. Never combine with account data.
export const sources=['Apple Health','Health Connect','Garmin Connect'];
export const signals=[
  {id:'sleep',label:'Sleep',scene:'rest',summary:'Time asleep each night',
    values:[420,401,455,398,431,433,423,391,447,415,466,402,483,462]},
  {id:'steps',label:'Steps',scene:'cardio',summary:'Total steps each day',
    values:[6080,8020,7200,6510,9023,3870,6580,4980,9120,7032,11410,6345,10112,8462]},
  {id:'pulse',label:'Resting HR',scene:'mobility-falls',summary:'Resting heart rate in beats per minute',
    values:[63,60,61,59,61,62,60,62,60,null,59,63,61,58]},
];
export const dates=['Tue 8','Wed 9','Thu 10','Fri 11','Sat 12','Sun 13','Mon 14'];
export function pretty(id,n){
  if(n==null)return 'No reading';
  if(id==='sleep')return Math.floor(n/60)+'h '+String(n%60).padStart(2,'0')+'m';
  return n.toLocaleString('en-GB')+(id==='pulse'?' bpm':'');
}
function average(values){
  const valid=values.filter(Number.isFinite);
  return valid.length?Math.round(valid.reduce((a,b)=>a+b,0)/valid.length):null;
}
export function trend(signal){
  const data=signal.values.slice(-7);
  const mean=average(data),before=average(signal.values.slice(-14,-7));
  const unit={sleep:'min',steps:'steps',pulse:'bpm'}[signal.id];
  const delta=mean==null||before==null?null:mean-before;
  const change=delta==null?'No comparison available':delta===0?'Same as last week':
    Math.abs(delta).toLocaleString('en-GB')+' '+unit+(delta>0?' above':' below')+' last week';
  return {data,mean,change,days:data.filter(Number.isFinite).length,peak:Math.max(1,...data.filter(Number.isFinite))};
}
export function selection(ids){
  return signals.filter(s=>ids.includes(s.id));
}

export function dailyComparison(id,value,mean){
  if(value==null||mean==null)return 'No sample for this day';
  const unit={sleep:'min',steps:'steps',pulse:'bpm'}[id];
  const diff=value-mean;
  return diff===0?'Matches the weekly average':
    Math.abs(diff).toLocaleString('en-GB')+' '+unit+(diff>0?' above':' below')+' your weekly average';
}
