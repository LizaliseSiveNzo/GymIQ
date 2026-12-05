import React from 'react';
import {describe,it,expect,vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import QuickMeals,{foodAsMeal,mealPayload} from '../QuickMeals.jsx';
import {makeQueuedLog} from '../../../lib/logQueueCore.js';

describe('quick meal logging',()=>{
 const items=[{food_id:'rice',grams:200}];
 it('keeps ingredient quantities and meal slot from both favourites and saved templates',()=>{
  const favourite={name:'Lunch rice',slot:'lunch',items,kcal:null};
  const template={name:'Lunch rice',slot:'lunch',items};
  for(const entry of [favourite,template]){
   const meal=foodAsMeal(entry);
   expect(mealPayload(meal,'2026-12-04')).toEqual({day:'2026-12-04',slot:'lunch',name:'Lunch rice',items,kcal:null});
  }
 });
 it('preserves the selected date and positive calorie value when repeating a manual entry offline',()=>{
  const meal=foodAsMeal({label:'Yoghurt',meal_slot:'breakfast',kcal:-153,meal_snapshot:null});
  const payload=mealPayload(meal,'2026-12-03');
  const queued=makeQueuedLog('owner','food',payload,'stable-id',1);
  expect(queued).toMatchObject({id:'stable-id',userId:'owner',kind:'food',payload:{day:'2026-12-03',slot:'breakfast',name:'Yoghurt',items:null,kcal:153}});
 });
 it('preserves reviewed product nutrients and unknown values on a repeat',()=>{
  const product_macros={protein:8.5,carbs:null,fat:0};
  const meal=foodAsMeal({label:'Yoghurt',meal_slot:'breakfast',kcal:-153,meal_snapshot:{product_macros}});
  expect(mealPayload(meal,'2026-12-03')).toEqual({day:'2026-12-03',slot:'breakfast',name:'Yoghurt',items:null,kcal:153,product_macros});
 });
 it('deduplicates identical recent meals but retains different amounts or meal slots',()=>{
  const entries=[
   {id:'1',label:'Rice',meal_slot:'lunch',meal_snapshot:{items},kcal:-246},
   {id:'2',label:'Rice',meal_slot:'lunch',meal_snapshot:{items},kcal:-246},
   {id:'3',label:'Rice',meal_slot:'dinner',meal_snapshot:{items},kcal:-246},
   {id:'4',label:'Rice',meal_slot:'lunch',meal_snapshot:{items:[{food_id:'rice',grams:100}]},kcal:-123},
  ];
  const html=renderToStaticMarkup(React.createElement(QuickMeals,{recent:entries,day:'2026-12-04',onLog:vi.fn(),onUse:vi.fn(),onRemove:vi.fn()}));
  expect((html.match(/Log again/g)||[])).toHaveLength(3);
  expect(html).toContain('For 2026-12-04');
  expect(html).toContain('Recent');expect(html).toContain('Saved');
 });
 it('disables repeat actions while a save is in progress',()=>{
  const html=renderToStaticMarkup(React.createElement(QuickMeals,{recent:[{id:'1',label:'Rice',meal_slot:'lunch',kcal:-246}],day:'2026-12-04',busy:true,onLog:vi.fn(),onUse:vi.fn(),onRemove:vi.fn()}));
  expect(html).toMatch(/<button[^>]*disabled[^>]*>Log again<\/button>/);
 });
});
