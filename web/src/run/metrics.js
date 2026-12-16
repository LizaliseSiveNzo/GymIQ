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

// A single local Mercator origin is sufficient to redraw the run on a map.
// Trace-only runs never store this origin. Distances use ground metres.
export function world(lon,lat){
  return [(lon+180)/360,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2]
}
const wrap=degrees=>((degrees+540)%360)-180
function offset(a,b){
  const x=wrap(b.longitude-a.longitude)*111195*Math.cos((a.latitude+b.latitude)*Math.PI/360)
  const y=(a.latitude-b.latitude)*111195
  return {x,y,d:Math.hypot(x,y)}
}
export function recorder(run){
  let queue=[],prev=null,alt=null,lastSeen=-Infinity,lastGood=-Infinity
  return (fix,elapsed)=>{
    const {latitude:lat,longitude:lon,timestamp:t,accuracy}=fix
    if(![lat,lon,t,accuracy,elapsed].every(Number.isFinite)||accuracy<=0||
      Math.abs(lat)>90||Math.abs(lon)>180||elapsed<0||t<=lastSeen)return false
    lastSeen=t
    if(fix.missing||(prev&&t-lastGood>12000)){
      prev=null;queue=[];alt=null
    }
    if(accuracy>(prev?18:12)){queue=[];return false}
    const tail=queue.at(-1)
    if(tail){
      const seconds=(t-tail.timestamp)/1000
      if(seconds>6)queue=[]
      else if(offset(tail,fix).d>seconds*9+Math.min(6,accuracy*.55))return false
    }
    queue.push(fix)
    if(queue.length<3)return false
    if(queue.length>3)queue.shift()
    const mid=queue[1]
    const weights=queue.map(q=>1/Math.max(4,q.accuracy)**2)
    const average=fn=>queue.reduce((sum,q,i)=>sum+weights[i]*fn(q),0)/weights.reduce((a,b)=>a+b)
    const point={latitude:average(q=>q.latitude),longitude:wrap(mid.longitude+average(q=>wrap(q.longitude-mid.longitude))),
      timestamp:mid.timestamp,accuracy:mid.accuracy}
    const last=run.points.at(-1)
    let x=last?.x||0,y=last?.y||0
    if(prev){
      const dt=(mid.timestamp-prev.timestamp)/1000
      const step=offset(prev,point)
      if(dt<=0||step.d>9*dt+3){queue.pop();return false}
      lastGood=t
      if(step.d<Math.max(3,accuracy*.7,prev.accuracy*.55)||
        (step.d<Math.max(8,accuracy*1.35)&&step.d/dt<.62))return true
      x+=step.x;y+=step.y
      run.metres+=step.d
      const boundary=(run.splits.length+1)*1000
      if(run.metres>=boundary)run.splits.push(elapsed-(t-mid.timestamp)/1000-(run.metres-boundary)/step.d*dt)
    }
    if(run.streets&&Math.abs(point.latitude)<=85){
      const [cx,cy]=world(point.longitude,point.latitude)
      run.projection??={cx,cy,m:40030230*Math.cos(point.latitude*Math.PI/180)}
      x=wrap((cx-run.projection.cx)*360)/360*run.projection.m
      y=(cy-run.projection.cy)*run.projection.m
    }
    if(Number.isFinite(mid.altitude)&&Number.isFinite(mid.altitudeAccuracy)&&mid.altitudeAccuracy>=0&&mid.altitudeAccuracy<=8){
      if(alt==null)alt=mid.altitude
      else if(Math.abs(mid.altitude-alt)>5){
        run.gain=(run.gain||0)+Math.max(0,mid.altitude-alt)
        alt=mid.altitude
      }
    }
    if(!prev&&last)run.gaps=true
    run.points.push({x,y,d:run.metres,start:!prev})
    lastGood=t
    prev=point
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
