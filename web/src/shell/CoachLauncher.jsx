import {useAccess} from '../context/Membership.js';
import {lazy, Suspense, useEffect, useRef, useState} from 'react';
import {Link} from 'react-router-dom';
import CanopyLight from './CanopyLight.jsx';
import LiveCoach from '../components/ui/LiveCoach.jsx';

const QuickCommand=lazy(()=>import('../components/ui/QuickCommand.jsx'));

function CoachGlyph({name}) {
  const paths = {
    mic: 'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0z M5 11a7 7 0 0 0 14 0 M12 18v4',
    live: 'M3 10v4 M7.5 6v12 M12 3v18 M16.5 8v8 M21 10v4',
    chat: 'M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 3V6a2 2 0 0 1 2-2Z M8 9h8 M8 13h5',
    next: 'm9 6 6 6-6 6',
  };
  return <svg className={'coach-glyph '+name} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}

export default function CoachLauncher({context}) {
  const {premium}=useAccess();
  const [menu,setMenu]=useState(false),[live,setLive]=useState(false);
  const [quick,setQuick]=useState(false);
  const container=useRef(null);
  const hold=useRef(null),held=useRef(false),start=useRef(null);
  const inWorkout=context?.kind==='workout'&&premium;
  useEffect(()=>{
    function outside(e){if(container.current&&!container.current.contains(e.target))setMenu(false);}
    function escape(e){if(e.key==='Escape')setMenu(false);}
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
  },[]);
  useEffect(()=>()=>clearTimeout(hold.current),[]);
  function openQuick(){setMenu(false);setQuick(true);}
  function pointerDown(e){
    if(e.button!==0)return;
    void import('../components/ui/QuickCommand.jsx');
    held.current=false;start.current={x:e.clientX,y:e.clientY};
    clearTimeout(hold.current);hold.current=setTimeout(()=>{held.current=true;openQuick();},550);
  }
  function pointerMove(e){if(start.current&&Math.hypot(e.clientX-start.current.x,e.clientY-start.current.y)>14){clearTimeout(hold.current);start.current=null;}}
  function pointerEnd(){clearTimeout(hold.current);start.current=null;}
  function launch(){if(held.current){held.current=false;return;}if(inWorkout)setLive(true);else setMenu(v=>!v);}
  function closeLive(){setLive(false);window.dispatchEvent(new Event('gymiq-coach-updated'));}
  return <>
    {!live&&<div className="coach-launcher" ref={container}>
      {menu && <div className="coach-launcher-menu" id="coach-choices" role="group" aria-label="Coach options">
        <button type="button" onClick={openQuick}><CoachGlyph name="mic"/>Quick command<CoachGlyph name="next"/></button>
        {premium?<button type="button" className="coach-live-choice" onClick={()=>{setMenu(false);setLive(true);}}>
          <CanopyLight/><CoachGlyph name="live"/>Talk with Live coach
          <span className="coach-signal" aria-hidden="true"><i/><i/><i/><i/><i/></span>
        </button>:<Link to="/more?upgrade=1#membership" onClick={()=>setMenu(false)}><CoachGlyph name="live"/>Live Coach · Premium<CoachGlyph name="next"/></Link>}
        <Link to="/coach" onClick={()=>setMenu(false)}><CoachGlyph name="chat"/>Open coach chat<CoachGlyph name="next"/></Link>
        <small className="coach-launcher-hint">Tip: hold the coach button for a quick command.</small>
      </div>}
      {inWorkout&&<button type="button" className="coach-launcher-options" aria-label="Open coach options" aria-expanded={menu} onClick={()=>setMenu(v=>!v)}>⋯</button>}
      <button type="button" className="coach-fab" aria-label={menu&&!inWorkout?'Close coach options':inWorkout?'Start Live workout coach; hold for a quick command':'Open your AI coach; hold for a quick command'} aria-expanded={inWorkout?undefined:menu} title="Hold for quick command" onContextMenu={e=>e.preventDefault()} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd} onClick={launch}>{menu&&!inWorkout?<span aria-hidden="true">×</span>:<span aria-hidden="true">G<span>IQ</span></span>}</button>
    </div>}
    <LiveCoach open={live} onClose={closeLive} appContext={context} />
    {quick&&<Suspense fallback={<div className="coach-launcher-loading" role="status">Opening quick command…</div>}><QuickCommand onClose={()=>setQuick(false)}/></Suspense>}
  </>;
}

