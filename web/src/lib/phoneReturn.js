// Capture the encrypted fragment before routing, auth URL parsing or analytics.
let incoming='';
function capture(){
  if(location.pathname!=='/more')return;
  const hash=location.hash;
  if(hash!=='#health-update'&&!hash.startsWith('#gh1='))return;
  incoming=hash==='#health-update'?'update':hash.length===550?hash.slice(5):'invalid';
  history.replaceState(history.state,'','/more');
  window.dispatchEvent(new Event('gymiq-phone-return'));
}
if(typeof window!=='undefined'){
  capture();
  window.addEventListener('hashchange',capture);
}
export function takePhoneReply(){
  const value=incoming;
  incoming='';
  return value;
}
