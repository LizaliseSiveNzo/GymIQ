import {describe,it,expect,vi} from 'vitest';
import {withInsightLease} from '../../../../supabase/functions/_shared/insightLease.js';

describe('shared Insight search lease',()=>{
 it('lets a second request use the first result without another search',async()=>{
  let locked=false,cache=null,finish;
  const db={rpc:vi.fn(async name=>{if(name==='claim_insight_search'){if(locked)return {data:false};locked=true;return {data:true}}locked=false;return {data:null}})};
  const search=vi.fn(()=>new Promise(resolve=>{finish=()=>{cache='videos';resolve(cache)}}));
  const first=withInsightLease(db,'exercise:1',async()=>cache,search);
  await vi.waitFor(()=>expect(finish).toBeTypeOf('function'));
  const second=withInsightLease(db,'exercise:1',async()=>cache,search,async()=>{finish()});
  expect(await Promise.all([first,second])).toEqual(['videos','videos']);
  expect(search).toHaveBeenCalledTimes(1);
 });
 it('rechecks the cache after acquiring the lease',async()=>{
  const db={rpc:vi.fn(async()=>({data:true}))},search=vi.fn();
  expect(await withInsightLease(db,'food:1',async()=>'cached',search)).toBe('cached');
  expect(search).not.toHaveBeenCalled();expect(db.rpc).toHaveBeenCalledTimes(2);
 });
 it('releases its lease when a search fails',async()=>{
  const db={rpc:vi.fn(async()=>({data:true}))};
  await expect(withInsightLease(db,'food:1',async()=>null,async()=>{throw Error('failed')})).rejects.toThrow('failed');
  expect(db.rpc.mock.calls[1][0]).toBe('release_insight_search');
 });
 it('does not search if the lease cannot be acquired',async()=>{
  const db={rpc:vi.fn(async()=>({data:false}))},search=vi.fn();
  await expect(withInsightLease(db,'food:1',async()=>null,search,async()=>{})).rejects.toThrow('search pending');
  expect(search).not.toHaveBeenCalled();
 });
});
