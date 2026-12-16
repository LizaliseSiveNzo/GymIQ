import {useEffect,useRef,useState} from 'react'
import {stopCameraStream} from '../lib/liveCamera.js'
import Icon from './Icon.jsx'

// Keep the WebView in the foreground. An external camera can leave Android
// without the activity or file callback that opened the share editor.
export default function RunCamera({onPhoto,onClose}){
  const dialog=useRef(null),video=useRef(null)
  const [facing,setFacing]=useState('user')
  const [mirror,setMirror]=useState(true)
  const [ready,setReady]=useState(false)
  const [error,setError]=useState('')
  useEffect(()=>{
    const modal=dialog.current
    modal.showModal()
    return ()=>modal.close()
  },[])
  useEffect(()=>{
    const player=video.current
    let disposed=false,interrupted=false,stream
    function release(){
      stopCameraStream(stream)
      stream=null
      player.srcObject=null
    }
    function fail(message){
      if(disposed)return
      interrupted=true
      release()
      setError(message)
      setReady(false)
    }
    function hide(){
      if(stream&&document.hidden)fail('Camera paused. Try again when you’re ready.')
    }
    async function open(){
      try{
        const camera=await navigator.mediaDevices.getUserMedia({
          audio:false,video:{facingMode:{ideal:facing},width:{ideal:1920},height:{ideal:1440}}
        })
        if(disposed||interrupted||document.hidden){
          stopCameraStream(camera)
          if(!disposed&&!interrupted)fail('Camera paused. Try again when you’re ready.')
          return
        }
        stream=camera
        const track=stream.getVideoTracks()[0]
        const actual=track.getSettings?.().facingMode
        setMirror((actual||facing)==='user')
        track.onended=()=>fail('The camera stopped. Try again or choose a saved photo.')
        player.srcObject=stream
        await player.play()
        if(!disposed&&player.srcObject===stream)setReady(true)
      }catch(e){
        fail(e.name==='NotAllowedError'?'Camera access is off. Allow camera access for GymIQ or choose a saved photo.':'Couldn’t open the camera. Close other camera apps or choose a saved photo.')
      }
    }
    document.addEventListener('visibilitychange',hide)
    open()
    return ()=>{
      disposed=true
      document.removeEventListener('visibilitychange',hide)
      release()
    }
  },[facing])
  function capture(){
    const source=video.current
    const width=source.videoWidth,height=source.videoHeight
    if(!ready||!width||!height)return
    try{
      const photo=document.createElement('canvas')
      const scale=Math.min(1,1920/Math.max(width,height))
      photo.width=Math.round(width*scale)
      photo.height=Math.round(height*scale)
      const context=photo.getContext('2d')
      if(mirror){context.translate(photo.width,0);context.scale(-1,1)}
      context.drawImage(source,0,0,photo.width,photo.height)
      onPhoto(photo)
    }catch{
      onClose('Couldn’t capture this photo. Try again or choose a saved photo.')
    }
  }
  return <dialog ref={dialog} className="run-camera" aria-label="Run photo" onCancel={()=>onClose()}>
    <div className="row"><strong>Run photo</strong><button onClick={()=>onClose()}>Cancel</button></div>
    <video ref={video} muted autoPlay playsInline hidden={!!error} className={mirror?'selfie':''}/>
    {!ready&&<p role="status">{error||'Opening camera…'}</p>}
    {error?<button className="secondary" onClick={()=>onClose()}>Back to preview</button>:
      <div className="photo-buttons">
        <button className="secondary" disabled={!ready} onClick={()=>{setReady(false);setFacing(facing==='user'?'environment':'user')}}>Flip camera</button>
        <button className="cta" disabled={!ready} onClick={capture}><Icon name="camera"/>Capture</button>
      </div>}
  </dialog>
}
