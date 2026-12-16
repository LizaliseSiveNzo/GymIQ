import {useEffect,useState} from 'react';
import {supabase} from '../../lib/supabaseClient.js';
import {features,rankFeatures} from '../../lib/featureResearch.js';
import './featureReport.css';

const metrics={frequent:'5+ of last 7 days',daily:'Every day',regular:'3+ weeks',users:'Most users'};
const fields=[['users','Users'],['frequent','5+ of 7'],['daily','7 of 7'],['regular','3+ weeks'],['user_days','User-days']];
const date=day=>new Date(day+'T12:00:00Z').toLocaleDateString('en-ZA',{day:'numeric',month:'short',timeZone:'Africa/Johannesburg'});

export function ResearchResults({report}){
  const [metric,sort]=useState('frequent');
  const [scope,show]=useState('all');
  const rows=rankFeatures(report.features,metric).filter(r=>scope==='all'||r.feature.startsWith('view_')===(scope==='views'));
  const leaders=rows.filter(r=>r[metric]>0).slice(0,3);
  return <>
    <p className="subtle">{date(report.from)} – {date(report.through)} · 28 complete days · South African time</p>
    <p><strong>{report.active}</strong> participants used a measured free feature. {report.participants} accounts have opted in.</p>
    <div className="fr-filters">
      <label>Rank by<select className="input" value={metric} onChange={e=>sort(e.target.value)}>
        {Object.entries(metrics).map(([k,v])=><option key={k} value={k}>{v}</option>)}
      </select></label>
      <label>Include<select className="input" value={scope} onChange={e=>show(e.target.value)}>
        <option value="all">All features</option><option value="actions">Actions</option><option value="views">Screen views</option>
      </select></label>
    </div>
    {leaders.length>0?<ol className="fr-top">{leaders.map((row,i)=><li key={row.feature}>
      <span>{i+1} · {row.feature.startsWith('view_')?'VIEW':'ACTION'}</span>
      <strong>{features[row.feature]}</strong>
      <div><b>{row[metric]}</b> {row[metric]===1?'user':'users'}</div>
      <meter aria-label={features[row.feature]} min="0" max={Math.max(1,report.active)} value={row[metric]}/>
    </li>)}</ol>:<p role="status">{rows.length?'No feature has repeat use at this frequency yet.':'Waiting for five participants to use the same feature. Only qualifying features appear here.'}</p>}
    {rows.length>0&&<div className="fr-table" tabIndex={0} role="region" aria-label="Feature comparison">
      <table><thead><tr><th scope="col">Feature</th>{fields.map(([key,label])=><th key={key} scope="col" aria-sort={key===metric?'descending':undefined}>{label}</th>)}</tr></thead>
      <tbody>{rows.map(row=><tr key={row.feature}><th scope="row">{features[row.feature]}<small>{row.feature.startsWith('view_')?'View':'Action'}</small></th>
        {fields.map(([key])=><td className={metric===key?'fr-selected':''} key={key}>{row[key]}</td>)}</tr>)}</tbody></table>
    </div>}
    <details><summary>How to read these numbers</summary>
      <p>Each opted-in free account counts once per feature per day. Views require 8 continuous seconds on a visible screen. Actions count uses such as a saved food entry or a timer start. Quick Command can count toward both Quick Command and food logging.</p>
      <p>5+ of 7 and 7 of 7 count people in the last seven complete days. 3+ weeks means use in at least three of the last four seven-day periods. User-days add up each person’s distinct days of use. Ties favour repeat use, then reach.</p>
      <p>Only features used by five or more people appear. Owner and test accounts are excluded. Offline activity may be missing. Early results reflect volunteers and time since launch. Frequent use alone cannot tell you who would pay.</p>
    </details>
  </>;
}

export default function FeatureReport({refresh}){
  const [report,setReport]=useState(null);
  useEffect(()=>{
    let active=true;
    async function load(){
      try{
        const {data,error}=await supabase.rpc('owner_feature_report');
        if(error||!Array.isArray(data?.features))throw Error();
        if(active)setReport(data);
      }catch{if(active)setReport(false);}
    }
    void load();
    return ()=>{active=false;};
  },[refresh]);
  return <section className="mf-card feature-report">
    <span className="owner-eyebrow">FREE PLAN · OPTIONAL RESEARCH</span>
    <h2>Which features bring people back?</h2>
    {report?<ResearchResults report={report}/>:<p role="status">{report===false?'Feature report unavailable. Use Refresh to try again.':'Loading free feature use…'}</p>}
  </section>;
}
