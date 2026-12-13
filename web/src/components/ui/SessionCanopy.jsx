import {useEffect, useRef} from 'react';
import {SessionDuration} from './SessionTiming.jsx';
import {numberedSets, sessionSetRowCount} from '../../lib/sessionSets.js';
import './sessionCanopy.css';

const paths = {
  pause:'M8 5v14M16 5v14',
  play:'M7 4v16l13-8z',
  more:'M5 12h.2M12 12h.2M19 12h.2',
  chart:'M5 19v-5M12 19V5M19 19V9',
  arrow:'M4 12h16m-6-6 6 6-6 6',
  check:'m5 12 4 4L19 6',
  image:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 17l6-6 4 4 3-3 5 5M15 8h.1',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
};
export function SessionIcon({name}) {
  return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={name==='more'?3.5:2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]}/>
  </svg>;
}

export function SessionBanner({title,active,index,count,timer,onPause,onResume,children}) {
  const options=useRef(null);
  return <div className="session-banner">
    <span className="session-workout-name">{title}</span>
    <h1 key={active.key}>{active.name}</h1>
    <div className="session-controls">
      <button type="button" className="session-clock" aria-label={timer.paused?'Resume session':'Pause session'}
        onClick={timer.paused?onResume:onPause}>
        <SessionIcon name={timer.paused?'play':'pause'}/>
        <span aria-label="Active workout time"><SessionDuration timer={timer.clock}/></span>
      </button>
      <span>Exercise {index+1} of {count}</span>
      <button type="button" className="session-more" onClick={()=>options.current.showModal()} aria-haspopup="dialog" aria-label="Exercise options">
        <SessionIcon name="more"/>
      </button>
    </div>
    <dialog ref={options} className="session-modal" aria-label="Exercise options"
      onClick={e=>{if(e.target===options.current||e.target.closest('button'))options.current.close()}}>
      <div>
        <div className="session-modal-title"><h2>{active.name}</h2><button type="button" aria-label="Close exercise options">×</button></div>
        {children}
      </div>
    </dialog>
  </div>;
}

const initials = (name = '') => name.split(/\s+/).filter(Boolean).map(w=>w[0]).join('').slice(0,3).toUpperCase() || '?';

export function ExerciseStrip({items,selected,done,extraRows,onSelect,onAdd,pickerOpen}) {
  const rail=useRef(null);
  // Only pan the rail. Scrolling the window here would move the set inputs.
  useEffect(()=>{
    const list=rail.current;
    const target=list.querySelector('[aria-pressed=true]');
    if(!target)return;
    const left=target.offsetLeft, right=left+target.offsetWidth;
    if(left<list.scrollLeft || right>list.scrollLeft+list.clientWidth){
      list.scrollLeft=left-(list.clientWidth-target.offsetWidth)/2;
    }
  },[selected?.key,items.length]);
  return <div ref={rail} className="exercise-rail" role="group" aria-label="Exercises">
    {items.map((item,idx)=>{
      const rows=done[item.key],saved=numberedSets(rows);
      const total=sessionSetRowCount(item.scheme.sets,extraRows[item.key],rows);
      return <button key={item.key} type="button" aria-pressed={selected?.key===item.key}
        aria-label={item.name+', '+saved.size+' of '+total+' sets saved'}
        className={saved.size===total?'rail-complete':''} onClick={()=>onSelect(idx)}>
        {initials(item.name)}
        {total<=6?<span className="rail-progress" aria-hidden="true">
          {Array.from({length:total},(_,i)=><i key={i} className={saved.has(i+1)?'filled':''}/>)}
        </span>:<small>{saved.size}/{total}</small>}
      </button>
    })}
    <button type="button" className="rail-add" aria-label="Add exercise" aria-expanded={pickerOpen} onClick={onAdd}>{pickerOpen?'−':'+'}</button>
  </div>;
}
