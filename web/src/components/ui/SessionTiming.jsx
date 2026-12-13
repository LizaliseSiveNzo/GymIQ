import { useRef, useState, useSyncExternalStore } from 'react';
import { formatSessionTime } from '../../lib/sessionClock.js';

export function SessionDuration({ timer }) {
  const clock = useSyncExternalStore(timer.subscribe, timer.read, timer.read);
  return formatSessionTime(clock.elapsedMs / 1000);
}

export default function SessionTiming({timer,defaultSeconds,restSpan,soundOn,restComplete,onPause,onResume,onStartRest,onAddRest,onSkipRest,onSoundToggle,onTestBell}) {
  const clock=useSyncExternalStore(timer.subscribe,timer.read,timer.read);
  const dialog=useRef(null);
  const [draft,setDraft]=useState(null);
  const running=clock.restMs>0;
  const left=running?Math.ceil(clock.restMs/1000):defaultSeconds;
  const shown=draft??left;
  const duration=Math.max(running&&restSpan?restSpan:defaultSeconds,left,1);
  const status=clock.paused?'Paused':running?'Rest':restComplete?'Ready':'Rest';
  const time=seconds=>formatSessionTime(seconds).padStart(5,'0');

  function adjust(event) {
    const rect=event.currentTarget.getBoundingClientRect();
    const angle=Math.atan2(event.clientX-rect.left-rect.width/2,rect.top+rect.height/2-event.clientY);
    const turns=(angle/(2*Math.PI)+1)%1;
    setDraft(Math.max(5,Math.round(turns*60)*5));
  }

  return <>
    <button className="rest-pill" aria-haspopup="dialog" type="button" aria-label={'Rest timer, '+status+' '+time(left)}
      data-running={running} style={{'--remaining':left/duration*100+'%'}}
      onClick={()=>{setDraft(null);dialog.current.showModal()}}>
      <span className="rest-ring" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="14" r="8"/><path d="M12 14l3-4M10 2h4M18 7l2-2"/></svg></span>
      <span>{status}</span><b>{time(left)}</b>
    </button>
    <dialog className="session-modal rest-modal" aria-label="Rest timer" ref={dialog} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
      <div>
        <div className="session-modal-title"><h2>Rest timer</h2><button type="button" onClick={()=>dialog.current.close()} aria-label="Close rest timer">×</button></div>
        <div className="rest-face" role="slider" aria-label="Rest duration in seconds" aria-valuemin={0} aria-valuemax={3600}
          aria-valuenow={shown} aria-valuetext={time(shown)} tabIndex={0}
          style={{'--remaining':(draft==null?left/duration:Math.min(1,draft/300))*100+'%'}}
          onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);adjust(e)}}
          onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))adjust(e)}}
          onKeyDown={e=>{
            if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
            e.preventDefault();
            setDraft(Math.min(3600,Math.max(5,shown+(['ArrowRight','ArrowUp'].includes(e.key)?5:-5))));
          }}>
          {time(shown)}<small>{draft!=null?'New duration':clock.paused?'Session paused':'Drag to adjust'}</small>
        </div>
        <div className="rest-presets">{[60,90,120,180].map(value=><button type="button" key={value} aria-pressed={(draft??defaultSeconds)===value} onClick={()=>setDraft(value)}>{time(value)}</button>)}</div>
        {clock.paused&&<button type="button" className="rest-start" onClick={onResume}>Resume session</button>}
        {!clock.paused&&(!running||draft!=null)&&<button type="button" className="rest-start" disabled={!shown} onClick={()=>{onStartRest(shown);dialog.current.close()}}>{running?'Update':'Start'} rest</button>}
        {running&&<div className="rest-presets">
          <button type="button" onClick={()=>{setDraft(null);onAddRest()}}>+15s</button>
          {!clock.paused&&<button type="button" onClick={onPause}>Pause session</button>}
          <button type="button" onClick={()=>{onSkipRest();dialog.current.close()}}>Skip rest</button>
        </div>}
        <div className="rest-presets">
          <button type="button" aria-pressed={soundOn} onClick={onSoundToggle}>Bell {soundOn?'on':'off'}</button>
          <button type="button" onClick={onTestBell} disabled={!soundOn}>Test bell</button>
        </div>
      </div>
    </dialog>
  </>;
}
