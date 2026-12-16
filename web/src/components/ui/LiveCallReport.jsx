import {useEffect,useRef,useState} from 'react';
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
 const [standard,setStandard]=useState(false);
 useEffect(()=>{
   const node=ref.current;
   node.showModal();
   return ()=>node.close();
 },[]);
 const perReport=r.reported?r.input/r.reported:0;
 const relative=r.prior?.input&&r.reported?100*(perReport*r.prior.reported/r.prior.input-1):null;
 const done=()=>{nextMode(r.user,standard);onClose();};
 return <dialog ref={ref} className="lcr" aria-labelledby="lcr-heading" onCancel={e=>{e.preventDefault();done();}}>
   <header><span>GYMIQ LIVE · OWNER TEST</span><button type="button" aria-label="Close call report" onClick={done}>×</button></header>
   <div className="lcr-body">
    <h2 id="lcr-heading">Call summary</h2>
    <p>{name(r.mode)} context · {clock(r.duration)} connected · {r.reported} usage reports</p>
    {error&&<p role="alert">{error.message}</p>}
    <div className="lcr-totals">
      <div>Estimated USD<b>{r.reported?money(r.cost):'—'}</b></div>
      <div>Reply delay<b>{latency(r.delay)}</b></div>
    </div>
    <p>{!r.reported?'No usage received. Cost unknown.':r.partial?'Partial estimate. Some usage is missing or unclassified.':'Estimated using published Gemini 3.8 Live rates.'} {r.renewals} scheduled renewals · {r.drops} connection drops</p>
    {r.reported>0&&<table><thead><tr><th>Activity</th><th>Tokens</th><th>Est. USD</th></tr></thead>
      <tbody>{Object.entries(label).map(([key,title])=><tr key={key}><td>{title}</td><td>{number(r.counts[key])}</td><td>{money(rates[key]*r.counts[key]/1e6)}</td></tr>)}</tbody></table>}
    {r.prior&&<p className="lcr-prior">Previous · {name(r.prior.mode)} · {clock(r.prior.duration)}<br/>{number(r.prior.input)} text in · {money(r.prior.cost)} {r.prior.partial?'(partial)':''} · {latency(r.prior.delay)} delay
      {relative!=null&&<><br/>{Math.abs(relative).toFixed(1)}% {relative>0?'more':'less'} text input per report than the previous call.</>}</p>}
    <details><summary>Turn details and context</summary>
      <p>Setup · {number(r.instructionChars)} instruction characters and {number(r.toolChars)} tool characters. Lookups below show reply sizes in characters, not tokens.</p>
      <p>Median estimated delay from the last detected speech to the first scheduled audio across {r.waits.length} replies.</p>
      {r.rows.map((row,i)=><div className="lcr-row" key={i}><b>{clock(row.time)}</b> · {row.counts?number(row.counts.input_text)+' in / '+number(row.counts.output_text)+' out · '+money(usd(row.counts)):'No usage'}{row.partial?' *':''}
        {row.counts&&r.rows[i-1]?.counts&&<div>Input change · {number(row.counts.input_text-r.rows[i-1].counts.input_text)}</div>}
        {row.tools.map((t,j)=><div key={j}>{t.name} · {number(t.chars)} chars</div>)}</div>)}
      <p>Text tokens in / out and estimated cost for all media. * Partial report.</p>
      {r.lookups.map((t,i)=><div className="lcr-row" key={i}>Unreported · {t.name} · {number(t.chars)} chars</div>)}
    </details>
    <label><input type="checkbox" checked={standard} onChange={e=>setStandard(e.target.checked)}/>Compare with standard context on the next call</label>
    <p>Repeat the same questions in this tab. The standard test sends the full catalogues and can cost more. Both tests use five-minute windows.</p>
   </div>
   <footer><button type="button" onClick={done}>Done</button></footer>
 </dialog>;
}
