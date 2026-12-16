import {markFeature} from '../lib/featureResearch.js';
import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {paintCard} from './art.js'
import {clock,km,pace} from './metrics.js'
import {exportImage,isNative} from './device.js'
import Icon from './Icon.jsx'
import RunCamera from './RunCamera.jsx'
import {photoSource,rememberPhoto,rememberPost} from './postDraft.js'

const original={x:.65,y:.5,zoom:1}
const centred={x:.5,y:.5,zoom:1}
const clamp=v=>Math.min(1,Math.max(0,v))

async function readPhoto(file){
  if(file.size>30000000 || !/^image\/(jpeg|png|webp|avif|gif|heic|heif|jpg)$/i.test(file.type))
    throw Error('Choose a photo under 30 MB. JPEG and PNG work best.')
  const url=URL.createObjectURL(file)
  try{
    const img=new Image()
    img.src=url
    await img.decode()
    if(!img.naturalWidth||img.naturalWidth*img.naturalHeight>85000000)throw Error()
    const scale=Math.min(1,1920/Math.max(img.naturalWidth,img.naturalHeight))
    const local=document.createElement('canvas')
    local.width=Math.round(img.naturalWidth*scale)
    local.height=Math.round(img.naturalHeight*scale)
    local.getContext('2d').drawImage(img,0,0,local.width,local.height)
    return local
  }catch{throw Error('This photo couldn’t open. Try a JPEG or PNG.')}
  finally{URL.revokeObjectURL(url)}
}

export default function Share({user,run,restored,back}){
  const [height,setHeight]=useState(restored?.height??1350)
  const [theme,setTheme]=useState(restored?.theme??'photo'),[privacy,setPrivacy]=useState(restored?.privacy??true)
  const [hero,setHero]=useState(null),[photo,setPhoto]=useState(null)
  const [crop,setCrop]=useState(restored?.crop??original),[notice,setNotice]=useState('')
  const [camera,setCamera]=useState(false)
  const [restoring,setRestoring]=useState(!!restored?.hasPhoto)
  const [busy,setBusy]=useState(false),[shown,setShown]=useState(true)
  const canvas=useRef(),gallery=useRef(),drag=useRef()
  const image=photo||hero
  useEffect(()=>{
    if(!restored?.hasPhoto)return
    let cancelled=false
    const saved=new Image()
    const source=photoSource()
    if(source)saved.src=source
    saved.decode().then(()=>{
      if(!cancelled)setPhoto(saved)
    }).catch(()=>{
      if(!cancelled){setCrop(original);setNotice('Your run is ready. Take or choose a photo again.')}
    }).finally(()=>{if(!cancelled)setRestoring(false)})
    return ()=>{cancelled=true}
  },[restored])
  useEffect(()=>{
    if(!restoring)rememberPost(user,run,{height,theme,privacy,crop,hasPhoto:!!photo})
  },[user,run,height,theme,privacy,crop,photo,restoring])
  function applyPhoto(next){
    setCamera(false)
    setPhoto(next);setCrop(next?centred:original);setTheme('photo');setNotice('')
    rememberPhoto(next)
    window.scrollTo(0,0)
  }
  useEffect(()=>{
    const img=new Image()
    img.onload=()=>setHero(img)
    img.onerror=()=>setNotice('Choose your own photo or use Route or Stats.')
    img.src='/scenes/cardio.webp'
    return ()=>{img.onload=null;img.onerror=null}
  },[])
  useLayoutEffect(()=>{
    setShown(paintCard(canvas.current,run,theme,image,crop,privacy))
  },[run,theme,image,crop,privacy,height])
  async function pick(e){
    const file=e.target.files?.[0]
    e.target.value=''
    if(!file)return
    setBusy(true);setNotice('')
    try{
      const next=await readPhoto(file)
      if(canvas.current)applyPhoto(next)
    }
    catch(err){setNotice(err.message)}
    finally{setBusy(false)}
  }
  function move(e){
    const start=drag.current
    if(!start||start.id!==e.pointerId||!photo)return
    const scale=Math.max(1080/photo.width,(height-198)/photo.height)*crop.zoom
    const px=1080/canvas.current.clientWidth
    const dx=photo.width*scale-1080,dy=photo.height*scale-(height-198)
    setCrop({...crop,x:dx>1?clamp(start.x-(e.clientX-start.cx)*px/dx):.5,
      y:dy>1?clamp(start.y-(e.clientY-start.cy)*px/dy):.5})
  }
  async function output(action){
    setBusy(true);setNotice('')
    try{
      if(action==='copy'){
        await navigator.clipboard.writeText('My run with GymIQ · '+km(run)+' km in '+clock(run.seconds)+' · '+pace(run)+' /km #GymIQRun')
        setNotice('Caption copied')
      }else{
        await exportImage(canvas.current,action)
        markFeature('run_card')
        if(action==='save')setNotice(isNative?'Image saved':'Download started')
      }
    }catch(err){
      if(err.message!=='cancel'&&err.name!=='AbortError')
        setNotice(action==='copy'?'Couldn’t copy the caption.':action==='share'?'Sharing unavailable. Save the image and share from your photos.':'Couldn’t save. Check available storage and try again.')
    }finally{setBusy(false)}
  }
  const available=!busy&&!restoring&&(theme!=='photo'||image)
  return <section className="posting">
    <header className="row"><button aria-label="Back to run recap" className="round light" onClick={back}><Icon name="left"/></button>
      <h2>Share your run</h2><button aria-label="Copy post caption" className="round light" disabled={busy} onClick={()=>output('copy')}><Icon name="copy"/></button></header>
    <canvas ref={canvas} width="1080" height={height} aria-label="Preview of your run post"
      style={photo&&theme==='photo'?{touchAction:'none',cursor:'grab'}:{}}
      onPointerDown={e=>{
        if(!photo||theme!=='photo')return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current={id:e.pointerId,cx:e.clientX,cy:e.clientY,...crop}
      }} onPointerMove={move} onLostPointerCapture={()=>drag.current=null}/>
    {restoring&&<p role="status">Restoring your photo…</p>}
    <div className="post-size"><label htmlFor="postFormat">Post size</label>
      <select id="postFormat" value={height} onChange={e=>setHeight(Number(e.target.value))}>
        <option value="1350">Portrait · 4:5</option><option value="1080">Square · 1:1</option>
      </select>
    </div>
    <div className="tabs">{[['photo','Photo'],['map','Route'],['stats','Stats']].map(([key,title],i)=>
      <button key={key} aria-pressed={key===theme} onClick={()=>{setTheme(key);setNotice('')}}><Icon name={['photo','route','chart'][i]}/>{title}</button>)}</div>
    {theme==='photo'&&<>
      {camera&&<RunCamera onPhoto={applyPhoto} onClose={message=>{setCamera(false);setNotice(message||'')}}/>}
      <input hidden ref={gallery} type="file" accept="image/*" onChange={pick}/>
      <div className="photo-buttons">
        <button className="secondary" disabled={busy||restoring} onClick={()=>{setNotice('');setCamera(true)}}><Icon name="camera"/>{photo?'Retake':'Take photo'}</button>
        <button className="secondary" disabled={busy||restoring} onClick={()=>gallery.current.click()}><Icon name="photo"/>Choose photo</button>
      </div>
      {photo?<><div className="row adjust"><label htmlFor="runZoom">Zoom</label>
        <input id="runZoom" type="range" min="1" max="3" step=".01" value={crop.zoom} onChange={e=>setCrop({...crop,zoom:+e.target.value})}/>
        <button onClick={()=>setCrop(centred)}>Reset</button></div>
        <div className="row"><small>Drag the photo to frame it.</small><button onClick={()=>applyPhoto(null)}>Use GymIQ image</button></div></>:
        <p className="hint"><Icon name="lock"/>Your photo stays on this device.</p>}
    </>}
    {theme!=='stats'?<button className="switchrow" role="switch" aria-checked={privacy} onClick={()=>{setPrivacy(!privacy);setNotice('')}}>
      <span className="ico"><Icon name="shield"/></span><span><b>Hide start and finish</b>
      <small>{!privacy?'Full route visible':shown?'Trim 200 m from each end':'Route too short · hidden'}</small></span><i className="toggle"/></button>:
      <p className="hint"><Icon name="lock"/>Your route and photo are hidden.</p>}
    {notice&&<p role="status">{notice}</p>}
    <div className="photo-buttons export">
      <button className="cta" disabled={!available} onClick={()=>output('save')}><Icon name="download"/>Save image</button>
      {(isNative||navigator.share)&&<button disabled={!available} className="secondary" onClick={()=>output('share')}><Icon name="share"/>Share</button>}
    </div>
  </section>
}
