import {afterEach,describe,it,expect,vi} from 'vitest';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync} from 'node:fs';
import {markFeature,listenForFeatures,rankFeatures,features} from '../featureResearch.js';
import {ResearchResults} from '../../pages/mf/FeatureReport.jsx';

let stop;
afterEach(()=>stop?.());
const settle=()=>new Promise(r=>setTimeout(r,0));

describe('optional free feature research',()=>{
 it('ignores unknown keys and stops before a pending write on withdrawal',async()=>{
  const send=vi.fn(()=>true);
  markFeature('food');
  stop=listenForFeatures(send);
  markFeature('free text');
  markFeature('constructor');
  await settle();
  expect(send).not.toHaveBeenCalled();
  markFeature('sets');stop();markFeature('food');
  await settle();
  expect(send).not.toHaveBeenCalled();
 });
 it('counts once per Johannesburg day and feature with no event contents',async()=>{
  let t=Date.parse('2026-12-01T21:59:59Z');
  const send=vi.fn(()=>true);
  stop=listenForFeatures(send,()=>t);
  markFeature('sets');markFeature('sets');markFeature('food');
  await settle();t+=1000;markFeature('sets');await settle();
  expect(send.mock.calls).toEqual([['sets'],['food'],['sets']]);
 });
 it('never blocks app actions and can retry a dropped research event',async()=>{
  const send=vi.fn().mockRejectedValueOnce(Error('offline')).mockResolvedValue(true);
  stop=listenForFeatures(send);
  markFeature('run');await settle();markFeature('run');await settle();
  expect(send).toHaveBeenCalledTimes(2);
 });
 it('keeps the fixed feature list in step with the server',()=>{
  const sql=readFileSync(new URL('../../../../supabase/migrations/20261216222733_optional_feature_research.sql',import.meta.url),'utf8');
  for(const key of Object.keys(features))expect(sql).toContain("'"+key+"'");
  const source=readFileSync(new URL('../../pages/mf/SessionPlayer.jsx',import.meta.url),'utf8');
  expect(source.match(/markFeature\('finish'\)/g)).toHaveLength(1);
  expect(source.indexOf("markFeature('finish')")).toBeGreaterThan(source.indexOf("rpc('finish_workout'"));
 });
 const report={participants:25,active:20,from:'2026-12-01',through:'2026-12-28',features:[
   {feature:'sets',users:14,regular:10,frequent:3,daily:1,user_days:97},
   {feature:'food',users:11,regular:8,frequent:8,daily:6,user_days:104},
   {feature:'run',users:4,regular:4,frequent:4,daily:4,user_days:50},
 ]};
 it('ranks repeat users separately from reach and suppresses small samples',()=>{
  expect(rankFeatures(report.features,'frequent').map(x=>x.feature)).toEqual(['food','sets']);
  expect(rankFeatures(report.features,'regular')[0].feature).toBe('sets');
  const html=renderToStaticMarkup(createElement(ResearchResults,{report}));
  expect(html.indexOf('Log food')).toBeLessThan(html.indexOf('Log workout sets'));
  expect(html).not.toContain('Finish a run');
 });
 it('does not present a winner without repeat use',()=>{
  const html=renderToStaticMarkup(createElement(ResearchResults,{report:{...report,features:[]}}));
  expect(html).toContain('Waiting for five');
  expect(html).not.toContain('fr-top');
 });
});
