export function blankRun(date=Date.now()){
  return {date, metres:0, seconds:0, points:[], splits:[], gain:null}
}
export const clock=secs=>{
  const n=Math.max(0,Math.round(secs))
  const pad=x=>String(x).padStart(2,'0')
  return (n>=3600?Math.floor(n/3600)+':'+pad(Math.floor(n/60)%60):Math.floor(n/60))+':'+pad(n%60)
}
export const pace=run=>run.metres>=10?clock(1000*run.seconds/run.metres):'–:––'
export const km=run=>(run.metres/1000).toFixed(2)
export function rows(run){
  let last=0
  const result=run.splits.map((t,i)=>{
    const row={label:String(i+1),pace:t-last}
    last=t
    return row
  })
  const remainder=run.metres%1000
  if(remainder>=10)result.push({label:(remainder/1000).toFixed(2),pace:(run.seconds-last)*1000/remainder})
  return result
}

// Keep raw positions in this recording session only. Persist a relative track in metres.
export function recorder(run){
  let prev=null,alt=null
  return (fix,elapsed)=>{
    const {latitude:lat,longitude:lon,timestamp:t,accuracy}=fix
    if(![lat,lon,t,accuracy,elapsed].every(Number.isFinite)||accuracy>30||accuracy<=0||
      Math.abs(lat)>90||Math.abs(lon)>180||elapsed<0)return false
    const p=run.points.at(-1)
    if(prev&&t<=prev.timestamp)return false
    if(!prev||t-prev.timestamp>45000){
      run.points.push({x:p?.x||0,y:p?.y||0,d:run.metres,start:true})
      prev=fix
      alt=null
      return true
    }
    const dt=(t-prev.timestamp)/1000
    const dx=((lon-prev.longitude+540)%360-180)*111195*Math.cos((lat+prev.latitude)*Math.PI/360)
    const dy=(prev.latitude-lat)*111195
    const distance=Math.hypot(dx,dy)
    if(distance<Math.max(3,accuracy*.55,prev.accuracy*.55)||distance>dt*11+2)return true
    const next=run.metres+distance
    const boundary=(run.splits.length+1)*1000
    if(next>=boundary)run.splits.push(elapsed-(next-boundary)/distance*dt)
    if(Number.isFinite(fix.altitude)&&Number.isFinite(fix.altitudeAccuracy)&&fix.altitudeAccuracy<=10){
      if(alt==null)alt=fix.altitude
      else if(Math.abs(fix.altitude-alt)>=5){
        run.gain=(run.gain||0)+Math.max(0,fix.altitude-alt)
        alt=fix.altitude
      }
    }
    run.metres=next
    run.points.push({x:p.x+dx,y:p.y+dy,d:next})
    prev=fix
    return true
  }
}

// Clip before fitting the drawing. Hidden endpoints must not determine its scale.
export function fitTrack(run,trim,x,y,w,h){
  const pts=run.points.filter(p=>p.d>=trim && p.d<=run.metres-trim)
  if(!pts.length)return []
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity
  for(const p of pts){
    minX=Math.min(minX,p.x); minY=Math.min(minY,p.y)
    maxX=Math.max(maxX,p.x); maxY=Math.max(maxY,p.y)
  }
  const scale=Math.min(w/Math.max(1,maxX-minX),h/Math.max(1,maxY-minY))
  return pts.map(p=>({...p,x:x+w/2+(p.x-(minX+maxX)/2)*scale,y:y+h/2+(p.y-(minY+maxY)/2)*scale}))
}
export const runName=date=> {
  const hour=new Date(date).getHours()
  return (hour<5?'Night':hour<12?'Morning':hour<17?'Afternoon':'Evening')+' run'
}
export const runDate=date=>new Date(date).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})
