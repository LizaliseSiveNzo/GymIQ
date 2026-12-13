import {describe,it,expect,vi,afterEach} from 'vitest';
import {renderArticle,renderFeed,handler} from '../../../server/public-insights.mjs';
const story={id:'12345678-1234-1234-1234-123456789abc',title:'Strength <script>alert(1)</script>',summary:'A & B',topic:'strength',source_url:'https://pubmed.ncbi.nlm.nih.gov/123/',source_name:'PubMed',evidence_note:'Small study',evidence_type:'human_trial',published_date:'2026-12-12'};
afterEach(()=>vi.unstubAllGlobals());
describe('public insights',()=>{
 it('renders safe HTML, article metadata, sharing and signup without login',()=>{
  const html=renderArticle(story);
  expect(html).toContain('og:type" content="article"');
  expect(html).toContain('https://www.gym-iq.co.za/insights/'+story.id);
  expect(html).toContain('facebook.com/sharer');
  expect(html).toContain('wa.me/');
  expect(html).toContain('/login?mode=register&amp;ref=insights');
  expect(html).toContain('Small study');
  expect(html).not.toContain('<script>');
 });
 it('filters feed and rejects unsafe links',()=>{
  expect(renderFeed([story],{topic:'cardio'})).not.toContain(story.id);
  expect(renderFeed([story],{q:'strength'})).toContain(story.id);
  expect(()=>renderArticle({...story,source_url:'javascript:alert(1)'})).toThrow();
 });
 it('returns HTML on legacy links and a real 404 for invalid IDs',async()=>{
  vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,status:200,json:async()=>({story})})));
  const res={setHeader:vi.fn(),end:vi.fn()};
  await handler({method:'GET',url:'/discover/share/'+story.id},res);
  expect(res.statusCode).toBe(200);
  expect(res.setHeader).toHaveBeenCalledWith('Content-Type','text/html; charset=utf-8');
  expect(res.end.mock.calls[0][0]).toContain('<!doctype html>');
  await handler({method:'GET',url:'/insights/bad'},res);
  expect(res.statusCode).toBe(404);
 });
});
