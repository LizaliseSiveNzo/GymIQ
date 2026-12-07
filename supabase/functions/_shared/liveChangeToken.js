// Server-signed, short-lived review data. The AI never receives the signing key.
const encoder=new TextEncoder();
const b64=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function key(secret){return crypto.subtle.importKey('raw',encoder.encode(`gymiq-live-review-v1:${secret}`),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);}
export async function signLiveChange(claims,secret,now=Date.now()){
 if(!secret||!claims?.userId)throw Error('Review is unavailable.');
 const data=b64(encoder.encode(JSON.stringify({...claims,expires:now+10*60*1000})));
 const signature=await crypto.subtle.sign('HMAC',await key(secret),encoder.encode(data));
 return `${data}.${b64(new Uint8Array(signature))}`;
}
export async function verifyLiveChange(token,userId,secret,now=Date.now()){
 try{
  if(typeof token!=='string'||token.length>50000||!secret||!userId)return null;
  const parts=token.split('.');if(parts.length!==2||!parts.every(p=>/^[A-Za-z0-9_-]+$/.test(p)))return null;
  if(!await crypto.subtle.verify('HMAC',await key(secret),unb64(parts[1]),encoder.encode(parts[0])))return null;
  const data=JSON.parse(new TextDecoder().decode(unb64(parts[0])));
  return data.userId===userId&&Number.isFinite(data.expires)&&data.expires>now?data:null;
 }catch{return null;}
}
