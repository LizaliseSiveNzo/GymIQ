import {useAuth} from '../context/AuthContext.jsx';
import {useHealthTab} from '../lib/healthDevice.js';
import {sceneStyle} from '../lib/scenes.js';
import {useState,useEffect} from 'react';
import { Link, NavLink } from 'react-router-dom';
import LogSyncBanner from '../components/ui/LogSyncBanner.jsx';
import InstallPrompt from '../components/ui/InstallPrompt.jsx';
import Timer from '../components/ui/Timer.jsx';
import TrainingMenu from '../components/ui/TrainingMenu.jsx';
import CoachLauncher from './CoachLauncher.jsx';
import {TimerAccess} from './timerAccess.js';
import {CoachPageContext} from './coachContext.js';
import {APP_VERSION,APP_BUILD} from '../lib/version.js';
import './coachFab.css';
import CanopyLight from './CanopyLight.jsx';
import './canopy.css';
import './insightDock.css';
const TABS = [
  { label: 'Insight', icon: 'insight', path: '/insight' },
  { label: 'Workouts', icon: 'workout', path: '/workout' },
  { label: 'Food', icon: 'bank', path: '/bank' },
  { label: 'Account', icon: 'account', path: '/more' },
];
function TabIcon({ name }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {name === 'insight' && <><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></>}
    {name === 'workout' && <><path d="M6 8v8M3 10v4M18 8v8M21 10v4M6 12h12" /></>}
    {name === 'bank' && <><path d="M5 4v6a3 3 0 0 0 6 0V4M8 4v16M17 4c-2 2-3 5-3 8h4M18 4v16" /></>}
    {name === 'health' && <path d="M2 12h5l3-9 4 18 3-9h5"/>}
    {name === 'account' && <><circle cx="12" cy="8" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></>}
  </svg>;
}
export default function TabShell({ title, active, showTitle = false, showKicker = true, showCoachFab = true, coachDocked = false, sessionHeader, scene, headerTitle, headerAction, coachContext, children, dateSlot }) {
  const [timerOpen, setTimerOpen] = useState(false);
  useEffect(()=>{
    const open=()=>setTimerOpen(true);
    window.addEventListener('gymiq-open-timer',open);
    return ()=>window.removeEventListener('gymiq-open-timer',open);
  },[]);
  const [timerRunning, setTimerRunning] = useState(false);
  const [pageCoachContext,setPageCoachContext] = useState(null);
  return <TimerAccess.Provider value={{openTimer:()=>setTimerOpen(true),timerRunning}}><CoachPageContext.Provider value={setPageCoachContext}><div className={`mf-app${coachDocked ? ' has-workout-action' : ''}`}>
    <header data-scene={scene} style={sceneStyle(scene)} className={sessionHeader ? "mf-header session-canopy" : scene ? "mf-header has-scene" : "mf-header"}>
      <CanopyLight/>
      <div className="mf-header-brand"><Link className="app-wordmark" to="/workout">GYM<span>IQ</span></Link><small className="app-version" title={`Build ${APP_BUILD}`}>v{APP_VERSION}</small></div>
      {headerTitle}
      {sessionHeader || (showKicker && <div className="mf-kicker">{dateSlot?<span ref={dateSlot}/>:new Date().toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long' })}</div>)}
      <div className="canopy-tools">{headerAction || (active==='workout' ? <TrainingMenu/> : null)}<InstallPrompt/></div>
    </header>
    <main id="main-content" className="mf-content">{showTitle && <h1 className="mf-page-title">{title}</h1>}<LogSyncBanner/>{children}</main>
    <MainDock/>
    {showCoachFab && <CoachLauncher context={coachContext||pageCoachContext||{kind:active==='bank'?'nutrition':active==='workout'?'training':'app'}}/>}
    <Timer open={timerOpen} onClose={() => setTimerOpen(false)} onRunningChange={setTimerRunning} />
  </div></CoachPageContext.Provider></TimerAccess.Provider>;
}
export function MainDock(){
  const health=useHealthTab(useAuth()?.profile?.id);
  const items=health?[...TABS.slice(0,3),{label:'Health',icon:'health',path:'/more/health'},TABS[3]]:TABS;
  return (
    <nav className={'mf-tabbar has-insight'+(health?' with-health':'')} aria-label="Main navigation">
      {items.map(t => <NavLink key={t.path} to={t.path} end={health&&t.path==='/more'} className={({ isActive }) => `mf-tab ${isActive ? 'active' : ''}`}>
        <span className="ic"><TabIcon name={t.icon} /></span>{t.label}
      </NavLink>)}
    </nav>

  );
}
