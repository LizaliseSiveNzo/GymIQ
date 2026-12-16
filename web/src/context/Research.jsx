import {createContext,useContext,useEffect,useRef,useState} from 'react';
import {Link,useLocation} from 'react-router-dom';
import {supabase,storedSession} from '../lib/supabaseClient.js';
import {listenForFeatures,markFeature,screens} from '../lib/featureResearch.js';

const Choice=createContext(null);

export function useResearchView(key){
  const enabled=useContext(Choice)?.enabled;
  useEffect(()=>{
    if(!enabled||!key)return;
    let timer;
    function observe(){
      clearTimeout(timer);
      if(!document.hidden)timer=setTimeout(()=>{if(!document.hidden)markFeature(key);},8000);
    }
    observe();
    document.addEventListener('visibilitychange',observe);
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',observe);};
  },[key,enabled]);
}
function Screen(){
  const {pathname}=useLocation();
  useResearchView(screens[pathname]);
  return null;
}

export function ResearchProvider({user,access,children}){
  const [record,setRecord]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const version=useRef(0);
  const state=user&&record?.user===user?record.state:null;
  const eligible=Boolean(user&&access.member?.kind==='free'&&!access.error&&!access.checking);
  const enabled=eligible&&state==='on'&&!busy&&!error;
  async function change(value=null){
    if(!user)return;
    const seq=++version.current;
    setBusy(true);setError('');
    try{
      const result=await supabase.rpc('research_choice',{p_user:user,p_enabled:value});
      if(result.error||!['on','off','unset'].includes(result.data))throw Error();
      if(version.current===seq)setRecord({user,state:result.data});
    }catch{
      if(version.current===seq)setError(value===false?'Could not confirm removal. Reconnect and turn it off again.':'Could not check or save your choice. Please try again.');
    }finally{if(version.current===seq)setBusy(false);}
  }
  useEffect(()=>{
    setRecord(null);
    void change();
    const reconnect=()=>{void change();};
    window.addEventListener('online',reconnect);
    return ()=>{version.current++;window.removeEventListener('online',reconnect);};
  },[user]);
  useEffect(()=>{
    if(!enabled)return;
    return listenForFeatures(async key=>{
      if(!navigator.onLine||storedSession()?.user?.id!==user)return false;
      const {error}=await supabase.rpc('record_free_feature',{p_user:user,p_feature:key});
      return !error;
    });
  },[enabled,user]);
  return <Choice.Provider value={{state,busy,error,change,eligible,enabled}}>
    <Screen/>{children}
  </Choice.Provider>;
}

export function ResearchChoice({invite=false}){
  const choice=useContext(Choice);
  if(!choice||invite&&(!choice.eligible||choice.state!=='unset'))return null;
  const {state,busy,error,change}=choice;
  return <section className="mf-card account-panel" aria-label="Optional feature research">
    <span className="account-eyebrow">OPTIONAL RESEARCH</span>
    <h2>{invite?'Help shape GymIQ':'Free feature research'}</h2>
    <p>Share which free tools you use each day, including visits to Health and Insights. We link the feature and date to your account to measure repeat use and decide what to build and include in each plan. The owner sees group totals only.</p>
    <p className="subtle">No readings, routes, photos or messages. Turn this off in Account to erase your research history. Your access stays the same. <Link to="/privacy">Privacy</Link></p>
    {error&&<p role="alert">{error}</p>}
    {invite?<div className="launch-actions">
      <button className="btn btn-secondary" disabled={busy} onClick={()=>change(true)}>Share usage</button>
      <button className="btn btn-ghost" disabled={busy} onClick={()=>change(false)}>No thanks</button>
    </div>:state?<button className="btn btn-secondary" type="button" disabled={busy} role="switch" aria-checked={state==='on'} aria-label="Share free feature usage" onClick={()=>change(state!=='on')}>
      {busy?'Saving…':state==='on'?'On · Turn off and erase history':'Off · Share usage'}
    </button>:error?<button className="btn btn-secondary" disabled={busy} onClick={()=>change()}>Retry</button>:<p role="status">Checking preference…</p>}
  </section>;
}
