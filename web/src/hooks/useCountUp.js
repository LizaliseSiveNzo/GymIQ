import {useEffect,useState} from 'react';

export default function useCountUp(target, run=true, duration=1100){
 const [value,setValue]=useState(0);
 useEffect(()=>{
  if(!run)return;
  if(typeof window!=='undefined'&&window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){setValue(target);return;}
  let raf;
  const start=performance.now();
  const tick=now=>{
   const p=Math.min(1,(now-start)/duration);
   setValue(Math.round(target*(1-Math.pow(1-p,3))));
   if(p<1)raf=requestAnimationFrame(tick);
  };
  raf=requestAnimationFrame(tick);
  return()=>cancelAnimationFrame(raf);
 },[target,run,duration]);
 return value;
}
