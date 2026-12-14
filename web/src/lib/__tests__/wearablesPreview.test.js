import {it,expect} from 'vitest';
import {pretty,signals,trend,selection,dailyComparison} from '../wearablesPreview.js';

it('formats sleep as time and uses the selected units',()=>{
  expect(pretty('sleep',425)).toBe('7h 05m');
  expect(pretty('pulse',58)).toBe('58 bpm');
  expect(pretty('steps',8462)).toBe('8,462');
});
it('keeps only selected categories and ignores unknown keys',()=>{
  expect(selection(['steps','unknown','steps'])).toEqual([signals[1]]);
  expect(selection([])).toEqual([]);
});
it('preserves gaps and excludes absent days from the average',()=>{
  expect(trend(signals[2])).toMatchObject({days:6,mean:61,peak:63});
  expect(pretty('pulse',null)).toBe('No reading');
  expect(dailyComparison('pulse',null,61)).toBe('No sample for this day');
});
it('distinguishes no steps from no reading',()=>{
  const result=trend({id:'steps',values:[...Array(7).fill(null),0,100,null,null,null,null,null]});
  expect(result).toMatchObject({mean:50,days:2,change:'No comparison available'});
  expect(pretty('steps',0)).toBe('0');
});
it('compares day to week and week to week separately',()=>{
  const {mean,change}=trend({id:'sleep',values:[...Array(7).fill(400),...Array(7).fill(420)]});
  expect(change).toBe('20 min above last week');
  expect(dailyComparison('sleep',416,mean)).toBe('4 min below your weekly average');
  expect(dailyComparison('sleep',420,mean)).toBe('Matches the weekly average');
});
