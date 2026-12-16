import {markFeature} from '../../lib/featureResearch.js';
import {useEffect,useRef,useState} from 'react';
import {supabase} from '../../lib/supabaseClient.js';
import {readView,saveView} from '../../lib/deviceCache.js';
import {addDays,workoutDayTitle} from '../../lib/workoutWeek.js';
import {assignSlot,patternAt,suggestedPattern,weekdays} from '../../lib/trainingSchedule.js';

export function useTrainingSchedule(user,programme,week,offline,retry) {
  const key = 'schedule:'+programme+':'+week;
  const scope = user+':'+key;
  const [state,setState] = useState({});
  const [reload,setReload] = useState(0);
  useEffect(()=>{
    if(!user||!programme) return;
    let active=true;
    const cached=readView(user,key)?.data || [];
    setState({scope,rows:cached});
    if(offline) return;
    // At most seven revisions this week, the preceding pattern and next Monday.
    const request=supabase.from('training_schedules').select('starts_on,slots')
      .eq('user_id',user).eq('programme_id',programme).lte('starts_on',addDays(week,7))
      .order('starts_on',{ascending:false}).limit(9);
    Promise.resolve(request).then(({data,error})=>{
      if(!active)return;
      if(error)throw error;
      saveView(user,key,data);
      setState({scope,rows:data,ready:true});
    }).catch(()=>{if(active)setState({scope,rows:cached,error:true});});
    return ()=>{active=false;};
  },[user,programme,week,offline,key,scope,retry,reload]);

  async function save(date,slots) {
    const row={user_id:user,programme_id:programme,starts_on:date,slots};
    const {error}=await supabase.from('training_schedules').upsert(row,{onConflict:'user_id,programme_id,starts_on'});
    if(error)throw error;
    markFeature('schedule');
    const rows=[row,...state.rows.filter(r=>r.starts_on!==date)].sort((a,b)=>b.starts_on.localeCompare(a.starts_on));
    saveView(user,key,rows);
    setState({scope,rows,ready:true});
  }
  return {rows:[],...(state.scope===scope?state:{}),save,reload:()=>setReload(n=>n+1)};
}

const shortDate=date=>new Date(date+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'});
export default function WeekPlanner({days,week,today,schedule,marked,onClose,initialNext,focusDay}) {
  const ref=useRef(null);
  const monday=addDays(week,7);
  const [next,setNext]=useState(initialNext);
  const [drafts,setDrafts]=useState({});
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState(false);
  const start=next?monday:today;
  const from=next?monday:week;
  const separate=schedule.rows.some(row=>row.starts_on===monday);
  const slots=drafts[start] || patternAt(schedule.rows,start,days) || suggestedPattern(days,from,marked);
  useEffect(()=>{
    const dialog=ref.current;
    dialog.showModal();
    if(focusDay!=null)dialog.querySelectorAll('select')[focusDay]?.focus();
    return ()=>dialog.close();
  },[focusDay]);

  async function submit(event) {
    event.preventDefault();
    if(saving)return;
    setSaving(true);
    try {
      await schedule.save(start,slots);
      onClose(next?'Weekly plan saved from '+shortDate(monday):'Weekly plan saved');
    }catch{
      setError(true);
      setSaving(false);
    }
  }

  return <dialog ref={ref} className="week-planner" aria-labelledby="plan-title" onCancel={event=>{event.preventDefault();if(!saving)onClose();}}>
    <form onSubmit={submit}>
      <header><h2 id="plan-title">Plan your week</h2><button type="button" aria-label="Close planner" disabled={saving} onClick={()=>onClose()}>×</button></header>
      <div className="plan-switch">
        {[false,true].map(future=><button type="button" key={String(future)} disabled={saving} aria-pressed={next===future} onClick={()=>{setNext(future);setError(false);}}>
          {future?'Next week':'This week'}
        </button>)}
      </div>
      <p>{!next&&separate?'Applies from today until your saved plan starts next Monday.':next?'Repeats every week from '+shortDate(monday)+'.':'Repeats weekly from today. Past days stay unchanged.'} Choosing an assigned workout swaps days.</p>
      {weekdays.map((day,i)=>{
        const date=addDays(from,i);
        return <label key={day} className={focusDay===i?'focus-day':''}>
          <span>{day}<small>{shortDate(date)}</small></span>
          <select aria-label={day+' workout'} value={slots[i]} disabled={saving} onChange={event=>setDrafts({...drafts,[start]:assignSlot(slots,i,event.target.value)})}>
            <option value="">Flexible</option>
            <option value="rest">Rest day</option>
            {days.map(d=><option key={d.id} value={d.id}>{workoutDayTitle(d)}</option>)}
          </select>
        </label>
      })}
      {!next&&marked.some(date=>date>=today)&&<p>Individual rest dates override the routine. Undo them under Plan a rest day.</p>}
      {drafts[next?today:monday]&&<p>Only the selected week’s pattern will be saved.</p>}
      {error&&<p role="alert">Couldn’t save. Check your connection and try again.</p>}
      <button className="btn btn-primary" type="submit" disabled={saving}>{saving?'Saving…':'Save weekly plan'}</button>
    </form>
  </dialog>;
}
