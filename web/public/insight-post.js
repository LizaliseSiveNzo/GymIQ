// Both the public article and the signed-in reader expose the same post markup.
async function downloadPost(card) {
  const photo = card.querySelector('img');
  await photo.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  function wrap(text, font) {
    ctx.font = font;
    const lines = [''];
    for (const word of text.split(/\s+/)) {
      const line = (lines.at(-1)+' '+word).trim();
      if (ctx.measureText(line).width <= 952) lines[lines.length-1] = line;
      else lines.push(word);
    }
    return lines;
  }
  const title = card.querySelector('.iq-title').textContent;
  const summary = card.querySelector('p').textContent;
  let size = 70, lines, height;
  const body = wrap(summary,'400 35px Arial');
  do {
    lines = wrap(title,'bold '+size+'px Arial');
    height = 1080 - 220 - lines.length*size*1.08 - body.length*45;
    if (height >= 355 || size <= 42) break;
    size -= 2;
  } while (true);
  if (height < 200) throw Error('Long post');
  ctx.fillStyle = '#12362b';
  ctx.fillRect(0,0,1080,1080);
  const scale = Math.max(1080/photo.naturalWidth,height/photo.naturalHeight);
  const w = photo.naturalWidth*scale, h = photo.naturalHeight*scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0,0,1080,height);
  ctx.clip();
  ctx.drawImage(photo,(1080-w)/2,(height-h)/2,w,h);
  ctx.restore();
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'top';
  let y = height+50;
  for (const line of lines) {
    ctx.fillText(line,64,y,952);
    y += size*1.08;
  }
  y += 20;
  ctx.font = '400 35px Arial';
  ctx.fillStyle = '#e2efdf';
  for (const line of body) {
    ctx.fillText(line,64,y,952);
    y += 45;
  }
  ctx.fillStyle = '#ffffff44';
  ctx.fillRect(64,963,952,2);
  ctx.fillStyle = '#d7ff88';
  ctx.font = 'bold 32px Arial';
  ctx.fillText('GymIQ  /  Insights',64,1000);
  ctx.font = 'bold 27px Arial';
  const topic = card.querySelector('.iq-tag').textContent.toUpperCase();
  ctx.beginPath();
  ctx.roundRect(52,52,ctx.measureText(topic).width+58,62,31);
  ctx.fill();
  ctx.fillStyle = '#153526';
  ctx.fillText(topic,81,70);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#e2efdf';
  ctx.fillText('gym-iq.co.za',1016,1002);
  const blob = await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.94));
  const link = document.createElement('a');
  link.download = 'GymIQ-'+topic.toLowerCase()+'-'+card.closest('.iq-reader').dataset.url.split('/').pop()+'.jpg';
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}

document.addEventListener('click', async event=>{
  const button = event.target.closest('button[data-iq-action]');
  if (!button) return;
  const root = button.closest('.iq-reader');
  const card = root.querySelector('.iq-post');
  const status = root.querySelector('[role=status]');
  const manual = root.querySelector('textarea');
  const title = card.querySelector('.iq-title').textContent;
  const teaser = card.querySelector('p').textContent;
  const url = root.dataset.url;
  const action = button.dataset.iqAction;
  const copy = action === 'link' ? url : [title,teaser,url].join('\n\n');
  manual.hidden = true;
  status.textContent = '';
  try {
    if (action === 'download') {
      await downloadPost(card);
      status.textContent = 'Square post image ready.';
    } else if (action === 'share' && navigator.share) {
      await navigator.share({title,text:title+'\n\n'+teaser,url});
    } else {
      await navigator.clipboard.writeText(copy);
      status.textContent = action === 'link' ? 'Link copied.' : 'Caption and link copied. Paste them into your post.';
    }
  } catch (error) {
    if (error.name === 'AbortError') return;
    if (action === 'download') {
      status.textContent = 'Image unavailable. Try a screenshot of the card.';
      return;
    }
    status.textContent = 'Select and copy the text below.';
    manual.hidden = false;
    manual.value = copy;
    manual.focus();
    manual.select();
  }
});
