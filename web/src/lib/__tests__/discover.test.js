import {describe,it,expect,vi} from 'vitest';
import {escapeHtml,sourceUrl,searchQueries,verifiedCandidates,selectStories,supportedStories,mergeFeedIds} from '../../../../supabase/functions/_shared/discover.js';
import {buildDiscover} from '../../../../supabase/functions/_shared/discoverPipeline.js';
describe('Discover source and model-output boundaries',()=>{
 it('keeps earlier stories after a small refresh, without duplicates or exceeding the feed cap',()=>{
  expect(mergeFeedIds(['new'],['old1','new','old2'])).toEqual(['new','old1','old2']);
  expect(mergeFeedIds(['new'],Array.from({length:15},(_,i)=>`old${i}`))).toHaveLength(12);
 });
 it('accepts only HTTPS approved source domains and removes tracking',()=>{
  expect(sourceUrl('https://www.nature.com/articles/example?utm_source=x')).toBe('https://www.nature.com/articles/example');
  for(const u of ['https://nature.com.attacker.test/a','http://nature.com/a','https://user@nature.com/a','https://example.com/a'])expect(sourceUrl(u)).toBeNull();
 });
 it('escapes untrusted story text for the public share page',()=>{
  expect(escapeHtml(`<script>alert('x')</script> "`)).toBe('&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt; &quot;');
 });
 it('caps the number and length of English search queries',()=>{
  expect(searchQueries({queries:['muscle lang:en','muscle lang:en','other lang:en','x'.repeat(140)+' lang:en','not english']})).toEqual(['muscle lang:en','other lang:en']);
 });
 it('rejects duplicate, unknown, old and future sources',()=>{
  const now=Date.parse('2026-12-12T00:00:00Z'),good={url:'https://www.nature.com/a',title:'Study',date:'2026-12-01'};
  expect(verifiedCandidates([good,good,{...good,url:'https://evil.test/a'},{...good,url:'https://www.nature.com/b',date:'2027-01-01'},{...good,url:'https://www.nature.com/c',date:'2025-01-01'}],now)).toHaveLength(1);
 });
 it('publishes only matching source records with a limitation and safe topic',()=>{
  const sources=[{candidate_id:1,url:'https://www.nature.com/a',source_name:'Nature',date:'2026-12-01',content:'Evidence from a human trial shows a result.'}],story={candidate_id:1,evidence_quote:'human trial shows a result',headline:'Finding',summary:'A study',evidence_note:'Small sample',evidence_type:'human_trial',topic_image:'strength',requires_review:false};
  expect(selectStories({stories:[story,story]},sources)).toHaveLength(1);
  for(const bad of [{candidate_id:2},{candidate_id:'1'},{evidence_quote:'fabricated evidence'},{evidence_note:''},{topic_image:'other'},{requires_review:true},{evidence_type:'invented'}])expect(selectStories({stories:[{...story,...bad}]},sources)).toEqual([]);
 });
 it('requires a separate supported verdict for the exact source',()=>{
  const rows=[{source_url:'https://www.nature.com/a'},{source_url:'https://www.nature.com/b'}];
  expect(supportedStories(rows,{reviews:[{source_url:'https://www.nature.com/a',supported:true},{source_url:'https://www.nature.com/b',supported:false}]})).toEqual([rows[0]]);
  expect(supportedStories(rows,{})).toEqual([]);
 });
 it('runs planning, source retrieval, editorial selection and evidence review without fetching unapproved sites',async()=>{
  const url='https://www.nature.com/articles/example',candidate={candidate_id:1,evidence_quote:'Evidence Evidence',headline:'A finding',summary:'Study result',evidence_note:'Small sample',evidence_type:'human_trial',topic_image:'strength',requires_review:false};
  const model=vi.fn().mockResolvedValueOnce({queries:['muscle research lang:en']}).mockResolvedValueOnce({stories:[candidate]}).mockResolvedValueOnce({reviews:[{source_url:url,supported:true}]});
  const post=vi.fn(async(path,body)=>path==='search'?{results:[{url,title:'Study',date:'2026-12-01'},{url:'https://evil.test/a',title:'Bad',date:'2026-12-01'}]}:{content:'Evidence '.repeat(60)});
  const result=await buildDiscover({model,post,today:'2026-12-12',now:Date.parse('2026-12-12T00:00:00Z')});
  expect(result).toHaveLength(1);expect(result[0].source_url).toBe(url);expect(model).toHaveBeenCalledTimes(3);
  expect(post.mock.calls.filter(([path])=>path==='fetch')).toEqual([['fetch',{url}]]);
 });
 it('fails closed when the supporting source cannot be retrieved',async()=>{
  const model=vi.fn().mockResolvedValueOnce({queries:['muscle research lang:en']});
  const post=vi.fn(async(path)=>{if(path==='search')return {results:[{url:'https://www.nature.com/a',title:'Study',date:'2026-12-01'}]};throw Error('offline')});
  await expect(buildDiscover({model,post,today:'2026-12-12',now:Date.parse('2026-12-12T00:00:00Z')})).rejects.toThrow('no source content');
  expect(model).toHaveBeenCalledTimes(1);
 });
});
