// Independent extras must never delay or fail the essential workout session.
export function startSessionBackground(jobs,isCancelled=()=>false){
 for(const job of jobs){
  Promise.resolve().then(job.load).then(value=>{if(!isCancelled())job.success(value);},error=>{if(!isCancelled())job.failure(error);});
 }
}
export async function optionalWithTimeout(load,ms=2500){
 let timer;
 try{return await Promise.race([Promise.resolve().then(load),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Optional data timed out')),ms);})]);}
 finally{clearTimeout(timer);}
}
export function sessionRestSeconds(scheme,defaultSeconds=90){
 if(scheme?.restSeconds==null)return defaultSeconds;
 const value=Number(scheme?.restSeconds);
 return Number.isFinite(value)&&value>=0&&value<=3600?value:defaultSeconds;
}
