import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {supabase} from '../../lib/supabaseClient.js';
import {lazy,Suspense} from 'react';
import {hasDevice} from '../../lib/healthDevice.js';
const HealthAddon=lazy(()=>import('./HealthAddon.jsx'));
import AndroidDownload from './AndroidDownload.jsx';

export default function OwnerDashboardLink({userId,online=true}){
  const [allowedUser,setAllowedUser]=useState(null);
  useEffect(()=>{
    let active=true;
    setAllowedUser(null);
    if(userId && online) {
      void supabase.functions.invoke('owner-dashboard',{body:{action:'status'}})
        .then(({data,error})=>{
          if(active && !error && data?.enabled===true) setAllowedUser(userId);
        }).catch(()=>{});
    }
    return ()=>{active=false;};
  },[userId,online]);
  if(!online || !userId || allowedUser!==userId) return null;
  return <>
    <Link className="btn btn-secondary btn-block" style={{marginBottom:16}} to="/owner">Owner dashboard ↗</Link>
    {hasDevice()?<Suspense fallback={null}><HealthAddon key={userId} user={userId}/></Suspense>:<AndroidDownload key={userId} user={userId}/>}
  </>;
}
