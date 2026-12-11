import {describe,it,expect} from 'vitest';
import {coachInsightContext} from '../../../../supabase/functions/_shared/coachInsight.js';
import foods from '../../../../supabase/functions/_shared/nutrition/foods.json';
describe('coach insight context',()=>{
 it('matches relevant food examples and calculates from the listed ingredients',()=>{const x=coachInsightContext('How do I make lasagna?',[],[],foods);expect(x.meal_ideas.length).toBe(2);expect(x.meal_ideas[0].nutrition_estimate.kcal).toBeGreaterThan(0);expect(x.meal_ideas[0].ingredients.length).toBeGreaterThan(0)});
 it('includes matching exercise instructions without unrelated exercises',()=>{const x=coachInsightContext('Explain goblet squat',[],[{name:'Goblet Squat',cue_text:'Stand tall',primary_muscle_id:'quads'},{name:'Bench Press'}],foods);expect(x.exercises).toHaveLength(1);expect(x.exercises[0].instructions).toBe('Stand tall')});
 it('uses the preceding question for a follow-up',()=>{expect(coachInsightContext('How do I prepare it?',[{prompt:'Tell me about chicken pasta'}],[],foods).meal_ideas.length).toBeGreaterThan(0)});
});
