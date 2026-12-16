import {markFeature} from '../../lib/featureResearch.js';
import {useState} from 'react';
import {Link} from 'react-router-dom';
import TabShell from '../../shell/TabShell.jsx';
import {useAuth} from '../../context/AuthContext.jsx';
import useReadiness from '../../hooks/useReadiness.js';
import {signals,readinessGuide,saveCheckIn,clearCheckIn} from '../../lib/dailyReadiness.js';
import {sceneStyle} from '../../lib/scenes.js';
import './readiness.css';

function Mark({name}){
  const paths={
    energy:'M14 2 4 14h7l-1 8 10-12h-7z',
    soreness:'M2 12h4l3-8 5 16 3-8h5',
    motivation:'M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 9-9m-4 0v4h4',
  };
  return <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

function CheckIn({user,date,initial}){
  const [saved,setSaved]=useState(initial);
  const [draft,setDraft]=useState(initial||{});
  const [editing,edit]=useState(!initial);
  const [error,report]=useState('');
  const answers=editing?draft:saved;
  const guide=readinessGuide(answers);
  const count=signals.filter(s=>answers[s.key]).length;
  const day=new Date(date+'T12:00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short'});
  function save(){
    if(!saveCheckIn(user,date,draft)){
      report('Couldn’t save on this device. You can still choose your readiness when you start a workout.');
      return;
    }
    markFeature('readiness');setSaved(draft);edit(false);report('');
  }
  function clear(){
    if(!clearCheckIn(user)){report('Couldn’t clear the check-in on this device.');return;}
    setDraft({});setSaved(null);edit(true);report('');
  }
  return <div className="rd">
    <div className="rd-nav"><Link to="/workout">← Workouts</Link><span>{day}</span></div>
    <div className="rd-grid">
      <div className="rd-hero" style={sceneStyle(!editing&&guide?.value==='ready'?'mobility-grove':'rest')}>
        <div className="rd-kicker">{editing?'Daily check-in':'✓ Checked in today'}</div>
        <h1>{editing?'How do you feel today?':guide.title}</h1>
        <p>{editing?'Three quick answers before you train.':'You can change your answers any time today.'}</p>
      </div>
      <div className="rd-body">
        <section className="rd-card" aria-label="Today’s answers">
          {signals.map(({key,title,options})=><div key={key} className="rd-signal">
            <div className="rd-title"><Mark name={key}/><h2 id={'rd-'+key}>{title}</h2>
              {!editing&&<strong>{answers[key]}</strong>}
            </div>
            {editing&&<div className="rd-options" role="group" aria-labelledby={'rd-'+key}>
              {options.map(value=><button type="button" key={value} aria-pressed={draft[key]===value}
                onClick={()=>{setDraft(d=>({...d,[key]:value}));report('');}}>{value}</button>)}
            </div>}
          </div>)}
        </section>
        <div aria-live="polite">
          {guide&&<section className="rd-guide">
            <h2>{guide.value?'Suggested setting · '+guide.label:'Choose at workout start'}</h2>
            <p>{guide.reason}</p>
          </section>}
          {error&&<p role="alert">{error}</p>}
        </div>
        {editing?<div className="rd-actions">
          <button className="rd-primary" type="button" disabled={!guide} onClick={save}>{guide?(saved?'Update today’s check-in':'Save today’s check-in'):'Check-in · '+count+' of 3'}</button>
          {saved?<button type="button" onClick={()=>{setDraft(saved);edit(false);report('');}}>Cancel</button>:<Link to="/workout">Skip</Link>}
        </div>:<div className="rd-actions">
          <Link className="rd-primary" to="/workout">Back to workouts →</Link>
          <button type="button" onClick={()=>edit(true)}>Edit</button>
        </div>}
        <p className="rd-privacy">Optional. Answers stay on this device and reset daily. Only the setting you confirm at workout start goes into your workout log.</p>
        {!editing&&<button className="rd-clear" type="button" onClick={clear}>Clear today’s check-in</button>}
      </div>
    </div>
  </div>;
}

export default function Readiness(){
  const user=useAuth().profile?.id;
  const {answers,date}=useReadiness(user);
  return <TabShell title="Daily check-in" active="workout" showKicker={false}>
    <CheckIn key={user+date+JSON.stringify(answers)} user={user} date={date} initial={answers}/>
  </TabShell>;
}
