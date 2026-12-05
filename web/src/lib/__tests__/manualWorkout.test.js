import {describe,it,expect} from 'vitest';
import {manualWorkoutName,MANUAL_WORKOUT_PREFIX} from '../manualWorkout.js';

describe('past workout labels',()=>{
 it('recognises only explicit manual-activity records',()=>{
  expect(manualWorkoutName(MANUAL_WORKOUT_PREFIX+'Full body')).toBe('Full body');
  expect(manualWorkoutName('freeform')).toBeNull();
  expect(manualWorkoutName(null)).toBeNull();
 });
});
