import {describe,it,expect} from 'vitest';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {StaticRouter} from 'react-router-dom/server';
import CoachLauncher from '../CoachLauncher.jsx';

const render=context=>renderToStaticMarkup(createElement(StaticRouter,{location:'/'},createElement(CoachLauncher,{context})));
describe('coach launcher',()=>{
 it('offers the Live workout coach directly during a session',()=>{
  const html=render({kind:'workout'});
  expect(html).toContain('Start Live workout coach');
  expect(html).toContain('Open coach options');
 });
 it('keeps the coach options menu on other screens',()=>{
  const html=render({kind:'training'});
  expect(html).toContain('Open your AI coach');
  expect(html).toContain('aria-expanded="false"');
 });
});
