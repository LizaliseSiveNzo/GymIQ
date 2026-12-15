import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {supabase,storedSession} from '../../lib/supabaseClient.js';
import {dayKey} from '../../lib/workoutWeek.js';
import {exerciseScene,sceneUrl} from '../../lib/scenes.js';
import {topics,fetchWorkouts,liftOptions,compare,count,num,dateLabel} from '../../lib/performancePatterns.js';
import './performancePatterns.css';

function Dot({i}){return <span className={'dot dot'+i}/>}
function Sheet({close,modal,topic,lift}){
  const ref=useRef();
  useEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close()},[]);
  return <dialog ref={ref} aria-label={modal.title} onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}>
    <div className="pad">
      <button className="close" aria-label="Close" onClick={close}>×</button>
      <div className="cap">GymIQ Health</div><h2>{modal.title}</h2>
      <div className="content">{modal.rows?<>
        <p>{lift.name} · {lift.kg} kg · {count(modal.rows.length)}</p>
        <p>Best set in bold. {['Local start time.','Previous day’s steps.','Sleep recorded before training.'][topic]}</p>
        <div className="log headings"><span>Date</span><span>{['Start','Steps','Sleep'][topic]}</span><span>Reps per set</span></div>
        {modal.rows.map(r=><div className="log" key={r.id}>
          <span><Dot i={r.group}/>{dateLabel(r.day)}</span>
          <span>{topic===0?r.start:topic===1?num(r.steps):Math.floor(r.sleep/60)+'h '+r.sleep%60+'m'}</span>
          <span>{r.sets.map((v,i)=><React.Fragment key={i}>{i?' · ':''}{v===r.peak?<b>{v}</b>:v}</React.Fragment>)}</span>
        </div>)}
      </>:<>
        <h4>What counts?</h4><p>We use the most reps in a completed working set at {lift.kg} kg for {lift.name}. Each workout counts once. Warm-ups, assisted exercises and sets logged separately by side are excluded.</p>
        <h4>{topics[topic].label}</h4><p>{topics[topic].detail}</p>
        <p>We average those best sets within each group. Four workouts per group is a minimum for display. It doesn’t prove the difference is reliable.</p>
        <h4>Private history</h4><p>Refresh in Account every few days to add readings. Missing or partial days are skipped. This phone keeps up to 56 days of steps and sleep. Signing out or removing local readings clears that history.</p>
      </>}</div>
    </div>
  </dialog>;
}
function Chart({model,names,open}){
  const {bins,included,peak,context}=model;
  const step=Math.max(1,Math.ceil((peak-Math.min(...included.map(r=>r.peak))+1)/3));
  const min=Math.max(0,peak-step*3);
  return <section className="chart">
    <div className="heading"><h3>Best set by week</h3><span>Reps</span></div>
    <div className="legend">{names.map((n,i)=><span key={n}><Dot i={i}/>{n}</span>)}</div>
    <div className="axis">
      {[0,1,2,3].map(i=><div key={i} className="line" style={{bottom:100*i/3+'%'}}><span>{min+step*i}</span></div>)}
      {bins.map(bin=><button key={bin.day} className="column" disabled={!bin.rows.length}
        aria-label={'Week of '+dateLabel(bin.day)+', '+count(bin.rows.length)}
        onClick={()=>open({title:'Week of '+dateLabel(bin.day),rows:bin.rows})}>
        {bin.rows.map((r,i)=>{
          const same=bin.rows.filter(s=>s.peak===r.peak);
          const x=same.length===1?50:15+70*same.indexOf(r)/(same.length-1);
          return <i key={i} className={'point c'+r.group} style={{bottom:100*(r.peak-min)/(3*step)+'%',left:x+'%'}}/>;
        })}<span>{dateLabel(bin.day)}</span>
      </button>)}
    </div>
    <small className="tip">Each dot is a workout. Tap a week to see its sets.</small>
    <div className="observation">{context}</div>
  </section>;
}
const icons=['M12 7v5l4 2 M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18','M4 13C2 4 5 2 7 3s3 6 2 10zm1 3h4v3a2 2 0 0 1-4 0zM15 12c-1-6 2-11 4-10s3 6 1 11zm0 3 4 1-1 3a2 2 0 0 1-4-1z','M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12z'];
function Comparison({lifts,today,data,history}){
  const [key,choose]=useState(''),[weeks,range]=useState(8),[topic,tab]=useState(0),[modal,open]=useState(null);
  const lift=lifts.find(v=>v.key===key)||lifts[0];
  const model=compare(lift,topic,weeks,today);
  const {start,groups,enough,avg,included,headline,text,excluded,peak}=model;
  const {names,label,detail}=topics[topic];
  const photo=topic===0?exerciseScene(lift):topic===1?'cardio':'rest';
  const shared=topic===0||data.series[topic-1];
  const days=topic?history.filter(r=>r[topic===1?'steps':'sleep']!=null&&r.day>=start).length:0;
  return <>
    <div className="filters">
      <label><svg viewBox="0 0 24 24"><path d="M2 9v6m4-10v14M18 5v14M22 9v6M6 12h12"/></svg>
        <select className="exercise" aria-label="Exercise and weight" value={lift.key} onChange={e=>choose(e.target.value)}>
          {lifts.map(v=><option key={v.key} value={v.key}>{v.name} · {v.kg} kg</option>)}
        </select>
      </label>
      <label><select aria-label="History length" value={weeks} onChange={e=>range(+e.target.value)}>
        <option value="8">8 weeks</option><option value="4">4 weeks</option><option value="1">1 week</option>
      </select></label>
    </div>
    <nav aria-label="Compare by">{topics.map((t,i)=><button key={i} onClick={()=>tab(i)} aria-pressed={i===topic}>
      <svg viewBox="0 0 24 24"><path d={icons[i]}/></svg>{t.label}</button>)}</nav>
    <div className="layout"><article>
      <div className="hero" style={{'--image':'url("'+sceneUrl(photo)+'")'}}>
        <div className="cap">{enough?'Best set · '+lift.kg+' kg':'Building your history'}</div>
        <h2 aria-live="polite">{shared?headline:'Share '+label.toLowerCase()+' to compare'}</h2>
        <div className="span">{count(included.length)} · {dateLabel(start)} – {dateLabel(today)}</div>
      </div>
      <div className="body">
        <p className="explain">{shared?text:'Choose '+label+' next time you share readings from GymIQ Health.'}</p>
        {shared&&<div className="contrast">{groups.map((g,i)=>
          <button key={i} className="bar" disabled={!g.length} onClick={()=>open({title:names[i],rows:g})}>
            <span className="barhead"><b><Dot i={i}/>{names[i]}</b><strong>{enough?num(avg[i])+' reps':count(g.length)}</strong></span>
            <span className="track"><i className={'c'+i} style={{width:(enough?100*avg[i]/peak:Math.min(g.length,4)*25)+'%'}}/></span>
            <small>{enough?count(g.length):g.length<4?(4-g.length)+' more needed':'Minimum reached'}{g.length?'  ›':''}</small>
          </button>)}</div>}
        {included.length?<button className="action" onClick={()=>open({title:'Matching workouts',rows:included})}>View {count(included.length)} <span>→</span></button>:
          <Link className="action" to={topic?'/more#phone-health':'/workout'}>{topic?'Manage readings':'Open workouts'} →</Link>}
      </div>
    </article>
    <aside>
      {enough?<Chart model={model} names={names} open={open}/>:<section className="chart">
        <h3>What counts</h3><div className="wait">{detail}</div>
        <p>We need four workouts on each side at the same weight. Missing readings don’t count as zero.</p>
      </section>}
      <section className="note">
        <div className="cap"><svg viewBox="0 0 24 24"><path d="M2 12h5l3-9 4 18 3-9h5"/></svg>Reading the pattern</div>
        {enough&&<p>This comparison can’t tell you why your reps varied. Exercise order, rest between sets and effort can all differ.</p>}
        {!!excluded&&<p>{count(excluded)} excluded {['at or after 18:00.','without a full previous day of steps.','before noon or without a complete sleep reading.'][topic]}</p>}
        {!!topic&&shared&&<p>{days} complete {days===1?'day':'days'} of {label.toLowerCase()} in this period. <Link to="/more#phone-health">Refresh in Account →</Link></p>}
        <button className="method" onClick={()=>open({title:'Behind the numbers'})}>How we compare workouts <span>↗</span></button>
      </section>
    </aside></div>
    {modal&&<Sheet modal={modal} close={()=>open(null)} topic={topic} lift={lift}/>}
  </>;
}

export default function PerformancePatterns({user,back,history,data}){
  const [result,set]=useState(null),[attempt,retry]=useState(0);
  const today=dayKey();
  useEffect(()=>{
    let current=true;
    fetchWorkouts(supabase,user,today).then(logs=>{
      if(current&&storedSession()?.user?.id===user)set({logs});
    }).catch(()=>{if(current)set({error:true})});
    return ()=>{current=false};
  },[user,today,attempt]);
  const lifts=useMemo(()=>liftOptions(result?.logs||[],history),[result,history]);
  return <div className="health-patterns"><main>
    <header><div className="brand">GYM<em>IQ</em><i/><span>Health</span></div><button className="sample" onClick={back}>← Activity</button></header>
    <div className="intro"><div><div className="cap">Account &nbsp; / &nbsp; GymIQ Health</div><h1>Performance patterns</h1></div></div>
    {lifts.length?<Comparison lifts={lifts} today={today} history={history} data={data}/>:
      <section>{!result?'Loading your workouts…':result.error?<><p>Couldn’t load your workouts.</p>
        <button className="method" onClick={()=>{set(null);retry(n=>n+1)}}>Try again</button></>:
        <><h3>Building your history</h3><p className="wait">Finish a workout with a weighted working set to get started. We compare the same exercise at the same weight over the last eight weeks.</p>
          <Link className="action" to="/workout">Open workouts →</Link></>}</section>}
    <footer><span>Health history · On this phone only</span><span>No changes to your programme</span></footer>
  </main></div>;
}
