import {describe,it,expect} from 'vitest';
import {cashResult,forecast,scenarioDefaults} from './ownerProfit.js';

const settings={fixed_zar:null,fee_pct:6,zar_per_usd:18};
const usage={
  live:{input_text:0,input_audio:0,input_video:0,output_text:0,output_audio:1000000},
  speech:{weighted_chars:7300},photo:{weighted_input:1000000,weighted_output:1000000},
  chat_tokens:800000,review_tokens:200000,searches:1000,
};
const data={
  summary:{total_users:100,paying_members:8,active_30d:60,revenue_30d_cents:50000},
  profit:{usage,refund_cents:5000,customer_seconds:0,customer_live:{}},
};

describe('owner profit report',()=>{
  it('uses the entire measured AI bill and fees on gross receipts',()=>{
    const r=cashResult(data,settings);
    expect(r.conversion).toBe(8);
    expect(r.ai[0][1]).toBe(216);
    expect(r.aiTotal).toBe(321.59);
    expect(r.net).toBe(98.41);
    expect(r.fixed).toBeNull();
    expect(r.margin).toBeNull();
  });
  it('distinguishes omitted costs from zero and handles losses',()=>{
    expect(cashResult(data,{...settings,fixed_zar:0}).margin).toBeCloseTo(21.87,2);
    expect(cashResult(data,{...settings,fixed_zar:100}).net).toBe(-1.59);
    const empty=cashResult({...data,summary:{...data.summary,total_users:0,revenue_30d_cents:0}},{...settings,fixed_zar:0});
    expect(empty.conversion).toBeNull();
    expect(empty.margin).toBeNull();
    expect(empty.net).toBe(-371.59);
  });
  it('keeps the previous scenario model separate from real figures',()=>{
    const defaults=scenarioDefaults(data,settings);
    expect(defaults.users).toBe(60);
    expect(forecast(defaults)).toMatchObject({ai:32,unit:62,breakEven:null});
    const result=forecast({...defaults,users:1000,fixed:1200});
    expect(result.breakEven).toBe(20);
    expect(result.rows.map(row=>row.net)).toEqual([40,1900,5000,8100,11200]);
    expect(forecast({...defaults,price:20,fixed:1200}).breakEven).toBeNull();
  });
  it('updates projected minutes from customer usage and exchange rate',()=>{
    const latest={...data,profit:{...data.profit,customer_seconds:120,customer_live:usage.live}};
    expect(scenarioDefaults(latest,settings).live).toBe(108);
    expect(scenarioDefaults(latest,{...settings,zar_per_usd:20}).live).toBe(120);
  });
});
