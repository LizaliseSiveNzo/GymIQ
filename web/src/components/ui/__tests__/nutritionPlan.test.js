import {StaticRouter} from 'react-router-dom/server';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import foods from '../../../../../supabase/functions/_shared/nutrition/foods.json';
import { buildPlan, WEEKLY_PLANS } from '../../../../../supabase/functions/_shared/nutrition/planner.js';
import NutritionPlan from '../NutritionPlan.jsx';

const plan = { target: 2200, plan: buildPlan(2200, foods, 'regular', []) };
const goal = { settings: { diet: 'regular' }, result: { target: 2200 } };
const render = props => renderToStaticMarkup(createElement(StaticRouter, {location:'/bank'}, createElement(NutritionPlan, { goal, plan, isToday: true, ...props })));

describe('Meal plan display', () => {
  it('offers the standard planner on Free with an upgrade link for AI only', () => {
    expect(render()).toContain('>Build basic plan</button>');
    expect(render()).toContain('Build with AI · Premium</a>');
    expect(render({premium:true})).toContain('>Build with AI</button>');
  });
  it('lets users edit a future plan without logging food in advance', () => {
    const html = render({ calendar:true, allowLog:false, onAdjust:()=>{} });
    expect(html).toContain('Build with AI');
    expect(html.match(/>Adjust</g)).toHaveLength(4);
    expect(html).not.toContain('Log meal');
  });
  it('shows the saved meals and defers the closed weekly list', () => {
    const html = render();
    expect(html).toContain('Weekly plans');
    expect(html).not.toContain(WEEKLY_PLANS[0].name);
    expect(html.match(/Log meal/g)).toHaveLength(plan.plan.length);
    expect(html.match(/Shuffle all meals/g)).toHaveLength(1);
    expect(html).not.toContain('Your guide has changed');
  });

  it('keeps logging available on earlier days but prevents regeneration and shuffling', () => {
    const html = render({ isToday: false });
    expect(html).not.toContain('Build with AI');
    expect(html).toMatch(/disabled="">↻ Shuffle all meals/);
    expect(html).toContain('class="btn btn-primary">Log meal');
  });

  it('hides the old plan if the saved dietary preference changed', () => {
    const html = render({ goal: { settings: { diet: 'vegan' } } });
    expect(html).toContain('does not match your meal preference');
    expect(html).not.toContain('Log meal');
  });

  it('allows the daily default when there is no plan for today', () => {
    const html = render({ plan: null, goal: { settings: { default_plan: WEEKLY_PLANS[0].id } } });
    expect(html).toContain('Use your default plan');
    expect(html).toContain('Build basic plan');
  });
});
