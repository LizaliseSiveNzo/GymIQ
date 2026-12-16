import {it,expect,vi} from 'vitest';
import foods from '../../../../supabase/functions/_shared/nutrition/foods.json';
import products from '../../../../supabase/functions/_shared/nutrition/saFoods.json';
import {prepareQuickCommand as parse,executeQuickCommand} from '../quickCommand.js';

const names=q=>parse(q).options.map(f=>f.name);

it('shows selectable corrections even when the amount is missing',()=>{
 for(const term of ['carots','carotts','carrotts','carrotes','karrots','carrtos','carats','carott','carrits']){
   const result=parse(term);
   expect(result.message,term).toContain('Did you mean');
   expect(result.grams).toBeNull();
   expect(names(term)).toEqual(['Carrot · raw','Carrot · cooked']);
 }
 expect(names('chiken brest')[0]).toBe('Chicken breast · cooked');
 expect(names('boerwors')[0]).toContain('Boerewors ·');
 expect(names('2 carrots')).toEqual(['Carrot · raw','Carrot · cooked']);
 expect(parse('2 carrots').grams).toBeNull();
 expect(parse('carrots').message).not.toContain('Did you mean');
});

it('preserves the amount, preparation, date and meal when correcting spoken requests',()=>{
 const day=parse('carrots').day;
 for(const [text,grams,slot,expected] of [
  ['Could you log two hundred and fifty grams of cooked carots for lunch please',250,'lunch','Carrot · cooked'],
  ['I had 0.2 kg raw karrots for supper',200,'dinner','Carrot · raw'],
  ['boiled carrotts 75 g for breakfast',75,'breakfast','Carrot · cooked'],
  ['add a hundred grams of raw carrots to my food diary',100,'snack','Carrot · raw'],
  ['half a kilogram of raw carots',500,'snack','Carrot · raw'],
  ['my lunch was one hundred grams of cooked carrots',100,'lunch','Carrot · cooked'],
  ['I would like you to add 200g raw carots dinner',200,'dinner','Carrot · raw']
 ]){
   expect(parse(text)).toMatchObject({grams,day,slot});
   expect(names(text)).toEqual([expected]);
 }
});

it('recognises each catalogue label and saved alias without stripping brand names or embedded sizes',()=>{
 const missed=[];
 for(const food of foods){
   for(const term of [food.name,...food.synonyms||[]]){
     const result=parse('log 100g '+term+' for dinner');
     if(result.grams!==100||result.slot!=='dinner'||!result.options.some(f=>f.id===food.id))missed.push(term);
   }
 }
 expect(missed).toEqual([]);
 expect(names('fish and chips')[0]).toBe('Fish & chips');
 expect(names('100g mac and cheese')[0]).toBe('Macaroni & cheese');
 expect(parse('100g Cadbury Lunch Bar').slot).toBe('snack');
});

it('does not silently reinterpret dates, negation, multiple foods, units or preparations',()=>{
 for(const input of ['do not add 200g carots','don’t log 50g carrots','remove carrots','carrots yesterday','200g carrots and 100g peas',
   '100g carots with chicken','200g carrots 300g','200g raw cooked carrots','150ml carots','200g Coca-Cola Zero','200g baked potato','-200g carots','1,5 kg carrots']){
   expect(names(input),input).toEqual([]);
 }
});

it('keeps ml out of the gram-based ingredient flow and uses reviewed product macros',async()=>{
 const missed=products.filter(p=>p.unit==='ml'&&p.kcal_per_100g>0&&!names('330ml '+p.name).includes(p.name));
 expect(missed).toEqual([]);
 const result=parse('log 330 ml Coke Zero for lunch');
 expect(result).toMatchObject({ml:330,unit:'ml',slot:'lunch'});
 const rpc=vi.fn(async()=>({error:null}));
 const args={client:{rpc},day:result.day,slot:result.slot,foodId:result.options[0].id,requestId:'review'};
 await expect(executeQuickCommand({...args,grams:330})).rejects.toThrow();
 expect(rpc).not.toHaveBeenCalled();
 await executeQuickCommand({...args,ml:result.ml});
 expect(rpc).toHaveBeenCalledWith('log_nutrition_product',expect.objectContaining({p_id:'review',p_name:'Coca-Cola Zero (330 ml)',p_kcal:1,p_slot:'lunch',p_macros:{carbs:0,fat:0,protein:0}}));
});
