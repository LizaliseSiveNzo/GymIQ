import {useState} from 'react';
import {supabase} from '../../lib/supabaseClient.js';
import {cashResult,forecast,scenarioDefaults} from '../../lib/ownerProfit.js';
import './profitCalculator.css';

const zar=new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR',minimumFractionDigits:2});
const money=n=>zar.format(n);
const date=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-ZA',{day:'numeric',month:'short',timeZone:'Africa/Johannesburg'});
const pct=n=>n==null?'—':n.toFixed(1)+'%';
const settingsFields=[
  ['fixed_zar','Fixed costs per 30 days (R)',0,999999999,.01,true],
  ['fee_pct','Payment fee (%)',0,100,.01],
  ['zar_per_usd','Rand per US dollar',.0001,1000,.0001],
];
const scenarioFields=[
  ['users','Active users',0,10000000,1],['price','Price per month (R)',0,100000,.01],
  ['minutes','Live minutes per payer',0,20,.1],['live','Live cost per minute (R)',0,1000,.001],
  ['other','Other AI per payer (R)',0,100000,.01],['buffer','AI buffer (%)',0,500,.01],
  ['fee','Payment fee (%)',0,100,.01],['fixed','Fixed costs (R)',0,999999999,.01,true],
];
function Fields({fields,values,onEdit,disabled}){
  return <div className="pc-fields">{fields.map(([id,label,min,max,step,optional])=>
    <label key={id}>{label}<input type="number" disabled={disabled} min={min} max={max} step={step}
      required={!optional} inputMode={step===1?'numeric':'decimal'} value={values[id]??''}
      placeholder={optional?'Not entered':undefined} onChange={e=>onEdit(id,e.target.value)}/></label>
  )}</div>;
}

function numeric(fields,values){
  const result={};
  for(const [id,,min,max,step,optional] of fields){
    const value=values[id];
    if(value==null||value===''){
      if(!optional)return null;
      result[id]=null;
    }else{
      const n=Number(value);
      if(!Number.isFinite(n)||n<min||n>max||Math.abs(n/step-Math.round(n/step))>.0001)return null;
      result[id]=n;
    }
  }
  return result;
}

function Scenarios({data,settings}){
  const [edits,setEdits]=useState({});
  const values={...scenarioDefaults(data,settings),...edits};
  const valid=numeric(scenarioFields,values);
  const model=valid&&forecast(valid);
  function edit(key,value){setEdits(prev=>({...prev,[key]:value}));}
  return <details>
    <summary>What if more users subscribe?</summary>
    <p className="subtle">30-day projection for monthly plans. Try different conversion rates without changing your prices or saved costs.</p>
    <div className="pc-actions">
      <button className="btn btn-secondary" onClick={()=>setEdits({})}>Reset to current</button>
      {[100,1000].map(n=><button key={n} className="btn btn-secondary" onClick={()=>edit('users',n)}>{n.toLocaleString('en-ZA')} users</button>)}
    </div>
    <Fields fields={scenarioFields} values={values} onEdit={edit}/>
    {model?<><p className="subtle">Budget <b>{money(model.ai)}</b> for AI per subscriber. Each payment leaves <b>{money(model.unit)}</b> before fixed costs.
      {valid.fixed==null?' Enter fixed costs to see break-even.':model.breakEven==null?' There is no positive contribution per sale.':
        ' Break-even takes '+model.breakEven+' subscribers'+(valid.users?' ('+pct(model.breakEven/valid.users*100)+').':'.')}</p>
      <table><thead><tr><th>Rate</th><th>Paying</th><th>Revenue</th><th>AI</th><th>{valid.fixed==null?'Before fixed costs':'Est. profit'}</th></tr></thead>
        <tbody>{model.rows.map(row=><tr key={row.rate}>
          <td>{row.rate}%</td><td>{row.paying}</td><td>{money(row.revenue)}</td><td>{money(row.ai)}</td>
          <td className={row.net<0?'pc-loss':''}>{money(row.net)}</td>
        </tr>)}</tbody></table>
      <p className="subtle">Subscribers round to whole people. The projection includes payment fees and rounds the buffered AI budget up to a whole rand per payer. Live defaults to {data.profit.customer_seconds&&data.profit.customer_live.input_text!=null?
        'recent customer usage divided by '+(data.profit.customer_seconds/60).toFixed(1)+' reserved minutes, including unused time':'the December sample when recent usage is unavailable'}. Other AI defaults to the December planning estimate. Both scale with your exchange rate until edited. No refunds or separate owner usage are assumed.</p>
    </>:<p role="alert">Check the amounts above. Live minutes must be between 0 and 20.</p>}
  </details>;
}

export default function ProfitCalculator({data,onRefresh}){
  const [draft,setDraft]=useState(null),[saved,setSaved]=useState(null);
  const [saving,setSaving]=useState(false),[message,setMessage]=useState('');
  if(!data.profit?.settings||!data.profit?.usage)return <p role="status">Profit data unavailable. Refresh to try again.</p>;
  const {summary,profit}=data;
  const settings=saved?.version>profit.settings.version?saved:profit.settings;
  const values=draft??settings;
  const preview=numeric(settingsFields,values);
  const result=cashResult(data,preview??settings);
  const {live,photo}=profit.usage;
  const stale=draft&&draft.version!==settings.version;
  async function save(e){
    e.preventDefault();
    if(!preview||saving||stale)return;
    setSaving(true);
    try{
      const {data:updated,error}=await supabase.rpc('save_owner_profit_settings',{
        p_version:values.version,p_fixed:preview.fixed_zar,p_fx:preview.zar_per_usd,p_fee:preview.fee_pct,
      });
      if(error||!updated){
        if(error?.code==='P0002'){setMessage('Costs changed elsewhere. Reset to load the latest values.');onRefresh();return;}
        throw error;
      }
      setSaved(updated);setDraft(null);setMessage('Saved for the owner dashboard.');onRefresh();
    }catch{setMessage('Could not save your costs. Check your connection and try again.');}
    finally{setSaving(false);}
  }
  return <section className="mf-card profit-calculator" aria-label="Profit calculator">
    <div className="owner-section-heading"><h2>Profit calculator</h2><span className="owner-eyebrow">LAST 30 DAYS</span></div>
    <div className="pc-grid">
      <div className="pc-total">
        <span>{result.fixed==null?'Before fixed costs':'Estimated profit'}{draft&&preview?' · Unsaved':''}</span>
        <strong>{money(result.net)}</strong>
        <small>{date(profit.from)} – {date(profit.through)} · SAST{result.margin!=null?' · '+pct(result.margin)+' margin':''}</small>
        {result.fixed==null&&<small>Enter fixed costs below to see estimated profit.</small>}
      </div>
      <dl className="pc-ledger">
        <div><dt>Payments ({profit.charges})</dt><dd>{money(result.gross)}</dd></div>
        <div><dt>Refunds</dt><dd>{money(result.refunds)}</dd></div>
        <div><dt>Payment fees · est.</dt><dd>{money(result.fees)}</dd></div>
        <div><dt>AI usage · est.</dt><dd>{money(result.aiTotal)}</dd></div>
        <div><dt>Fixed costs</dt><dd>{result.fixed==null?'Not entered':money(result.fixed)}</dd></div>
      </dl>
    </div>
    <p className="subtle">{summary.active_30d} active in 30 days · {summary.paying_members} paying out of {summary.total_users} customers ({pct(result.conversion)}). Updates every minute while open.</p>
    <details>
      <summary>Fixed costs, fees &amp; exchange rate</summary>
      <form onSubmit={save}>
        <p className="subtle">Include hosting, team and other recurring bills for 30 days. Leave blank if unknown. Enter 0 only if there are no fixed costs. The fee and exchange rate are editable estimates.</p>
        <Fields fields={settingsFields} values={values} disabled={saving} onEdit={(key,value)=>{setDraft({...values,[key]:value});setMessage('');}}/>
        <div className="pc-actions"><button className="btn btn-primary" disabled={saving||!draft||!preview||stale}>{saving?'Saving…':'Save costs'}</button>
          <button type="button" className="btn btn-secondary" disabled={saving} onClick={()=>{setDraft(null);setMessage('');}}>Reset</button></div>
        <p role="status">{stale?'Saved settings changed. Reset to load them.':!preview?'Check your amounts. Showing saved estimates.':message}</p>
      </form>
    </details>
    <details>
      <summary>AI breakdown &amp; calculation notes</summary>
      <dl className="pc-ledger">{result.ai.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{money(value)}</dd></div>)}</dl>
      <p className="subtle">Cash received for all plan lengths less successful refunds, estimated fees on gross receipts, AI and any entered costs. Test payments are excluded. This is a pre-tax cash estimate. Annual payments count in full when received.</p>
      <p className="subtle">AI includes owner and test usage. {live.incomplete} of {live.turns} Live turns flagged partial. {photo.unknown} of {photo.scans} scans lack token totals. Unmetered tools and shared feed generation can add costs. Check provider invoices for final figures.</p>
      <p className="subtle">Live and photos use recorded tokens. Chat and reviews assume 90% input at peak rates. Speech assumes 7.3 characters per second. Searches count attempts. Photo and speech rates double for usage from 1 Jan 2027 UTC.</p>
    </details>
    <Scenarios data={data} settings={preview??settings}/>
  </section>;
}
