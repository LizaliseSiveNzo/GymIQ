import {ResearchChoice} from '../../context/Research.jsx';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import OwnerDashboardLink from '../../components/ui/OwnerDashboardLink.jsx';
import CalorieBankCard from '../../components/ui/CalorieBankCard.jsx';
import TabShell from '../../shell/TabShell.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import {queueStore} from '../../lib/logQueue.js';
import { supabase } from '../../lib/supabaseClient.js';
import {loadMembership,savedMembership} from '../../lib/membership.js';
import {checkoutAttempt,paymentReturn,reviewStatus} from '../../lib/checkoutReview.js';
import {RedeemAccessCode} from '../../components/ui/PremiumPaywall.jsx';
import {recordMilestone} from '../../lib/conversionMilestones.js';
import {hasPremium} from '../../lib/premium.js';
import CheckoutReview from './CheckoutReview.jsx';
import {useLogSync} from '../../context/LogSyncContext.jsx';
import {rebuildProgramWithGoal} from '../../lib/rebuildProgram.js';
import './membership.css';

async function functionError(error, fallback) {
  try { return (await error.context.json()).error || fallback; } catch { return error?.message || fallback; }
}
const GOALS = [['hypertrophy','Hypertrophy'],['strength','Strength'],['both','Strength + Hypertrophy'],['fat_loss','Fat Loss'],['calisthenics','Calisthenics']];
export default function MoreMenu() {
  const { profile, logout, refreshProfile } = useAuth();
  const [params] = useSearchParams();
  const {online}=useLogSync();
  const [member, setMember] = useState(()=>savedMembership(profile?.id)?.data||null);
  const [name, setName] = useState(profile?.name || '');
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const checkoutId = useRef(null);
  const ticketId = useRef(null);
  const [activeGoal, setActiveGoal] = useState(null);
  const [goalBusy, setGoalBusy] = useState(false);
  const payment = paymentReturn(params.get('payment'));
  const reviewing = params.get('upgrade') === '1' || !!payment;
  const [attempt] = useState(() => payment && checkoutAttempt(profile.id));
  const [plan, setPlan] = useState(attempt?.plan || 'monthly');
  const [verified, setVerified] = useState(false);
  const [problem, setProblem] = useState('');
  const [delayed, setDelayed] = useState(false);
  const [reload, setReload] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const previousExpiry = attempt?.expiry;
  const fresh = verified && online;
  useEffect(() => {
    if (!reviewing) return;
    const frame = requestAnimationFrame(() => {
      const panel = document.getElementById('membership');
      panel?.focus({preventScroll:true});
      panel?.scrollIntoView({block:'start',behavior:'instant'});
    });
    return () => cancelAnimationFrame(frame);
  }, [reviewing]);

  useEffect(() => {
    let alive = true;
    let timer;
    let retries = 0;
    setVerified(false);
    setDelayed(false);
    setProblem('');
    const load = async () => {
      let pending = payment === 'processing';
      try {
        const row = await loadMembership(profile.id);
        if (!alive) return;
        setMember(row);
        setVerified(true);
        setProblem('');
        pending = reviewStatus(row,payment,previousExpiry,true).pending;
        if (payment && !pending) window.dispatchEvent(new Event('gymiq-membership-updated'));
      } catch {
        if (!alive) return;
        setVerified(false);
        setProblem('Could not verify access. Refresh status before paying.');
      }
      if (pending && retries++ < 12) timer = setTimeout(load,3000);
      else if (pending) setDelayed(true);
    };
    if (online) void load();
    function restore(event) {
      if (!event.persisted) return;
      setLeaving(false);
      setVerified(false);
      setReload(n=>n+1);
    }
    window.addEventListener('pageshow',restore);
    return () => {
      alive=false;
      clearTimeout(timer);
      window.removeEventListener('pageshow',restore);
    };
  }, [profile.id, payment, previousExpiry, online, reload]);

  async function run(key, action) {
    if (busy) return;
    if(!online&&key!=='logout'){setError('Connect to use this account action. Your saved screens remain available.');return;}
    setBusy(key); setError(''); setNotice('');
    try { await action(); } catch (e) { setError(e.message || 'Please try again.'); } finally { setBusy(''); }
  }
  useEffect(() => {
    let active = true;
    supabase.from('workout_programmes').select('goal').eq('client_id', profile?.id).eq('is_active', true).order('created_at', { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => { if (active) setActiveGoal(data?.goal || null); });
    return () => { active = false; };
  }, [profile?.id]);

  async function changeGoal(goal) {
    if (goalBusy || goal === activeGoal) return;
    setGoalBusy(true); setError(''); setNotice('');
    try {
      await rebuildProgramWithGoal(profile.id, goal);
      setActiveGoal(goal);
      setNotice('Your programme has been rebuilt with the new workout style.');
    } catch (e) {
      setError(e.message || 'Could not change your workout style.');
    } finally {
      setGoalBusy(false);
    }
  }
  useEffect(() => {
    if (payment === 'failed' || payment === 'cancelled') void recordMilestone(supabase,profile.id,payment);
  }, [payment, profile.id]);

  useEffect(() => {
    if (!fresh || hasPremium(member) || payment === 'processing') return;
    const button = document.querySelector('#membership [data-pay]');
    if (!button || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        void recordMilestone(supabase,profile.id,'view');
      }
    });
    observer.observe(button);
    return () => observer.disconnect();
  }, [fresh, member, payment, profile.id]);

  async function checkout() {
    if (busy || leaving || !reviewStatus(member,payment,previousExpiry,fresh).canPay) return;
    if (checkoutId.current?.plan !== plan) checkoutId.current = {plan, requestId:crypto.randomUUID()};
    setProblem('');
    setBusy('checkout');
    if (!hasPremium(member)) void recordMilestone(supabase,profile.id,'pay');
    try {
      const { data, error } = await supabase.functions.invoke('yoco-checkout', { body:checkoutId.current });
      if (error) throw new Error(await functionError(error, 'Could not open Yoco. Please try again.'));
      const url = new URL(data.redirectUrl);
      if (url.protocol !== 'https:' || !(url.hostname === 'yoco.com' || url.hostname.endsWith('.yoco.com'))) throw new Error('Invalid checkout address.');
      checkoutAttempt(profile.id, {plan, expiry:member.kind==='paid' ? member.expires_at : null, at:Date.now()});
      setLeaving(true);
      window.location.assign(url.href);
    } catch (e) {
      setLeaving(false);
      void recordMilestone(supabase,profile.id,'error');
      setProblem(e.message || 'Could not open checkout.');
    } finally { setBusy(''); }
  }
  async function exportData() {
    const { data, error } = await supabase.rpc('export_my_data');
    if (error) throw error;
    const pending_device_logs=await queueStore.list(profile.id);
    const url = URL.createObjectURL(new Blob([JSON.stringify({ pending_device_logs, exported_at: new Date().toISOString(), data }, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = 'gymiq-data.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice('Your data export has been downloaded.');
  }
  async function deleteAccount() {
    const { data, error } = await supabase.functions.invoke('delete-account', { body: { confirmation } });
    if (error) throw new Error(await functionError(error, 'Account deletion failed. Please contact support.'));
    if (!data.deleted) throw new Error('Deletion has not completed.');
    for (const key of Object.keys(localStorage)) if (key.startsWith(`gymiq_session_${profile.id}_`)) localStorage.removeItem(key);
    try{for(const entry of await queueStore.list(profile.id))await queueStore.remove(entry.id,profile.id);}catch{/* Browser storage may be unavailable. */}
    await logout();
    window.location.assign('/login');
  }
  async function support(e) {
    e.preventDefault();
    await run('support', async () => {
      ticketId.current ||= crypto.randomUUID();
      const { error } = await supabase.from('support_requests').insert({ id: ticketId.current, user_id: profile.id, subject: subject.trim(), message: message.trim() });
      if (error && error.code !== '23505') throw error;
      await supabase.functions.invoke('support-notify', { body: { ticketId: ticketId.current } });
      setNotice(`Support request saved. Your reference: ${ticketId.current}. You can find it in your data export.`);
      ticketId.current = null; setSubject(''); setMessage('');
    });
  }
  return <TabShell title="Your account" showKicker={false}>
    <div className="account-redesign">
    <div className="account-title"><span className="account-eyebrow">YOUR GYMIQ</span><h1>Your account</h1><p>Membership, settings and support in one place.</p></div>
    {error && <div className="inline-error" role="alert">{error}</div>}
    {notice && <p className="mf-card" role="status">{notice}</p>}
    {!reviewing && <OwnerDashboardLink userId={profile.id} online={online}/>}
    <CheckoutReview member={member} payment={payment} previousExpiry={previousExpiry} reviewing={reviewing}
      fresh={fresh} delayed={delayed} online={online} busy={leaving ? 'checkout' : busy}
      problem={problem} plan={plan} setPlan={setPlan} pay={checkout}
      refresh={()=>{setVerified(false);setReload(n=>n+1);}}/>
    <RedeemAccessCode onSuccess={setMember}/>
    {reviewing && <OwnerDashboardLink userId={profile.id} online={online}/>}
    <section className="mf-card account-panel"><span className="account-eyebrow">THE BASICS</span><h2>Profile</h2><p>{profile?.email}</p><form onSubmit={e => { e.preventDefault(); run('profile', async () => {
      const { error } = await supabase.from('users').update({ name: name.trim() }).eq('id', profile.id);
      if (error) throw error; await refreshProfile(); setNotice('Profile updated.');
    }); }}><label className="label" htmlFor="account-name">Your name</label><input id="account-name" className="input" value={name} required maxLength={100} onChange={e => setName(e.target.value)} /><button className="btn btn-secondary" disabled={!!busy}>Save profile</button></form></section>
    <section className="mf-card account-panel"><span className="account-eyebrow">YOUR PROGRAMME</span><h2>Workout style</h2><p>Change how your programme is structured. This rebuilds your active programme with the new style — your schedule, focus and equipment stay the same, and your workout history is untouched.</p>{goalBusy?<p role="status">Rebuilding your programme…</p>:<div className="row" style={{flexWrap:'wrap',gap:6}}>{GOALS.map(([id,label])=><button key={id} type="button" aria-pressed={activeGoal===id} className={`btn ${activeGoal===id?'btn-primary':'btn-ghost'}`} disabled={!online||!!busy} onClick={()=>changeGoal(id)}>{label}</button>)}</div>}</section>
    <section className="mf-card account-panel"><span className="account-eyebrow">QUICK ACCESS</span><h2>Your training</h2><div className="list-card"><Link className="list-row" to="/workout/stats">Exercise stats & PRs <span className="grow" />↗</Link><Link className="list-row" to="/workout/history">Workout history <span className="grow" />↗</Link><Link className="list-row" to="/exercises">Exercise library <span className="grow" />↗</Link><Link className="list-row" to="/skills">Skills progress <span className="grow" />↗</Link><Link className="list-row" to="/onboarding?new=1">Build a new programme <span className="grow" />↗</Link><Link className="list-row" to="/glossary">Fitness glossary <span className="grow" />↗</Link></div></section>
    <section className="account-panel" aria-label="Calorie Bank overview">{online?<CalorieBankCard userId={profile?.id}/>:<Link className="btn btn-secondary" to="/bank">Open saved Calorie Bank →</Link>}</section>
    <details className="mf-card account-panel"><summary>Optional make-up exercises</summary><p>Missed exercises from the previous full week are spread across unstarted sessions. Up to 4 extras per session, 8 across the week, and at most 2 sets each.</p><p>Extras expire with the week and never build into a backlog. Remove any extra from its session if it does not suit your recovery.</p></details>
    <section className="mf-card account-panel"><span className="account-eyebrow">HERE TO HELP</span><h2>Support & billing help</h2><p>Ask about your account, a payment, a refund or your data. Please leave out passwords, card details and medical information. Email <a href="mailto:Lizalisenzo@gmail.com">Lizalisenzo@gmail.com</a>, or send your request below.</p><form onSubmit={support}><label className="label" htmlFor="support-subject">Subject</label><input id="support-subject" className="input" required minLength={3} maxLength={160} value={subject} onChange={e => setSubject(e.target.value)} /><label className="label" htmlFor="support-message">How can we help?</label><textarea id="support-message" className="input" required minLength={10} maxLength={5000} rows={4} value={message} onChange={e => setMessage(e.target.value)} /><button className="btn btn-secondary" disabled={!!busy}>{busy === 'support' ? 'Saving…' : 'Submit support request'}</button></form></section>
    <ResearchChoice/>
    <section className="mf-card account-panel"><span className="account-eyebrow">YOUR INFORMATION</span><h2>Your data, in your hands</h2><p>Download your account, workout and Calorie Bank records as a JSON file.</p><button className="btn btn-secondary" disabled={!!busy} onClick={() => run('export', exportData)}>{busy === 'export' ? 'Preparing export…' : 'Export my data'}</button><p><Link to="/privacy">Privacy policy ↗</Link> · <Link to="/terms">Terms and conditions ↗</Link></p></section>
    <details className="mf-card account-panel"><summary>Delete account</summary><p>This permanently deletes your GymIQ account, workout logs, Calorie Bank and uploaded files. Download your data first. Any remaining membership access will end.</p><label className="label" htmlFor="delete-confirmation">Type DELETE to confirm</label><input id="delete-confirmation" className="input" value={confirmation} onChange={e => setConfirmation(e.target.value)} autoComplete="off" /><button className="btn btn-secondary" style={{ color: 'var(--danger)' }} disabled={!!busy || confirmation !== 'DELETE'} onClick={() => run('delete', deleteAccount)}>{busy === 'delete' ? 'Deleting…' : 'Permanently delete account'}</button></details>
    <section className="mf-card account-panel"><h2>New to GymIQ?</h2><p>Take a quick tour of how workouts and the Calorie Bank fit together.</p><Link className="btn btn-secondary btn-block" to="/tour">How GymIQ works ↗</Link></section>
    <button className="btn btn-ghost btn-block" disabled={!!busy} onClick={() => run('logout', logout)}>Sign out</button>
    </div>
  </TabShell>;
}

