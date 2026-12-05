import {describe,it,expect} from 'vitest';
import {diaryNutrients} from '../diaryNutrients.js';
import catalogue from '../../../../supabase/functions/_shared/nutrition/foods.json';

describe('food diary nutrient details',()=>{
 const foods=[{id:'a',protein:2,carbs:10,fat:1,sugar:3},{id:'b',protein:4,carbs:20,fat:0,sugar:1}];
 it('calculates nutrient amounts for all ingredient portions',()=>{
  expect(diaryNutrients({label:'Lunch',kcal:-260,meal_snapshot:{items:[{food_id:'a',grams:200},{food_id:'b',grams:50}]}},foods)).toEqual({name:'Lunch',kcal:260,protein:6,carbs:30,fat:2,sugar:6.5});
 });
 it('does not present partial or missing nutrients as zero',()=>{
  const partial=[foods[0],{...foods[1],sugar:undefined}];
  const result=diaryNutrients({kcal:-100,meal_snapshot:{items:[{food_id:'a',grams:100},{food_id:'b',grams:100}]}},partial);
  expect(result.protein).toBe(6);expect(result.sugar).toBeNull();
  expect(diaryNutrients({kcal:-100,meal_snapshot:{items:[{food_id:'missing',grams:100}]}},foods).protein).toBeNull();
  expect(diaryNutrients({kcal:-100,meal_snapshot:null},foods).fat).toBeNull();
 });
 it('preserves known product zeros while leaving missing values unknown',()=>{
  expect(diaryNutrients({label:'Product',kcal:-125,meal_snapshot:{product_macros:{protein:0,carbs:12.54,fat:null}}},foods)).toEqual({name:'Product',kcal:125,protein:0,carbs:12.5,fat:null,sugar:null});
 });
 it('uses verified USDA total sugars for a logged apple portion',()=>{
  const result=diaryNutrients({label:'Apple',kcal:-104,meal_snapshot:{items:[{food_id:'171688',grams:200}]}},catalogue);
  expect(result.sugar).toBe(20.8);
 });
});
