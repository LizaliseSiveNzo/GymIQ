import {describe,it,expect} from 'vitest';
import {photoMealTotals} from '../photoMealTotals.js';
const foods=[{id:'rice',kcal:123,protein:2,carbs:27,fat:1},{id:'oil',kcal:0,protein:0,carbs:0,fat:0}];
describe('photo meal nutrition',()=>{
 it('calculates immediately from matched ingredients and measured portions',()=>{
  expect(photoMealTotals([{food_id:'rice',grams:200}],foods)).toEqual({kcal:246,protein:4,carbs:54,fat:2});
 });
 it('returns unknown instead of misleading zero or partial totals when any food or portion needs review',()=>{
  for(const items of [[],[{food_id:null,grams:200}],[{food_id:'missing',grams:200}],[{food_id:'rice',grams:0}],[{food_id:'rice',grams:200},{food_id:null,grams:100}]])expect(photoMealTotals(items,foods)).toEqual({kcal:null,protein:null,carbs:null,fat:null});
 });
 it('keeps genuine zero values and identifies missing nutrients separately',()=>{
  expect(photoMealTotals([{food_id:'oil',grams:100}],foods)).toEqual({kcal:0,protein:0,carbs:0,fat:0});
  expect(photoMealTotals([{food_id:'x',grams:100}],[{id:'x',kcal:120,protein:null,carbs:5,fat:1}])).toEqual({kcal:120,protein:null,carbs:5,fat:1});
 });
});
