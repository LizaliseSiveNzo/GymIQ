import {useAccess} from '../../context/Membership.js';
import {useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {useAuth} from '../../context/AuthContext.jsx';
import TabShell from '../../shell/TabShell.jsx';
import useReadiness from '../../hooks/useReadiness.js';
import {sceneStyle} from '../../lib/scenes.js';
import {dateText,ratingNames} from '../../lib/trainingPatterns.js';
import {coachBrief} from '../../lib/adaptiveCoach.js';
import {loadAdaptiveCoach,askCoach} from '../../lib/loadAdaptiveCoach.js';
import './adaptiveCoach.css';

const topics=[['today','Today'],['strength','Strength'],['schedule','Schedule']];
const choices=[['normal','As planned'],['short','20 minutes'],['light','Go lighter']];

function Switch({items,label,selected,change,busy}){
  return <div className="adapt-switch" role="group" aria-label={label}>
    {items.map(([id,name])=><button key={id} disabled={busy} aria-pressed={selected===id} onClick={()=>change(id)}>{name}</button>)}
  </div>;
}

export function CoachView({context,answers,user,ask,reload,sample=false,premium=false}){
  const [topic,pick]=useState('today'),[option,setOption]=useState('normal'),[exercise,setExercise]=useState('');
  const [responses,save]=useState(new Map()),[busy,setBusy]=useState(false);
  const requests=useRef(new Map()),lock=useRef(false),panel=useRef(null);
  const {focus,patterns}=context;
  const card=coachBrief(context,answers,topic,option,exercise);
  const prompt=card.prompt;
  const response=responses.get(prompt);
  const limited=focus.state==='unknown'||patterns.missingPlan||patterns.missingRatings;
  const update=result=>save(previous=>new Map(previous).set(prompt,result));
  async function getAdvice(){
    if(lock.current)return;
    lock.current=true;setBusy(true);
    try{
      if(!requests.current.has(prompt))requests.current.set(prompt,{id:crypto.randomUUID(),prompt});
      const result=await ask(user,requests.current.get(prompt));
      if(!result)return;
      if(result.failed){
        requests.current.delete(prompt);
        update({error:'Coach couldn’t answer. Try a new request.'});
      }else update(result);
      requestAnimationFrame(()=>panel.current?.scrollIntoView({block:'nearest'}));
    }catch(e){
      update({error:e.message||'Coach is unavailable. Check your connection and try again.'});
    }finally{lock.current=false;setBusy(false);}
  }
  return <div className="adapt">
    <div className="adapt-nav"><Link to="/coach">← Chat Coach</Link><span className="adapt-label">{sample?'Sample data':'GymIQ'}</span></div>
    <h1>Adaptive Coach</h1>
    <Switch label="Coaching focus" selected={topic} change={pick} items={topics} busy={busy}/>
    <div className="adapt-grid">
      <div className="adapt-left">
        <section className="adapt-photo" style={sceneStyle(card.scene)}>
          <div className="adapt-label">{card.label}</div>
          <h2>{card.title}</h2><p>{card.body}</p>
          <Link to={card.to}>{card.action} →</Link>
        </section>
        {topic==='today'&&focus.state==='train'&&<div className="adapt-options">
          <h3>What fits today?</h3>
          <Switch label="Session preference" selected={option} change={setOption} items={choices} busy={busy}/>
        </div>}
        {topic==='strength'&&patterns.lifts.length>1&&<select aria-label="Choose exercise" disabled={busy}
          value={exercise||patterns.lifts[0].id} onChange={e=>setExercise(e.target.value)}>
          {patterns.lifts.map(l=><option value={l.id} key={l.id}>{l.name} · {l.kg} kg</option>)}
        </select>}
      </div>
      <div className="adapt-right">
        <section className="adapt-evidence">
          <div className="adapt-nav"><h3>What stands out</h3><small>{card.period}</small></div>
          {card.facts.map((f,i)=><div key={i} className="adapt-fact"><strong>{f.label}</strong>
            {f.points?<div className="adapt-series">{f.points.map(p=><div key={p.day}>
              <span>{dateText(p.day)}</span><b>{p.reps} reps</b>
              <span className={'adapt-'+p.effort}>{ratingNames[p.effort]||'Unrated'}</span>
            </div>)}</div>:<p>{f.value}</p>}</div>)}
          {limited&&<p role="status">{focus.state==='unknown'?'Current plan unavailable. ':''}{patterns.missingPlan?'Schedule comparison unavailable. ':''}{patterns.missingRatings?'Ratings unavailable. ':''}
            {reload&&<button onClick={reload} disabled={busy}>Refresh</button>}</p>}
          <Link to="/workout/patterns">See training patterns →</Link>
        </section>
        <section ref={panel} className="adapt-ask" aria-live="polite">
          {response?.reply?<><div className="adapt-label">{sample?'Illustrative reply':'Coach’s advice'}</div>
            <p className="adapt-reply">{response.reply}</p><Link to="/coach">Continue in Chat Coach →</Link></>:
            <>
              {sample||premium?<button className="adapt-send" disabled={busy} onClick={getAdvice}>
                {busy?'Asking Coach…':response?.error?'Try again':sample?'Show sample advice →':'Ask AI Coach →'}
              </button>:<Link className="adapt-send" to="/more?upgrade=1#membership">Ask AI Coach · Premium →</Link>}
              {response?.error&&<p role="alert">{response.error}</p>}
              <details><summary>What will Coach see?</summary>
                <p>{sample?'Sample only. No message will be sent.':'This message uses Chat Coach and its usual account history. It will appear in your chat. Your daily check-in answers stay on this device.'}</p>
                <p className="adapt-reply">{prompt}</p>
              </details>
            </>}
        </section>
      </div>
    </div>
    <p className="adapt-foot">Based on completed training weeks and your current plan. Nothing changes until you confirm it.</p>
  </div>;
}

export default function AdaptiveCoach(){
  const user=useAuth().profile?.id;
  const {premium}=useAccess();
  const {date,answers}=useReadiness(user);
  const [result,set]=useState(null),[attempt,bump]=useState(0);
  const key=user+'/'+date+'/'+attempt;
  useEffect(()=>{
    if(!user)return;
    let cancelled=false;
    loadAdaptiveCoach(user,date,()=>cancelled).then(context=>{if(!cancelled)set({key,context});})
      .catch(()=>{if(!cancelled)set({key,error:true});});
    return ()=>{cancelled=true;};
  },[user,date,key]);
  const reload=()=>bump(n=>n+1);
  return <TabShell title="Adaptive Coach" active="workout" showKicker={false} showCoachFab={false}>
    {result?.key!==key?<p role="status">Checking your programme and recent sessions…</p>:result.error?
      <div className="mf-card"><p role="alert">Couldn’t load your training history.</p>
        <button className="btn btn-secondary" onClick={reload}>Try again</button> <Link to="/coach">Chat Coach →</Link></div>:
      <CoachView premium={premium} key={key} context={result.context} answers={answers} user={user} ask={askCoach} reload={reload}/>}
  </TabShell>;
}
