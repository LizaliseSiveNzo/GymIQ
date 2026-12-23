/*
 * Copyright © 2026 Lizalise Nzo. All rights reserved.
 * GymIQ — proprietary and confidential. See LICENSE.
 */

import {forgetClick,reportConfirmedSignup} from '../lib/adConsent.js';
import {hasAuthCallback} from '../lib/authStorage.js';
import {discardSetup, interruptedSetup} from '../onboarding/interruptedSetup.js';
import {signupReferral} from '../lib/referrals.js';
import {clearPost} from '../run/postDraft.js';
import {clearPhoneTimers} from '../lib/androidTimers.js';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { supabase,storedSession,clearStoredSession,AUTH_SESSION_KEY } from '../lib/supabaseClient.js';
import {readView,saveView,clearViews,profileSnapshot} from '../lib/deviceCache.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [boot] = useState(()=>{const session=hasAuthCallback()?null:storedSession();return {session,profile:readView(session?.user?.id,'profile')?.data||null};});
  const [session, setSession] = useState(boot.session);
  const [profile, setProfile] = useState(boot.profile);
  const [profileError, setProfileError] = useState(null);
  const [loading, setLoading] = useState(!boot.session);
  const currentUser=useRef(boot.session?.user?.id);
  // Only sessions observed through the SDK in this window may be refreshed.
  const liveSession=useRef(null);
  const getLiveSession=useCallback(()=>liveSession.current, []);

  useEffect(() => {
    let active=true;
    let authChanged=false;
    supabase.auth.getSession().then(({data})=>{
      if(!active || authChanged)return;
      liveSession.current=data.session;
      // A failed offline refresh must not hide an already saved local view.
      if(data.session||navigator.onLine||!boot.session){
        currentUser.current=data.session?.user?.id;
        setSession(data.session);
      }
      setLoading(false);
    }).catch(()=>{if(active)setLoading(false);});
    const {data:sub}=supabase.auth.onAuthStateChange((event,next)=>{
      if(!active)return;
      authChanged=true;
      liveSession.current=next;
      if(event==='SIGNED_OUT'){
        clearPost();clearViews(currentUser.current);currentUser.current=null;setSession(null);setProfile(null);
      }else if(next||navigator.onLine||!boot.session){currentUser.current=next?.user?.id;setSession(next);}
      setLoading(false);
    });
    // Another tab can sign out or clear storage while this tab is suspended.
    function storageChanged(e) {
      if ((e.key === null || e.key === AUTH_SESSION_KEY) && !e.newValue) liveSession.current=null;
    }
    window.addEventListener('storage',storageChanged);
    return()=>{active=false;sub.subscription.unsubscribe();window.removeEventListener('storage',storageChanged);};
  }, [boot]);

  const userId=session?.user?.id;
  useEffect(()=>{
    if(userId && profile?.id===userId && profile.consent_accepted_at)
      void reportConfirmedSignup(session.user,supabase);
  },[userId,profile,session]);
  useEffect(()=>{
    if(!userId){setProfile(null);return;}
    let active=true;
    const saved=readView(userId,'profile')?.data;
    setProfile(previous=>previous?.id===userId?previous:saved||null);
    setProfileError(null);
    async function load(){
      if(!navigator.onLine){if(!saved)setProfileError('Open GymIQ online once on this device to save your profile.');return;}
      const {data,error}=await supabase.from('users').select('*').eq('id',userId).single();
      if(!active)return;
      if(error){if(!saved)setProfileError('Could not load your profile. Connect and retry.');return;}
      if(data){saveView(userId,'profile',profileSnapshot(data));setProfile(data);}
      else{clearViews(userId);setProfile(null);setProfileError('No profile found for this account.');}
    }
    void load().catch(()=>{if(active&&!saved)setProfileError('Could not load your profile. Connect and retry.');});
    window.addEventListener('online',load);
    return()=>{active=false;window.removeEventListener('online',load);};
  },[userId]);

  async function refreshProfile({throwOnError = false} = {}) {
    if (!session?.user || session.demo) return;
    const { data, error, status } = await supabase.from('users').select('*').eq('id', session.user.id).single();
    if (throwOnError && error) throw Object.assign(error, {status});
    if (currentUser.current !== session.user.id) return;
    if (data) {saveView(data.id,'profile',profileSnapshot(data));setProfile(data);}
    return data;
  }

  // Never let a raw/empty error object reach the UI (it renders as "{}").
  const errMsg = (e, fallback) => e?.message || e?.error_description || (typeof e === 'string' ? e : '') || fallback;

  async function signIn({ email, password }) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: errMsg(error, 'Could not sign in. Check your email and password.') };
    const { data: prof } = await supabase.from('users').select('*').eq('id', data.user.id).single();
    if(prof)saveView(prof.id,'profile',profileSnapshot(prof));
    setProfile(prof);
    const resume=interruptedSetup(data.user.id);
    return { role: prof?.role, resume:resume ? (resume.rebuilding ? '/onboarding?new=1' : '/onboarding') : null };
  }

  // role is 'trainer' | 'customer'; the DB trigger (migration 0056) maps those
  // onto the internal 'coach' / 'player' enum values and refuses anything else.
  async function signUp({ name, email, password, role, consent, consentVersion, inviteCode, upgrade=false }) {
    const { data, error } = await supabase.auth.signUp({
      email, password,
      options: {
        ...(upgrade ? {emailRedirectTo:window.location.origin+'/workout?intent=upgrade'} : {}),
        data: {
          name,
          role: role || 'customer',
          consent: !!consent,
          consent_version: consentVersion || null,
          invite_code: inviteCode || null,
          ...(upgrade ? {signup_intent:'upgrade'} : {}),
          referral_source: signupReferral(),
        },
      },
    });
    if (error) return { error: errMsg(error, 'Could not create your account.') };
    // Supabase obfuscates an already-registered email: it returns a user with an
    // empty identities array and no session, instead of an error. Detect that and
    // tell the person to sign in rather than showing a confusing empty result.
    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return { error: 'That email is already registered — please sign in instead.' };
    }
    return { needsConfirmation: !data.session, role };
  }

  async function logout() {
    forgetClick();
    liveSession.current=null;discardSetup();
    clearPost();clearPhoneTimers();
    clearViews(session?.user?.id);clearStoredSession();setSession(null);setProfile(null);
    // Local state clears immediately, including when the server is unreachable.
    void supabase.auth.signOut({scope:'local'}).catch(()=>{});
  }

  return (
    <AuthContext.Provider value={{
      session, profile, profileError, role: profile?.role, loading,
      signIn, signUp, logout, refreshProfile, getLiveSession,
    }}>
      {children}
    </AuthContext.Provider>
  );
}
