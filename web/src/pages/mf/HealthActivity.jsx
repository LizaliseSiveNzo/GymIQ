import React,{useState,useRef,useEffect} from 'react';
import {Link,Navigate,useLocation,useNavigate} from 'react-router-dom';
import {useAuth} from '../../context/AuthContext.jsx';
import {isHealthAccount} from '../../lib/healthAccount.js';
import {MainDock} from '../../shell/TabShell.jsx';
import CoachLauncher from '../../shell/CoachLauncher.jsx';
import {deviceAction,deviceMessage,hasDevice} from '../../lib/healthDevice.js';
import {healthTabOn,readPhone} from '../../lib/phoneHealth.js';
import {weekly,awards} from '../../lib/stepMilestones.js';
import {dayKey} from '../../lib/workoutWeek.js';
import './healthActivity.css';
const PerformancePatterns=React.lazy(()=>import('./PerformancePatterns.jsx'));

export default function HealthActivity(){
 const {profile}=useAuth();
 const allowed=isHealthAccount(profile?.id);
 const {state,hash}=useLocation();
 const navigate=useNavigate();
 const from=state?.fromWorkout;
 const [result,set]=useState(null);
 const [notice,message]=useState('');
 const enabled=allowed&&healthTabOn(profile?.id);
 useEffect(()=>{
   if(!allowed)return;
   let generation=0;
   async function load(){
     const token=++generation;
     try{
       const {data,history}=await readPhone(profile.id,true);
       if(token===generation)set({user:profile.id,data,history});
     }catch{if(token===generation)set({user:profile.id,error:true});}
   }
   function refresh(e){if(e.type==='pageshow'||e.key==='gymiq-phone-reload')load();}
   let active=true;
   load();
   const timer=setTimeout(async()=>{
     if(enabled&&hasDevice()){
       message('Refreshing on this phone…');
       const code=await deviceAction(profile.id,'refresh');
       if(!active)return;
       message(code==='ok'?'':deviceMessage(code));
       if(code==='ok')load();
     }
   },0);
   window.addEventListener('storage',refresh);
   window.addEventListener('pageshow',refresh);
   return ()=>{active=false;clearTimeout(timer);generation++;window.removeEventListener('storage',refresh);window.removeEventListener('pageshow',refresh);};
 },[allowed,profile?.id,enabled]);
 if(allowed===false)return <Navigate replace to="/more"/>;
 if(!allowed||!result||result.user!==profile?.id)return <div className="app-loading">Opening activity…</div>;
 const back=()=>navigate(from?'/workout':'/more#phone-health',{replace:true});
 const content=hash==='#patterns'&&result.data? <React.Suspense fallback={<div className="app-loading">Opening patterns…</div>}>
   <PerformancePatterns key={profile.id+result.data.at} user={profile.id} history={result.history||[]} data={result.data}
     back={()=>navigate('/more/health',{state,replace:true})}/>
 </React.Suspense>:<div className="pilot-activity">
   {result.data?<Activity key={result.data.at} data={result.data} back={back} source={from?'Workouts':'Account'}/>:
     <div className="shell"><h1>Your activity</h1><p>{result.error?'Couldn’t open this device’s readings.':enabled&&hasDevice()?'No readings saved yet. Open Account to manage access or refresh.':'Connect GymIQ Health in Account to see your activity on this phone.'}</p>
     <Link className="manage" to="/more#phone-health">Open Account →</Link></div>}
 </div>;
 if(!enabled)return content;
 return <div className="giq-has-dock">
   {notice&&<div className="giq-sync" role="status">{notice}</div>}
   {content}
   <div className="mf-app giq-health-dock"><MainDock/><CoachLauncher context={{kind:'app'}}/></div>
 </div>;
}
const labels=['Steps','Sleep','Resting HR'];
const paths=[
 'M5 15c-3-7 0-13 3-12 3 1 4 6 2 11l-5 1zm1 3 4-1 1 2a2 2 0 0 1-4 1zm9-8c-2-5 0-9 3-8 3 1 4 6 1 10l-4-2zm-1 3 4 2-1 2a2 2 0 0 1-4-2z',
 'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12z',
 'M12 21 3 12C-2 5 6 0 12 6 18 0 26 5 21 12z',
 'M8 10V7a4 4 0 0 1 8 0v3M5 10h14v11H5zM12 14v3',
 'M2 12h5l3-9 4 18 3-9h5',
 'm6 6 12 12M6 18 18 6',
 'm9 6 6 6-6 6',
 'M7 3v4m10-4v4M3 5h18v16H3zM3 10h18',
 'M6 3h12v5c0 10-12 10-12 0zM6 5H2q0 7 5 6M18 5h4q0 7-5 6M12 16v5m-5 0h10',
 'M2 19h20M4 16l6-10 4 6 2-3 5 7M10 6V2h5l-1 2 1 2h-5',
 'm3 13 5 5L21 5',
 'M12 2 15 9l7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z',
 'M12 7v5l4 2m5-2a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
 'M12 3v4m0 10v4M3 12h4m10 0h4M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0'];
function Icon({n=0,size=18}){return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.85"><path d={paths[n]}/></svg>}
const fmt=n=>n.toLocaleString('en-GB');
const amount=(n,m)=>n==null?'No reading':m===1?Math.floor(n/60)+'h '+String(n%60).padStart(2,'0')+'m':fmt(n);
const unit=m=>['steps','asleep','bpm'][m];
function Medal({a}){
 return <span className={'medal m'+a.type}>
  <svg aria-hidden="true" viewBox="0 0 72 76">
   <path fill="var(--base)" d="m18 44 14 5-9 25-5-9-10 2zm36 0-14 5 9 25 5-9 10 2z"/>
   <path fill="var(--shine)" d="m21 47 5 2-7 17-2-2-4 1zm30 0-5 2 7 17 2-2 4 1z"/>
   <circle cx="36" cy="31" r="30" fill="var(--edge)"/>
   <circle cx="36" cy="31" r="27" stroke="var(--base)" strokeWidth="1" fill="none" strokeDasharray="1 3"/>
   <circle cx="36" cy="31" r="24" fill="var(--base)"/>
   <path d="M13 32a23 23 0 0 1 45-7Q38 44 13 32" fill="#ffffff15"/>
   <g transform="translate(24 9)" fill="none" stroke="var(--shine)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"><path d={paths[[8,9,11][a.type]]}/></g>
   <text x="36" y="46" fontFamily="Arial,sans-serif" fontSize="13" fontWeight="900" textAnchor="middle" fill="white">{a.symbol}</text>
  </svg></span>
}
function Detail({a,close,select,fullDate}){
 const ref=useRef();
 useEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close()},[]);
 return <dialog aria-label={a.name} ref={ref} onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}>
  <div className="detail"><button className="close" onClick={close} aria-label="Close"><Icon n={5}/></button>
   <Medal a={a}/><div className="kicker">Activity milestone</div><h2>{a.name}</h2><p>{a.detail}</p>
   <div className="dates">{a.dates.map(n=><button key={n} onClick={()=>select(n)}>{fullDate(n)}<Icon n={6} size={16}/></button>)}</div>
   <button className="done" onClick={close}>Back to activity</button>
  </div></dialog>
}
function Activity({data,back,source}){
 const [m,metric]=useState(()=>data.series.findIndex(Boolean)),[selected,select]=useState(6),[modal,open]=useState(null);
 const values=data.series[m],active=values[selected],summary=weekly(values);
 const fresh=data.day===dayKey();
 const time=new Date(data.at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
 const dayLabel=i=>new Date(data.dates[i]+'T12:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
 const days=data.dates.map(d=>new Date(d+'T12:00Z').toLocaleDateString('en-GB',{weekday:'short',timeZone:'UTC'}));
 const fullDate=i=>new Date(data.dates[i]+'T12:00Z').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short',timeZone:'UTC'});
 const stamp=i=>i===6?(fresh?'Today':dayLabel(6))+' · '+time:fullDate(i);
 const badges=awards(data.series[0]||[]),win=summary.best,first=selected===win;
 const selectDate=n=>{open(null);metric(0);select(n);window.scrollTo(0,0)};
 return <div className="shell">
  <header><div className="logo">GYM<em>IQ</em><span/>Health</div><button className="return" onClick={back}>← {source}</button></header>
  <div className="intro"><div><div className="kicker">Account &nbsp; / &nbsp; GymIQ Health</div><h1>Your activity</h1></div>
  <div className="week"><Icon n={7} size={16}/>{dayLabel(0)} – {dayLabel(6)}</div></div>
  {data.series.filter(Boolean).length>1&&<div className="tabs">{labels.map((v,i)=>data.series[i]&&<button key={v} onClick={()=>metric(i)} aria-pressed={i===m}><Icon n={i} size={15}/>{v}</button>)}</div>}
  <main>
   <div className="panel">
    <div className={'hero h'+m} aria-live="polite">
      <div className="over"><Icon n={m}/>{stamp(selected)}</div>
      <h2 className={active===null?'empty':''}>{amount(active,m)}{active!==null&&<span>{unit(m)}</span>}</h2>
      <div className="caption">{active===null?'No data shared for this day':m===0&&first&&active>0?<><Icon n={8} size={15}/> Most steps this week</>:m===0?(active>=10000?'10K milestone reached':selected===6&&fresh?'Today so far':'Daily step total'):m===1?'Sleep from noon to noon':'Average resting heart rate'}</div>
    </div>
    <section>
      <div className="head"><h3>Your week</h3><span>{selected===6?'Tap a day to explore':<button onClick={()=>select(6)}>Back to today</button>}</span></div>
      <div className="graph">{values.map((n,i)=><button key={i} aria-pressed={selected===i} aria-label={fullDate(i)+' · '+amount(n,m)+(n===null?'':' '+unit(m))} onClick={()=>select(i)}>
       <span><i className={n===null?'missing':''} style={{'--value':n===null?'8px':Math.max(4,n/Math.max(1,...values.filter(x=>x!=null))*100)+'%'}}/></span><b>{days[i]}</b>
       </button>)}</div>
      {summary.count!==7&&<p className="note">A circle marks a missing reading. A short line marks zero.</p>}
      <div className="numbers">
       <div><small>{m===0?'Total steps':'Daily average'}</small><b>{amount(m===0&&summary.count?summary.sum:summary.avg,m)}{m===2&&summary.count?' bpm':''}</b></div>
       <div><small>{m===0?'Daily average':'Days recorded'}</small><b>{m===0?amount(summary.avg,0):summary.count+' of 7'}</b></div>
       <div><small>{m===0?'10K days':'Latest'}</small><b>{m===0?summary.count?summary.ten+' of '+summary.count:'—':amount(values[6],m)+(m===2&&values[6]!=null?' bpm':'')}</b></div>
      </div>
    </section>
   </div>
   <div className="side">
    <section className="insight"><div className="kicker"><Icon n={4}/>Week in focus</div>
     <p>{!summary.count?'No readings for this category in this snapshot.':m===0?summary.count<7?<><b>{summary.count} recorded days.</b> Only days with readings count towards your average.</>:<>You reached <b>10,000 steps</b> on {summary.ten} {summary.ten===1?"day":"days"}, {summary.streak>=3?<b>including {summary.streak} in a row.</b>:'with an average of '+fmt(summary.avg)+' steps per day.'}</>:m===1?<>Your longest sleep was <b>{amount(values[win],1)}</b> on {fullDate(win)}.</>:<>Your daily averages ranged from <b>{Math.min(...values.filter(x=>x!=null))} to {Math.max(...values.filter(x=>x!=null))} bpm</b> this week.</>}</p>
    </section>
    <section className="awards"><div className="head"><h3>Performance patterns</h3><Icon n={4}/></div>
      <p>Compare your best sets by training time, previous-day steps or sleep.</p>
      <Link className="manage" replace state={{fromWorkout:source==='Workouts'}} to="/more/health#patterns">Explore patterns →</Link>
    </section>
    {data.series[0]&&<section className="awards"><div className="head"><h3>Step milestones</h3><span className="pill">{badges.length} earned</span></div>
     {badges.map(a=><button className="award" key={a.name} onClick={()=>open(a)}><Medal a={a}/><span><b>{a.name}</b><small>{a.subtitle}</small></span><Icon n={6} size={17}/></button>)}
     {!badges.length&&<p>Step milestones will appear here as you reach them.</p>}
    </section>}
   </div>
  </main>
  <Link className="manage" to="/more#phone-health">{fresh?'Manage or refresh readings':'Older snapshot · Refresh in Account'} →</Link>
  <footer><span><Icon n={3} size={14}/>On this phone only</span><span>Updated {stamp(6)}</span></footer>
  {modal&&<Detail fullDate={fullDate} a={modal} close={()=>open(null)} select={selectDate}/>}
 </div>;
}
