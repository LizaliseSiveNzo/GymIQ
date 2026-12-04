import {describe,it,expect,vi} from 'vitest';
import {prepareQuickCommand,executeQuickCommand} from '../quickCommand.js';

describe('quick food commands',()=>{
 it('asks whether rice was weighed cooked',()=>expect(prepareQuickCommand('add 200 grams of rice').status).toBe('clarify'));
 it('prepares cooked rice without saving and calculates the requested portion',()=>{
  const p=prepareQuickCommand('add 200 grams cooked brown rice for lunch');
  expect(['ready','choose']).toContain(p.status);expect(p.grams).toBe(200);expect(p.slot).toBe('lunch');
  expect(p.options.find(x=>x.name==='Brown rice · cooked')).toMatchObject({kcal:246});
 });
 it('offers matching mince varieties for minced meat rather than guessing the type',()=>{
  const p=prepareQuickCommand('200 grams minced meat');
  expect(p.status).toBe('choose');
  expect(p.options.some(x=>/beef mince/i.test(x.name))).toBe(true);
  expect(p.options.some(x=>/turkey mince/i.test(x.name))).toBe(true);
 });
 it('does not mistake multiple foods or another date for a single entry',()=>{
  expect(prepareQuickCommand('add 200 grams rice and 100 grams chicken').status).toBe('unsupported');
  expect(prepareQuickCommand('add 200 grams banana yesterday').status).toBe('unsupported');
  expect(prepareQuickCommand('remove 200 grams cooked brown rice').status).toBe('unsupported');
 });
 it('requires an explicit quantity and a known food',()=>{
  expect(prepareQuickCommand('add banana').status).toBe('clarify');
  expect(prepareQuickCommand('add 200 grams unknownfood').options).toEqual([]);
 });
 it('only saves when explicitly executed with a stable request id',async()=>{
  const rpc=vi.fn().mockResolvedValue({data:'id',error:null});
  const result=await executeQuickCommand({client:{rpc},foodId:'169704',grams:200,slot:'lunch',requestId:'id',day:'2026-12-04'});
  expect(rpc).toHaveBeenCalledWith('log_nutrition_food',expect.objectContaining({p_id:'id',p_day:'2026-12-04',p_slot:'lunch',p_items:[{food_id:'169704',grams:200}]}));
  expect(result.name).toBe('Brown rice · cooked');
 });
});
