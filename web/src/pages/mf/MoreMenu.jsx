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
import {hasPremium} from '../../lib/premium.js';
import {RedeemAccessCode} from '../../components/ui/PremiumPaywall.jsx';
import PricingPlans,{planById} from '../../components/ui/PricingPlans.jsx';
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
  const [plan, setPlan] = useState('monthly');
  const reviewing = params.get('upgrade') === '1';
  useEffect(() => {
    if (!reviewing) return;
    const frame = requestAnimationFrame(() => {
      const panel = document.getElementById('membership');
      panel?.focus({preventScroll:true});
      panel?.scrollIntoView({block:'start',behavior:'instant'});
    });
    return () => cancelAnimationFrame(frame);
  }, [reviewing]);

  async function loadMember() {
    if(!online)throw Error('Connect to refresh your membership.');
    setMember(await loadMembership(profile.id));
  }
  useEffect(() => {
    let active = true;
    const saved=savedMembership(profile?.id)?.data;
    setMember(saved||null);
    const load = async () => {
      if(!online)return;
      try{const row=await loadMembership(profile.id);if(active)setMember(row);}
      catch{if(active&&!saved)setError('Could not load your membership. Please refresh the page.');}
    };
    load();
    let attempts = 0;
    const interval = online&&params.get('payment') === 'processing' ? setInterval(() => {
      if (++attempts >= 12) clearInterval(interval);
      load();
    }, 3000) : null;
    return () => { active = false; if (interval) clearInterval(interval); };
  }, [profile?.id, params,online]);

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
  const active = hasPremium(member);
  async function checkout(planId) {
    checkoutId.current = crypto.randomUUID();
    const { data, error } = await supabase.functions.invoke('yoco-checkout', { body: { requestId: checkoutId.current, plan: planId } });
    if (error) throw new Error(await functionError(error, 'Checkout is unavailable. Please try again.'));
    const url = new URL(data.redirectUrl);
    if (url.protocol !== 'https:' || !(url.hostname === 'yoco.com' || url.hostname.endsWith('.yoco.com'))) throw new Error('Invalid checkout address.');
    window.location.assign(url.href);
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
    {params.get('payment') === 'processing' && <p className="mf-card" role="status">We are checking your payment with Yoco. Access updates after payment is confirmed. If it takes longer, use “Refresh status” or contact support.</p>}
    {['cancelled','failed'].includes(params.get('payment')) && <p className="mf-card">Checkout was {params.get('payment')}. Your membership has not changed.</p>}
    {active && member?.kind === 'paid' ? <section tabIndex={-1} id="membership" className="membership-active account-panel" aria-label="Active premium membership">
      <div className="membership-active-top"><span className="membership-check" aria-hidden="true">✓</span><div><span className="account-eyebrow">GYMIQ MEMBERSHIP</span><strong>Premium active</strong></div><span className="account-active">ACTIVE</span></div>
      <div className="membership-time"><strong>{Math.max(1, Math.ceil((Date.parse(member.expires_at) - Date.now()) / 86400000))}</strong><span>days of access left</span></div>
      <p>Access until {new Date(member.expires_at).toLocaleDateString('en-ZA', { day:'numeric', month:'long', year:'numeric' })}. Renew manually when you choose; there’s no automatic debit.</p>
      {!online && <p className="membership-offline">Showing your last saved membership. Connect to refresh.</p>}
      <details className="membership-add"><summary>Add more time <span aria-hidden="true">+</span></summary><p>Introductory price: R100 for 30 days. Choose a one-time payment; extra time is added to your current access.</p><PricingPlans selected={plan} busy={!!busy} onSelect={setPlan}/><button className="btn btn-primary btn-block" disabled={!!busy||!online} onClick={() => run('checkout', () => checkout(plan))}>{busy === 'checkout' ? 'Opening Yoco…' : `Add ${planById(plan).name.toLowerCase()} with Yoco ↗`}</button></details>
      {reviewing && <Link className="btn btn-primary" to="/workout">Go to training</Link>}
      <button className="membership-refresh" disabled={!!busy||!online} onClick={() => run('refresh', loadMember)}>Refresh status</button>
    </section> : <section tabIndex={-1} id="membership" className="training-program account-panel">
      <span className="launch-eyebrow">GYMIQ MEMBERSHIP</span>
      <h2>{member?.kind==='owner'?'Owner access is active.':!member ? online?'Checking membership…':'Connect to check membership' : active ? member.kind === 'invite' ? 'Your invited premium access is active.' : member.kind === 'paid' ? 'Premium is active.' : 'Your premium trial is active.' : 'You’re on GymIQ Free.'}</h2>
      {member?.kind==='owner'?<p>Your owner account includes Premium AI tools.</p>:active && <p>Access until {new Date(member.expires_at).toLocaleDateString('en-ZA', { day:'numeric', month:'long', year:'numeric' })}.</p>}
      {member?.kind!=='owner'&&<>
      <p>Workout and meal planning, GymIQ Run, barcode lookup and progress reports are free. Premium adds AI chat, Live Coach, food photo scans, AI meal plans and reviews, and fresh recipe and video searches.</p>
      <p><strong>Introductory price: R100 for 30 days.</strong> Renew manually through Yoco when you choose — no automatic debit. Longer plans extend your remaining access.</p>
      {reviewing && !active && <p>Includes 20 Live Coach minutes per calendar month, counted in started minutes. <Link to="/workout">Continue free</Link></p>}
      <PricingPlans selected={plan} busy={!!busy} onSelect={setPlan} />
      <button className="btn btn-primary btn-block" disabled={!!busy||!online} onClick={() => run('checkout', () => checkout(plan))}>{busy === 'checkout' ? 'Opening Yoco…' : `${active && member?.kind === 'paid' ? 'Add' : 'Get'} ${planById(plan).name.toLowerCase()} with Yoco ↗`}</button>
      </>}
      <button className="btn btn-ghost" disabled={!!busy||!online} onClick={() => run('refresh', loadMember)}>Refresh status</button>
      {!active && member && <Link to="/workout/history" className="btn btn-ghost">View workout history</Link>}
    </section>}
    {reviewing && <OwnerDashboardLink userId={profile.id} online={online}/>}
    <RedeemAccessCode onSuccess={setMember}/>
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

