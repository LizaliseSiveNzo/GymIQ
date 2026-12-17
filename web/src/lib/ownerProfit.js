import {usd} from './liveCallStats.js';

// Prices in USD. The SQL meter applies the January 2027 doubling to the
// individual scan/speech records, never to an entire straddling window.
export function aiEstimate({live,photo,speech,chat_tokens,review_tokens,searches},fx){
  const chars=speech.weighted_chars??0;
  const costs={
    'Live Coach':usd(live),
    'Chat & reviews':((chat_tokens??0)+(review_tokens??0))*.39/1e6,
    'Photo scans':(photo.weighted_input*.75+photo.weighted_output*3.75)/1e6,
    'Read-aloud':chars/4*.5/1e6+chars/7.3*.000225,
    'Insight searches':searches*.00075,
  };
  return Object.entries(costs).map(([label,value])=>[label,value*fx]);
}

export function cashResult({summary,profit},settings){
  const {fixed_zar,zar_per_usd,fee_pct}=settings;
  const ai=aiEstimate(profit.usage,zar_per_usd);
  const fees=Math.round(summary.revenue_30d_cents*fee_pct/100);
  const aiCents=Math.round(ai.reduce((sum,[,cost])=>sum+cost,0)*100);
  const net=summary.revenue_30d_cents-profit.refund_cents-fees-aiCents-Math.round(fixed_zar*100);
  return {
    gross:summary.revenue_30d_cents/100, refunds:profit.refund_cents/100, fees:fees/100,
    ai, aiTotal:aiCents/100, net:net/100, fixed:fixed_zar,
    margin:fixed_zar!=null&&summary.revenue_30d_cents>profit.refund_cents
      ?net*100/(summary.revenue_30d_cents-profit.refund_cents):null,
    conversion:summary.total_users?summary.paying_members*100/summary.total_users:null,
  };
}

export function scenarioDefaults({summary,profit},settings){
  const perMinute=profit.customer_seconds?usd(profit.customer_live)*60/profit.customer_seconds:0;
  return {
    users:summary.active_30d,price:100,minutes:20,buffer:25,
    live:Number(((perMinute||.925/18)*settings.zar_per_usd).toFixed(3)),
    other:Number((6.69*settings.zar_per_usd/18).toFixed(2)),
    fee:settings.fee_pct, fixed:settings.fixed_zar,
  };
}

export function forecast({users,price,minutes,live,other,buffer,fee,fixed}){
  const ai=Math.ceil((minutes*live+other)*(1+buffer/100));
  const unit=Math.round(price*100)-Math.round(price*fee)-ai*100;
  const costs=Math.round(fixed*100);
  return {
    ai,unit:unit/100,
    breakEven:fixed==null||unit<=0?null:Math.ceil(costs/unit),
    rows:[2,5,10,15,20].map(rate=>{
      const paying=Math.round(users*rate/100);
      return {rate,paying,revenue:paying*price,ai:paying*ai,net:(unit*paying-costs)/100};
    }),
  };
}
