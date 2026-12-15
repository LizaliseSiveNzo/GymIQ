// Device only. Never pass a snapshot to Supabase, Coach, analytics or a query string.
const maxWait=5*60*1000;
const config={name:'RSA-OAEP',hash:'SHA-256'};
const base64url=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const decode=str=>Uint8Array.from(atob(str.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
export const healthMetrics=['Steps','Sleep','Resting heart rate'];
export function healthValues(payload){
  if(!Array.isArray(payload)||payload.length!==6)return null;
  const [v,at,day,...series]=payload;
  const end=Date.parse(day+'T00:00:00Z');
  if(v!==1||!Number.isSafeInteger(at)||typeof day!=='string'||!Number.isFinite(end)||
    new Date(end).toISOString().slice(0,10)!==day||at-end < -14*3600000||at-end>=36*3600000)return null;
  let found=false;
  for(const [i,values] of series.entries()){
    if(values===null)continue;
    if(!Array.isArray(values)||values.length!==7)return null;
    for(const n of values){
      if(n===null)continue;
      if(!Number.isSafeInteger(n)||n<(i===2?1:0)||n>[999999,1560,300][i])return null;
      found=true;
    }
  }
  return found?{at,day,series,dates:Array.from({length:7},(_,i)=>new Date(end-(6-i)*86400000).toISOString().slice(0,10))}:null;
}
export async function makeConnection(){
  const {publicKey,privateKey}=await crypto.subtle.generateKey({...config,modulusLength:3072,
    publicExponent:new Uint8Array([1,0,1])},false,['encrypt','decrypt']);
  const bytes=await crypto.subtle.exportKey('spki',publicKey);
  const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)).slice(0,16),
    b=>b.toString(16).padStart(2,'0')).join('');
  return {id,key:privateKey,created:Date.now(),spki:base64url(bytes)};
}
export function intentFor({spki}){
  return 'intent://connect/'+spki+'#Intent;scheme=gymiqhealth;package=za.co.gymiq.health.test;S.browser_fallback_url='+
    encodeURIComponent('https://www.gym-iq.co.za/more#health-update')+';end';
}
async function decrypt(key,cipher){
  const payload=await crypto.subtle.decrypt({name:config.name},key,decode(cipher));
  const result=healthValues(JSON.parse(new TextDecoder().decode(payload)));
  if(!result)throw Error('Invalid snapshot');
  return result;
}
export async function openReply(request,reply,now=Date.now()){
  const m=/^([a-f0-9]{32})\.([A-Za-z0-9_-]{512})$/.exec(reply);
  if(!request||!m||m[1]!==request.id||now<request.created||now-request.created>maxWait)throw Error('Link expired');
  const data=await decrypt(request.key,m[2]);
  if(data.at<request.created-1000||data.at>now+1000)throw Error('Outdated snapshot');
  return {data,saved:{key:request.key,cipher:m[2]}};
}

// One non-exportable key per attempt. Keep the last encrypted snapshot until a
// complete replacement succeeds. Recheck the request inside the write transaction.
function store(user,edit){
  return new Promise((resolve,reject)=>{
    if(!user)throw Error('Sign in first');
    const req=indexedDB.open('gymiq-phone-health',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('local');
    req.onerror=req.onblocked=()=>reject(Error('Storage unavailable'));
    req.onsuccess=()=>{
      const db=req.result;
      const tx=db.transaction('local',edit?'readwrite':'readonly');
      const table=tx.objectStore('local');
      const get=table.get(user);
      let value;
      get.onsuccess=()=>{
        value=get.result||{};
        if(edit){
          try{
            value=edit(value);
            if(value)table.put(value,user);else table.delete(user);
          }catch{tx.abort();}
        }
      };
      tx.oncomplete=()=>{db.close();resolve(value);};
      tx.onabort=()=>{db.close();reject(Error('Storage changed'));};
    };
  });
}
const notification=()=>{try{localStorage.setItem('gymiq-phone-reload',crypto.randomUUID());}catch{/* Optional tab refresh. */}};
export async function startConnection(user){
  const pending=await makeConnection();
  await store(user,old=>({...old,pending}));
  notification();
  return pending;
}
export async function acceptConnection(user,reply){
  const {pending}=await store(user);
  const {data,saved}=await openReply(pending,reply);
  await store(user,current=>{
    if(current.pending?.id!==pending.id)throw Error('Already used');
    return {saved};
  });
  try{localStorage.setItem('gymiq-phone-view-'+user,'1');}catch{/* Account still available. */}
  notification();
  return data;
}
export async function readPhone(user){
  const {saved,pending}=await store(user);
  return {data:saved?await decrypt(saved.key,saved.cipher):null,
    pending:pending&&Date.now()-pending.created<maxWait?pending:null};
}
export async function clearPhone(user,cancelOnly=false){
  if(!user)return;
  if(!cancelOnly)try{localStorage.removeItem('gymiq-phone-view-'+user);}catch{/* Optional shortcut. */}
  await store(user,old=>cancelOnly&&old.saved?{saved:old.saved}:null);
  notification();
}
