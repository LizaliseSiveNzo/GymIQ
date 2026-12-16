import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import foods from '../../../../supabase/functions/_shared/nutrition/foods.json';
import products from '../../../../supabase/functions/_shared/nutrition/saFoods.json';
import {validateKitchen,validateLoggedFood,validateMeal} from '../../../../supabase/functions/_shared/coach.js';
import {pilotLibrary} from '../../../../supabase/functions/_shared/livePilot.js';
import {catalogueMatches} from '../liveFocus.js';
import {searchFoods,foodCategory,recentFoodIds} from '../foodSearch.js';
import {prepareQuickCommand} from '../quickCommand.js';

const kitchen=validateKitchen(null,foods,[]);
const context={foods,kitchen,exercises:[],diet:'regular',excludes:[]};
const library=pilotLibrary(context);
const live=q=>catalogueMatches(library,{kind:'foods',terms:[q]}).matches;
it('keeps new IDs unique and identical to the data migration',()=>{
 const sql=readFileSync(new URL('../../../../supabase/migrations/20261216150156_extend_diary_catalogue.sql',import.meta.url),'utf8');
 const data=JSON.parse(sql.split('$foods$')[1]);
 expect(new Set(foods.map(f=>f.id)).size).toBe(foods.length);
 expect(data).toEqual(foods.filter(f=>f.diary_only));
 expect(data.every(f=>f.portion_grams>0&&[f.kcal,f.protein,f.fat,f.carbs].every(n=>Number.isFinite(n)&&n>=0))).toBe(true);
 expect(products.filter(p=>p.unit==='g').every(p=>foods.some(f=>f.name.toLowerCase()===p.name.toLowerCase()))).toBe(true);
});
it('finds every full name and saved alias in the Live shortlist',()=>{
 const missed=[];
 for(const f of foods)for(const term of [f.name,...(f.synonyms||[])]){
   if(!live(term).some(item=>item.id===f.id))missed.push([term,f.id]);
 }
 expect(missed).toEqual([]);
});
it('matches common requests across the picker, Live and voice without guessing a different preparation',()=>{
 for(const [term,name] of [['pap','Pap · stiff'],['brinjal','Aubergine'],['boiled eggs','Egg · hard-boiled'],['chiken breast','Chicken breast'],
    ['chicken breasts','Chicken breast'],['low fat yogurt','Plain low-fat yoghurt'],['full cream milk','Whole milk'],['biltong','Biltong'],
    ['NikNaks Sweet Chilli','NikNaks Sweet Chilli'],['brown bread','Brown bread'],['baked beans','Baked beans'],['boerewors','Boerewors · thick']]){
   const top=searchFoods(foods,term)[0];
   expect(top?.name,term).toContain(name);
   expect(live(term)[0]?.id,term).toBe(top.id);
   expect(prepareQuickCommand('100g '+term).options[0]?.id,term).toBe(top.id);
 }
 expect(live('raw chicken breast')).toEqual([]);
 expect(live('raw chicken')).toEqual([]);
 expect(live('pap').some(f=>f.name.includes('Papaya'))).toBe(false);
 expect(foodCategory(foods.find(f=>f.id==='173424'))).toBe('dairy_egg');
});
it('accepts packaged food for a diary draft but never adds it to the meal planner',()=>{
 for(const term of ['biltong','NikNaks Sweet Chilli']){
  const f=live(term)[0],meal={name:f.name,slot:'snack',items:[{food_id:f.id,grams:50}]};
  expect(f.suitable).toBe(false);
  expect(validateLoggedFood(meal,context).kcal).toBeGreaterThan(0);
  expect(()=>validateMeal(meal,context)).toThrow(/available/);
 }
 expect(()=>validateLoggedFood({name:'Other',slot:'snack',items:[{food_id:'fake',grams:100}]},context)).toThrow();
});
it('offers editable portion estimates and asks before guessing ambiguous amounts',()=>{
 for(const [text,grams] of [['log two boiled eggs for lunch',100],['half an avocado',80],['two slices of brown bread',60]]){
   expect(prepareQuickCommand(text)).toMatchObject({estimatedPortion:true,grams,status:'ready'});
 }
 for(const s of ['two eggs','two boiled eggs and bacon','two boiled eggs yesterday','1.5 boiled eggs','half an avocado with toast'])
  expect(prepareQuickCommand(s).options).toEqual([]);
});
it('uses recent favourites as a tie breaker, never as a replacement for a requested food',()=>{
 const rows=[{meal_snapshot:{items:[{food_id:'a'},{food_id:'b'}]}},{meal_snapshot:{items:[{food_id:'b'}]}}];
 const ids=recentFoodIds(rows);
 expect(ids).toEqual(['b','a']);
 const list=[{id:'a',name:'Rice · white'},{id:'b',name:'Rice · brown'}];
 expect(searchFoods(list,'rice',40,ids)[0].id).toBe('b');
 expect(searchFoods(list,'white rice',40,ids)[0].id).toBe('a');
 expect(searchFoods(products.filter(f=>f.unit==='ml'),'coke zero')[0].name).toBe('Coca-Cola Zero');
});

it('keeps an explicit weight when asking the user to select a preparation',async()=>{
 const {pickerQuery}=await import('../householdPortion.js');
 expect(pickerQuery('150g of pap')).toEqual({name:'pap',grams:150});
 expect(pickerQuery('pap 150 grams')).toEqual({name:'pap',grams:150});
 expect(pickerQuery('two eggs').clarify).toBeTruthy();
 expect(pickerQuery('2000 g pap').grams).toBeUndefined();
});
