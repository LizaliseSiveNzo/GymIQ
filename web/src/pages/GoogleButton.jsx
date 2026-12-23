import {useEffect,useState} from 'react';
import {supabase,setRemember} from '../lib/supabaseClient.js';
import {embeddedBrowser,googleAvailable,googleOptions} from '../lib/googleAuth.js';
import {authPath, rememberOffer} from '../lib/offerIntent.js';
import {track} from '../lib/acquisition.js';
import {signupReferral} from '../lib/referrals.js';

export default function GoogleButton({remember,busy,onError,upgrade=false}) {
  const [enabled,setEnabled] = useState(false);
  const [pending,setPending] = useState(false);
  const [copied,setCopied] = useState(false);
  const [fallback,setFallback] = useState('');
  useEffect(()=>{
    const controller = new AbortController();
    googleAvailable(controller.signal).then(ok=>{
      if(!controller.signal.aborted) setEnabled(ok);
    }).catch(()=>{});
    // A cancelled Google prompt can restore this page from the back/forward cache.
    const resume = () => setPending(false);
    window.addEventListener('pageshow',resume);
    return ()=>{
      controller.abort();
      window.removeEventListener('pageshow',resume);
    };
  },[]);
  if (!enabled) return null;

  async function start() {
    if (busy || pending) return;
    if (embeddedBrowser(navigator.userAgent)) {
      const url = new URL(authPath(upgrade,true),location.origin);
      const ref = signupReferral();
      if (ref !== 'direct') url.searchParams.set('ref',ref);
      try { await navigator.clipboard.writeText(url.href); setCopied(true); }
      catch { setFallback(url.href); }
      return;
    }
    setPending(true);
    onError('');
    try {
      setRemember(remember);
      rememberOffer(upgrade);
      void track('google');
      const {error} = await supabase.auth.signInWithOAuth(googleOptions(location.origin));
      if (error) throw error;
    } catch {
      rememberOffer(false);
      onError('Google couldn’t open. Try again or continue with email.');
      setPending(false);
    }
  }

  return <div style={{margin:'16px 0'}}>
    <button type="button" className="btn btn-secondary btn-block" disabled={busy || pending} onClick={start}>
      {pending?'Opening Google…':embeddedBrowser(navigator.userAgent)?'Copy link for Google sign-in':'Continue with Google'}
    </button>
    {(copied || fallback) && <p role="status">{copied?'Link copied.':'Copy the link below.'} Open it in Safari or Chrome to continue with Google.</p>}
    {fallback && <input aria-label="Google sign-in link" className="input" readOnly value={fallback} onFocus={e=>e.target.select()}/>}
  </div>;
}
