import {useEffect,useRef,useState} from 'react';
import {healthTabOn,toggleHealthTab,acceptConnection,clearPhone,healthMetrics,intentFor,readPhone,startConnection} from '../../lib/phoneHealth.js';
import {takePhoneReply} from '../../lib/phoneReturn.js';
import {Link} from 'react-router-dom';
import {useOwnerPilot} from '../../lib/ownerPilot.js';
import './phoneHealth.css';

const dateName=(s,short=false)=>new Date(s+'T12:00:00Z').toLocaleDateString('en-GB',
  short?{timeZone:'UTC',weekday:'short'}:{timeZone:'UTC',weekday:'long',day:'numeric',month:'short'});
const amount=(i,n)=>n==null?'No reading':i===1?Math.floor(n/60)+'h '+n%60+'m':n.toLocaleString('en-GB')+(i===0?' steps':' bpm');
function Snapshot({data}){
  const [day,pick]=useState(6);
  const [metric,select]=useState(()=>data.series.findIndex(Boolean));
  const values=data.series[metric],max=Math.max(1,...values);
  return <>
    {data.series.filter(Boolean).length>1&&<div className="ph-choices">{data.series.map((series,i)=>series&&
      <button key={i} type="button" aria-pressed={metric===i} onClick={()=>select(i)}>{healthMetrics[i]}</button>)}</div>}
    <div className={'ph-picture ph-image-'+metric} aria-live="polite">
      <span>{dateName(data.dates[day])}</span>
      <strong>{amount(metric,values[day])}</strong>
      <span>{healthMetrics[metric]} · Health Connect</span>
    </div>
    <div className="ph-bars" role="group" aria-label="Choose a day">
      {values.map((n,i)=><button type="button" key={i} onClick={()=>pick(i)} aria-pressed={day===i}
        aria-label={dateName(data.dates[i])+', '+amount(metric,n)}>
        <span><i style={{height:n==null?7:Math.max(3,62*n/max)}} className={n==null?'ph-missing':''}/></span>
        {dateName(data.dates[i],true)}</button>)}
    </div>
    <p className="ph-small">Tap a day for its total. A circle means no reading. {metric===1?'Sleep is grouped from noon to noon. ':''}
      Updated {new Date(data.at).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}.</p>
  </>;
}

export default function PhoneHealth({user}){
  const pilot=useOwnerPilot(user);
  const [tab,setTab]=useState(()=>healthTabOn(user));
  const area=useRef(null);
  const [view,setView]=useState({});
  const [note,message]=useState('');
  const [busy,setBusy]=useState(false);
  const [confirm,ask]=useState(false);
  const [revision,reload]=useState(0);
  useEffect(()=>{
    if(pilot===null)return;
    let active=true;
    async function load(){
      const reply=takePhoneReply();
      let info='';
      if(reply){
        if(reply==='update')info='Install version 0.3.0 below, then try again in Chrome on Android.';
        else try{
          await acceptConnection(user,reply,pilot);
          info='Your week is ready. This copy stays on this phone.';
        }catch{info='Couldn’t open that snapshot. Start a new connection in the same Chrome profile.';}
      }
      try{
        const next=await readPhone(user,pilot);
        if(!active)return;
        setView(next);
        message(info);
      }catch{if(active)message('Couldn’t open local storage. Allow site data in Chrome and try again.');}
      if(active&&(reply||location.hash==='#phone-health'))area.current?.scrollIntoView({block:'start'});
    }
    const refresh=()=>reload(r=>r+1);
    const restored=e=>{if(e.persisted)refresh();};
    const changed=e=>{if(e.key==='gymiq-phone-reload')refresh();};
    // Let React finish mounting before consuming a one-use reply.
    const timer=setTimeout(load,0);
    window.addEventListener('gymiq-phone-return',refresh);
    window.addEventListener('storage',changed);
    window.addEventListener('pageshow',restored);
    return ()=>{active=false;clearTimeout(timer);window.removeEventListener('storage',changed);
      window.removeEventListener('gymiq-phone-return',refresh);window.removeEventListener('pageshow',restored);};
  },[user,revision,pilot]);
  const {pending,data}=view;
  useEffect(()=>{
    if(!pending)return;
    const t=setTimeout(()=>reload(r=>r+1),Math.max(1,pending.created+300001-Date.now()));
    return ()=>clearTimeout(t);
  },[pending]);
  async function change(action){
    setBusy(true);message('');ask(false);
    try{
      if(action==='prepare'){
        if(localStorage.getItem('gymiq_remember')==='false'){
          message('Chrome may open a new tab. Sign in with Keep me signed in on your personal phone to connect.');return;
        }
        const next=await startConnection(user);
        setView(old=>({...old,pending:next}));
      }else{
        await clearPhone(user,action==='cancel');
        setView(await readPhone(user,pilot));
        if(action==='remove'){setTab(false);message('Local readings removed. Your Health Connect records are unchanged.');}
      }
    }catch{message('Couldn’t update your local copy. Check Chrome site storage and try again.');}
    finally{setBusy(false);}
  }
  return <div id="phone-health" className="phone-health" ref={area}>
    <div role="status">{note}</div>
    {data&&<Snapshot key={data.at} data={data}/>}
    {pilot&&<Link className="btn btn-secondary btn-block" to="/more/health">Activity, milestones & patterns →</Link>}
    {pilot&&data&&<>
      <button type="button" className="btn btn-secondary btn-block" onClick={()=>{
        try{toggleHealthTab(user,!tab);setTab(!tab)}catch{message('Allow site storage to update your tabs.')}
      }}>{tab?'Hide Health tab':'Show Health tab'}</button>
      <p>In Chrome, use the existing phone connection to refresh. Direct sync is available in the unified Android pilot.</p>
    </>}
    {pilot?<p>Refresh every few days to build up to eight weeks of steps and sleep from the readings you share. Each refresh brings seven days. Leaving a category off clears its history. This encrypted copy stays in this Chrome profile and clears on sign-out.</p>:<p>{data?'Refresh manually to replace this snapshot.':'Already updated to 0.3.0? Bring seven days of readings into Account and Workouts.'} Only this Chrome profile keeps a copy. Signing out clears it.</p>}
    {pending?<div className="ph-pair">
      <span>Match this code in GymIQ Health</span>
      <strong>{pending.id.slice(0,6).toUpperCase()}</strong>
      <p>Choose your readings and tap <b>Share with GymIQ once</b> within five minutes.</p>
      <a className="btn btn-primary btn-block" href={intentFor(pending)}>Open GymIQ Health ↗</a>
      <button type="button" className="ph-link" disabled={busy} onClick={()=>change('cancel')}>Cancel connection</button>
    </div>:<button type="button" className="btn btn-primary btn-block" onClick={()=>change('prepare')} disabled={busy}>
      {busy?'Please wait…':data?'Refresh from phone':'Connect this phone'}</button>}
    {data&&(confirm?<div className="ph-pair"><p>Remove all readings and history on this phone? Your originals stay in Health Connect.</p>
      <button type="button" className="ph-link" onClick={()=>ask(false)}>Keep</button>
      <button type="button" className="ph-link" onClick={()=>change('remove')}>Yes, remove</button></div>:
      <button type="button" disabled={busy} className="ph-link" onClick={()=>ask(true)}>Remove local readings</button>)}
  </div>;
}
