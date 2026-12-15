export function weekly(values){
 const observed=values.filter(x=>x!=null);
 const count=observed.length,sum=observed.reduce((n,x)=>n+x,0);
 const best=count?values.indexOf(Math.max(...observed)):-1;
 let streak=0,streakEnd=-1,current=0;
 values.forEach((v,i)=>{
  current=v!=null&&v>=10000?current+1:0;
  if(current>=streak&&current){streak=current;streakEnd=i;}
 });
 return {count,sum,best,avg:count?Math.round(sum/count):null,ten:observed.filter(x=>x>=10000).length,streak,streakEnd};
}
export function awards(values){
 const stats=weekly(values);
 const entries=values.flatMap((v,i)=>v>=10000?[i]:[]);
 const list=[];
 if(entries.length)list.push({type:0,symbol:'10K',name:'10K club',subtitle:entries.length===1?'10,000 steps in one day':entries.length+' days with 10,000+ steps',detail:'You reached 10,000 steps on '+(entries.length===1?'one day':entries.length+' days')+' this week. Choose a day to see the total.',dates:entries});
 if(stats.streak>=3)list.push({type:1,symbol:stats.streak+'×',name:stats.streak===3?'Three in a row':stats.streak+' in a row',subtitle:'Consecutive 10K days',detail:'You reached at least 10,000 steps for '+stats.streak+' consecutive days this week.',dates:Array.from({length:stats.streak},(_,i)=>stats.streakEnd-stats.streak+1+i)});
 if(stats.sum>=60000)list.push({type:2,symbol:'60K',name:'60K week',subtitle:stats.sum.toLocaleString('en-GB')+' recorded steps',detail:'You crossed 60,000 steps in this seven-day window. Your busiest day contributed '+values[stats.best].toLocaleString('en-GB')+' steps.',dates:[stats.best]});
 return list;
}
