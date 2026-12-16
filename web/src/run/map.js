import {VectorTile} from '@mapbox/vector-tile'
import Pbf from 'pbf'
export function box(track){
 let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
 for(const p of track){l=Math.min(l,p.x);r=Math.max(r,p.x);t=Math.min(t,p.y);b=Math.max(b,p.y)}
 return {x:(l+r)/2,y:(t+b)/2,w:Math.max(r-l,85),h:Math.max(b-t,85)}
}
export function line(ctx,pts,size,color){
 ctx.save();ctx.beginPath()
 for(let p of pts){if(p.start)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y)}
 ctx.lineJoin=ctx.lineCap='round'
 ctx.strokeStyle='#092b18dd';ctx.lineWidth=size*1.65;ctx.stroke()
 ctx.strokeStyle=color||'#d4ff57';ctx.lineWidth=size;ctx.shadowColor='#bcff42';ctx.shadowBlur=size*1.5;ctx.stroke()
 ctx.shadowBlur=0;ctx.lineWidth=size*.35;ctx.strokeStyle='#e3ff80';ctx.stroke();ctx.restore()
}
export function drawMap(canvas,run,layerData,detail,camera,live){
 const pts=run.points
 if(!pts.length)return
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h)return
 canvas.width=w*2;canvas.height=h*2
 const c=canvas.getContext('2d')
 c.scale(2,2)
 const frame=box(pts)
 const scale=Math.min((w-(detail?96:62))/frame.w,(h-(detail?190:136))/frame.h)*camera.zoom
 const X=x=>(x-frame.x)*scale+w/2+camera.x,Y=y=>(y-frame.y)*scale+h/2+camera.y+(live?3:12)
 const data=layerData||{}
 c.fillStyle='#153929';c.fillRect(0,0,w,h)
 function layer(k,fill,stroke,width=1){
  if(!data[k])return
  c.beginPath()
  for(let path of data[k]){
   if(!path.length||X(path.right)<-5||X(path.left)>w+5||Y(path.bottom)<-5||Y(path.top)>h+5)continue
   c.moveTo(X(path[0][0]),Y(path[0][1]))
   for(let j=1;j<path.length;j++)c.lineTo(X(path[j][0]),Y(path[j][1]))
   if(fill)c.closePath()
  }
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
 }
 c.lineJoin=c.lineCap='round'
 layer('park','#335938');layer('green','#416842')
 layer('building','#2f4d40','#92ab9822',.45)
 layer('pond','#286265','#76a29099')
 layer('path',null,'#aec8978c',.75)
 for(let [k,width] of [['street',1.45],['main',2.45],['artery',3.3]]){
  layer(k,null,'#122c20',width+1);layer(k,null,k==='street'?'#537465':'#7e9780',width)
 }
 if(!layerData){
  c.strokeStyle='#56765f55'
  for(let i=0;i<Math.max(w,h);i+=35){c.beginPath();c.moveTo(i,0);c.lineTo(i,h);c.moveTo(0,i);c.lineTo(w,i);c.stroke()}
 }
 let occupied=[]
 const traceBoxes = []
 // Reserve a little space around the line so labels remain legible on small screens.
 for(let i=1;i<pts.length;i++){
   const p=pts[i],q=pts[i-1]
   if(p.start)continue
   const x=X(p.x),y=Y(p.y),dx=X(q.x)-x,dy=Y(q.y)-y
   if(Math.min(x,x+dx)>w||Math.max(x,x+dx)<0||Math.min(y,y+dy)>h||Math.max(y,y+dy)<0)continue
   const parts=Math.min(100,Math.ceil(Math.hypot(dx,dy)/8))
   for(let j=0;j<parts;j++)traceBoxes.push([x+dx*j/parts,y+dy*j/parts])
 }
 function label([str,x,y,a=0,col='#d7e6d3',size=10]){
  const l=X(x),s=size+(detail?2:0);let t=Y(y)
  if(l<0||l>w||t<60||t>h-32)return
  c.font='600 '+s+'px "Segoe UI",sans-serif';c.letterSpacing=str===str.toUpperCase()?'.9px':'0px'
  const half=c.measureText(str).width/2
  if(l-half<4||l+half>w-4||t<60||t>h-32)return
  t=[t,t-14,t+14].find(v=>v>=62&&v<h-30&&!occupied.some(([x,y,d])=>Math.abs(x-l)<half+d+5&&Math.abs(y-v)<s+6)&&!traceBoxes.some(([px,py])=>Math.abs(px-l)<half+5&&Math.abs(py-v)<10))
  if(t===undefined)return
  occupied.push([l,t,half])
  c.save();c.translate(l,t);c.rotate(a);c.textAlign='center';c.textBaseline='middle'
  c.strokeStyle='#143422ab';c.lineWidth=2.8;c.strokeText(str,0,0);c.fillStyle=col;c.fillText(str,0,0);c.restore()
 }
 for(let l of (data.labels||[])){if(occupied.length>=28)break;label(l)}
 const coords=pts.map(p=>({...p,x:X(p.x),y:Y(p.y)}))
 if(coords.length===0)return
 line(c,coords,detail?5.4:4.1)
 function circle(p,r,col,border='#fff',width=2){
  c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2);c.fillStyle=col;c.fill();if(width){c.strokeStyle=border;c.lineWidth=width;c.stroke()}
 }
 for(let n=1;n<coords.length;n++)if(coords[n].start){for(const p of [coords[n-1],coords[n]])circle(p,5,'#ffb84c','#503512',1.8)}
 const first=coords[0],last=coords.at(-1)
 if(!live){
  const step=Math.max(1,Math.ceil(run.metres/9000))
  let next=step*1000
  for(const p of coords){
   if(p.d>=next){
    const num=next/1000;next+=step*1000
    if([first,last].some(a=>Math.hypot(a.x-p.x,a.y-p.y)<26))continue
    circle(p,detail?12:9.5,'#153e29','#dfff9b',1.6)
    c.font='bold '+(detail?12:10)+'px Arial';c.letterSpacing='0px';c.textAlign='center';c.textBaseline='middle';c.fillStyle='white';c.fillText(num,p.x,p.y+.5)
   }
  }
 }
 if(!live&&Math.hypot(first.x-last.x,first.y-last.y)<22){first.x-=7;last.x+=8}
 circle(first,7,'#77c24b')
 if(live){
  circle(last,24,'#caff792e','#d6ff9066',1)
  circle(last,11,'#dbff7a')
  let prev=coords.at(-2)||last
  c.save();c.translate(last.x,last.y);c.rotate(Math.atan2(last.y-prev.y,last.x-prev.x)+Math.PI/2)
  c.fillStyle='#133624';c.fill(new Path2D('M0-7L5 5 0 3-5 5Z'));c.restore()
 }else{
  c.fillStyle='#133624';c.beginPath();c.roundRect(last.x-8,last.y-8,16,16,4);c.fill();c.strokeStyle='#fff';c.lineWidth=1.5;c.stroke()
  c.fillStyle='white';for(let i=0;i<3;i++)for(let j=0;j<3;j++)if((i+j)%2===0)c.fillRect(last.x-5.3+i*3.5,last.y-5.3+j*3.5,3.55,3.55)
 }
 if(detail){
  const v=100/scale,unit=10**Math.floor(Math.log10(v)),m=Math.max(1,Math.floor(v/unit))*unit
  c.font='600 12px Arial';c.letterSpacing='0px';c.textAlign='left';c.fillStyle='white'
  c.fillText(m>=1000?m/1000+' km':m+' m',18,h-58)
  c.fillRect(18,h-46,m*scale,2)
 }
}
// A 3x3 neighbourhood covers the trace plus the view margins. Refetch only
// when the centre moves to a different tile or the route needs a wider view.
export function tileWindow(run){
 if(!run.projection||!run.points.length)return ''
 const b=box(run.points),{cx,cy,m}=run.projection
 const zoom=Math.max(1,Math.min(14,Math.floor(Math.log2(m*1.7/Math.max(b.w,b.h)))))
 const n=2**zoom
 return [zoom,Math.floor(n*(cx+b.x/m)),Math.floor(n*(cy+b.y/m))].join('/')
}
export async function fetchBase(projection,key,signal){
 const {cx,cy,m}=projection
 const [zoom,x0,y0]=key.split('/').map(Number)
 const n=2**zoom
 const layer={labels:[]},jobs=[]
 for(let i=x0-1;i<=x0+1;i++)for(let j=y0-1;j<=y0+1;j++){
  if(j<0||j>=n)continue
  jobs.push((async()=>{
   const r=await fetch('https://tiles.openfreemap.org/planet/latest/'+zoom+'/'+((i+n)%n)+'/'+j+'.pbf',{signal,credentials:'omit',referrerPolicy:'no-referrer'})
   if(r.status===204)return
   if(!r.ok)throw Error()
   const bytes=await r.arrayBuffer()
   if(signal.aborted||bytes.byteLength===0)return
   const tile=new VectorTile(new Pbf(new Uint8Array(bytes)))
   for(const kind of ['landcover','landuse','park','water','transportation','building','place','transportation_name']){
    const l=tile.layers[kind]
    if(!l)continue
    for(let k=0;k<l.length;k++){
     const f=l.feature(k),p=f.properties,a=p.class
     if(kind==='building'&&zoom<14)continue
     const key=kind==='water'?'pond':kind==='park'?'park':kind==='building'?'building':
      kind==='landcover'||kind==='landuse'?(['forest','grass','wood','park','garden','scrub','recreation_ground','pitch','cemetery'].includes(a)?'green':null):
      kind==='transportation'?(['motorway','primary','trunk'].includes(a)?'artery':['secondary','tertiary'].includes(a)?'main':['path','track'].includes(a)?'path':'street'):'label'
     if(!key)continue
     const geom=f.loadGeometry().map(path=>path.map(pt=>[((i+pt.x/f.extent)/n-cx)*m,((j+pt.y/f.extent)/n-cy)*m]))
     if(key==='label'){
       const v=geom[0]?.[Math.floor(geom[0].length/2)]
       if(p.name&&v)layer.labels.push([p.name,...v,0,'#e2ebdd',kind==='place'?12:9])
     }else for(const path of geom){
       // Skip offscreen buildings and roads on each GPS repaint.
       path.left=path.top=Infinity
       path.right=path.bottom=-Infinity
       for(const [x,y] of path){
         path.left=Math.min(path.left,x);path.right=Math.max(path.right,x)
         path.top=Math.min(path.top,y);path.bottom=Math.max(path.bottom,y)
       }
       layer[key]??=[]
       layer[key].push(path)
     }
    }
   }
  })())
 }
 await Promise.all(jobs)
 return layer
}
