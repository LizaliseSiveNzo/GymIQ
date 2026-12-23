import {afterAuth, authPath, rememberOffer} from '../lib/offerIntent.js';
import GoogleButton from './GoogleButton.jsx';
import {track} from '../lib/acquisition.js';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { supabase, setRemember } from '../lib/supabaseClient.js';
import {AppleButton} from '../components/ui/AppleInstall.jsx';
import {appleInstallMode} from '../lib/appleInstall.js';
import { interruptedSetup } from '../onboarding/interruptedSetup.js';
import { CONSENT_VERSION } from '../lib/legal.js';

export default function Login() {
 const [params] = useSearchParams();
 const upgrade = params.get('intent') === 'upgrade';
 const [mode,setMode] = useState(params.get('mode')==='register'?'register':'login');
 const [name,setName] = useState(''), [email,setEmail] = useState(''), [password,setPassword] = useState('');
 const [consent,setConsent] = useState(false), [remember,setRememberMe] = useState(true);
 const [busy,setBusy] = useState(false), [error,setError] = useState(''), [notice,setNotice] = useState('');
 const [lockUntil,setLockUntil] = useState(()=>{try{const v=Number(sessionStorage.getItem('gymiq_auth_lock')||0);return Date.now()<v?v:0;}catch{return 0;}});
 const [attempts,setAttempts] = useState(0);
 const { signIn,signUp } = useAuth();
 const navigate = useNavigate();
 useEffect(() => {
   const { data } = supabase.auth.onAuthStateChange(event => { if(event==='PASSWORD_RECOVERY') setMode('update'); });
   return () => data.subscription.unsubscribe();
 }, []);
 useEffect(()=>{if(mode==='register') void track('register');},[mode]);
 const locked = mode==='login' && lockUntil > Date.now();
 async function submit(e) {
   e.preventDefault();
   if (locked) { setError(`Too many attempts. Try again in ${Math.ceil((lockUntil - Date.now()) / 1000)}s.`); return; }
   setBusy(true); setError(''); setNotice('');
   try {
     if(mode==='reset') {
       const result=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:window.location.origin+'/login?recovery=1'});
       if(result.error) throw result.error;
       setNotice('If an account exists for this email, a password reset link will arrive shortly.');
     } else if(mode==='update') {
       const result=await supabase.auth.updateUser({password});
       if(result.error) throw result.error;
       setPassword(''); navigate('/workout',{replace:true});
     } else if(mode==='register') {
       if(!consent) throw new Error('Please accept the privacy policy and terms.');
       void track('submit');
       rememberOffer(upgrade);
       const result=await signUp({upgrade,name:name.trim(),email:email.trim(),password,role:'player',consent:true,consentVersion:CONSENT_VERSION});
       if(result.error) throw new Error(result.error);
       if(result.needsConfirmation) {setNotice('Check your email to confirm your account. If the link opens in another browser, you can return here and sign in.');setMode('login');setPassword('');}
       else { rememberOffer(false); navigate(afterAuth(upgrade),{replace:true}); }
     } else {
       setRemember(remember);
       const result=await signIn({email:email.trim(),password});
       if(result.error) throw new Error(result.error);
       setAttempts(0); setLockUntil(0); try{sessionStorage.removeItem('gymiq_auth_lock');}catch{}
       rememberOffer(false);
       navigate(afterAuth(upgrade,result.resume || '/workout'),{replace:true});
     }
   } catch(e) {
     if (mode==='register') { rememberOffer(false); void track('failed'); }
     setError(e.message||'Something went wrong. Please try again.');
     if (mode==='login') {
       const next=attempts+1;
       if (next>=5) {
         const until=Date.now()+30000; setLockUntil(until); setAttempts(0);
         try{sessionStorage.setItem('gymiq_auth_lock',String(until));}catch{}
         setError('Too many failed attempts. Try again in 30 seconds.');
       } else setAttempts(next);
     }
   }
   finally {setBusy(false);}
 }
 const titles={login:'Welcome back.',register:'Make your next move.',reset:'Reset your password.',update:'Choose a new password.'};
 return <div className="auth">
   <aside className="auth-brand"><Link to="/" className="app-wordmark">GYM<span>IQ</span></Link><div><div className="launch-eyebrow">YOUR DAILY EDGE</div><h2>Your next chapter starts with a set.</h2><p>Personal workouts. Every set recorded. Calorie Bank alongside you.</p></div><p className="launch-caption">Workouts first. Fuel in focus.</p></aside>
   <main className="auth-panel"><div className="auth-card">
     <Link to="/" className="app-wordmark" style={{marginBottom:32}}>GYM<span>IQ</span></Link>
     {['login','register'].includes(mode) && <div className="auth-tabs">{['login','register'].map(m=><button key={m} type="button" className={m===mode?'selected':''} onClick={()=>{setMode(m);setError('');setNotice('');}}>{m==='login'?'Sign in':'Create account'}</button>)}</div>}
     <h1 style={{fontSize:28,letterSpacing:'-.04em'}}>{titles[mode]}</h1>
     {upgrade && ['login','register'].includes(mode) ?
       <p className="subtle">After setup, review Premium at R100 for 30 days. No automatic debit. <Link to={authPath(false,mode==='register')}>Continue free</Link></p> :
       <p className="subtle">{mode==='register'?'Plan workouts and meals for free. No card needed.':mode==='login'?'Pick up where you left off.':'Get back to your training.'}</p>}
     {mode==='login' && interruptedSetup() && <p className="mf-card" role="status">Sign in again with the same account to continue setup in this tab.</p>}
     {['login','register'].includes(mode) && <GoogleButton upgrade={upgrade} busy={busy} remember={mode==='register'||remember} onError={setError}/>}
     <form onSubmit={submit} onInvalid={()=>{if(mode==='register') void track('failed');}}>
       {mode==='register' && <div className="field"><label className="label" htmlFor="auth-name">Name</label><input id="auth-name" className="input" required autoComplete="name" maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></div>}
       {mode!=='update' && <div className="field"><label className="label" htmlFor="auth-email">Email</label><input id="auth-email" className="input" type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></div>}
       {mode!=='reset' && <div className="field"><label className="label" htmlFor="auth-password">Password</label><input id="auth-password" className="input" type="password" required minLength={mode==='login'?1:8} autoComplete={mode==='login'?'current-password':'new-password'} value={password} onChange={e=>setPassword(e.target.value)}/></div>}
       {mode==='login' && <div className="row between" style={{marginBottom:18,gap:10,flexWrap:'wrap'}}><label style={{fontSize:12,display:'flex',gap:6,alignItems:'center'}}><input type="checkbox" checked={remember} onChange={e=>setRememberMe(e.target.checked)}/>Keep me signed in</label><button type="button" className="auth-text-button" onClick={()=>{setMode('reset');setError('');}}>Forgot password?</button></div>}
       {mode==='register' && <label className="auth-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>I am 18 or older and accept the <Link to="/privacy" target="_blank" rel="noopener noreferrer">privacy policy</Link> and <Link to="/terms" target="_blank" rel="noopener noreferrer">terms and conditions</Link>.</span></label>}
       {error && <p className="inline-error" role="alert">{error}</p>}
       {notice && <p className="mf-card" role="status">{notice}</p>}
       <button className="btn btn-primary btn-lg btn-block" disabled={busy||(mode==='register'&&!consent)||locked}>{busy?'Please wait…':locked?'Try again in a moment…':mode==='reset'?'Send reset link':mode==='update'?'Save password':mode==='register'?'Create my account ↗':'Sign in ↗'}</button>
     </form>
     {['login','register'].includes(mode)&&['safari','browser'].includes(appleInstallMode())&&<AppleButton className="apple-login"/>}
     {mode==='reset' && <button className="btn btn-ghost btn-block" onClick={()=>setMode('login')}>Back to sign in</button>}
     <p className="launch-caption" style={{textAlign:'center',marginTop:24}}><Link to="/privacy">Privacy</Link> · <Link to="/terms">Terms</Link> · GymIQ</p>
   </div></main>
 </div>;
}
