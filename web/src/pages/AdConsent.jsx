import React, {useEffect,useState} from 'react';
import {adClick,measurementEnabled,rememberClick,forgetClick} from '../lib/adConsent.js';

export default function AdConsent() {
  const [arrival,setArrival] = useState(null);
  const [checked,setChecked] = useState(false);
  useEffect(()=>{
    if (!measurementEnabled || navigator.globalPrivacyControl) return;
    const id = adClick(location.search);
    if (id) {
      forgetClick();
      setArrival({id,at:Date.now()});
    }
  },[]);
  if (!arrival) return null;
  return <label style={{display:'flex',gap:10,fontSize:13,marginTop:14,maxWidth:420}}>
    <input type="checkbox" checked={checked} onChange={event=>{
      if (!event.target.checked) {forgetClick();setChecked(false);}
      else setChecked(rememberClick(arrival.id,arrival.at));
    }}/>
    Optional · I agree to share my ad click ID, browser information and registration confirmation with Meta to measure this ad.
  </label>;
}
