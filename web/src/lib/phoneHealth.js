import {addDays,dayKey} from '../../../supabase/functions/_shared/workoutWeek.js';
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
// Retain only complete, shared comparison windows. A partial "today" must
// never become yesterday's final step count just because time has passed.
export function mergeHistory(previous,latest,today=dayKey()){
  const start=addDays(today,-55);
  const rows=new Map();
  const add=({day,steps,sleep})=>{
    if(day<start||day>today)return;
    const row={day,steps:latest.series[0]?steps:null,sleep:latest.series[1]?sleep:null};
    if(row.steps!=null||row.sleep!=null)rows.set(day,row);
    else rows.delete(day);
  };
  for(const row of previous||[])add(row);
  const closed=new Date(latest.at).getHours()>=12;
  latest.dates.forEach((day,i)=>add({day,steps:i<6?latest.series[0]?.[i]??null:null,
    sleep:i<6||closed?latest.series[1]?.[i]??null:null}));
  return [...rows.values()].sort((a,b)=>a.day.localeCompare(b.day));
}
const encode=value=>new TextEncoder().encode(value);
async function seal(user,data,history){
  const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const box=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encode(user)},key,
    encode(JSON.stringify({data,history})));
  return {key,iv,box,version:crypto.randomUUID()};
}
async function unpack(user,saved){
  if(!saved)return {data:null,history:[]};
  if(saved.cipher){
    const data=await decrypt(saved.key,saved.cipher);
    return {data,history:mergeHistory([],data)};
  }
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:saved.iv,additionalData:encode(user)},saved.key,saved.box);
  return JSON.parse(new TextDecoder().decode(bytes));
}
export async function acceptConnection(user,reply,retain=false){
  const {pending,saved:old}=await store(user);
  if(old?.box&&!retain)throw Error('Recheck account before replacing history');
  const {data,saved}=await openReply(pending,reply);
  const next=retain?await seal(user,data,mergeHistory((await unpack(user,old)).history,data)):saved;
  await store(user,current=>{
    if(current.pending?.id!==pending.id)throw Error('Already used');
    return {saved:next};
  });
  try{localStorage.setItem('gymiq-phone-view-'+user,'1');}catch{/* Account still available. */}
  notification();
  return data;
}
export async function readPhone(user,retain=false){
  const {saved,pending}=await store(user);
  const opened=await unpack(user,saved);
  let {data,history}=opened;
  if(data&&(retain||saved.box)){
    // Trim on access as well as import, even after a long gap between visits.
    const cutoff=addDays(dayKey(),-55);
    if(data.day<cutoff||data.dates.some((day,i)=>day<cutoff&&data.series.some(s=>s?.[i]!=null))||
       history.some(r=>r.day<cutoff)){
      history=history.filter(r=>r.day>=cutoff);
      data=data.day<cutoff?null:{...data,series:data.series.map(values=>
        values&&values.map((v,i)=>data.dates[i]<cutoff?null:v))};
      const next=data?await seal(user,data,history):null;
      await store(user,current=>{
        if(!current.saved||(saved.version||saved.cipher)!==(current.saved.version||current.saved.cipher))
          throw Error('Readings changed');
        return next||current.pending?{saved:next,pending:current.pending}:null;
      });
    }
  }
  return {data,history:retain?history:[],
    pending:pending&&Date.now()-pending.created<maxWait?pending:null};
}
export function healthTabOn(user){
  try{return !!user&&localStorage.getItem('gymiq-health-tab-'+user)==='1';}catch{return false;}
}
export function toggleHealthTab(user,on){
  if(!user)return;
  if(on)localStorage.setItem('gymiq-health-tab-'+user,'1');
  else localStorage.removeItem('gymiq-health-tab-'+user);
  window.dispatchEvent(new Event('gymiq-health-tab'));
}

// Same on-device store as the one-time transfer. A late reply cannot restore
// a signed-out user's archive or overwrite a newer refresh.
export async function saveDeviceWeek(user,payload,isActive){
  const data=healthValues(payload);
  if(!data||Math.abs(Date.now()-data.at)>300000)throw Error('Invalid week');
  const {saved}=await store(user);
  const old=await unpack(user,saved);
  const next=await seal(user,data,mergeHistory(old.history,data));
  await store(user,current=>{
    if(!isActive()||(current.saved?.version||current.saved?.cipher)!==(saved?.version||saved?.cipher))
      throw Error('Readings changed');
    return {saved:next};
  });
  localStorage.setItem('gymiq-phone-view-'+user,'1');
  notification();
}
export async function clearPhone(user,cancelOnly=false){
  if(!user)return;
  if(!cancelOnly)try{toggleHealthTab(user,false);localStorage.removeItem('gymiq-phone-view-'+user);}catch{/* Optional shortcut. */}
  await store(user,old=>cancelOnly&&old.saved?{saved:old.saved}:null);
  notification();
}
