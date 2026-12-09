import {describe,expect,it} from 'vitest';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {StaticRouter} from 'react-router-dom/server';
import TabShell from '../TabShell.jsx';

describe('coach launcher beside workout actions',()=>{
 it('keeps both workout and coach controls available in the docked shell',()=>{
  const action=createElement('div',{className:'workout-sticky-action'},createElement('button',null,'Start workout'));
  const html=renderToStaticMarkup(createElement(StaticRouter,{location:'/workout'},createElement(TabShell,{active:'workout',coachDocked:true},action)));
  expect(html).toContain('has-workout-action');expect(html).toContain('Start workout');expect(html).toContain('Open your AI coach');
 });
 it('keeps the three navigation destinations and the labelled coach launcher',()=>{
  const html=renderToStaticMarkup(createElement(StaticRouter,{location:'/bank'},createElement(TabShell,{active:'bank'})));
  expect(html).toContain('Workouts');expect(html).toContain('Food');expect(html).toContain('Account');
  expect(html).toContain('Open your AI coach');expect(html).toContain('G<span>IQ</span>');
 });
 it('does not dock the coach on pages without a workout action',()=>{
  const html=renderToStaticMarkup(createElement(StaticRouter,{location:'/bank'},createElement(TabShell,{active:'bank'})));
  expect(html).not.toContain('has-workout-action');expect(html).toContain('Open your AI coach');
 });
});
