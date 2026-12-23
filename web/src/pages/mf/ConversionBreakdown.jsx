import React from 'react';

const pages = [['free','Free'],['premium','Premium'],['compare','Comparison'],['home','Homepage']];

function Transition({label, total, missing}) {
  if (missing == null || !total) return null;
  if (missing < 0 || missing > total) return <p>{label} · Incomplete counts</p>;
  const rate = Math.round(100 * missing / total);
  return <div className="conversion-line">
    <span>{label}</span><strong>{missing} of {total} · {rate}%</strong>
    <progress aria-label={label} max={total} value={missing}/>
  </div>;
}

export function EntryReport({visits}) {
  return <>
    <h3>Where visits stop</h3>
    <p className="subtle">Estimated exits by first page per tab and South African day. A new tab, blocked tracking or a browser switch can look like an exit. Only visits since tracking started appear here.</p>
    {!pages.some(([id])=>visits[id+'_landing']) && <p>No measured entries in this period.</p>}
    {pages.map(([id,label])=>{
      const count = key => Number(visits[id+'_'+key] || 0);
      const entries=count('landing'), taps=count('cta'), opened=count('register'), attempts=count('attempt');
      if (!entries) return null;
      return <div className="conversion-group" key={id}>
        <strong>{label} · {entries} visits</strong>
        <p>{count('demo')} tried a demo · {attempts} started signup</p>
        <Transition label="No signup tap" total={entries} missing={entries-taps}/>
        <Transition label="Tapped, form unseen" total={taps} missing={taps-opened}/>
        <Transition label="Form opened, no attempt" total={opened} missing={opened-attempts}/>
      </div>;
    })}
  </>;
}

export function AccountReport({result:r}) {
  if (!r.transactions) return null;
  return <>
    <div className="conversion-group">
      <strong>Where new accounts stand</strong>
      <p className="subtle">These groups can overlap. People can upgrade before logging a workout or meal.</p>
      {!r.accounts && <p>No eligible new accounts.</p>}
      <Transition label="Not confirmed" total={r.accounts} missing={r.unconfirmed}/>
      <Transition label="Confirmed, setup unfinished" total={r.confirmed} missing={r.unfinished}/>
      <Transition label="Setup done, no log" total={r.setup} missing={r.inactive}/>
      <Transition label="Offer seen, no checkout" total={r.viewed} missing={r.no_checkout}/>
      <Transition label="Checkout created, no payment" total={r.checkout} missing={r.no_payment}/>
      <p>{r.errors} checkout errors · {r.cancelled} cancelled returns · {r.failed} failed returns</p>
      <p className="subtle">Offer views and checkout signals count accounts once per event since tracking started. A return from Yoco does not confirm a payment.</p>
    </div>
    <h3>Verified payments in this period</h3>
    <p className="subtle">By payment date, including people who joined earlier. The source filter uses their signup referral.</p>
    <dl className="owner-key-values">
      <div><dt>First purchases</dt><dd>{r.transactions.first}</dd></div>
      <div><dt>Additional payments</dt><dd>{r.transactions.renewals}</dd></div>
    </dl>
  </>;
}
