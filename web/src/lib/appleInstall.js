// Share only a public address, never the current account, callback or invitation URL.
export const appleGuideUrl='https://www.gym-iq.co.za/?install=iphone';

export function appleInstallMode(nav=globalThis.navigator,win=globalThis.window){
  const ua=nav?.userAgent||'';
  const apple=/iPhone|iPad|iPod/i.test(ua)||(/MacIntel/.test(nav?.platform||'')&&nav.maxTouchPoints>1);
  if(!apple)return 'other';
  if(nav.standalone===true||win?.matchMedia?.('(display-mode: standalone)')?.matches)return 'installed';
  return /Version\/.*Safari\//.test(ua)&&!/CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|FBAN|FBAV|Instagram|WhatsApp|Line\//i.test(ua)
    ?'safari':'browser';
}

// iOS can suspend timers and miss online events while GymIQ is in the background.
export function watchAppleResume(refresh,doc=document,win=window){
  const resume=()=>{if(!doc.hidden)refresh();};
  const restore=event=>{if(event.persisted)resume();};
  doc.addEventListener('visibilitychange',resume);
  win.addEventListener('pageshow',restore);
  return ()=>{
    doc.removeEventListener('visibilitychange',resume);
    win.removeEventListener('pageshow',restore);
  };
}
