import {describe,it,expect,vi} from 'vitest';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {QuickFoodOption} from '../QuickCommand.jsx';

describe('voice food choices',()=>{
 it('shows the food photo, portion and an accessible selected radio',()=>{
  const html=renderToStaticMarkup(createElement(QuickFoodOption,{food:{id:'171794',name:'Beef mince · cooked',kcal:420},grams:200,selected:true,onSelect:vi.fn()}));
  expect(html).toContain('Pan-cooked_beef_mince_3bcdd504.jpg');
  expect(html).toContain('Beef mince');expect(html).toContain('200 g');
  expect(html).toContain('type="radio"');expect(html).toContain('checked=""');
 });
 it('retains a neutral thumbnail and food name when there is no mapped photo',()=>{
  const html=renderToStaticMarkup(createElement(QuickFoodOption,{food:{id:'no-photo',name:'Example food',kcal:42},grams:100,selected:false,onSelect:vi.fn()}));
  expect(html).toContain('quick-food-thumb');expect(html).toContain('Example food');expect(html).toContain('/foods/no-photo.webp');
 });
});
