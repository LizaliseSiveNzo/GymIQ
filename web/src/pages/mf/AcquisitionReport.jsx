import {useEffect, useState} from 'react';
import {EntryReport,AccountReport} from './ConversionBreakdown.jsx';
import {referralLink} from '../../lib/referrals.js';
import {supabase} from '../../lib/supabaseClient.js';

const visits = [
  ['landing','All landing pages'], ['demo','Tried demo'], ['result','Got a demo result'],
  ['install','Android download tap'], ['cta','Signup tap'], ['register','Opened registration'],
  ['submit','Submitted email form'], ['failed','Registration error'], ['google','Started Google sign-in'],
];
const outcomes = [
  ['accounts','Accounts created'], ['confirmed','Email confirmed'], ['setup','Finished setup'],
  ['activated','Logged a workout or food'], ['viewed','Saw Premium offer'], ['tapped','Tapped Pay'],
  ['checkout','Created live checkout'], ['paid','Paid at least once'], ['renewed','Paid again'],
];

function Steps({items, counts}) {
  return <dl className="owner-key-values">{items.map(([id,label]) =>
    <div key={id}><dt>{label}</dt><dd>{Number(counts[id] || 0).toLocaleString('en-ZA')}</dd></div>
  )}</dl>;
}

function Campaigns({campaigns}) {
  const [code,setCode] = useState('');
  const [spend,setSpend] = useState({});
  const valid = /^[a-z0-9][a-z0-9_-]{0,57}$/.test(code);
  const adLink = valid ? referralLink('meta_'+code)+'&utm_source=meta&utm_medium=paid_social&utm_campaign='+code : '';
  return <details>
    <summary>Compare Meta ads and create a tagged link</summary>
    <p className="subtle">Use one short code per ad. Enter the spend for this reporting period to estimate cost per confirmed account. Spend stays on this screen.</p>
    {campaigns.map(({source,accounts,confirmed,setup,activated,checkout,paid})=>{
      const amount = Number(spend[source]);
      return <div key={source} style={{marginBottom:16,overflowWrap:'anywhere'}}>
        <strong>{source}</strong>
        <p>{accounts} created · {confirmed} confirmed · {setup} finished setup</p>
        <p>{activated} logged · {checkout} reached checkout · {paid} paid</p>
        {amount>0 && paid>0 && <p>R{(amount/paid).toFixed(2)} per paying account</p>}
        <label>Ad spend (R)
          <input className="input" type="number" min="0" step="0.01" value={spend[source]??''}
            onChange={e=>setSpend({...spend,[source]:e.target.value})}/>
        </label>
        {amount>0 && confirmed>0 && <p>R{(amount/confirmed).toFixed(2)} per confirmed account</p>}
      </div>;
    })}
    <label>New ad code
      <input className="input" placeholder="coach_video_01" value={code} maxLength={58} onChange={e=>setCode(e.target.value.toLowerCase().trim())}/>
    </label>
    {valid ? <label>Website link for this ad
      <textarea className="input" rows={4} readOnly onFocus={e=>e.target.select()} value={adLink}/>
    </label> : code && <p>Start with a letter or number. Use letters, numbers, underscores or hyphens.</p>}
  </details>;
}

export default function AcquisitionReport({refresh}) {
  const [period,setPeriod] = useState('week');
  const [channel,setChannel] = useState('all');
  const [result,setResult] = useState(null);
  useEffect(() => {
    let active = true;
    setResult(null);
    async function load() {
      try {
        const {data,error} = await supabase.rpc('owner_acquisition',{p_period:period,p_channel:channel});
        if (active) setResult(error || !data ? false : data);
      } catch { if (active) setResult(false); }
    }
    load();
    return () => {active=false;};
  },[period,channel,refresh]);
  return <section className="mf-card">
    <h2>From visit to membership</h2>
    <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
      <select className="input" aria-label="Signup period in South African time" value={period} onChange={e=>setPeriod(e.target.value)}>
        <option value="today">Today</option><option value="yesterday">Yesterday</option>
        <option value="week">Last 7 days</option><option value="month">Last 30 days</option>
      </select>
      <select className="input" aria-label="Traffic source" value={channel} onChange={e=>setChannel(e.target.value)}>
        <option value="all">All sources</option><option value="meta_ads">Tagged Meta ads</option>
        <option value="facebook">Facebook</option><option value="instagram">Instagram</option>
        <option value="google">Google</option><option value="referral">Other referrals</option>
        <option value="direct">Direct or untagged</option>
      </select>
    </div>
    {result ? <>
      <EntryReport visits={result.visits}/>
      <details><summary>All website activity</summary>
      <p className="subtle">Estimated tabs per step per day, SAST. Includes repeat visits in new tabs. Steps can overlap or be skipped.</p>
      <Steps items={visits} counts={result.visits}/></details>
      <h3>People who joined in this period</h3>
      <p className="subtle">Progress to date, including later activity. Excludes team and test accounts. Signup source uses the first saved referral. Visits and accounts are counted separately.</p>
      <Steps items={outcomes} counts={result}/>
      <AccountReport result={result}/>
      {result.campaigns && ['all','meta_ads'].includes(channel) && <Campaigns key={period+channel} campaigns={result.campaigns}/>}
    </> : <p role="status">{result===false?'Signup report unavailable. Try Refresh.':'Loading signup report…'}</p>}
  </section>;
}
