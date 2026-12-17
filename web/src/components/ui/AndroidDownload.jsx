import {useEffect,useRef,useState} from 'react';
import {supabase} from '../../lib/supabaseClient.js';
import {installerName,unifiedName,unifiedPath,verifiedInstaller} from '../../lib/androidInstaller.js';
import PhoneHealth from './PhoneHealth.jsx';
import './androidDownload.css';

function useDownload(unified=false){
  const filename=unified?unifiedName:installerName;
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [url,setUrl]=useState('');
  const request=useRef(null);
  const guide=useRef(null);
  const current=useRef('');
  useEffect(()=>()=> {
    request.current?.abort();
    if(current.current) URL.revokeObjectURL(current.current);
  },[]);

  async function download(){
    if(request.current) return;
    const controller=new AbortController();
    request.current=controller;
    setBusy(true);
    setError('');
    try {
      const file=await verifiedInstaller(supabase,controller.signal,unified);
      if(controller.signal.aborted) return;
      const href=URL.createObjectURL(file);
      current.current=href;
      setUrl(href);
      guide.current.open=true;
      const link=document.createElement('a');
      link.href=href;
      link.download=filename;
      document.body.appendChild(link);
      try { link.click(); } finally { link.remove(); }
    } catch (e) {
      if(!controller.signal.aborted) setError(e?.message || 'Couldn’t start the download. Please try again.');
    } finally {
      if(!controller.signal.aborted) {
        request.current=null;
        setBusy(false);
      }
    }
  }

  return {download,busy,error,url,guide};
}

function UnifiedDownload(){
  const {download,busy,error,url,guide}=useDownload(true);
  const [requested,setRequested]=useState(false);
  const section=useRef(null);
  useEffect(()=>{
    if(location.hash==='#gymiq-android')section.current?.scrollIntoView({block:'start'});
  },[]);
  return <section ref={section} id="gymiq-android" className="account-panel android-health" aria-labelledby="unified-title">
    <div className="unified-banner">
      <span>ANDROID · DIRECT DOWNLOAD</span><h2 id="unified-title">GymIQ for Android</h2>
      <p>GymIQ Run with street maps and GPS recovery, workout and rest timers, food and optional Health.</p>
    </div>
    <p>Install on Android 8 or later. Health is optional and stays off until you enable it.</p>
    <a className="btn btn-primary btn-block" href={unifiedPath} download={unifiedName}
       onClick={()=>{setRequested(true);guide.current.open=true;}}>Download GymIQ for Android</a>
    {requested&&<div className="ah-status">
      <span role="status">Check your browser’s Downloads for <b>{unifiedName}</b>. If prompted, choose Download.</span>
      {url?<p>Still no file? <a href={url} download={unifiedName}>Save the verified copy</a> or try another browser.</p>:
        <button type="button" className="btn btn-secondary btn-block" disabled={busy} onClick={download}>
          {busy?'Checking file…':'No download? Try another method'}
        </button>}
    </div>}
    {error&&<p role="alert">{error}</p>}
    <div className="ah-size">Version 1.4.0 · 3.5 MB · Health requires Android 9+ and Google Play services</div>
    <details ref={guide}>
      <summary>Install or update GymIQ</summary>
      <ol>
        <li>Tap <b>Download GymIQ for Android</b> in your phone’s browser. Open <b>{unifiedName}</b> from Downloads. If a link opens the sign-in page, paste it into a private browser tab.</li>
        <li>This download is from GymIQ, outside Google Play. If prompted, allow installs from this source, tap <b>Update</b> or <b>Install</b>, then turn that permission back off. Keep Play Protect on.</li>
        <li>Start a workout or timer and allow notifications. Swipe down to check your time, even while another app is open. Turn on the rest bell and keep media volume audible. If notifications are blocked, open Android Settings → Apps → GymIQ → Notifications.</li>
        <li>For GPS tracking, select <b>Run</b> in the bottom bar, tap Start run and allow precise location while using the app. Microphone and camera are optional. Allow access when you use voice or video. You can change these in Settings → Apps → GymIQ → Permissions.</li>
        <li>Open the new <b>GymIQ</b> app and sign in with your GymIQ account. Your workouts are linked to your account. Health history stays in the app or browser where it was collected.</li>
        <li>In <b>Menu → Account → GymIQ Health</b>, select Steps and tap <b>Add GymIQ Health</b>. Confirm and allow the readings you selected. Health Connect is built into Android 14+. Earlier supported phones may need Google’s Health Connect app.</li>
        <li>Open the new <b>Health</b> tab. It starts with up to seven days of readings and refreshes when opened. You can disconnect in Account.</li>
      </ol>
    </details>
  </section>;
}

export default function AndroidDownload({user,legacy=false}){
  return <><UnifiedDownload/>{legacy&&<LegacyDownload user={user}/>}</>;
}

function LegacyDownload({user}){
  const {download,busy,error,url,guide}=useDownload();
  return <>
  <section className="account-panel android-health" aria-labelledby="android-health-title">
    <div className="ah-heading">
      <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
        <rect width="44" height="44" rx="14" fill="#dcfa94"/>
        <path d="M17 9h10q4 0 4 4v18q0 4-4 4H17q-4 0-4-4V13q0-4 4-4Zm3 22h4M10 22h8l2-5 4 10 2-5h8" stroke="#15452b" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
      <div><span className="account-eyebrow">CHROME · COMPANION APP</span><h2 id="android-health-title">GymIQ Health</h2></div>
    </div>
    <PhoneHealth user={user}/>
    <div className="ph-install">
    {url?<div role="status" className="ah-status">Check Downloads on your phone. If the file didn’t save, <a href={url} download={installerName}>tap here to save it</a>.</div>:
      <button type="button" className="btn btn-secondary btn-block" disabled={busy} onClick={download}>
        {busy?'Downloading and checking…':'Download the separate Health companion'}
      </button>}
    {error&&<p role="alert">{error}</p>}
    <div className="ah-size">Version 0.3.0 · 9.9 MB · Android 9+</div>
    <p><b>Already installed?</b> Keep GymIQ Health installed. Open the download and tap <b>Update</b>.</p>
    </div>
    <details ref={guide}>
      <summary>How to install and connect</summary>
      <ol>
        <li><b>Download on your Android phone.</b> Sign in to GymIQ in Chrome, open Account and tap the download button above. Confirm the download if asked.</li>
        <li><b>Open the file.</b> Tap the download notification or go to Files → Downloads and choose GymIQ Health. This test version is outside Google Play.</li>
        <li><b>Confirm installation.</b> If prompted, open Settings and allow installs from that source only. Tap Update or Install, then turn that permission back off. Keep Play Protect on.</li>
        <li><b>Open GymIQ Health.</b> On Android 14 or newer, Health Connect is built in. On Android 9–13 with Google Play services, install or update Health Connect by Google if prompted.</li>
        <li><b>Start with Steps.</b> If you’re setting up for the first time, tap “Request selected access” and allow read access. Sleep and resting heart rate need a compatible app or device that records them.</li>
        <li><b>Return to Account in Chrome.</b> Tap Connect this phone, then Open GymIQ Health. Check the codes match, select readings and tap Share with GymIQ once. Chrome will return to your week. Use Refresh from phone for a new snapshot.</li>
      </ol>
      <p>To stop access, open GymIQ Health → Manage access → Disconnect. Remove the separate browser copy with Remove local readings. Your original records stay in Health Connect.</p>
    </details>
  </section></>;
}
