import {useSyncExternalStore} from 'react';
import {subscribeTimers,timerStatus,timerSettings} from '../../lib/androidTimers.js';

export default function TimerNotice({hint=null}){
  const status=useSyncExternalStore(subscribeTimers,timerStatus,()=> 'unknown');
  if(status==='blocked')return <>Allow notifications to see live timers. <button type="button" onClick={timerSettings} style={{color:'inherit',fontWeight:700,textDecoration:'underline',background:'none',border:0,padding:0}}>Open Android settings</button></>;
  if(status==='failed')return <>Keep GymIQ open. Android couldn’t start the background timer.</>;
  return hint;
}
