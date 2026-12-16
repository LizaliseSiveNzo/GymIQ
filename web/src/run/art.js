import {fitTrack,clock,pace,km,runDate,rows} from './metrics.js'

const lime='#ddff8b'
export function terrain(c,w,h){
  const g=c.createRadialGradient(w*.62,h*.33,0,w*.5,h*.4,h*.8)
  g.addColorStop(0,'#426339')
  g.addColorStop(1,'#0a291b')
  c.fillStyle=g
  c.fillRect(0,0,w,h)
  c.save()
  const scale=w/378
  c.scale(scale,scale)
  for(let a=-160;a<530;a+=7){
    c.beginPath()
    for(let y=0;y<=h/scale+5;y+=5){
      const x=a+25*Math.sin(a*.019+y*.024)+10*Math.sin(y*.049+a*.013)+5*Math.sin(.033*a-.082*y)+16*Math.cos(.009*y-a*.014)+.22*(230-y)
      c.lineTo(x,y)
    }
    c.strokeStyle=(a+160)%35===0?'#aac97e4a':'#aac97e24'
    c.lineWidth=.8
    c.stroke()
  }
  c.restore()
}

function trail(c,points,width){
  c.save()
  c.beginPath()
  points.forEach(({x,y,start},i)=>start||!i?c.moveTo(x,y):c.lineTo(x,y))
  c.shadowColor='#adff42'
  c.shadowBlur=width*1.6
  c.strokeStyle='#daff78'
  c.lineJoin='round'
  c.lineCap='round'
  c.lineWidth=width
  c.stroke()
  c.shadowBlur=0
  c.lineWidth=width*.32
  c.strokeStyle='#eeffab'
  c.stroke()
  c.restore()
}

export function paintTrail(canvas,run,finished){
  const c=canvas.getContext('2d')
  const {width:w,height:h}=canvas
  terrain(c,w,h)
  const points=fitTrack(run,0,86,180,w-172,h-345)
  if(!points.length)return
  trail(c,points,10)
  function marker(p,r,fill,label){
    c.beginPath()
    c.arc(p.x,p.y,r,0,Math.PI*2)
    c.fillStyle=fill
    c.strokeStyle='#fff'
    c.lineWidth=4
    c.fill()
    c.stroke()
    if(label){
      c.textAlign='center'
      c.font='700 21px sans-serif'
      c.fillStyle='white'
      c.fillText(label,p.x,p.y+7)
    }
  }
  marker(points[0],13,'#133624')
  if(finished){
    const step=Math.ceil(run.splits.length/10)||1
    run.splits.forEach((v,i)=>{
      if((i+1)%step===0)marker(points.find(p=>p.d>=(i+1)*1000),22,'#1d492e',String(i+1))
    })
  }
  marker(points.at(-1),17,lime)
}

export function paintCard(canvas,run,theme,hero,crop,privacy){
  const c=canvas.getContext('2d')
  function text(str,x,y,size,color='#fff',weight=700,spacing=0,max=950){
    c.fillStyle=color
    c.font=weight+' '+size+'px "Segoe UI", Arial, sans-serif'
    c.letterSpacing=spacing+'px'
    c.fillText(str,x,y,max)
  }
  c.fillStyle='#062215'
  c.fillRect(0,0,1080,1350)
  const photo=theme==='photo'
  if(photo&&hero){
    const scale=Math.max(1080/hero.width,1160/hero.height)*crop.zoom
    const w=hero.width*scale,h=hero.height*scale
    c.drawImage(hero,(1080-w)*crop.x,(1160-h)*crop.y,w,h)
    const shade=c.createLinearGradient(0,0,0,1160)
    for(const [k,v] of [[0,.67],[.28,.05],[.46,.08],[.63,.65],[1,1]])
      shade.addColorStop(k,'rgba(6,34,21,'+v+')')
    c.fillStyle=shade
    c.fillRect(0,0,1080,1160)
  }else terrain(c,1080,1350)
  text('GYM',64,111,61,'#fff',900,-3)
  const ix=64+c.measureText('GYM').width
  text('IQ',ix,111,61,lime,900,-3)
  text('│ Run',ix+c.measureText('IQ').width+8,108,49,'#fff',750,-2)
  c.textAlign='right'
  text(runDate(run.date).toUpperCase(),1015,101,32,'#fff',700,2)
  c.textAlign='left'
  const points=fitTrack(run,privacy?200:0,...(photo?[85,462,380,316]:[140,200,800,540]))
  if(theme!=='stats'&&points.length>=2)trail(c,points,photo?12:16)
  else if(!photo){
    const data=rows(run).slice(-8)
    const max=Math.max(...data.map(x=>x.pace),1)
    const step=936/data.length
    data.forEach((x,i)=>{
      const h=100+350*(1-x.pace/max)
      c.fillStyle=x.pace===Math.min(...data.map(v=>v.pace))?lime:'#b7d19999'
      c.fillRect(66+i*step,657-h,step*.83,h)
      text(clock(x.pace),66+i*step,713,36,'white',700,0,step*.9)
    })
    text((rows(run).length>8?'LAST 8 SPLITS  ·  ':'')+'PACE / KM',66,804,30,lime,700,4)
  }
  const number=km(run)
  text(number,55,1060,number.length>5?180:238,'white',750,-10,788)
  text('km',Math.min(788,c.measureText(number).width)+83,1058,85,lime,700,-4)
  c.fillStyle='#ffffff4f'
  c.fillRect(66,1127,948,2)
  const last=run.gain==null?[(run.metres*3.6/Math.max(1,run.seconds)).toFixed(1),'KM / H']:[Math.round(run.gain)+' m','GAIN']
  for(const [x,top,bot] of [[66,clock(run.seconds),'TIME'],[422,pace(run),'PACE / KM'],[788,...last]]){
    text(top,x,1232,73,'white',700,-3,x===788?233:315)
    text(bot,x,1290,31,lime,650,2)
  }
  return points.length>=2
}
