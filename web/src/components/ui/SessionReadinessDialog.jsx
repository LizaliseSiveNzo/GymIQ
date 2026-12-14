import {useEffect,useId,useRef,useState} from 'react';
import useReadiness from '../../hooks/useReadiness.js';
import {readinessGuide} from '../../lib/dailyReadiness.js';

export default function SessionReadinessDialog({open,readiness,busy,error,onChoose,onDismiss,userId}){
 const ref=useRef(null),title=useId();
 const [change,setChange]=useState(false);
 const {answers}=useReadiness(open?userId:null);
 const guide=readinessGuide(answers);
 const confirm=!!guide?.value&&!change;
 useEffect(()=>{
   if(open&&!ref.current.open)ref.current.showModal();
   else if(!open&&ref.current.open){ref.current.close();setChange(false);}
 },[open]);
 return <dialog ref={ref} className="session-discard-dialog session-readiness-dialog" aria-labelledby={title} onCancel={event=>{event.preventDefault();if(!busy)onDismiss();}}>
  {confirm?<><h2 id={title}>Still feeling {guide.label.toLowerCase()}?</h2>
    <p className="subtle">Today’s check-in · {answers.energy} energy · {answers.soreness==='None'?'No':answers.soreness} soreness · {answers.motivation} motivation</p>
    <p>{guide.value==='ready'?'Coach can show progression suggestions for this workout.':'Coach will hold off on increases for this workout.'}</p>
    <div className="launch-actions"><button type="button" className="btn btn-primary" disabled={busy} onClick={()=>onChoose(guide.value)}>Use {guide.label}</button>
    <button type="button" className="btn btn-secondary" disabled={busy} onClick={()=>setChange(true)}>Change</button></div>
  </>:<>
    <h2 id={title}>How are you feeling today?</h2>
    <div className="launch-actions">{[['ready','Ready'],['tired','Tired'],['sore','Sore']].map(([value,label])=><button type="button" key={value} className={`btn ${readiness===value?'btn-primary':'btn-secondary'}`} disabled={busy} onClick={()=>onChoose(value)}>{label}</button>)}</div>
    <p className="subtle">Your choice helps adjust progression for this workout.</p>
  </>}
  {error&&<p className="inline-error" role="alert">{error}</p>}
  <button type="button" className="btn btn-ghost" disabled={busy} onClick={onDismiss}>{guide?'Skip for this workout':'Not now'}</button>
 </dialog>;
}
