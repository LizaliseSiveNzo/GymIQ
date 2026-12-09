import {lazy, Suspense, useEffect, useRef, useState} from 'react';
import {Link} from 'react-router-dom';

const GeminiLiveCoach=lazy(()=>import('../components/ui/GeminiLiveCoach.jsx'));
const QuickCommand=lazy(()=>import('../components/ui/QuickCommand.jsx'));

export default function CoachLauncher({context}) {
  const [menu,setMenu]=useState(false),[live,setLive]=useState(false);
  const [quick,setQuick]=useState(false);
  const container=useRef(null);
  const hold=useRef(null),held=useRef(false),start=useRef(null);
  const inWorkout=context?.kind==='workout';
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
      {menu&&<div className="coach-launcher-menu" aria-label="Coach options"><button type="button" onClick={openQuick}>Quick command <span aria-hidden="true">↗</span></button><button type="button" onClick={()=>{setMenu(false);setLive(true);}}>Talk with Live coach <span aria-hidden="true">↗</span></button><Link to="/coach" onClick={()=>setMenu(false)}>Open coach chat <span aria-hidden="true">↗</span></Link><small className="coach-launcher-hint">Tip: hold the coach button for a quick command.</small></div>}
      {inWorkout&&<button type="button" className="coach-launcher-options" aria-label="Open coach options" aria-expanded={menu} onClick={()=>setMenu(v=>!v)}>⋯</button>}
      <button type="button" className="coach-fab" aria-label={inWorkout?'Start Live workout coach; hold for a quick command':'Open your AI coach; hold for a quick command'} aria-expanded={inWorkout?undefined:menu} title="Hold for quick command" onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd} onContextMenu={e=>e.preventDefault()} onClick={launch}><span aria-hidden="true">G<span>IQ</span></span></button>
    </div>}
    {live&&<Suspense fallback={<div className="coach-launcher-loading" role="status">Opening your coach…</div>}><GeminiLiveCoach open onClose={closeLive} appContext={context}/></Suspense>}
    {quick&&<Suspense fallback={<div className="coach-launcher-loading" role="status">Opening quick command…</div>}><QuickCommand onClose={()=>setQuick(false)}/></Suspense>}
  </>;
}

