import {useState} from 'react';
import {useAuth} from '../context/AuthContext.jsx';
import {supabase} from '../lib/supabaseClient.js';
import {signupReferral} from '../lib/referrals.js';
import {CONSENT_VERSION} from '../lib/legal.js';

export default function GoogleConsent() {
  const {refreshProfile,logout} = useAuth();
  const [busy,setBusy] = useState(false);
  const [failed,setFailed] = useState(false);
  async function accept() {
    setFailed(false);
    setBusy(true);
    try {
      const {error} = await supabase.rpc('accept_google_signup',{
        p_version:CONSENT_VERSION,p_source:signupReferral(),
      });
      if (error) throw error;
      const profile = await refreshProfile({throwOnError:true});
      if (!profile?.consent_accepted_at) throw Error();
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }
  return <main className="container" style={{maxWidth:460,padding:'12vh 22px'}}>
    <h1>Welcome to GymIQ</h1>
    <p>By continuing, I confirm I am 18 or older and accept the <a href="/privacy" target="_blank" rel="noopener noreferrer">privacy policy</a> and <a href="/terms" target="_blank" rel="noopener noreferrer">terms and conditions</a>.</p>
    {failed && <p role="alert">Couldn’t save your agreement. Check your connection and retry.</p>}
    <button className="btn btn-primary btn-block" disabled={busy} onClick={accept}>{busy?'Saving…':'Agree and continue'}</button>
    <button className="btn btn-ghost btn-block" disabled={busy} onClick={logout}>Sign out</button>
  </main>;
}
