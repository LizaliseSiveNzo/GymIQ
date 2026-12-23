import React from 'react';
import {Link} from 'react-router-dom';
import {PLANS, planById} from '../../components/ui/PricingPlans.jsx';
import {reviewStatus} from '../../lib/checkoutReview.js';

export default function CheckoutReview({member, payment, previousExpiry, reviewing, fresh, delayed,
  online, busy, problem, plan, setPlan, pay, refresh}) {
  const {active,paid,pending,canPay} = reviewStatus(member,payment,previousExpiry,fresh);
  const selected = planById(plan);
  const date = active && new Date(member.expires_at).toLocaleDateString('en-ZA',{day:'numeric',month:'long',year:'numeric'});
  const purchasing = <>
    <div className="checkout-total">
      <div><strong>{selected.price}</strong><span> / {selected.days} days</span></div>
      <label>Duration
        <select aria-label="Duration" value={plan} disabled={!!busy} onChange={e=>setPlan(e.target.value)}>
          {PLANS.map(p=><option key={p.id} value={p.id}>{p.days} days · {p.price}</option>)}
        </select>
      </label>
    </div>
    <p>{plan==='monthly' && 'Introductory price. '}Pay once and renew manually. No automatic debit.</p>
    <button data-pay="" className="btn btn-primary btn-block" disabled={!canPay || !!busy || !online} onClick={pay}>
      {busy==='checkout' ? 'Opening Yoco…' : 'Pay '+selected.price+' with Yoco ↗'}
    </button>
  </>;
  return <section tabIndex={-1} id="membership" aria-label="Premium membership" className="account-panel checkout-review">
    <span className="account-eyebrow">GYMIQ PREMIUM</span>
    <div role="status">
      {active ? <>
        <h2>Premium active</h2>
        {member.kind==='owner' ? <p>Owner access includes Premium AI tools.</p> :
          <p>{member.kind==='invite' ? 'Access code' : paid ? 'Paid access' : 'Trial'} · {Math.ceil((Date.parse(member.expires_at)-Date.now())/86400000)} days left · Until {date}</p>}
      </> : <h2>{pending ? 'Checking your payment' : !fresh ? 'Your membership' : 'Upgrade to Premium'}</h2>}
      {!online ? <p>You’re offline. Reconnect to check your latest access.</p> :
        pending ? <p>{delayed ? 'Still waiting for confirmation. Refresh or contact support before paying again.' : 'Waiting for confirmation from Yoco. You can leave this screen while we check.'}</p> :
        !fresh && !problem ? <p>Checking your access…</p> :
        payment && payment!=='processing' && fresh ? <p>Checkout returned as {payment}. If you see a charge, contact support before trying again.</p> : null}
    </div>
    {problem && <p role="alert" className="inline-error">{problem}</p>}
    {active && reviewing && <Link className="btn btn-primary btn-block" to="/workout">Go to training</Link>}
    {canPay && (active ?
      <details className="checkout-extra"><summary>Add more time</summary>{purchasing}</details> :
      <>
        <ul className="checkout-benefits">
          <li>Live Coach with camera form checks<small>20 minutes per calendar month, counted in started minutes</small></li>
          <li>Chat Coach with your workout history</li>
          <li>Meal photo estimates and AI meal plans</li>
        </ul>
        {purchasing}
      </>)}
    {!active && reviewing && <Link className="btn btn-ghost btn-block" to="/workout">{pending || !fresh ? 'Go to training' : 'Continue free'}</Link>}
    <div className="checkout-links">
      <button disabled={!!busy || !online} onClick={refresh}>{busy==='refresh'?'Checking…':'Refresh status'}</button>
      {payment || problem ? <button onClick={()=>document.getElementById('support-subject')?.focus()}>Billing help</button> :
        !active && <Link to="/workout/history">Workout history</Link>}
    </div>
  </section>;
}
