import {describe,expect,it,vi} from 'vitest';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {StaticRouter} from 'react-router-dom/server';
import TabShell,{MainDock} from '../TabShell.jsx';

const health=vi.hoisted(()=>vi.fn(()=>false));
vi.mock('../../lib/healthDevice.js',()=>({useHealthTab:health}));
const dock=location=>renderToStaticMarkup(createElement(StaticRouter,{location},createElement(MainDock)));

describe('primary navigation',()=>{
 it('keeps Run last and highlights it independently of Workouts',()=>{
  const html=dock('/workout/run');
  expect(html.replace(/<[^>]+>/g,'')).toBe('InsightWorkoutsFoodRun');
  expect(html).not.toContain('odd-tabs');
  expect(html.match(/aria-current="page"/g)).toHaveLength(1);
  expect(html).toMatch(/aria-current="page"[^>]+href="\/workout\/run"/);
  expect(dock('/workout/history')).toMatch(/aria-current="page"[^>]+href="\/workout"/);
  expect(dock('/more')).not.toContain('aria-current="page"');
 });
 it('adds Health before Run and frees the middle tab for Food',()=>{
  health.mockReturnValueOnce(true);
  const html=dock('/more/health');
  expect(html.replace(/<[^>]+>/g,'')).toBe('InsightWorkoutsFoodHealthRun');
  expect(html).toContain('odd-tabs');
  expect(html).toMatch(/aria-current="page"[^>]+href="\/more\/health"/);
 });
});

describe('coach launcher beside workout actions',()=>{
 it('keeps both workout and coach controls available in the docked shell',()=>{
  const action=createElement('div',{className:'workout-sticky-action'},createElement('button',null,'Start workout'));
  const html=renderToStaticMarkup(createElement(StaticRouter,{location:'/workout'},createElement(TabShell,{active:'workout',coachDocked:true},action)));
  expect(html).toContain('has-workout-action');expect(html).toContain('Start workout');expect(html).toContain('Open your AI coach');
 });
 it('keeps Account in the shared menu and the labelled coach launcher available',()=>{
  const html=renderToStaticMarkup(createElement(StaticRouter,{location:'/bank'},createElement(TabShell,{active:'bank'})));
  expect(html).toContain('Workouts');expect(html).toContain('Food');expect(html).toContain('Account');
  expect(html).toContain('Open your AI coach');expect(html).toContain('G<span>IQ</span>');
 });
 it('does not dock the coach on pages without a workout action',()=>{
  const html=renderToStaticMarkup(createElement(StaticRouter,{location:'/bank'},createElement(TabShell,{active:'bank'})));
  expect(html).not.toContain('has-workout-action');expect(html).toContain('Open your AI coach');
 });
});
