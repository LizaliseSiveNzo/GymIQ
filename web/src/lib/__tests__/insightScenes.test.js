import {it,expect} from 'vitest';
import {existsSync} from 'node:fs';
import {localOrdinal,dailyPick,dailyScene,storyImage,proposalScene} from '../insightScenes.js';
import {TOPICS} from '../insightSaved.js';
import {sceneUrl} from '../scenes.js';

it('rotates on local calendar boundaries and handles empty results',()=>{
  const a=localOrdinal(new Date(2026,11,31,23,59)),b=localOrdinal(new Date(2027,0,1));
  expect(b-a).toBe(1);
  expect(dailyPick([],a)).toBeUndefined();
  expect(dailyPick(['a','b'],a)).not.toBe(dailyPick(['a','b'],b));
  for(const section of ['exercise','meal','story','chat','live']){
    expect(dailyScene(section,a)).not.toBe(dailyScene(section,b));
    for(let i=0;i<5;i++){
      const image=sceneUrl(dailyScene(section,i));
      expect(existsSync(new URL('../../../public'+image,import.meta.url))).toBe(true);
    }
  }
});
it('keeps saved story images stable with multiple covers per topic',()=>{
  for(const topic of TOPICS){
    const seen=new Set();
    for(let i=0;i<12;i++){
      const story={topic,id:'story-'+i};
      const src=storyImage(story);
      expect(storyImage({...story})).toBe(src);
      expect(existsSync(new URL('../../../public'+src,import.meta.url))).toBe(true);
      seen.add(src);
    }
    expect(seen.size).toBeGreaterThan(1);
  }
});
it('matches proposal artwork to food or the first training day',()=>{
  expect(proposalScene({kind:'workout',payload:{generated:{days:[{name:'Core'}]}}})).toBe('core');
  expect(proposalScene({kind:'meal_plan',payload:{}})).toBe('prep');
  expect(proposalScene({kind:'meal',payload:{slot:'breakfast'}})).toBe('breakfast');
  expect(proposalScene({kind:'log_food',payload:{}})).toBe('bowl');
});
