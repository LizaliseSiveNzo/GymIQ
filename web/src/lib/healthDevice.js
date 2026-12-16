import {useEffect,useState} from 'react';
import {storedSession} from './supabaseClient.js';
import {isHealthAccount} from './healthAccount.js';
import {healthTabOn,readPhone,saveDeviceWeek,toggleHealthTab,clearPhone} from './phoneHealth.js';

export const hasDevice=()=>typeof window!=='undefined'&&typeof window.GymIQDevice?.postMessage==='function';
export function useHealthTab(user){
  const [tab,set]=useState(()=>healthTabOn(user)?user:null);
  useEffect(()=>{
    const update=()=>set(healthTabOn(user)?user:null);
    update();
    window.addEventListener('gymiq-health-tab',update);
    window.addEventListener('storage',update);
    return ()=>{window.removeEventListener('gymiq-health-tab',update);window.removeEventListener('storage',update)};
  },[user]);
  const allowed=isHealthAccount(tab===user?user:null);
  return !!user&&tab===user&&allowed;
}

const messages={
  checkAccess:'Local readings were cleared. Revoke any remaining access in Android Health Connect settings.',
  denied:'Access wasn’t granted for all selected readings. Choose fewer readings or check permissions in Health Connect.',
  update:'Install or update Health Connect on this phone, then try again.',
  unavailable:'Health Connect isn’t available on this phone. Your workouts still work.',
  installFailed:'The download didn’t finish. Check your connection and the Android installation, then try again.',
  missing:'Re-enable GymIQ Health in Account to restore the module.',
  cancel:'Installation cancelled. Your workouts are unchanged.',
  retry:'Couldn’t read this week. Try again in Account.',
  empty:'Connected. No readings yet. Check that your activity app is sharing with Health Connect.',
  busy:'A Health request is already in progress.',
  removed:'Disconnected. Local readings were cleared.',
  ok:'Readings updated on this phone.'
};
export const deviceMessage=code=>messages[code]||messages.retry;
let pending=false;
function request(user,action,chosen,progress){
  return new Promise(resolve=>{
    const port=window.GymIQDevice,id=crypto.randomUUID();
    const done=value=>{clearTimeout(timer);port.onmessage=null;resolve(value)};
    const timer=setTimeout(()=>done({code:'retry'}),action==='connect'?180000:30000);
    port.onmessage=event=>{
      let result;
      try{result=JSON.parse(event.data)}catch{return}
      if(result?.id!==id)return;
      if(result.code==='installing'){progress('Downloading Health…');return}
      done(result);
    };
    try{port.postMessage(JSON.stringify({user,action,chosen,id}))}catch{done({code:'retry'})}
  });
}
export async function deviceAction(user,action,chosen=[],progress=()=>{}){
  if(pending)return 'busy';
  const active=()=>storedSession()?.user?.id===user&&(action!=='refresh'||healthTabOn(user));
  if(!hasDevice()||!active())return 'retry';
  pending=true;
  try{
    if(!isHealthAccount(user)||!active())return 'retry';
    const {code,payload}=await request(user,action,chosen,progress);
    if(!active())return 'retry';
    if(action==='disconnect'){
      await clearPhone(user);
      return code==='removed'?code:'checkAccess';
    }
    if(code==='ok'){
      if(!Array.isArray(payload)||payload.slice(3).some((s,i)=>s!=null&&action==='connect'&&!chosen.includes(i)))return 'retry';
      await saveDeviceWeek(user,payload,active);
    }
    if(action==='connect'&&active()&&(code==='ok'||code==='empty')){
      if(code==='empty'){
        const {data}=await readPhone(user);
        if(!active())return 'retry';
        if(data?.series.some((s,i)=>s&&!chosen.includes(i)))await clearPhone(user);
      }
      if(!active())return 'retry';
      toggleHealthTab(user,true);
    }
    return code;
  }catch{return 'retry'}
  finally{pending=false}
}
