import {describe,it,expect} from 'vitest';
import foods from '../../../../supabase/functions/_shared/nutrition/foods.json';
import {mealTotals} from '../../../../supabase/functions/_shared/nutrition/planner.js';
import {FOOD_INSIGHTS,foodInsightRecipe} from '../foodInsight.js';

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
});

