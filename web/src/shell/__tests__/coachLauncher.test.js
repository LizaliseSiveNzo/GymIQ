import {describe,it,expect} from 'vitest';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {StaticRouter} from 'react-router-dom/server';
import {Membership} from '../../context/Membership.js';
import CoachLauncher from '../CoachLauncher.jsx';

const render=(context,premium=false)=>renderToStaticMarkup(createElement(StaticRouter,{location:'/'},createElement(Membership.Provider,{value:{premium}},createElement(CoachLauncher,{context}))));
describe('coach launcher',()=>{
 it('offers the Live workout coach directly during a session',()=>{
  const html=render({kind:'workout'},true);
  expect(html).toContain('Start Live workout coach');
  expect(html).toContain('Open coach options');
 });
 it('opens options and keeps quick commands available instead of starting paid Live on Free',()=>{
  const html=render({kind:'workout'});
  expect(html).not.toContain('Start Live workout coach');
  expect(html).toContain('hold for a quick command');
  expect(html).toContain('aria-expanded="false"');
 });
 it('keeps the coach options menu on other screens',()=>{
  const html=render({kind:'training'});
  expect(html).toContain('Open your AI coach');
  expect(html).toContain('aria-expanded="false"');
 });
});
