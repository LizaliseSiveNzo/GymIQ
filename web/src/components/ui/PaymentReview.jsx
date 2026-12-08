import {useState} from 'react';
import {supabase} from '../../lib/supabaseClient.js';

const money=cents=>new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(Number(cents||0)/100);
const date=value=>value?new Date(value).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg',dateStyle:'medium',timeStyle:'short'}):'—';
async function invoke(body){
 const {data,error}=await supabase.functions.invoke('owner-dashboard',{body});
 if(error){let message;try{message=(await error.context?.json())?.error;}catch{/* generic */}throw Error(message||'Could not load payment review.');}
 if(data?.error)throw Error(data.error);return data;
}
export default function PaymentReview(){
 const [open,setOpen]=useState(false),[data,setData]=useState(null),[reference,setReference]=useState(''),[provider,setProvider]=useState(null),[webhooks,setWebhooks]=useState(null),[note,setNote]=useState(''),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 async function load(checkout=''){
  setBusy(true);setError('');setMessage('');setProvider(null);
  try{const result=await invoke({action:'payment_review',...(checkout?{checkout}: {})});setData(result);if(checkout)setReference(checkout);}
  catch(e){setError(e.message);}finally{setBusy(false);}
 }
 async function check(){setBusy(true);setError('');setMessage('');setProvider(null);try{const result=await invoke({action:'payment_check',checkout:reference.trim()});setProvider(result.provider);await load(reference.trim());setProvider(result.provider);}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function saveNote(e){e.preventDefault();setBusy(true);setError('');setMessage('');try{await invoke({action:'payment_note',checkout:data.selected.checkout_id,note});setNote('');await load(data.selected.checkout_id);setMessage('Review note saved. Payment and access were not changed.');}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function checkWebhooks(){setBusy(true);setError('');try{setWebhooks(await invoke({action:'payment_webhook_check'}));}catch(e){setError(e.message);}finally{setBusy(false);}}
 return <section className="mf-card"><div className="owner-section-heading"><h2>Payment review</h2><button className="btn btn-secondary" disabled={busy} onClick={()=>{const next=!open;setOpen(next);if(next)void load();}}>{open?'Close':'Open review'}</button></div>
 {open&&<><p className="subtle">Compare checkout references with Yoco’s payout export each day. A pending checkout may have been abandoned; it is not proof of payment. Refunds need a manual access decision.</p>
 <button type="button" className="btn btn-ghost" disabled={busy} onClick={checkWebhooks}>Check Yoco notifications</button>{webhooks&&<p role="status">{webhooks.status==='found'?`Live notification events: ${Object.entries(webhooks.events).map(([name,enabled])=>`${name}: ${enabled?'enabled':'missing'}`).join(' · ')}`:webhooks.status==='missing'?'No matching live notification endpoint was found. Check Yoco settings.':'Could not determine notification coverage. Check Yoco settings.'} Event settings do not verify delivery or the signing secret.</p>}
 {error&&<p role="alert" className="inline-error">{error}</p>}{message&&<p role="status">{message}</p>}
 <form onSubmit={e=>{e.preventDefault();void load(reference.trim());}}><label>Yoco checkout reference<input value={reference} maxLength={200} onChange={e=>setReference(e.target.value)} required placeholder="ch_…"/></label><button className="btn btn-secondary" disabled={busy}>Find in GymIQ</button></form>
 {data?.selected&&<div className="log-sync-confirm"><p><strong>{data.selected.name||data.selected.email||'Customer'}</strong> · {data.selected.email} · {money(data.selected.amount)} · {data.selected.mode}</p><p>Checkout: {data.selected.checkout_id}<br/>GymIQ: {data.selected.paid_at?`Payment recorded ${date(data.selected.paid_at)}`:'No payment confirmation recorded'}</p><button type="button" className="btn btn-secondary" disabled={busy} onClick={check}>Check status with Yoco</button>{provider&&<p role="status">Yoco checkout status: <strong>{provider.status}</strong>{provider.payment_id&&<> · payment {provider.payment_id}</>}. This check does not confirm payout or refund status and does not change access.</p>}
 <form onSubmit={saveNote}><label>Review note<input value={note} minLength={3} maxLength={500} onChange={e=>setNote(e.target.value)} placeholder="e.g. Compared payout export; support case 123" required/></label><button className="btn btn-secondary" disabled={busy}>Save review note</button></form>{data.notes?.length>0&&<details><summary>Review notes · {data.notes.length}</summary>{data.notes.map((n,i)=><p key={i}>{date(n.created_at)} · {n.note}</p>)}</details>}</div>}
 {data&&!data.selected&&reference&&<p className="subtle">No matching GymIQ checkout selected. Check the reference against Yoco and contact support if it is missing.</p>}
 {data&&<><details><summary>Unconfirmed live checkouts · {data.pending_count}</summary><p className="subtle">Showing the latest 100. These can include cancelled or abandoned checkouts.</p>{data.pending.map(p=><div className="nutrition-log" key={p.checkout_id}><span>{date(p.created_at)} · {p.name||p.email||'Customer'} · {money(p.amount)}<br/>{p.checkout_id}</span><button className="btn btn-ghost" disabled={busy} onClick={()=>load(p.checkout_id)}>Review</button></div>)}</details><details><summary>Refund notifications · {data.refunds.length}{data.refunds.length===100?'+':''}</summary><p className="subtle">Showing the latest 100 received after this feature was enabled. Check Yoco for older or missing notifications.</p>{data.refunds.map(r=><div className="nutrition-log" key={r.event_id}><span>{date(r.received_at)} · {r.name||r.email||'Customer'} · {money(r.amount)} · {r.event_type==='refund.succeeded'?'Refund succeeded':'Refund failed'}<br/>{r.checkout_id} · {r.mode}</span><button className="btn btn-ghost" disabled={busy} onClick={()=>load(r.checkout_id)}>Review</button></div>)}</details></>}
 </>}
 </section>;
}
