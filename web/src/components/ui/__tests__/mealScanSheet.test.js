import {describe,it,expect,vi} from 'vitest';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import MealScanSheet from '../MealScanSheet.jsx';

const food={id:'rice',name:'Rice',kcal:123,protein:2,carbs:27,fat:1};
const props={preview:'data:image/png;base64,AA==',busy:false,error:'',foods:[food],defaultDay:'2026-12-04',onClose:vi.fn(),onPatch:vi.fn(),onAdd:vi.fn(),onRemove:vi.fn(),onSave:vi.fn()};

describe('photo meal review',()=>{
 it('offers to log the reviewed meal rather than add it to a plan',()=>{
  const html=renderToStaticMarkup(React.createElement(MealScanSheet,{...props,items:[{food_id:'rice',name:'Rice',grams:200}]}));
  expect(html).toContain('Log meal');
  expect(html).not.toContain('Add to meal plan');
  expect(html).toContain('246 kcal');
  expect(props.onSave).not.toHaveBeenCalled();
 });
 it('disables logging when the food or portion cannot be saved',()=>{
  for(const item of [{food_id:'missing',name:'Unknown',grams:200},{food_id:'rice',name:'Rice',grams:1501}]){
   const html=renderToStaticMarkup(React.createElement(MealScanSheet,{...props,items:[item]}));
   expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Log meal<\/button>/);
  }
 });
 it('shows missing nutrition as unknown rather than zero for an unmatched food',()=>{
  const html=renderToStaticMarkup(React.createElement(MealScanSheet,{...props,items:[{food_id:null,name:'Rice',grams:200}]}));
  expect(html).toContain('Choose a match for each identified food');
  expect(html).toMatch(/meal-scan-kcal[^]*?<strong>—<\/strong>/);
  expect(html).not.toContain('0 kcal');
 });
});
