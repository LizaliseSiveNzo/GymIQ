import {useEffect,useRef,useState} from 'react';
import {supabase} from '../../lib/supabaseClient.js';
import {installerName,verifiedInstaller} from '../../lib/androidInstaller.js';
import './androidDownload.css';

export default function AndroidDownload(){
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
      const file=await verifiedInstaller(supabase,controller.signal);
      if(controller.signal.aborted) return;
      const href=URL.createObjectURL(file);
      current.current=href;
      setUrl(href);
      guide.current.open=true;
      const link=document.createElement('a');
      link.href=href;
      link.download=installerName;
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

  return <section className="account-panel android-health" aria-labelledby="android-health-title">
    <div className="ah-heading">
      <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
        <rect width="44" height="44" rx="14" fill="#dcfa94"/>
        <path d="M17 9h10q4 0 4 4v18q0 4-4 4H17q-4 0-4-4V13q0-4 4-4Zm3 22h4M10 22h8l2-5 4 10 2-5h8" stroke="#15452b" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
      <div><span className="account-eyebrow">OWNER TEST · ANDROID</span><h2 id="android-health-title">GymIQ Health</h2></div>
    </div>
    <p>Tap a day to see your steps in the photo card. Sleep and resting heart rate are optional. Your Health Connect readings stay on this phone.</p>
    {url?<div role="status" className="ah-status">Check Downloads on your phone. If the file didn’t save, <a href={url} download={installerName}>tap here to save it</a>.</div>:
      <button type="button" className="btn btn-primary btn-block" disabled={busy} onClick={download}>
        {busy?'Downloading and checking…':'Download GymIQ Health for Android'}
      </button>}
    {error&&<p role="alert">{error}</p>}
    <div className="ah-size">Version 0.2.0 · 9.9 MB · Android 9+</div>
    <p><b>Already installed?</b> Keep GymIQ Health installed. Open the download and tap <b>Update</b>.</p>
    <details ref={guide}>
      <summary>How to install and connect</summary>
      <ol>
        <li><b>Download on your Android phone.</b> Sign in to GymIQ in Chrome, open Account and tap the download button above. Confirm the download if asked.</li>
        <li><b>Open the file.</b> Tap the download notification or go to Files → Downloads and choose GymIQ Health. This test version is outside Google Play.</li>
        <li><b>Confirm installation.</b> If prompted, open Settings and allow installs from that source only. Tap Update or Install, then turn that permission back off. Keep Play Protect on.</li>
        <li><b>Open GymIQ Health.</b> On Android 14 or newer, Health Connect is built in. On Android 9–13 with Google Play services, install or update Health Connect by Google if prompted.</li>
        <li><b>Start with Steps.</b> If you’re setting up for the first time, tap “Request selected access” and allow read access. Sleep and resting heart rate need a compatible app or device that records them.</li>
        <li><b>Check your week.</b> Tap a bar for that day’s total or Refresh to check today. If blank, check that your phone or fitness app is recording and sharing steps.</li>
      </ol>
      <p>To stop access, open GymIQ Health → Manage access → Disconnect. Your original records stay in Health Connect.</p>
    </details>
  </section>;
}
