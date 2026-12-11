import {describe,it,expect,vi} from 'vitest';
import {prepareQuickCommand,executeQuickCommand} from '../quickCommand.js';
import {localDay} from '../../../../supabase/functions/_shared/nutrition/planner.js';

describe('quick food commands',()=>{
 it('rejects signed and comma-formatted weights rather than silently changing them',()=>{
  for(const text of ['log 1,000 g raw potato','log -100 g potato','log +100 g potato','log 1,5 g apple','log 1.000 g potato','log .5 g potato','log 1.5 bananas'])expect(prepareQuickCommand(text).status).toBe('clarify');
 });
 it('does not present chips for baked potato or mince as raw chicken',()=>{
  const potato=prepareQuickCommand('log 100 g baked potato');expect(potato.options.some(x=>/chips/i.test(x.name))).toBe(false);expect(potato.status).toBe('clarify');
  const chicken=prepareQuickCommand('log 100 g raw chicken');expect(chicken.options.some(x=>/mince|ground/i.test(x.name))).toBe(false);
 });
 it('estimates edible weight for whole fruit and preserves the count',()=>{
  for(const [command,grams,id] of [['one banana',118,'173944'],['2 bananas',236,'173944'],['one apple',138,'171688'],['one orange',131,'09211'],['two peaches',234,'09236'],['one pear',166,'09252'],['one plum',66,'09279'],['one kiwi',74,'09148']]){
   const result=prepareQuickCommand(command);expect(result.grams).toBe(grams);expect(result.estimatedPortion).toBe(true);expect(result.options[0]?.id).toBe(id);
  }
  expect(prepareQuickCommand('one banana smoothie').options).toEqual([]);
 });
 it('offers cooked and dry rice as labelled choices without asking again',()=>{
  const p=prepareQuickCommand('add 200 grams of rice');
  expect(p.status).toBe('choose');expect(p.grams).toBe(200);
  expect(p.options.some(x=>/rice.*cooked/i.test(x.name))).toBe(true);
  expect(p.options.some(x=>/rice.*dry/i.test(x.name))).toBe(true);
 });
 it('handles conversational phrasing while preserving explicit food states',()=>{
  expect(prepareQuickCommand('could you please put 100 grams of chicken in my food diary').options.some(x=>/chicken/i.test(x.name))).toBe(true);
  const p=prepareQuickCommand('100 grams uncooked chicken');
  expect(p.status).toBe('clarify');expect(p.options).toEqual([]);
  const rice=prepareQuickCommand("I'd like to add 100 grams raw rice");
  expect(rice.options.length).toBeGreaterThan(0);expect(rice.options.every(x=>/dry/i.test(x.name))).toBe(true);
 });
 it('prepares cooked rice without saving and calculates the requested portion',()=>{
  const p=prepareQuickCommand('add 200 grams cooked brown rice for lunch');
  expect(['ready','choose']).toContain(p.status);expect(p.grams).toBe(200);expect(p.slot).toBe('lunch');
  expect(p.options.find(x=>x.name==='Brown rice · cooked')).toMatchObject({kcal:246});
 });
 it('offers ordinary beef mince with the preparation clearly identified',()=>{
  const p=prepareQuickCommand('200 grams minced meat');
  expect(p.status).toBe('choose');
  expect(p.options.map(x=>x.id)).toEqual(['171794','174030']);
  expect(p.options.every(x=>/beef mince/i.test(x.name))).toBe(true);
  expect(prepareQuickCommand('200 grams turkey mince').options.some(x=>/turkey mince/i.test(x.name))).toBe(true);
 });
 it('offers plain potato and carrot preparations instead of processed snacks',()=>{
  const potato=prepareQuickCommand('355 grams potato');
  expect(potato.options.map(x=>x.id)).toEqual(['170438','170026']);
  expect(potato.options.every(x=>!/chips/i.test(x.name))).toBe(true);
  expect(prepareQuickCommand('200 grams boiled potatoes').options.map(x=>x.id)).toEqual(['170438']);
  expect(prepareQuickCommand('200 grams microwaved potatoes').options.map(x=>x.id)).toEqual(['170441']);
  expect(prepareQuickCommand('200 grams raw potatoes').options.map(x=>x.id)).toEqual(['170026']);
  expect(prepareQuickCommand('200 grams carrots').options.map(x=>x.id)).toEqual(['170393','170394']);
  expect(prepareQuickCommand('200 grams cooked carrot').options.map(x=>x.id)).toEqual(['170394']);
  expect(prepareQuickCommand('200 grams apples').options.map(x=>x.id)).toEqual(['171688']);
  expect(prepareQuickCommand('200 grams potato chips').options.some(x=>/chips/i.test(x.name))).toBe(true);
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
 it('uses the selected diary date, while defaulting to today for existing callers',()=>{
  const previous=new Date();previous.setDate(previous.getDate()-1);const selected=localDay(previous);
  expect(prepareQuickCommand('200 grams banana',{day:selected}).day).toBe(selected);
  expect(prepareQuickCommand('200 grams banana').day).toBe(localDay());
  expect(prepareQuickCommand('200 grams banana today',{day:selected}).status).toBe('clarify');
 });
 it('rejects invalid or future selected dates instead of silently logging elsewhere',async()=>{
  const future=new Date();future.setDate(future.getDate()+1);
  expect(prepareQuickCommand('200 grams banana',{day:localDay(future)}).status).toBe('clarify');
  expect(prepareQuickCommand('200 grams banana',{day:'2026-02-30'}).status).toBe('clarify');
  const client={rpc:vi.fn()};
  await expect(executeQuickCommand({client,foodId:'169704',grams:200,slot:'lunch',requestId:'id',day:localDay(future)})).rejects.toThrow('date');
  expect(client.rpc).not.toHaveBeenCalled();
 });
 it('only saves when explicitly executed with a stable request id',async()=>{
  const rpc=vi.fn().mockResolvedValue({data:'id',error:null});
  const day=localDay();
  const result=await executeQuickCommand({client:{rpc},foodId:'169704',grams:200,slot:'lunch',requestId:'id',day});
  expect(rpc).toHaveBeenCalledWith('log_nutrition_food',expect.objectContaining({p_id:'id',p_day:day,p_slot:'lunch',p_items:[{food_id:'169704',grams:200}]}));
  expect(result.name).toBe('Brown rice · cooked');
 });
});
