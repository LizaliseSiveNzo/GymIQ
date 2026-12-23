import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {beforeEach,describe,expect,it,vi} from 'vitest';
const state=vi.hoisted(()=>({path:'/workout',saved:null}));
vi.mock('react-router-dom',()=>({useLocation:()=>({pathname:state.path,search:state.search}),Navigate:({to})=>`Redirect ${to}`}));
vi.mock('../../context/AuthContext.jsx',()=>({useAuth:()=>({loading:false,session:{user:{id:'one'}},profile:{id:'one',onboarded_at:state.setup ? '2026-10-01' : null}})}));
vi.mock('../membership.js',()=>({savedMembership:()=>state.saved,loadMembership:vi.fn()}));
import {useAccess} from '../../context/Membership.js';
import ProtectedRoute from '../../routes/ProtectedRoute.jsx';
const render=()=>renderToStaticMarkup(React.createElement(ProtectedRoute,null,React.createElement('span',null,'Screen available')));
beforeEach(()=>{state.search='';state.setup=true;state.path='/workout';state.saved={data:{kind:'trial',expires_at:'2000-01-01T00:00:00Z'}};vi.stubGlobal('navigator',{onLine:true});});
describe('membership route recovery',()=>{
 for(const path of ['/workout','/bank','/onboarding','/workout/report','/workout/analytics','/workout/reviews','/workout/patterns','/coach/adaptive'])it(`keeps free logging available with an expired trial on ${path}`,()=>{state.path=path;const html=render();expect(html).toContain('Screen available');expect(html).not.toContain('Redirect');});
 it('shares access with paid actions without delaying the rest of the screen',()=>{
  function Action(){return useAccess().premium?'AI action':'See Premium';}
  const action=()=>renderToStaticMarkup(React.createElement(ProtectedRoute,null,React.createElement(Action)));
  expect(action()).toBe('See Premium');
  state.saved.data={kind:'paid',expires_at:'2099-01-01'};
  expect(action()).toBe('AI action');
 });
 it('requires setup before Premium review and recognises only explicit upgrade intent',()=>{
  state.search='?intent=upgrade';
  expect(render()).toContain('Redirect /more?upgrade=1#membership');
  state.setup=false;
  expect(render()).toContain('Redirect /onboarding?intent=upgrade');
  state.path='/more';
  state.search='?upgrade=1';
  expect(render()).toContain('Redirect /onboarding?intent=upgrade');
  state.path='/workout';
  state.search='?intent=https://example.com';
  expect(render()).toBe('Redirect /onboarding');
 });
 it('keeps Account accessible so access can be refreshed',()=>{state.path='/more';expect(render()).toContain('Screen available');});
 it('does not delay a valid saved membership',()=>{state.saved.data.expires_at='2099-01-01T00:00:00Z';expect(render()).toContain('Screen available');});
 it('keeps saved training available offline',()=>{vi.stubGlobal('navigator',{onLine:false});expect(render()).toContain('Screen available');});
});
