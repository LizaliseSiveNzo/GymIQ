import CoachMonth from './CoachMonth.jsx';
import {useEffect,useRef,useState} from 'react';
import {supabase,storedSession} from '../../lib/supabaseClient.js';
import {hasAiConsent} from '../../lib/aiConsent.js';
import {reviewPayload} from '../../lib/callReview.js';
import {nextMode,rates,usd} from '../../lib/liveCallStats.js';
import './liveCallReport.css';

const number=n=>n.toLocaleString('en-US');
const money=n=>'$'+n.toFixed(4);
const clock=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
const label={input_text:'Text in',input_audio:'Mic audio',input_video:'Camera',output_text:'Text out',output_audio:'Coach audio'};
const name=mode=>mode==='focused'?'Focused':'Standard';
const latency=ms=>ms==null?'—':(ms/1000).toFixed(2)+'s';

export default function LiveCallReport({report:r,onClose,error}){
 const ref=useRef(null);
 const [saving,setSaving]=useState(false);
 const [saved,setSaved]=useState(false);
 const [message,setMessage]=useState('');
 async function review(remove=false){
   if(saving||storedSession()?.user?.id!==r.user)return;
   if(!remove&&!hasAiConsent('liveAudio')){setMessage('AI sharing is off. Review not saved.');return;}
   if(remove&&!window.confirm('Delete your saved Live Coach review?'))return;
   setSaving(true);setMessage('');
   try{
     const body=remove?{action:'delete_review',live_pilot_version:1}:reviewPayload(r);
     const {data,error}=await supabase.functions.invoke('gymiq-live',{body,timeout:15000});
     if(error||!(remove?data?.deleted:data?.saved))throw Error();
     setSaved(!remove);setMessage(remove?'Review deleted.':'Saved for review. You can close this summary.');
   }catch{setMessage(remove?'Could not confirm deletion. Try again.':'Save not confirmed. Keep this open and retry.');}
   finally{setSaving(false);}
 }
 const [standard,setStandard]=useState(false);
 useEffect(()=>{
   const node=ref.current;
   node.showModal();
   return ()=>node.close();
 },[]);
 const perReport=r.reported?r.input/r.reported:0;
 const relative=r.prior?.input&&r.reported?100*(perReport*r.prior.reported/r.prior.input-1):null;
 const done=()=>{if(saving)return;nextMode(r.user,standard);onClose();};
 return <dialog ref={ref} className="lcr" aria-labelledby="lcr-heading" onCancel={e=>{e.preventDefault();done();}}>
   <header><span>GYMIQ LIVE{r.trace?' · OWNER TEST':''}</span><button type="button" aria-label="Close call report" onClick={done}>×</button></header>
   <div className="lcr-body">
    <h2 id="lcr-heading">Call summary</h2>
    <p>{clock(r.duration)} connected{r.trace?' · '+name(r.mode)+' context · '+r.reported+' usage reports':''}</p>
    {error&&<p role="alert">{error.message}</p>}
    {r.trace&&<><div className="lcr-totals">
      <div>Estimated USD<b>{r.reported?money(r.cost):'—'}</b></div>
      <div>Reply delay<b>{latency(r.delay)}</b></div>
    </div>
    <p>{!r.reported?'No usage received. Cost unknown.':r.partial?'Partial estimate. Some usage is missing or unclassified.':'Estimated using published Gemini 3.8 Live rates.'} {r.renewals} scheduled renewals · {r.drops} connection drops</p></>}
    {r.mode==='focused'&&<CoachMonth user={r.user}/>}
    {r.trace&&<section className="lcr-review">
      <details>
        <summary>Review transcript and lookups</summary>
        {!r.trace.events.some(e=>e.kind==='user'||e.kind==='coach')&&<p>No speech transcript received.</p>}
        {r.trace.events.map((e,i)=><div className="lcr-row" key={i}>
          <b>{clock(e.ms)} · {{user:'You',coach:'Coach',lookup:'Lookup',event:'Call'}[e.kind]}</b>
          <div>{e.text}</div>
        </div>)}
      </details>
      <p>Save this call’s automatic transcript and lookup details privately in GymIQ for troubleshooting. No audio or video. Replaces your previous review and stays until deleted or replaced.</p>
      <button type="button" disabled={saving||saved} onClick={()=>review()}>{saved?'Saved':saving?'Working…':'Save for review'}</button>
      {message&&<p role="status">{message}</p>}
      <button type="button" className="lcr-remove" disabled={saving} onClick={()=>review(true)}>Delete saved review</button>
    </section>}
    {r.reported>0&&<table><thead><tr><th>Activity</th><th>Tokens</th><th>Est. USD</th></tr></thead>
      <tbody>{Object.entries(label).map(([key,title])=><tr key={key}><td>{title}</td><td>{number(r.counts[key])}</td><td>{money(rates[key]*r.counts[key]/1e6)}</td></tr>)}</tbody></table>}
    {r.prior&&<p className="lcr-prior">Previous · {name(r.prior.mode)} · {clock(r.prior.duration)}<br/>{number(r.prior.input)} text in · {money(r.prior.cost)} {r.prior.partial?'(partial)':''} · {latency(r.prior.delay)} delay
      {relative!=null&&<><br/>{Math.abs(relative).toFixed(1)}% {relative>0?'more':'less'} text input per report than the previous call.</>}</p>}
    {r.trace&&<><details><summary>Turn details and context</summary>
      <p>Setup · {number(r.instructionChars)} instruction characters and {number(r.toolChars)} tool characters. Lookups below show reply sizes in characters, not tokens.</p>
      <p>Median estimated delay from the last detected speech to the first scheduled audio across {r.waits.length} replies.</p>
      {r.rows.map((row,i)=><div className="lcr-row" key={i}><b>{clock(row.time)}</b> · {row.counts?number(row.counts.input_text)+' in / '+number(row.counts.output_text)+' out · '+money(usd(row.counts)):'No usage'}{row.partial?' *':''}
        {row.counts&&r.rows[i-1]?.counts&&<div>Input change · {number(row.counts.input_text-r.rows[i-1].counts.input_text)}</div>}
        {row.tools.map((t,j)=><div key={j}>{t.name} · {number(t.chars)} chars</div>)}</div>)}
      <p>Text tokens in / out and estimated cost for all media. * Partial report.</p>
      {r.lookups.map((t,i)=><div className="lcr-row" key={i}>Unreported · {t.name} · {number(t.chars)} chars</div>)}
    </details>
    <label><input type="checkbox" checked={standard} onChange={e=>setStandard(e.target.checked)}/>Compare with standard context on the next call</label>
    <p>Repeat the same questions in this tab. The standard test sends the full catalogues and can cost more. Both tests use five-minute windows.</p></>}
   </div>
   <footer><button type="button" onClick={done}>Done</button></footer>
 </dialog>;
}
