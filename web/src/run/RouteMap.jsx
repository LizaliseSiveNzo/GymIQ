import {useEffect,useRef,useState} from 'react'
import {drawMap,fetchBase,tileWindow} from './map.js'

// Retain the last successful street layer across recording, recap and zoom.
// This cache is local to the signed-in Run page and never enters a saved run.
export function useStreetLayer(run){
  const key=tileWindow(run)
  const origin=run.projection
  const [cache,setCache]=useState(null)
  const [state,setState]=useState('')
  const [attempt,retry]=useState(0)
  const [online,setOnline]=useState(()=>navigator.onLine)
  const layer=cache?.origin===origin?cache?.layer:null
  const ready=!!layer&&key===cache.key
  useEffect(()=>{
    function update(){setOnline(navigator.onLine)}
    window.addEventListener('online',update)
    window.addEventListener('offline',update)
    return ()=>{
      window.removeEventListener('online',update)
      window.removeEventListener('offline',update)
    }
  },[])
  useEffect(()=>{
    if(!origin)setCache(null)
    if(!key||!online||ready)return
    let disposed=false,controller,timer,timeout,tries=0
    async function load(){
      controller=new AbortController()
      setState('loading')
      timeout=setTimeout(()=>controller.abort(),12500)
      try{
        const layer=await fetchBase(origin,key,controller.signal)
        if(disposed)return
        if(controller.signal.aborted)throw Error('timeout')
        setCache({key,origin,layer})
        setState('')
      }catch{
        controller.abort()
        if(disposed)return
        if(++tries<3)timer=setTimeout(load,1800*2**(tries-1))
        else setState('failed')
      }finally{clearTimeout(timeout)}
    }
    load()
    return ()=>{disposed=true;clearTimeout(timer);clearTimeout(timeout);controller.abort()}
  },[key,origin,online,attempt,ready])
  return {layer,online,state:!key||ready?'':state,retry:()=>retry(n=>n+1)}
}

const initial={zoom:1,x:0,y:0}
export default function RouteMap({run,streets,live=false,detail=false}){
  const canvas=useRef(),drag=useRef()
  const [camera,set]=useState(initial)
  const {layer,state,retry,online}=streets
  const points=run.points
  useEffect(()=>{
    const el=canvas.current
    const render=()=>drawMap(el,run,layer,detail,camera,live)
    render()
    const observer=new ResizeObserver(render)
    observer.observe(el)
    return ()=>observer.disconnect()
  },[points,points.length,layer,detail,camera,live])
  function move(e){
    if(!drag.current||!detail)return
    const {x,y,from}=drag.current
    const limit=(v,d)=>Math.min(d*from.zoom/2,Math.max(-d*from.zoom/2,v))
    set({...from,x:limit(from.x+e.clientX-x,e.target.clientWidth),y:limit(from.y+e.clientY-y,e.target.clientHeight)})
  }
  function zoom(factor){
    const value=Math.min(8,Math.max(1,camera.zoom*factor))
    set(value===1?initial:{zoom:value,x:camera.x*value/camera.zoom,y:camera.y*value/camera.zoom})
  }
  return <>
    <canvas aria-label="Your recorded route, north up" ref={canvas}
      onPointerDown={e=>{
        if(!detail)return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current={x:e.clientX,y:e.clientY,from:camera}
      }} onPointerMove={move} onLostPointerCapture={()=>drag.current=null}/>
    {detail&&<div className="map-zoom">
      <button aria-label="Zoom in" disabled={camera.zoom>=8} onClick={()=>zoom(1.5)}>+</button>
      <button aria-label="Zoom out" disabled={camera.zoom<=1} onClick={()=>zoom(1/1.5)}>−</button>
      <button aria-label="Fit route" onClick={()=>set(initial)}>Fit</button>
    </div>}
    <div className="map-credit">
      {!online&&<span>Offline · {live?'GPS still available':'Saved route'}</span>}
      {online&&state==='failed'&&<button onClick={retry}>Streets unavailable · Retry</button>}
      {online&&state==='loading'&&<span>Loading streets…</span>}
      {layer?<span><a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a></span>:
        !run.projection&&points.length>0&&<span>Route trace · North up</span>}
    </div>
  </>
}
