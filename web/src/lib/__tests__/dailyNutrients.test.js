import {describe,it,expect} from 'vitest';
import {dailyNutrients} from '../dailyNutrients.js';

describe('daily nutrients',()=>{
 it('adds known label values and leaves unknowns out of the sum',()=>{
  expect(dailyNutrients([{meal_snapshot:{product_macros:{protein:12.5,carbs:null,fat:0}}},{meal_snapshot:{product_macros:{protein:1.5,carbs:8,fat:null}}},{meal_snapshot:null}],[])).toEqual({protein:14,carbs:8,fat:0});
 });
});
