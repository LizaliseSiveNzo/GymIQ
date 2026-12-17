import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {supabase} from '../../lib/supabaseClient.js';
import {lazy,Suspense} from 'react';
import {hasDevice} from '../../lib/healthDevice.js';
const HealthAddon=lazy(()=>import('./HealthAddon.jsx'));
import {AppleAccount} from './AppleInstall.jsx';
import {appleInstallMode} from '../../lib/appleInstall.js';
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
  if(!userId) return null;
  const mode=appleInstallMode();
  const android=/Android/i.test(globalThis.navigator?.userAgent||'');
  return <>
    {online&&allowedUser===userId&&<Link className="btn btn-secondary btn-block" style={{marginBottom:16}} to="/owner">Owner dashboard ↗</Link>}
    {hasDevice()?<Suspense fallback={null}><HealthAddon key={userId} user={userId}/></Suspense>:mode!=='installed'&&<>
      {mode==='other'&&online&&<AndroidDownload key={userId} user={userId} legacy={allowedUser===userId}/>}
      {!android&&<AppleAccount/>}
    </>}
  </>;
}
