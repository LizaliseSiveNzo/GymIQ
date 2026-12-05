import {describe,it,expect} from 'vitest';
import {isLiveCoachOpen,registerLiveCoachView} from '../liveCoachPresence.js';

describe('Live coach presence',()=>{
 it('tracks overlapping views and releases only the view that closed',()=>{
  expect(isLiveCoachOpen()).toBe(false);
  const closeOne=registerLiveCoachView(),closeTwo=registerLiveCoachView();
  expect(isLiveCoachOpen()).toBe(true);
  closeOne();closeOne();expect(isLiveCoachOpen()).toBe(true);
  closeTwo();expect(isLiveCoachOpen()).toBe(false);
 });
});
