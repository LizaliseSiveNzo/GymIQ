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

export function paintCard(canvas,run,theme,hero,crop,privacy){
  const c=canvas.getContext('2d')
  function text(str,x,y,size,color='#fff',weight=700,spacing=0,max=950){
    c.fillStyle=color
    c.font=weight+' '+size+'px "Segoe UI", Arial, sans-serif'
    c.letterSpacing=spacing+'px'
    const width=c.measureText(str).width
    if(width>max)c.font=weight+' '+Math.floor(size*max/width)+'px "Segoe UI", Arial, sans-serif'
    c.fillText(str,x,y,max)
  }
  c.fillStyle='#062215'
  const h=canvas.height
  c.textAlign='left'
  c.fillRect(0,0,1080,h)
  const photo=theme==='photo'
  if(photo&&hero){
    const scale=Math.max(1080/hero.width,(h-198)/hero.height)*crop.zoom
    const w=hero.width*scale,photoHeight=hero.height*scale
    c.drawImage(hero,(1080-w)*crop.x,((h-198)-photoHeight)*crop.y,w,photoHeight)
    const shade=c.createLinearGradient(0,0,0,(h-198))
    for(const [k,v] of [[0,.67],[.28,.05],[.46,.08],[.63,.65],[1,1]])
      shade.addColorStop(k,'rgba(6,34,21,'+v+')')
    c.fillStyle=shade
    c.fillRect(0,0,1080,(h-198))
  }else terrain(c,1080,h)
  text('GYM',64,111,61,'#fff',900,-3)
  const ix=64+c.measureText('GYM').width
  text('IQ',ix,111,61,lime,900,-3)
  text('│ Run',ix+c.measureText('IQ').width+8,108,49,'#fff',750,-2)
  c.textAlign='right'
  text(runDate(run.date).toUpperCase(),1015,101,32,'#fff',700,2,390)
  c.textAlign='left'
  const points=fitTrack(run,privacy?200:0,...(photo?[85,h-888,380,316]:[140,200,800,h-810]))
  if(theme!=='stats'&&points.length>=2)trail(c,points,photo?12:16)
  else if(!photo){
    const data=rows(run).slice(-8)
    const max=Math.max(...data.map(x=>x.pace),1)
    const step=936/data.length
    data.forEach((x,i)=>{
      const bar=76+(h-950)*.86*(1-x.pace/max)
      c.fillStyle=x.pace===Math.min(...data.map(v=>v.pace))?lime:'#b7d19999'
      c.fillRect(66+i*step,h-693-bar,step*.83,bar)
      text(clock(x.pace),66+i*step,h-637,36,'white',700,0,step*.9)
    })
    text((rows(run).length>8?'LAST 8 SPLITS  ·  ':'')+'PACE / KM',66,h-546,30,lime,700,4)
  }
  const number=km(run)
  text(number,55,h-324,211,'white',750,-9,778)
  text('km',Math.min(778,c.measureText(number).width)+86,h-324,79,lime,700,-3,150)
  c.fillStyle='#ffffff4f'
  c.fillRect(65,h-256,950,2)
  const last=run.gain==null?[(run.metres*3.6/Math.max(1,run.seconds)).toFixed(1),'KM / H']:[Math.round(run.gain)+' m','GAIN']
  c.textAlign='center'
  const columns=[[clock(run.seconds),'TIME'],[pace(run),'PACE / KM'],last]
  columns.forEach(([value,label],i)=>{
    const x=218+322*i
    text(value,x,h-146,70,'white',700,-2,292)
    text(label,x,h-77,31,lime,650,2,280)
    if(i){c.fillStyle='#e3f5d435';c.fillRect(x-161,h-202,2,130)}
  })
  return points.length>=2
}
