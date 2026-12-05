import {describe,it,expect,vi} from 'vitest';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import MealEditor from '../MealEditor.jsx';

const props={card:{name:'Rice',slot:'lunch',items:[{food_id:'rice',grams:200}],manual:false,kcal:'',eaten:false},foods:[{id:'rice',name:'Rice',category:'grain'}],meals:[],day:'2026-12-05',estimate:'246 kcal',busy:false,online:true,onPatch:vi.fn(),onLog:vi.fn(),onSave:vi.fn(),onFavourite:vi.fn(),onTemplate:vi.fn(),onCancel:vi.fn()};

describe('meal editor',()=>{
 it('opens food search immediately for a new empty ingredient',()=>{
  const html=renderToStaticMarkup(React.createElement(MealEditor,{...props,card:{...props.card,name:'',items:[{food_id:'',grams:''}]}}));
  expect(html).toContain('placeholder="Search foods…"');
  expect(html).toContain('aria-expanded="true"');
 });
 it('shows the selected day, meal, portion and estimate before logging',()=>{
  const html=renderToStaticMarkup(React.createElement(MealEditor,props));
  expect(html).toContain('2026-12-05');
  expect(html).toContain('selected=""');
  expect(html).toContain('value="200"');
  expect(html).toContain('246 kcal');
  expect(html).toContain('Log food');
  expect(props.onLog).not.toHaveBeenCalled();
 });
 it('keeps an editable name and required calorie field for manual food',()=>{
  const html=renderToStaticMarkup(React.createElement(MealEditor,{...props,card:{...props.card,manual:true,items:null,kcal:'250'}}));
  expect(html).toContain('Food name');
  expect(html).toContain('value="250"');
  expect(html).not.toContain('Add another ingredient');
 });
 it('shows per-portion nutrients for a product without replacing an unknown value with zero',()=>{
  const html=renderToStaticMarkup(React.createElement(MealEditor,{...props,card:{...props.card,manual:true,items:null,kcal:'250',product_macros:{protein:0,carbs:20,fat:null}}}));
  expect(html).toContain('Protein · g');
  expect(html).toContain('adjust calories and nutrients separately');
  expect(html).toContain('value="0"');
  expect(html).toContain('value="20"');
  expect(html).toContain("Product nutrients can&#x27;t yet be saved to favourites");
  expect(html).toMatch(/disabled=""[^>]*>Save to favourites/);
 });
});
