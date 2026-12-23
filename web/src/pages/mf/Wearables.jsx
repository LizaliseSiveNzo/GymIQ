import {useState} from 'react';
import {Link} from 'react-router-dom';
import TabShell from '../../shell/TabShell.jsx';
import {dates,sources,signals,pretty,trend,selection,dailyComparison} from '../../lib/wearablesPreview.js';
import {sceneStyle} from '../../lib/scenes.js';
import './wearables.css';

function Icon({id}){
  const paths={
    sleep:'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z',
    steps:'M6 17c-2-2-2-8 1-9 3 0 4 5 3 8l-4 1Zm1 3 3-1M15 12c-2-3-1-9 2-9s4 6 2 10l-4-1Zm0 3 3 1',
    pulse:'M3 11C0 5 8 1 12 7c4-6 12-2 9 4M5 15l7 6 7-6M2 12h6l2-3 3 6 2-3h7',
    watch:'M8 5l1-3h6l1 3M8 19l1 3h6l1-3M8 5h8q3 0 3 3v8q0 3-3 3H8q-3 0-3-3V8q0-3 3-3ZM12 8v4l3 2'
  };
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[id]}/></svg>;
}

function Setup({connection,save,disconnect,cancel}){
  const [source,pick]=useState(connection?.source||sources[0]);
  const [ids,set]=useState(connection?.ids||[]);
  const [confirm,ask]=useState(false);
  return <section className="wt-box wt-setup">
    <h2>Choose a source</h2>
    <p>Try a sample connection. All sources use the same fictional week. No device permissions are requested.</p>
    <div role="group" aria-label="Sample sources" className="wt-sources">
      {sources.map(s=><button key={s} onClick={()=>{if(s!==source){pick(s);set([]);}}} aria-pressed={s===source}>
        <Icon id="watch"/>{s}<span aria-hidden="true">{s===source?'✓':'○'}</span>
      </button>)}
    </div>
    <h2>What would you like to see?</h2>
    {signals.map(s=><label key={s.id}>
      <Icon id={s.id}/><span><b>{s.label}</b><small>{s.summary}</small></span>
      <input type="checkbox" checked={ids.includes(s.id)} onChange={e=>set(e.target.checked?[...ids,s.id]:ids.filter(k=>k!==s.id))}/>
    </label>)}
    <button className="wt-primary" disabled={!ids.length} onClick={()=>save({source,ids})}>
      {ids.length?'Show sample dashboard':'Select at least one metric'}</button>
    {connection&&<><button onClick={cancel}>Cancel</button>
      {confirm?<div className="wt-confirm"><p>Clear all sample readings from this view?</p>
        <button onClick={disconnect}>Clear readings</button> <button onClick={()=>ask(false)}>Keep</button></div>:
        <button className="wt-link" onClick={()=>ask(true)}>Disconnect sample</button>}</>}
  </section>;
}

function Dashboard({connection,manage}){
  const enabled=selection(connection.ids);
  const [active,choose]=useState(enabled[0].id),[index,select]=useState(6);
  const signal=enabled.find(s=>s.id===active);
  const {data,mean,change,days,peak}=trend(signal);
  const value=data[index];
  return <>
    <div className="wt-hero">
      <div className="wt-photo" style={sceneStyle(signal.scene)} aria-live="polite">
        <small><Icon id={active}/>{signal.label} · {dates[index]} Dec</small>
        <strong>{pretty(active,value)}</strong>
        <span>{dailyComparison(active,value,mean)}</span>
      </div>
      <div className="wt-tabs" role="group" aria-label="Choose metric">
        {enabled.map(s=><button key={s.id} aria-pressed={active===s.id} onClick={()=>choose(s.id)}>
          <span><Icon id={s.id}/>{s.label}</span><b>{pretty(s.id,s.values[index+7])}</b>
        </button>)}
      </div>
    </div>
    <div className="wt-columns">
      <section className="wt-box">
        <div className="wt-line"><h2>Weekly trend</h2><small>8 – 14 Dec</small></div>
        <div className="wt-chart" role="group" aria-label={signal.label+' by day'}>
          {data.map((v,i)=><button key={i} aria-pressed={i===index} onClick={()=>select(i)}
            aria-label={dates[i]+' Dec, '+pretty(active,v)}>
            <b>{v==null?'–':active==='sleep'?Math.floor(v/60)+'h'+String(v%60).padStart(2,'0'):active==='steps'?(v/1000).toFixed(1)+'k':v}</b>
            <i style={{height:(v==null?3:Math.max(4,92*v/peak))+'px'}}/>
            <span>{dates[i].slice(0,3)}</span>
          </button>)}
        </div>
        <div className="wt-average"><b>{pretty(active,mean)} average</b><p>{change} · {days} {active==='sleep'?'nights':'days'} recorded</p></div>
      </section>
      <div className="wt-side">
        <section className="wt-box wt-source">
          <div className="wt-line"><div className="wt-badge"><Icon id="watch"/></div><div><small>Sample source</small><h2>{connection.source}</h2></div>
            <button onClick={manage}>Manage</button></div>
          <p>Only selected metrics appear. Nothing is sent to Coach or your training partner.</p>
        </section>
        <section className="wt-box wt-ready">
          <small>Daily readiness</small><h2>How do you feel today?</h2>
          <p>Your check-in stays separate. Sample readings never change your workout.</p>
          <Link to="/workout/readiness">Open daily check-in →</Link>
        </section>
      </div>
    </div>
  </>;
}

export function WearablesPreview(){
  const [connection,connect]=useState({source:sources[0],ids:signals.map(s=>s.id)});
  const [setup,edit]=useState(false);
  function show(value){edit(value);window.scrollTo(0,0);}
  return <div className="wt">
    <div className="wt-line">{setup&&connection?<button className="wt-link" onClick={()=>show(false)}>← Dashboard</button>:<Link to="/workout">← Workouts</Link>}
      <span className="wt-tag">Preview · Sample data</span></div>
    <h1>Wearables</h1>
    {setup||!connection?<Setup connection={connection} save={next=>{connect(next);show(false);}}
      cancel={()=>show(false)} disconnect={()=>{connect(null);show(false);}} key={connection?'editing':'empty'}/>:
      <Dashboard connection={connection} manage={()=>show(true)}/>}
    <p className="wt-foot">Interactive preview only. No live sync. Reload to restore the sample week.</p>
  </div>;
}

export default function Wearables(){
  return <TabShell title="Wearables" active="workout" showKicker={false}>
    <WearablesPreview/>
  </TabShell>;
}
