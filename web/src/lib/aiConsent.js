import {storedSession} from './supabaseClient.js';

// Versioned, account-scoped choices. The old default-on preference is not consent.
const PREFIX='gymiq_ai_privacy_v1';
export const AI_SCOPES=['chat','liveAudio','liveCamera','photo','dictation','speech','review','plan'];
const memory=new Map(),blocked=new Set();
const userId=()=>storedSession()?.user?.id||null;
const key=(id,scope)=>`${PREFIX}:${id}:${scope}`;
function read(scope){
 const id=userId();if(!id)return false;
 const k=key(id,scope);if(blocked.has(k))return memory.get(k)===true;
 try{return localStorage.getItem(k)==='1';}catch{return memory.get(k)===true;}
}
function write(scope,allow){
 const id=userId();if(!id)return false;
 const k=key(id,scope);memory.set(k,!!allow);
 try{localStorage.setItem(k,allow?'1':'0');blocked.delete(k);}catch{blocked.add(k);/* Session-only choice when storage is unavailable. */}
 return true;
}
function notify(){if(typeof window!=='undefined')window.dispatchEvent(new Event('gymiq-ai-consent-changed'));}
export const getAiConsent=()=>read('general');
export const hasAiConsent=scope=>AI_SCOPES.includes(scope)&&getAiConsent()&&read(scope);
export function setAiConsent(allow){
 if(!allow)for(const scope of AI_SCOPES)write(scope,false);
 write('general',allow);notify();
}
export function grantAiConsent(scope){
 if(!AI_SCOPES.includes(scope)||!userId())return false;
 write('general',true);write(scope,true);notify();return true;
}
export function requireAiSharing(scope){
 if(!getAiConsent()||(scope&&!hasAiConsent(scope)))throw Error('AI sharing is turned off or has not been approved for this feature.');
}
let pending=null;
export function requestAiConsent(scope){
 if(hasAiConsent(scope))return Promise.resolve(true);
 if(!AI_SCOPES.includes(scope)||!userId()||typeof window==='undefined')return Promise.resolve(false);
 if(pending)return pending.scope===scope&&pending.userId===userId()?pending.promise:Promise.resolve(false);
 let resolve;
 const promise=new Promise(done=>{resolve=done;});
 pending={scope,resolve,promise,userId:userId()};
 window.dispatchEvent(new CustomEvent('gymiq-ai-consent-request',{detail:{scope}}));
 return promise;
}
export function finishAiConsent(allow){
 if(!pending)return;
 const request=pending;pending=null;
 request.resolve(!!allow&&request.userId===userId()&&grantAiConsent(request.scope));
}
