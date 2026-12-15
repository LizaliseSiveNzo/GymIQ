import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {supabase} from '../../lib/supabaseClient.js';
import {readPhone} from '../../lib/phoneHealth.js';
import './phoneHealth.css';

export default function PhoneSummary({user}){
  const [snapshot,setSnapshot]=useState(null);
  useEffect(()=>{
    let generation=0;
    async function refresh(){
      const token=++generation;
      setSnapshot(null);
      try{
        if(!user||!navigator.onLine||!localStorage.getItem('gymiq-phone-view-'+user))return;
        const {data,error}=await supabase.functions.invoke('owner-dashboard',{body:{action:'status'}});
        if(error||data?.enabled!==true||token!==generation)return;
        const result=await readPhone(user);
        if(token===generation)setSnapshot(result.data);
      }catch{/* An unavailable reading must never block a workout. */}
    }
    function changed(e){if(e.key==='gymiq-phone-reload')refresh();}
    refresh();
    window.addEventListener('storage',changed);
    window.addEventListener('pageshow',refresh);
    return ()=>{generation++;window.removeEventListener('storage',changed);window.removeEventListener('pageshow',refresh);};
  },[user]);
  if(!snapshot)return null;
  const steps=snapshot.series[0]?.[6];
  const when=new Date(snapshot.at).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
  return <Link className="ph-workout" to="/more#phone-health">
    <span><small>GymIQ Health · {when}</small>
      <strong>{steps==null?'Your week on this phone':steps.toLocaleString('en-GB')+' steps'}</strong></span>
    <span>View ↗</span>
  </Link>;
}
