import {useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {finishAiConsent} from '../../lib/aiConsent.js';

const DETAILS={
 chat:['Share with your AI coach?','Your message, recent conversation, and relevant workout, food and goal information are sent to DeepSeek to answer you.'],
 liveAudio:['Start Live Coach?','Your microphone audio and a summary of your GymIQ workout, food and goal information are sent to Google Gemini during the call. Your camera starts off.'],
 liveCamera:['Share your camera with Live Coach?','While the camera is on, camera frames are sent to Google Gemini for the conversation. Turn the camera off or end the call to stop new frames being sent.'],
 photo:['Analyse this food photo?','Your selected food or product photo is sent through GymIQ to Google Gemini for analysis. Check the result before logging.'],
 dictation:['Use voice input?','Your phone or browser may send microphone audio to its speech-recognition provider to transcribe your words. You can type instead.'],
 speech:['Use Gemini read aloud?','The coach reply text is sent to Google Gemini to generate speech. You can select a device voice in Coach settings instead.'],
 review:['Request an AI review?','A limited numerical summary of your training or food records is sent to DeepSeek for this review.'],
 plan:['Create an AI meal plan?','The available recipe catalogue is sent to DeepSeek to select meals. GymIQ applies your preferences and calculates portions.'],
};
export default function AiConsentDialog(){
 const [scope,setScope]=useState(null),dialog=useRef(null);
 useEffect(()=>{
  const open=e=>setScope(DETAILS[e.detail?.scope]?e.detail.scope:null);
  window.addEventListener('gymiq-ai-consent-request',open);
  return()=>{window.removeEventListener('gymiq-ai-consent-request',open);finishAiConsent(false);};
 },[]);
 useEffect(()=>{if(scope&&!dialog.current?.open)dialog.current?.showModal();else if(!scope&&dialog.current?.open)dialog.current.close();},[scope]);
 function answer(yes){setScope(null);finishAiConsent(yes);}
 const detail=DETAILS[scope];
 return <dialog ref={dialog} aria-labelledby="ai-consent-title" onCancel={e=>{e.preventDefault();answer(false);}} style={{maxWidth:440,width:'calc(100% - 32px)',padding:24,border:'1px solid var(--border)',borderRadius:20,background:'var(--surface)',color:'var(--ink)'}}>
  {detail&&<><h2 id="ai-consent-title">{detail[0]}</h2><p>{detail[1]}</p><p className="subtle">This choice applies to your account on this device. AI features are optional; turn off AI sharing in Coach settings. Provider processing may occur outside South Africa. <Link to="/privacy" onClick={()=>answer(false)}>Privacy policy</Link></p><div className="launch-actions"><button type="button" className="btn btn-primary" onClick={()=>answer(true)}>Allow and continue</button><button type="button" className="btn btn-secondary" onClick={()=>answer(false)}>Not now</button></div></>}
 </dialog>;
}
