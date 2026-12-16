import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {deviceAction,deviceMessage} from '../../lib/healthDevice.js';
import {healthMetrics,healthTabOn,readPhone} from '../../lib/phoneHealth.js';
import {useOwnerPilot} from '../../lib/ownerPilot.js';
import './healthAddon.css';

export default function HealthAddon({user}){
  const pilot=useOwnerPilot(user);
  const [active,setActive]=useState(()=>healthTabOn(user));
  const [chosen,setChosen]=useState([0]);
  const [busy,setBusy]=useState('');
  const [message,setMessage]=useState('');
  const [edit,setEdit]=useState(false);
  const [confirm,setConfirm]=useState(false);
  useEffect(()=>{
    if(!pilot||!active)return;
    let cancelled=false;
    readPhone(user).then(({data})=>{
      if(!cancelled&&data)setChosen(data.series.flatMap((v,i)=>v?[i]:[]));
    }).catch(()=>{});
    return ()=>{cancelled=true};
  },[user,pilot,active]);
  useEffect(()=>{
    if(pilot&&location.hash==='#phone-health')document.getElementById('phone-health')?.scrollIntoView({block:'start'});
  },[pilot]);
  if(!pilot)return null;
  async function run(action){
    setBusy(action==='connect'?'Waiting for Android…':action==='refresh'?'Refreshing…':'Disconnecting…');
    setMessage('');setConfirm(false);
    const code=await deviceAction(user,action,action==='connect'?chosen:[],setBusy);
    setBusy('');setMessage(deviceMessage(code));setActive(healthTabOn(user));
    if(['ok','empty','removed','checkAccess'].includes(code))setEdit(false);
  }
  return <section className="account-panel giq-addon" id="phone-health" aria-labelledby="addon-title">
    <div className="giq-banner"><span>Owner pilot · {active?'Connected':'Optional add-on'}</span>
      <h2 id="addon-title">GymIQ Health</h2><p>{active?'Steps, sleep and workout patterns in one place.':'See how your activity relates to your training.'}</p>
    </div>
    {(!active||edit)?<>
      <fieldset disabled={!!busy}><legend>Choose what GymIQ can read</legend>
        {healthMetrics.map((name,i)=><label key={name}><input type="checkbox" checked={chosen.includes(i)}
          onChange={e=>setChosen(e.target.checked?[...chosen,i]:chosen.filter(k=>k!==i))}/>{name}</label>)}
      </fieldset>
      <p>{active?'Leaving a reading off clears its history when you update. Manage Android permissions in Health Connect.':'Health installs only when you choose it. Android will ask for access to the readings you selected.'}</p>
      <button className="btn btn-primary btn-block" disabled={!!busy||!chosen.length} onClick={()=>run('connect')}>
        {busy||(active?'Update readings':'Add GymIQ Health')}</button>
      {active&&<button className="giq-text" disabled={!!busy} onClick={()=>setEdit(false)}>Cancel</button>}
    </>:<>
      <Link to="/more/health" className="btn btn-primary btn-block">Open Health →</Link>
      <div className="giq-row"><button disabled={!!busy} onClick={()=>run('refresh')}>{busy||'Refresh now'}</button>
        <button disabled={!!busy} onClick={()=>{setMessage('');setEdit(true)}}>Edit readings</button></div>
      {confirm?<><p>Remove the tab, clear local readings and revoke GymIQ access? Your Health Connect records stay intact.</p>
        <div className="giq-row"><button onClick={()=>setConfirm(false)}>Keep Health</button>
        <button onClick={()=>run('disconnect')}>Disconnect</button></div></>:
        <button className="giq-text" disabled={!!busy} onClick={()=>setConfirm(true)}>Disconnect Health</button>}
    </>}
    <div role="status">{message}</div>
    <p>Opening Health refreshes seven days. Up to eight weeks of steps and sleep stay encrypted on this phone. Signing out clears this copy. Your programme never changes automatically.</p>
  </section>;
}
