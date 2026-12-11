import {describe,it,expect} from 'vitest';
import foods from '../../../../supabase/functions/_shared/nutrition/foods.json';
import {mealTotals} from '../../../../supabase/functions/_shared/nutrition/planner.js';
import {FOOD_INSIGHTS,foodInsightRecipe} from '../foodInsight.js';
import {extractRecipeSources} from '../../../../supabase/functions/_shared/foodInsightSources.js';
import {foodInsightMatches} from '../../components/ui/FoodInsight.jsx';

describe('food insight meal examples',()=>{
 it('uses valid meal-builder ingredients and lower-calorie example portions',()=>{
  for(const dish of FOOD_INSIGHTS){
   const [base,lighter]=dish.versions;
   for(const recipe of dish.versions){
    expect(foodInsightRecipe(recipe.id)).toBe(recipe);
    for(const ingredient of recipe.items){const food=foods.find(f=>f.id===ingredient.food_id);expect(food).toBeDefined();expect(food.category).not.toBe('junk');}
    expect(mealTotals(recipe.items,foods).kcal).toBeGreaterThan(0);
   }
   expect(mealTotals(lighter.items,foods).kcal).toBeLessThan(mealTotals(base.items,foods).kcal);
  }
 });
 it('rejects unknown meal identifiers',()=>expect(foodInsightRecipe('unknown')).toBeNull());
 it('only links to valid trusted recipe websites',()=>{
  const results=extractRecipeSources([{title:'Chicken',url:'https://www.bbcgoodfood.com/recipes/chicken'}, {title:'Fake',url:'https://bbcgoodfood.com.evil.example/a'}, {title:'Unsafe',url:'javascript:alert(1)'}, {title:'Duplicate',url:'https://www.bbcgoodfood.com/recipes/chicken'}]);
  expect(results).toEqual([{title:'Chicken',url:'https://www.bbcgoodfood.com/recipes/chicken',site:'bbcgoodfood.com'}]);
 });
 it('finds meal ideas by dish and ingredient while keeping valid builder identifiers',()=>{
  expect(foodInsightMatches('lasagna').some(x=>x.dish.id==='pasta-bake')).toBe(true);
  expect(foodInsightMatches('broccoli').some(x=>x.dish.id==='chicken-rice')).toBe(true);
  expect(foodInsightMatches('mince').some(x=>x.dish.id==='beef-burger')).toBe(true);
  for(const {recipe} of foodInsightMatches('chicken'))expect(foodInsightRecipe(recipe.id)).toBe(recipe);
 });
});

