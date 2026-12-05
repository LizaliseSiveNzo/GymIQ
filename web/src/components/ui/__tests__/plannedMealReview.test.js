import React from 'react';
import {describe,it,expect,vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import PlannedMealReview from '../PlannedMealReview.jsx';

const foods=[{id:'rice',name:'Brown rice · cooked',kcal:123,protein:2.7,carbs:25.6,fat:1}];
const meal={name:'Rice bowl',slot:'lunch',items:[{food_id:'rice',grams:200}]};
const render=(props={})=>renderToStaticMarkup(React.createElement(PlannedMealReview,{meal,day:'2026-12-05',foods,onClose:vi.fn(),onConfirm:vi.fn(),onAdjust:vi.fn(),...props}));

describe('planned meal review',()=>{
 it('shows exactly what will be logged and calculated nutrients before confirmation',()=>{
  const html=render();expect(html).toContain('Rice bowl');expect(html).toContain('lunch · 2026-12-05');expect(html).toContain('Brown rice · cooked');expect(html).toContain('200 g');expect(html).toContain('246 kcal');expect(html).toContain('Confirm &amp; log');expect(html).toContain('Your plan stays unchanged');
 });
 it('blocks logging when an ingredient is unknown or an operation is busy',()=>{
  const invalid=render({meal:{...meal,items:[{food_id:'unknown',grams:200}]}});
  expect(invalid).toContain('Unknown ingredient');expect(invalid).toContain('needs valid ingredients');expect(invalid).toMatch(/<button[^>]*disabled[^>]*>Confirm/);
  expect(render({busy:true})).toMatch(/<button[^>]*disabled[^>]*>Confirm/);
 });
});
