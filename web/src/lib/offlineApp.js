export const UPDATE_EVENT = 'gymiq-update-ready';

export function watchForUpdates(registration, {doc=document, win=window, nav=navigator}={}) {
 let lastCheck=0;
 const announce=()=>{ if(registration.waiting && nav.serviceWorker.controller) win.dispatchEvent(new Event(UPDATE_EVENT)); };
 const observe=()=>{
  const worker=registration.installing;
  if(worker) worker.addEventListener('statechange',()=>{if(worker.state==='installed')announce();});
 };
 const check=()=>{
  if(doc.visibilityState==='hidden'||nav.onLine===false)return;
  announce();
  if(Date.now()-lastCheck<60000)return;
  lastCheck=Date.now();
  Promise.resolve(registration.update()).then(announce).catch(()=>{});
 };
 registration.addEventListener('updatefound',observe);
 doc.addEventListener('visibilitychange',check);
 win.addEventListener('online',check);
 win.addEventListener('pageshow',check);
 const timer=win.setInterval(check,5*60*1000);
 observe(); check();
 return ()=>{registration.removeEventListener('updatefound',observe);doc.removeEventListener('visibilitychange',check);win.removeEventListener('online',check);win.removeEventListener('pageshow',check);win.clearInterval(timer);};
}

export async function activateWaitingUpdate(serviceWorker=navigator.serviceWorker) {
 const registration=await serviceWorker?.getRegistration();
 if(!registration?.waiting) return false;
 registration.waiting.postMessage({type:'GYMIQ_RECOVER_SCREEN'});
 return true;
}

export function registerOfflineApp(){
 if(!import.meta.env.PROD||!('serviceWorker' in navigator))return;
 const register=()=>{
  const start=()=>{void navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).then(registration=>{watchForUpdates(registration);}).catch(()=>{});};
  if('requestIdleCallback' in window)window.requestIdleCallback(start,{timeout:2500});else setTimeout(start,1200);
 };
 if(document.readyState==='complete')register();else window.addEventListener('load',register,{once:true});
}
