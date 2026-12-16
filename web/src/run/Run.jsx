import {markFeature} from '../lib/featureResearch.js';
import {useEffect,useRef,useState} from 'react'
import {MainDock} from '../shell/TabShell.jsx'
import CoachLauncher from '../shell/CoachLauncher.jsx'
import AppMenu from '../components/ui/AppMenu.jsx'
import {useAuth} from '../context/AuthContext.jsx'
import {blankRun,clock,km,pace,recorder,rows,runDate,runName} from './metrics.js'
import {isNative,needsUpdate,startGPS} from './device.js'
import RouteMap,{useStreetLayer} from './RouteMap.jsx'
import Share from './Share.jsx'
import {clearPost,readPost} from './postDraft.js'
import Icon from './Icon.jsx'
import './run.css'

function Brand(){
  return <div className="brand">GYM<i>IQ</i><span>Run</span></div>
}
function Switch({name,title,copy,value,set}){
  return <button className="switchrow" role="switch" aria-checked={value} onClick={()=>set(!value)}>
    <span className="ico"><Icon name={name}/></span><span><b>{title}</b><small>{copy}</small></span><i className="toggle"/>
  </button>
}
function read(key){
  try{
    const r=JSON.parse(localStorage.getItem(key))
    return Array.isArray(r?.points)&&Array.isArray(r.splits)&&Number.isFinite(r.seconds)&&Number.isFinite(r.metres)?r:null
  }catch{return null}
}
export default function Run(){
  const {session,profile}=useAuth()
  const id=profile?.id||session?.user?.id
  return id?<RunPage key={id} id={id}/>:<p>Sign in to record your run.</p>
}
export function RunPage({id}){
  const key='gymiq.run.v1.'+id
  const draft=key+'.draft'
  const [last,setLast]=useState(()=>read(key))
  const track=useRef(null)
  if(!track.current)track.current=read(draft)||blankRun()
  const [restored,setRestored]=useState(()=>track.current.points.length?null:readPost(id,last))
  const [run,setRun]=useState(restored?last:track.current)
  const streets=useStreetLayer(run)
  const mapChoice=useRef(null)
  const [accuracy,setAccuracy]=useState(null)
  const [mode,setMode]=useState(restored?'post':run.points.length?'paused':'setup')
  const [goal,setGoal]=useState(5),[cues,setCues]=useState(true),[lead,setLead]=useState(true)
  const [message,setMessage]=useState(''),[cue,setCue]=useState(''),[count,setCount]=useState(0)
  const [storage,setStorage]=useState('')
  const stop=useRef(null),active=useRef(false),firstTime=useRef(null),startSeconds=useRef(0)
  const timer=useRef(),counter=useRef(),notice=useRef(),lastFix=useRef(0)
  const voice=!!window.speechSynthesis && !!window.SpeechSynthesisUtterance
  const live=['running','paused','waiting'].includes(mode)
  function persist(k,value){
    try{
      if(value)localStorage.setItem(k,JSON.stringify(value))
      else localStorage.removeItem(k)
      return true
    }catch{setStorage('Storage unavailable. Save your card before leaving.');return false}
  }
  function time(){
    if(firstTime.current!=null)track.current.seconds=startSeconds.current+Math.max(0,Date.now()-firstTime.current)/1000
  }
  function halt(){
    clearInterval(counter.current)
    clearInterval(timer.current)
    clearTimeout(notice.current)
    if(!active.current)return
    time()
    active.current=false
    stop.current?.()
    stop.current=null
    firstTime.current=null
    if(track.current.points.length)persist(draft,track.current)
  }
  function pause(reason=''){
    halt()
    setCount(0);setCue('');setMessage(reason)
    setRun({...track.current})
    setMode(track.current.points.length?'paused':'setup')
  }
  useEffect(()=>{
    const hide=()=>{if(active.current)pause('Run paused when you left GymIQ.')}
    const unload=e=>{if(active.current){e.preventDefault();e.returnValue=''}}
    window.addEventListener('pagehide',hide)
    window.addEventListener('beforeunload',unload)
    return ()=>{
      window.removeEventListener('pagehide',hide)
      window.removeEventListener('beforeunload',unload)
      halt()
    }
  },[])
  function begin(){
    clearInterval(counter.current)
    setCount(0)
    setMessage('');setAccuracy(null)
    setMode('waiting')
    active.current=true
    const r=track.current
    const record=recorder(r)
    const requested=Date.now()
    startSeconds.current=r.seconds
    lastFix.current=requested
    function fail(code){
      if(active.current)pause(code==='denied'?'Allow precise location for GymIQ in Settings, then try again.':'GPS unavailable. Turn on location and try outside with a clear view of the sky.')
    }
    function fix(f){
      if(!active.current||!Number.isFinite(f.timestamp)||f.timestamp<requested||f.timestamp>Date.now()+1500)return
      // Only compare with capture time. Sleeping Android screens deliver old pages.
      const captured=f.receivedAt??(isNative?f.timestamp:Date.now())
      if(!Number.isFinite(captured)||captured-f.timestamp>6000||f.timestamp-captured>1500)return
      const first=firstTime.current??f.timestamp
      const n=r.splits.length
      if(!record(f,startSeconds.current+(f.timestamp-first)/1000))return
      if(firstTime.current==null){
        firstTime.current=first
        if(!r.seconds)r.date=first
        setMode('running')
      }
      lastFix.current=f.timestamp
      setAccuracy(Math.ceil(f.accuracy))
      setMessage('')
      time()
      if(r.splits.length>n && cues && Date.now()-f.timestamp<8000){
        const split=r.splits[n]-(r.splits[n-1]||0)
        setCue((n+1)+' km · '+clock(split)+' /km')
        clearTimeout(notice.current)
        notice.current=setTimeout(()=>setCue(''),4500)
        if(voice){
          const seconds=Math.round(split)
          try{window.speechSynthesis.speak(new SpeechSynthesisUtterance((n+1)+' kilometres. Last kilometre in '+Math.floor(seconds/60)+' minutes '+seconds%60+' seconds.'))}catch{}
        }
      }
      setRun({...r})
    }
    const checkpoint=()=>{if(r.points.length)persist(draft,r)}
    try{stop.current=startGPS(fix,fail,checkpoint)}catch{fail('off');return}
    let ticks=0
    timer.current=setInterval(()=>{
      if(!firstTime.current && Date.now()-requested>120000 && !document.hidden){fail('off');return}
      if(firstTime.current==null)return
      time()
      if(Date.now()-lastFix.current>12000){
        setAccuracy(null)
        setMessage('Waiting for GPS · Time continues. Untracked distance will be skipped.')
      }
      setRun({...r})
      if(++ticks%5===0)checkpoint()
    },1000)
  }
  function start(streets){
    mapChoice.current.close()
    track.current={...blankRun(),streets}
    setMessage('');setRun(track.current)
    if(!lead)return begin()
    let n=3
    setCount(n)
    counter.current=setInterval(()=>{if(--n) setCount(n);else begin()},1000)
  }
  function done(){
    halt()
    setCue('')
    const saved={...track.current}
    const five=saved.splits[4]
    saved.record=!!(five && last?.best5 && five<last.best5)
    saved.best5=five?Math.min(last?.best5||Infinity,five):last?.best5
    if(persist(key,saved))persist(draft,null)
    markFeature('run');setRun(saved);setLast(saved);setMode('recap');setMessage('')
    window.scrollTo(0,0)
  }
  function reset(){
    halt()
    persist(draft,null)
    track.current=blankRun()
    setRun(track.current);setMode('setup');setMessage('');setCue('');setCount(0)
    window.scrollTo(0,0)
  }
  const scores=rows(run)
  const fastest=run.splits.length?Math.min(...scores.slice(0,run.splits.length).map(s=>s.pace)):null
  const slow=Math.max(...scores.map(s=>s.pace),1)
  const back=()=>{
    if(mode==='post'){clearPost();setRestored(null)}
    setMode('recap');window.scrollTo(0,0)
  }
  // Keep navigation out of countdown, recording, and full-screen review flows.
  const home=mode==='setup' && !count
  return <div className={home?'mf-app run-home':undefined}>
    <main className="giqRun">
    {mode==='setup'&&<section className="screen setupPage">
      <div className="hero"><div className="pagebar"><Brand/>{home&&<div className="canopy-tools"><AppMenu/></div>}</div>
        <div className="headline"><div className="label"><i className="dot"/>Outdoor run</div><h2>{runName(Date.now())}</h2>
          <div className="mini"><Icon name="pin"/>Precise location requested on start</div></div></div>
      <div className="sheet setup"><h3>Distance goal</h3>
        <div className="tabs">{[0,3,5,10].map(k=><button key={k} aria-pressed={goal===k} onClick={()=>setGoal(k)}>{k?k+' km':'Open'}</button>)}</div>
        <Switch name="sound" title={voice?'Audio cues':'Kilometre alerts'} copy={voice?'Hear each kilometre split':'Show each split on screen'} value={cues} set={setCues}/>
        <Switch name="timer" title="Countdown" copy="3 seconds before you start" value={lead} set={setLead}/>
        {needsUpdate?<p role="alert">Update to GymIQ 1.2.0 for GPS. In Chrome, open GymIQ → Menu → Account → Download GymIQ for Android and choose Update.</p>:<>
          <p className="guidance">{isNative?'GPS stays active with the screen locked until you pause or finish.':'Keep this page visible and the screen on while recording.'}</p>
          {message&&<p role="alert">{message}</p>}
          <button className="cta" onClick={()=>mapChoice.current.showModal()}><Icon name="play"/>Start run</button>
          <dialog className="map-choice" ref={mapChoice} aria-labelledby="map-title">
            <h3 id="map-title">How should we show your route?</h3>
            <p>Street map saves your precise route on this device. OpenFreeMap receives requests for the surrounding area when you record or reopen this run.</p>
            <button className="cta" onClick={()=>start(true)}><Icon name="pin"/>Street map</button>
            <p>Trace only saves the shape of your route without street requests. Both modes track distance and pace offline.</p>
            <button className="secondary" onClick={()=>start(false)}><Icon name="route"/>Trace only</button>
            <button className="discard" onClick={()=>mapChoice.current.close()}>Cancel</button>
          </dialog>
          <div className="hint"><Icon name="lock"/>Last run saved on this device only</div></>}
        {last&&<button className="secondary previous" onClick={()=>{setRun(last);back()}}>Last run · {km(last)} km · {runDate(last.date)} <Icon name="right"/></button>}
      </div>
      {count>0&&<div id="count"><span className="label">Get ready</span><strong>{count}</strong>
        <button className="status" onClick={begin}>Skip countdown<Icon name="right"/></button><button onClick={reset}>Cancel</button></div>}
    </section>}
    {live&&<section className="screen training">
      <div className="maparea"><RouteMap run={run} streets={streets} live/><div className="pagebar"><Brand/>
        <span className="timing"><i className="dot"/>{mode==='running'?(accuracy?'GPS ±'+accuracy+' m':'Weak GPS'):mode==='waiting'?'Finding GPS':'Paused'}</span></div>
        {cue&&<div id="cue">{cue}</div>}
        {mode==='waiting'&&<div className="finding">Getting a GPS lock…<small>Waiting for three reliable readings outdoors.</small><button onClick={()=>pause()}>Cancel</button></div>}
      </div>
      <div className="sheet record"><span className="label">Distance</span><div className="distance">{km(run)}<small>km</small></div>
        <div className="two"><div><b>{clock(run.seconds)}</b><span>Run time</span></div><div><b>{pace(run)}</b><span>Avg pace /km</span></div></div>
        {goal>0&&<><div className="goal"><b>{goal} km goal</b><span>{run.metres>=goal*1000?'Goal reached':(goal-run.metres/1000).toFixed(2)+' km to go'}</span></div>
          <div className="progress"><i style={{width:Math.min(100,run.metres/goal/10)+'%'}}/></div></>}
        {message&&<p role="alert">{message}</p>}
        {mode!=='waiting'&&<div className="photo-buttons">
          <button className="cta" onClick={()=>mode==='paused'?begin():pause()}><Icon name={mode==='paused'?'play':'pause'}/>{mode==='paused'?'Resume':'Pause'}</button>
          <button className="secondary" disabled={run.metres<10} onClick={done}><Icon name="stop"/>Finish</button>
        </div>}
        {mode==='paused'&&<button className="discard" onClick={()=>{if(confirm('Discard this unfinished run?'))reset()}}>Discard run</button>}
        {run.metres<10&&mode!=='waiting'&&<p className="hint">Record at least 10 m to finish.</p>}
      </div>
    </section>}
    {mode==='recap'&&<section className="screen recap">
      <div className="maparea run-overview">
        <RouteMap run={run} streets={streets}/>
        <div className="pagebar"><Brand/><button className="status" onClick={()=>setMode('route')}><Icon name="expand"/>Full map</button></div>
      </div>
      <div className="run-heading"><h2>{runName(run.date)}</h2><span>{runDate(run.date)}</span></div>
      {run.gaps&&<p className="gap-note">Orange dots mark pauses or GPS gaps. Untracked distance is excluded.</p>}
      <div className="card summary"><div className="row"><strong>{km(run)} <small>km</small></strong><div className="mini badge"><Icon name={run.record?'cup':'check'}/>{run.record?'5K personal best':'Run complete'}</div></div>
        <div className="stat"><div><b>{clock(run.seconds)}</b><span>Run time</span></div><div><b>{pace(run)}</b><span>Pace /km</span></div>
        <div><b>{run.gain==null?(run.metres*3.6/Math.max(1,run.seconds)).toFixed(1):Math.round(run.gain)+' m'}</b><span>{run.gain==null?'Avg km/h':'Gain'}</span></div></div></div>
      <div className="card splits"><div className="row"><h3>Splits</h3><span>min / km</span></div>
        <div>{scores.map(({label,pace:p},i)=><div className={'split '+(p===fastest?'fast':'')} key={i}><span>{label}</span>
          <i style={{width:Math.max(10,100-65*(p-Math.min(...scores.map(s=>s.pace)))/slow)+'%'}}/><b>{clock(p)}</b></div>)}</div>
        {fastest!=null&&<div className="mini best"><Icon name="bolt"/>Fastest kilometre · Km {scores.findIndex(s=>s.pace===fastest)+1} in {clock(fastest)}</div>}
      </div>
      <div className="recapActions"><button className="cta" onClick={()=>{setMode('post');window.scrollTo(0,0)}}><Icon name="share"/>Share run</button>
        <div className="row"><button onClick={reset}>Back to Run</button><button onClick={()=>{if(confirm('Delete this run from this device?')&&persist(key,null)){setLast(null);reset()}}}>Delete run</button></div></div>
    </section>}
    {mode==='route'&&<div className="maparea run-detail">
      <RouteMap run={run} streets={streets} detail/>
      <div className="pagebar"><Brand/><button className="status" onClick={back}><Icon name="left"/>Recap</button></div>
    </div>}
    {mode==='post'&&<Share user={id} run={run} restored={restored} back={back}/>}
    {storage&&<p role="alert">{storage}</p>}
    </main>
    {home&&<><MainDock/><CoachLauncher context={{kind:'app'}}/></>}
  </div>
}
