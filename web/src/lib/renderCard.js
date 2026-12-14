import {sceneUrl} from './scenes.js';

// Render once. The preview, download and system share sheet use the same pixels.
export async function renderCard(content,portrait){
  const photo=new Image();
  photo.src=sceneUrl(content.scene);
  try{await photo.decode();}catch{/* Offline or missing scene. Keep a branded gradient. */}
  const canvas=document.createElement('canvas'),w=canvas.width=1080,h=canvas.height=portrait?1350:1080;
  const ctx=canvas.getContext('2d'),lime='#ddff8b',white='#ffffff';
  const gradient=(start,end,stops)=>{
    const fill=ctx.createLinearGradient(0,start,0,end);
    for(const [at,color] of stops)fill.addColorStop(at,color);
    ctx.fillStyle=fill;
    ctx.fillRect(0,0,w,h);
  };
  gradient(0,h,[[0,'#629463'],[1,'#0b3020']]);
  if(photo.naturalWidth){
    const height=h-235;
    const scale=Math.max(w/photo.naturalWidth,height/photo.naturalHeight);
    const width=photo.naturalWidth*scale;
    ctx.drawImage(photo,(w-width)*(content.scene==='chest' ? .94 : .78),0,width,photo.naturalHeight*scale);
  }
  gradient(0,300,[[0,'#052516b8'],[1,'#05251600']]);
  gradient(h-780,h-234,[[0,'#092c1d00'],[.36,'#092c1d44'],[.65,'#092c1dd4'],[1,'#092c1d']]);
  function text(str,x,y,size,color=white,max=946,weight=700,spacing=0,align='left'){
    ctx.fillStyle=color;
    ctx.letterSpacing=spacing+'px';
    ctx.textAlign=align;
    ctx.font=weight+' '+size+'px Arial, sans-serif';
    ctx.fillText(str,x,y,max);
    return ctx.measureText(str).width;
  }
  const lead=text('GYM',60,105,63,white,260,900,-4);
  text('IQ',61+lead,105,63,lime,150,900,-4);
  // A small line-drawn cup, kept separate from the performance.
  ctx.save();
  ctx.translate(974,86);ctx.scale(.87,.87);
  ctx.beginPath();ctx.arc(0,0,52,0,Math.PI*2);ctx.fillStyle=lime;ctx.fill();
  ctx.strokeStyle='#143b27';ctx.lineWidth=5;ctx.lineCap='round';ctx.lineJoin='round';
  ctx.stroke(new Path2D('M-17 -22 H17 V-12 C17 17 -17 17 -17 -12 Z M-17 -16 H-28 Q-28 1 -12 1 M17 -16 H28 Q28 1 12 1 M0 10 V23 M-13 24 H13'));
  ctx.restore();
  ctx.fillStyle=lime;ctx.fillRect(64,h-465,55,6);
  text(content.label.toUpperCase(),138,h-450,34,lime,860,700,4);
  text(content.title,55,h-287,160,white,955,900,-6);
  let size=64;
  ctx.letterSpacing='-1px';
  const fits=()=>{ctx.font='bold '+size+'px Arial, sans-serif';return ctx.measureText(content.name).width<=950;};
  while(!fits()&&size>38)size-=2;
  const name=content.name.length>46?content.name.slice(0,44).trim()+'…':content.name;
  text(name,64,h-202,size,lime,950,700,-1);
  text(content.detail,64,h-143,40,'#ecf6ea',950,400);
  ctx.fillStyle='#ffffff50';ctx.fillRect(64,h-98,952,2);
  text(content.date,64,h-39,32,'#eef8f0',600,500);
  text('gym-iq.co.za',1016,h-39,33,lime,323,700,0,'right');
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.95));
  if(!blob)throw Error('Image unavailable');
  return new File([blob],'GymIQ-achievement.jpg',{type:'image/jpeg'});
}
