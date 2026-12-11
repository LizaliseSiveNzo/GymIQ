import {useEffect,useRef,useState} from 'react';
import {activateWaitingUpdate,UPDATE_EVENT} from '../../lib/offlineApp.js';
import {withUpdateGuard} from '../../lib/updateGuard.js';
import './appUpdateNotice.css';

export default function AppUpdateNotice(){
 const [ready,setReady]=useState(false),[updating,setUpdating]=useState(false),[message,setMessage]=useState('');
 const requested=useRef(false);
 useEffect(()=>{
  const show=()=>setReady(true);
  const changed=()=>{if(requested.current)window.location.reload();};
  window.addEventListener(UPDATE_EVENT,show);
  navigator.serviceWorker?.addEventListener('controllerchange',changed);
  return()=>{window.removeEventListener(UPDATE_EVENT,show);navigator.serviceWorker?.removeEventListener('controllerchange',changed);};
 },[]);
 if(!ready)return null;
 async function update(){
  setUpdating(true);setMessage('');
  try{
   const result=await withUpdateGuard(async()=>{
    let done;const changed=new Promise(resolve=>{done=resolve;navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true});});
    requested.current=true;
    if(!await activateWaitingUpdate()){navigator.serviceWorker.removeEventListener('controllerchange',done);requested.current=false;return false;}
    await changed;return true;
   });
   if(result.status==='busy')setMessage('Finish your workout or wait for saving to complete in all GymIQ tabs, then try again.');
   else if(result.status==='unsupported')setMessage('Automatic update is unavailable in this browser. Close workout tabs before reopening GymIQ.');
   else if(!result.value)setReady(false);
  }catch{setMessage('Could not update. Please try again.');}finally{requested.current=false;setUpdating(false);}
 }
 return <aside className="app-update-notice" role="status"><div><strong>GymIQ update ready</strong><span>{message||'Finish what you’re doing, then update for the latest version.'}</span></div><button type="button" disabled={updating} onClick={update}>{updating?'Updating…':'Update now'}</button></aside>;
}
