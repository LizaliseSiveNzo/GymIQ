import {useEffect,useState} from 'react';
import {dayKey} from '../../../supabase/functions/_shared/workoutWeek.js';
import {readCheckIn} from '../lib/dailyReadiness.js';

export default function useReadiness(user){
  const [,refresh]=useState(0);
  useEffect(()=>{
    if(!user)return;
    const update=()=>refresh(n=>n+1);
    const timer=setInterval(update,30000);
    window.addEventListener('storage',update);
    window.addEventListener('focus',update);
    document.addEventListener('visibilitychange',update);
    return ()=>{
      clearInterval(timer);
      window.removeEventListener('storage',update);
      window.removeEventListener('focus',update);
      document.removeEventListener('visibilitychange',update);
    };
  },[user]);
  const date=dayKey();
  return {date,answers:readCheckIn(user,date)};
}
