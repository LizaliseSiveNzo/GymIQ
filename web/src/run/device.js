const native=window.GymIQRun
export const isNative=!!native
export const needsUpdate=!native && !!window.GymIQDevice
const pending=new Map()
if(native)native.onmessage=e=>{
  const {id,code,data}=JSON.parse(e.data)
  pending.get(id)?.(code,data)
}
function send(action,body={},wait=30000){
  return new Promise((resolve,reject)=>{
    const id=crypto.randomUUID()
    const timer=setTimeout(()=>{pending.delete(id);reject(Error('timeout'))},wait)
    pending.set(id,(code,data)=>{
      clearTimeout(timer)
      pending.delete(id)
      if(code==='ok')resolve(data)
      else reject(Error(code))
    })
    native.postMessage(JSON.stringify({id,action,...body}))
  })
}

export function startGPS(fix,fail){
  let stopped=false,interval,reading=false,lock
  const session=crypto.randomUUID()
  const sendFix=f=>{if(!stopped)fix(f)}
  function error(e){if(!stopped)fail(e.message)}
  async function poll(){
    if(reading||stopped||document.hidden)return
    reading=true
    try{
      let batch
      do {
        batch=await send('read',{session})
        batch.forEach(sendFix)
      }while(!stopped&&batch.length===300)
     }catch(e){if(e.message!=='timeout')error(e)}
    finally{reading=false}
  }
  if(native){
    send('start',{session},90000).then(()=>{
      if(stopped)return
      interval=setInterval(poll,1000)
      document.addEventListener('visibilitychange',poll)
      poll()
    }).catch(error)
    return ()=>{
      stopped=true
      clearInterval(interval)
      document.removeEventListener('visibilitychange',poll)
      send('stop',{session}).catch(()=>{})
    }
  }
  async function wake(){
    if(!document.hidden&&navigator.wakeLock){
      try{lock=await navigator.wakeLock.request('screen');if(stopped)lock.release()}catch{}
    }
  }
  if(!navigator.geolocation)throw Error('off')
  const id=navigator.geolocation.watchPosition(p=>{
    const {latitude,longitude,altitude,accuracy,altitudeAccuracy}=p.coords
    sendFix({timestamp:p.timestamp,latitude,longitude,altitude,accuracy,altitudeAccuracy})
  },e=>error(Error(e.code===1?'denied':'off')),{enableHighAccuracy:true,maximumAge:0,timeout:45000})
  wake()
  document.addEventListener('visibilitychange',wake)
  return ()=>{
    stopped=true
    navigator.geolocation.clearWatch(id)
    document.removeEventListener('visibilitychange',wake)
    lock?.release().catch(()=>{})
  }
}

export async function exportImage(canvas,action){
  if(native){
    const data=canvas.toDataURL('image/png').split(',')[1]
    for(let i=0;i<data.length;i+=100000)
      await send('chunk',{first:i===0,data:data.slice(i,i+100000)})
    await send(action,{},120000)
    return
  }
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
  if(!blob)throw Error('failed')
  const file=new File([blob],'GymIQ-Run.png',{type:'image/png'})
  const payload={files:[file]}
  if(action==='share'){
    if(!navigator.canShare?.(payload))throw Error('unsupported')
    await navigator.share(payload)
  }else{
    const url=URL.createObjectURL(blob)
    const a=Object.assign(document.createElement('a'),{href:url,download:file.name})
    a.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
}
