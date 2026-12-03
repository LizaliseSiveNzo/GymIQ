import {lazy, Suspense, useEffect, useRef, useState} from 'react';
import {Link} from 'react-router-dom';

const GeminiLiveCoach=lazy(()=>import('../components/ui/GeminiLiveCoach.jsx'));

export default function CoachLauncher({context}) {
  const [menu,setMenu]=useState(false),[live,setLive]=useState(false);
  const container=useRef(null);
  useEffect(()=>{
    function outside(e){if(container.current&&!container.current.contains(e.target))setMenu(false);}
    function escape(e){if(e.key==='Escape')setMenu(false);}
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
  },[]);
  function closeLive(){setLive(false);window.dispatchEvent(new Event('gymiq-coach-updated'));}
  return <>
    <div className="coach-launcher" ref={container}>
      {menu&&<div className="coach-launcher-menu" aria-label="Coach options"><button type="button" onClick={()=>{setMenu(false);setLive(true);}}>Talk with Live coach <span aria-hidden="true">↗</span></button><Link to="/coach" onClick={()=>setMenu(false)}>Open coach chat <span aria-hidden="true">↗</span></Link></div>}
      <button type="button" className="coach-fab" aria-label="Open your AI coach" aria-expanded={menu} onClick={()=>setMenu(v=>!v)}>✦</button>
    </div>
    {live&&<Suspense fallback={<div className="coach-launcher-loading" role="status">Opening your coach…</div>}><GeminiLiveCoach open onClose={closeLive} appContext={context}/></Suspense>}
  </>;
}

