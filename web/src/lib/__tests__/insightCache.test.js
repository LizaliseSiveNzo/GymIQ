import {describe,it,expect} from 'vitest';
import {cacheFresh} from '../../../../supabase/functions/_shared/insightCache.js';
describe('Insight cache lifetime',()=>{
 const now=Date.parse('2026-12-11T12:00:00Z');
 const row=(status,videos,age,sources=[])=>({status,videos,sources,updated_at:new Date(now-age).toISOString()});
 it('caches successful empty results briefly',()=>{expect(cacheFresh(row('complete',[],3599999),now)).toBe(true);expect(cacheFresh(row('complete',[],3600000),now)).toBe(false)});
 it('distinguishes partial or unavailable results and retries after a minute',()=>{for(const status of ['partial','unavailable']){expect(cacheFresh(row(status,[],59999),now)).toBe(true);expect(cacheFresh(row(status,[],60000),now)).toBe(false)}});
 it('keeps useful complete results for a week',()=>{expect(cacheFresh(row('complete',[{id:'one'}],86400000),now)).toBe(true);expect(cacheFresh(row('complete',[{id:'one'}],7*86400000),now)).toBe(false)});
});
