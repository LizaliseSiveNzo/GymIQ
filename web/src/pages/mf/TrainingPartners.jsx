import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {useAuth} from '../../context/AuthContext.jsx';
import TabShell from '../../shell/TabShell.jsx';
import {loadWorkoutWeek,dayKey,weekStart} from '../../lib/workoutWeek.js';
import {readView,saveView,removeView} from '../../lib/deviceCache.js';
import {preferences,partnerWeek,partnerMessage} from '../../lib/trainingPartners.js';
import {sceneStyle} from '../../lib/scenes.js';
import './trainingPartners.css';

const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const cacheKey='training-partner';

function Goal({title,value,change,min=1,max=7}){
  return <div className="tp-row tp-step">
    <strong>{title}</strong>
    <div>
      <button type="button" aria-label={'Decrease '+title} disabled={value<=min} onClick={()=>change(value-1)}>−</button>
      <b aria-live="polite">{value}</b>
      <button type="button" aria-label={'Increase '+title} disabled={value>=max} onClick={()=>change(value+1)}>+</button>
    </div>
  </div>;
}

function Setup({settings,save,back,clear}){
  const [form,set]=useState(settings),[confirm,ask]=useState(false);
  const update=patch=>set({...form,...patch});
  return <form className="tp-box tp-form" onSubmit={e=>{e.preventDefault();save(form);}}>
    <h2>Set up your week</h2>
    <div className="tp-tabs" role="group" aria-label="Partner type">
      {['Friend','Trainer'].map(role=><button type="button" key={role} aria-pressed={role===form.role}
        onClick={()=>update({role,progress:null})}>{role}</button>)}
    </div>
    <label>Nickname on this device
      <input maxLength={24} required value={form.name} placeholder="First name or nickname"
        onChange={e=>update({name:e.target.value,progress:null})}/>
    </label>
    <Goal title="My weekly goal" value={form.goal} change={goal=>update({goal})}/>
    {form.role==='Friend'&&<Goal title="Their weekly goal" value={form.target} change={target=>update({target})}/>}
    <p>Goals count training days from Monday to Sunday. They won’t change your programme.</p>
    <button className="tp-main" disabled={!form.name.trim()}>Save on this device</button>
    <button type="button" onClick={back}>Cancel</button>
    {settings.name&&(confirm?<div className="tp-note">
      <p>Remove the nickname, goals and partner update from this device?</p>
      <button type="button" onClick={clear}>Remove partner</button> <button type="button" onClick={()=>ask(false)}>Keep</button>
    </div>:<button className="tp-link" type="button" onClick={()=>ask(true)}>Remove partner</button>)}
  </form>;
}

function Composer({kind,week,settings,back}){
  const [include,setInclude]=useState(true),[status,message]=useState('');
  const text=partnerMessage(week,settings,kind,include);
  async function copy(){
    try{await navigator.clipboard.writeText(text);message('Copied. Paste into your private chat.');}
    catch{message('Press and hold the message to copy it manually.');}
  }
  async function send(){
    try{await navigator.share({text});message('Share sheet closed.');}
    catch(err){message(err.name==='AbortError'?'':'Copy the text and paste it into your chat.');}
  }
  return <section className="tp-box tp-form">
    <small>Message preview</small>
    <h2>{kind==='invite'?'Invite ':'Check in with '}{settings.name}</h2>
    <p>Choose your recipient in your messaging app. Only the text below is shared.</p>
    <div className="tp-message">{text}</div>
    <label className="tp-check"><input type="checkbox" checked={include} onChange={()=>{setInclude(!include);message('');}}/>Include my weekly goal</label>
    {navigator.share&&<button className="tp-main" onClick={send}>Choose where to share ↗</button>}
    <button className={navigator.share?'':'tp-main'} onClick={copy}>Copy message</button>
    {status&&<p role="status">{status}</p>}
    <button onClick={back}>Back to partners</button>
  </section>;
}

function Progress({week,settings,save,back}){
  const [value,setValue]=useState(settings.progress??0);
  return <section className="tp-box tp-form">
    <h2>Update from {settings.name}</h2>
    <p>Enter the number of days they told you they trained this week. This resets on Monday.</p>
    <Goal title="Days trained" min={0} max={week.elapsed} value={value} change={setValue}/>
    <button className="tp-main" onClick={()=>save({...settings,progress:value})}>Save update</button>
    {settings.progress!=null&&<button onClick={()=>save({...settings,progress:null})}>Clear update</button>}
    <button onClick={back}>Cancel</button>
  </section>;
}

function Meter({name,n,goal}){
  return <div className="tp-meter">
    <div className="tp-row"><strong>{name}</strong><b>{n==null?'Goal · '+goal:(n+' / '+goal)} {goal===1?'day':'days'}</b></div>
    <div>{Array.from({length:goal},(_,i)=><span key={i} className={i<n?'tp-done':''}/>)}</div>
  </div>;
}

export function Partners({user,week,initial}){
  const [settings,set]=useState(()=>preferences(initial??readView(user,cacheKey)?.data,week));
  const [page,go]=useState('home'),[notice,tell]=useState('');
  const {name,role,goal,target,progress}=settings;
  const friend=role==='Friend',left=goal-week.total;
  function show(next){go(next);tell('');window.scrollTo(0,0);}
  const back=()=>show('home');
  function save(draft){
    const data=preferences(draft,week);
    saveView(user,cacheKey,data);
    set(data);back();
    tell(JSON.stringify(readView(user,cacheKey)?.data)===JSON.stringify(data)?'Saved on this device.':'Storage unavailable. Changes last until you leave.');
  }
  function clear(){
    removeView(user,cacheKey);set(preferences(null,week));back();
    tell(readView(user,cacheKey)?'Couldn’t remove the saved copy. Check device storage.':'Partner removed.');
  }
  return <div className="tp">
    <div className="tp-row tp-top">{page==='home'?<Link to="/workout">← Workouts</Link>:<button className="tp-link" onClick={back}>← Partners</button>}
      <span>One to one</span></div>
    {page==='setup'?<Setup {...{settings,save,back,clear}}/>:page==='progress'?<Progress {...{week,settings,save,back}}/>:
      page!=='home'?<Composer {...{settings,week,back}} kind={page}/>:<>
      <h1>Training partners</h1>
      {notice&&<p role="status">{notice}</p>}
      {week.offline&&<p role="status">Saved week shown. Connect and reload for the latest totals.</p>}
      <section className="tp-hero">
        <div className="tp-photo" style={sceneStyle('form-study')}>
          <small>This week · {week.range}</small>
          <strong>{week.total} of {goal} {goal===1?'day':'days'}</strong>
          <p>{left<=0?'Weekly goal reached':week.total===0?'Your week starts here':left>7-week.elapsed+(week.logged.has(week.dates[week.elapsed-1])?0:1)?'Every training day counts':left===1?'One more day to your goal':left+' more days to your goal'}</p>
        </div>
        <div className="tp-strip">{week.dates.map((date,i)=><div key={date} className={week.logged.has(date)?'tp-trained':i===week.elapsed-1?'tp-now':''}>
          <span>{weekdays[i]}</span><b aria-label={week.logged.has(date)?'Trained '+date:date}>{week.logged.has(date)?'✓':Number(date.slice(-2))}</b>
        </div>)}</div>
      </section>
      <div className="tp-columns">
        <section className="tp-box">
          {name?<><div className="tp-row">
            <div className="tp-person"><span aria-hidden="true">{Array.from(name)[0].toUpperCase()}</span>
              <div><small>{role}</small><h2>{name}</h2></div></div>
            <button onClick={()=>show('setup')}>Edit</button>
          </div>
          <Meter name="You" n={week.total} goal={goal}/>
          {friend?<><Meter name={name} n={progress} goal={target}/>
            <div className="tp-row"><p>{progress==null?'Awaiting their update':'Entered by you'}</p>
              <button className="tp-link" onClick={()=>show('progress')}>{progress==null?'Add update':'Edit update'}</button></div></>:
            <p>Send your weekly total and ask for feedback on your next workout.</p>}</>:
            <><h2>Who keeps you going?</h2>
            <p>Pick a friend to compare weekly goals with, or a trainer to ask for feedback.</p>
            <button className="tp-main" onClick={()=>show('setup')}>Set up a partner →</button></>}
        </section>
        <section className="tp-box tp-contact">
          <small>Private check-in</small>
          <h2>{name?'A note for '+name:'You choose what to share'}</h2>
          <p>{name?'Preview your message, then share it in your usual chat.':'No contact sync or public feed. Your partner only sees the messages you choose to send.'}</p>
          {name&&<><button className="tp-main" onClick={()=>show('update')}>Preview check-in ↗</button>
            <button className="tp-link" onClick={()=>show('invite')}>Create invitation</button></>}
        </section>
      </div>
      <details><summary>What stays private?</summary>
        <p>Goals and nicknames stay on this device. Your total counts days with a finished workout. The starting goal is three days. Partner updates are entered by you. Accounts aren’t linked.</p>
        <p>Messages leave out names, exercises, weights, food and readiness. No automatic messages are sent.</p>
      </details>
      <Link to="/workout/report">See weekly progress →</Link>
    </>}
  </div>;
}

export default function TrainingPartners(){
  const user=useAuth().profile?.id;
  const [today,setToday]=useState(dayKey),[retry,refresh]=useState(0),[result,set]=useState(null);
  const scope=JSON.stringify([user,today,retry]);
  useEffect(()=>{
    const tick=setInterval(()=>setToday(dayKey()),60000);
    return ()=>clearInterval(tick);
  },[]);
  useEffect(()=>{
    if(!user)return;
    let cancelled=false;
    loadWorkoutWeek({userId:user,week:weekStart(today)}).then(data=>{
      if(!cancelled)set({scope,week:partnerWeek(data,today)});
    }).catch(()=>{if(!cancelled)set({scope,error:true});});
    return ()=>{cancelled=true;};
  },[user,scope,today]);
  return <TabShell title="Training partners" active="workout" showKicker={false}>
    {result?.scope!==scope?<p role="status">Loading your training week…</p>:result.error?
      <p role="alert">Couldn’t load your training week. <button className="btn" onClick={()=>refresh(retry+1)}>Try again</button></p>:
      <Partners key={scope} user={user} week={result.week}/>}
  </TabShell>;
}
