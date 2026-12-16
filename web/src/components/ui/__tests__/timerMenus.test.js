import {describe, expect, it, vi} from 'vitest';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {StaticRouter} from 'react-router-dom/server';
import {TimerAccess} from '../../../shell/timerAccess.js';
import TrainingMenu from '../TrainingMenu.jsx';
import BankMenu from '../BankMenu.jsx';

const renderMenu=(Menu,props={})=>renderToStaticMarkup(createElement(StaticRouter,{location:'/'},
  createElement(TimerAccess.Provider,{value:{openTimer:vi.fn(),timerRunning:true}},createElement(Menu,props))));

describe('timer shortcuts',()=>{
  it.each([TrainingMenu,BankMenu])('puts Account first in %s and leaves Run to the dock',Menu=>{
    const html=renderMenu(Menu);
    expect(html.match(/href="([^"]+)"/)?.[1]).toBe('/more');
    expect(html).toContain('Account');
    expect(html).not.toContain('/workout/run');
  });
  it('keeps the timer and workout links together in the training menu',()=>{
    const html=renderMenu(TrainingMenu);
    expect(html).toContain('Timer · running');
    expect(html).toContain('/workout/session/free');
    expect(html).toContain('/workout/analytics');
  });
  it('keeps the timer alongside the Calorie Bank sections',()=>{
    const html=renderMenu(BankMenu,{section:'home'});
    expect(html).toContain('Timer · running');
    expect(html).toContain('/bank?section=diary');
    expect(html).toContain('Calorie Bank sections');
  });
});

