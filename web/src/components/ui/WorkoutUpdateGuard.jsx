import {useEffect,useState} from 'react';
import {UPDATE_LOCK} from '../../lib/updateGuard.js';

// Do not mount the workout until its shared lock is held. An update that has
// already begun therefore cannot race a newly opened workout in another tab.
export default function WorkoutUpdateGuard({children}){
 const [ready,setReady]=useState(false);
 useEffect(()=>{
  const locks=navigator.locks;if(!locks?.request){setReady(true);return;}
  let release,active=true;const controller=new AbortController();
  void locks.request(UPDATE_LOCK,{mode:'shared',signal:controller.signal},async()=>{
   if(!active)return;setReady(true);await new Promise(resolve=>{release=resolve;});
  }).catch(()=>{if(active)setReady(false)});
  return()=>{active=false;controller.abort();release?.();};
 },[]);
 return ready?children:<main className="container" role="status">Preparing your workout…</main>;
}
