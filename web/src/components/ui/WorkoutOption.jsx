import {useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {dayKey} from '../../lib/workoutWeek.js';
import {readView,removeView,saveView} from '../../lib/deviceCache.js';
import {choiceKey,matchesChoice,workoutOptions} from '../../lib/workoutOption.js';
import {isHealthAccount} from '../../lib/healthAccount.js';
import './workoutOption.css';

export function useWorkoutOption(user,day,date,rows,minutes){
  const allowed=isHealthAccount(day?user:null);
  const options=allowed?workoutOptions(rows,minutes):null;
  const [,render]=useState(0);
  const [error,setError]=useState('');
  useEffect(()=>{
    const refresh=()=>render(x=>x+1);
    const changed=e=>{if(e.key?.endsWith(':'+choiceKey))refresh();};
    window.addEventListener('pageshow',refresh);
    window.addEventListener('storage',changed);
    return ()=>{window.removeEventListener('pageshow',refresh);window.removeEventListener('storage',changed);};
  },[]);
  const read=()=>readView(user,choiceKey)?.data;
  const pending=options?read():null;
  const selected=matchesChoice(pending,options,day,date);
  function choose(short){
    if(!options||dayKey()!==date){setError('This day has changed. Reopen Workouts.');return;}
    if(short)saveView(user,choiceKey,{id:crypto.randomUUID(),date,day,signature:options.signature});
    else removeView(user,choiceKey);
    const ok=matchesChoice(read(),options,day,date)===short;
    setError(ok?'':'Couldn’t save your choice on this device. Please check site storage.');
    render(x=>x+1);
  }
  return {options,selected,choose,error,ticket:selected?pending.id:null,
    checking:!!day&&allowed===null&&!!read()?.id};
}

function ShortReview({options,close,choose}){
  const ref=useRef();
  useEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close();},[]);
  return <dialog className="wo-dialog" aria-label="Shorter workout" ref={ref} onCancel={close}
    onClick={e=>{if(e.target===ref.current)close();}}>
    <div><button type="button" className="wo-close" aria-label="Close" onClick={close}>×</button>
    <div className="daily-label">Today only</div><h2>Shorter workout</h2>
    <p>About {options.brief} min · {options.keep.length} exercises · {options.sets} sets</p>
    <ol>{options.keep.map(r=><li key={r.id}><b>{r.name}</b> <span>{r.target_sets||3} sets</span></li>)}</ol>
    <div className="wo-skip"><b>Left out for today</b><p>{options.skipped.map(r=>r.name).join(' · ')}</p></div>
    <p>Your full workout is still selected. This choice applies only to today’s session on this device.</p>
    <button className="btn btn-primary btn-block" onClick={()=>{choose(true);close();}}>Use {options.brief} min today only</button>
    <button className="btn btn-ghost btn-block" onClick={close}>Keep full workout</button></div>
  </dialog>;
}
export function WorkoutOption({model,answers,to}){
  const [review,setReview]=useState(false);
  const {options,selected,choose,error}=model;
  const close=()=>setReview(false);
  return <div className="wo-choice">
    <strong aria-live="polite"><span>✓</span> {selected?'Shorter workout · Today only':'Full workout selected'}</strong>
    <Link to={to} className="btn btn-primary workout-next-button">{selected?'Review shorter workout':'Review full workout'} · {selected?options.brief:options.full} min →</Link>
    <div className="wo-option">
      <div className="daily-label">{selected?'Saved programme':'Optional · About '+options.brief+' min'}</div>
      <p>{selected?'Your original programme is unchanged. Switch back any time.':
        (answers?.energy==='Low'?'You logged low energy. ':'')+'If you’d like a shorter session, review '+options.keep.length+' of today’s '+(options.keep.length+options.skipped.length)+' exercises.'}</p>
      <button className="btn btn-secondary btn-block" onClick={()=>selected?choose(false):setReview(true)}>
        {selected?'Restore full workout · '+options.full+' min':'Review shorter workout →'}</button>
    </div>
    {error&&<p role="alert">{error}</p>}
    {review&&<ShortReview options={options} close={close} choose={choose}/>}
  </div>;
}
