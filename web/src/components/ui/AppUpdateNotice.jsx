import {useEffect,useRef,useState} from 'react';
import {activateWaitingUpdate,UPDATE_EVENT} from '../../lib/offlineApp.js';
import './appUpdateNotice.css';

export default function AppUpdateNotice(){
 const [ready,setReady]=useState(false),[updating,setUpdating]=useState(false);
 const requested=useRef(false);
 useEffect(()=>{
  const show=()=>setReady(true);
  const changed=()=>{if(requested.current)window.location.reload();};
  window.addEventListener(UPDATE_EVENT,show);
  navigator.serviceWorker?.addEventListener('controllerchange',changed);
  return()=>{window.removeEventListener(UPDATE_EVENT,show);navigator.serviceWorker?.removeEventListener('controllerchange',changed);};
 },[]);
 if(!ready)return null;
 return <aside className="app-update-notice" role="status"><div><strong>GymIQ update ready</strong><span>Finish what you’re doing, then update for the latest version.</span></div><button type="button" disabled={updating} onClick={async()=>{setUpdating(true);requested.current=true;try{if(!await activateWaitingUpdate()){requested.current=false;setReady(false);setUpdating(false);}}catch{requested.current=false;setUpdating(false);}}}>{updating?'Updating…':'Update now'}</button></aside>;
}
