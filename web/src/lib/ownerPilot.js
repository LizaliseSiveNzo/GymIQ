import {useEffect,useState} from 'react';
import {supabase,storedSession} from './supabaseClient.js';

// Rollout selector only. Always confirm the active account and live owner grant.
const pilot='c7f929b365b871fb686eace606de1b49e978f8ee8854c73b3cba42b3ca025113';
export async function ownerPilot(user){
  try{
    if(!user||!navigator.onLine||storedSession()?.user?.id!==user)return false;
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('gymiq-owner-choice-v1:'+user));
    if(Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')!==pilot)return false;
    const {data,error}=await supabase.functions.invoke('owner-dashboard',{body:{action:'status'},timeout:6500});
    return !error&&data?.enabled===true&&storedSession()?.user?.id===user;
  }catch{return false;}
}
export function useOwnerPilot(user){
  const [result,set]=useState(null);
  useEffect(()=>{
    let current=true;
    if(user)ownerPilot(user).then(ok=>{if(current)set({user,ok});});
    return ()=>{current=false;};
  },[user]);
  return user&&result?.user===user?result.ok:null;
}
