import {describe,it,expect} from 'vitest';
import {workoutDayTitle} from '../workoutWeek.js';

describe('workout day titles',()=>{
 it('shows the day label once, even when older programme names repeat it',()=>{
  expect(workoutDayTitle({label:'A',name:'A · A · Push'})).toBe('A · Push');
  expect(workoutDayTitle({label:'A',name:'Push'})).toBe('A · Push');
  expect(workoutDayTitle({label:'B',name:'B · Pull'})).toBe('B · Pull');
 });
});
