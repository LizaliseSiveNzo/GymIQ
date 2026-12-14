import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {exerciseScene, workoutScene, trainingScene, foodScene, sceneStyle, sceneUrl} from '../scenes.js';
import {LANDMARKS} from '../engines/volumeLandmarks.rules.js';
import {buildDays} from '../engines/templates.js';
import {BANK_SECTIONS} from '../bankSection.js';
import exercises from '../exerciseImages.json';

const quads={day_id:1, exercises:{primary_muscle_id:'quads'}, target_sets:3};
const core={day_id:2, exercises:{primary_muscle_id:'abs'}, target_sets:4};

describe('Training artwork',()=>{
  it('supports the programme splits and combined workout names',()=>{
    for(const [split,expected] of [
      ['ppl',['chest','back','squat']],
      ['upper_lower',['shoulders','squat','shoulders','squat']],
      ['full_body',['full','full','full']],
    ]) expect(buildDays(split,expected.length).map(day=>workoutScene(day,[]))).toEqual(expected);
    expect(workoutScene({name:'A · Push · Chest, Shoulders & Triceps'})).toBe('chest');
    expect(workoutScene({name:'Chest, shoulders & triceps'})).toBe('chest');
    expect(workoutScene({name:'Back & biceps'})).toBe('back');
    expect(workoutScene({name:'Lower back'})).toBe('hinge');
    expect(workoutScene({name:'Lower B'},[core,{name:'Romanian deadlift'}])).toBe('hinge');
    expect(workoutScene({name:'Full body A'},[quads,quads])).toBe('full');
    expect(workoutScene({name:'Core'},[quads])).toBe('core');
  });
  it('weights custom days by working sets, ignores make-ups and breaks ties by plan order',()=>{
    expect(workoutScene({name:'Monday'},[quads,core,{name:'Pull-up',target_sets:20,optional:true}])).toBe('core');
    expect(workoutScene({},[quads,{...core,target_sets:3}])).toBe('squat');
    expect(workoutScene({})).toBe('full');
  });
  it('separates today from the upcoming day on rest and completed days',()=>{
    const today='2026-12-14';
    const week={days:[{id:1},{id:2}],exercises:[quads,core],sessions:[],today,plan:{next:2}};
    expect(trainingScene(week)).toBe('core');
    expect(trainingScene({...week,plan:{resting:true,next:2}})).toBe('rest');
    expect(trainingScene({...week,sessions:[{day:today,day_id:1}]})).toBe('squat');
  });
  it('handles all exercise images in saved plans and all primary muscles',()=>{
    for(const exercise of Object.values(exercises)) expect(exerciseScene(exercise),exercise.name).toBeTruthy();
    for(const primary_muscle_id of Object.keys(LANDMARKS)) expect(exerciseScene({primary_muscle_id}),primary_muscle_id).toBeTruthy();
    expect(exerciseScene({name:'Custom movement'},'lats')).toBe('back');
    expect(exerciseScene({name:'Side plank'},'abs')).toBe('obliques');
    expect(exerciseScene({name:'Walking lunge'},'quads')).toBe('lunge');
    expect(exerciseScene({name:'Forearm plank'})).toBe('core');
    expect(exerciseScene({name:'Leg curl'})).toBe('hinge');
    expect(exerciseScene({name:'Triceps extension'})).toBe('triceps');
    expect(exerciseScene({name:'Chest-supported dumbbell row'})).toBe('back');
    expect(exerciseScene({name:'Overhead press'})).toBe('shoulders');
    expect(exerciseScene({name:'Dumbbell curl'})).toBe('arms');
    expect(exerciseScene({name:'High knees'})).toBe('drills');
    expect(sceneStyle('https://example.com')).toBeUndefined();
  });
  it('ships valid WebP assets for all selectors',()=>{
    const keys=new Set([...Object.values(exercises).map(item=>exerciseScene(item)),
      ...['Farmer carry','High knees','Cardio','Rest day'].map(name=>workoutScene({name})),
      ...Object.keys(BANK_SECTIONS).map(s=>foodScene(s,'2026-12-14'))]);
    expect(keys.size).toBe(19);
    for(const key of keys){
      const img=readFileSync(new URL('../../../public'+sceneUrl(key),import.meta.url));
      expect(img.toString('ascii',8,12)).toBe('WEBP');
      expect(img.length).toBeLessThan(160000);
    }
  });
});

describe('Food artwork',()=>{
  it('rotates by the chosen calendar day across month and year boundaries',()=>{
    for(const section of ['home','plan','diary']){
      const keys=['2026-12-31','2027-01-01','2027-01-02'].map(day=>foodScene(section,day));
      expect(new Set(keys)).toEqual(new Set(['prep','bowl','breakfast']));
      expect(foodScene(section,'2026-12-31')).toBe(keys[0]);
    }
  });
  it('keeps Food views on food imagery and gives meal planning its own cover',()=>{
    for(const section of Object.keys(BANK_SECTIONS))expect(['bowl','breakfast','prep']).toContain(foodScene(section,'2026-12-14'));
    expect(foodScene('builder')).toBe('prep');
    expect(foodScene('home','2026-12-14')).not.toBe(foodScene('plan','2026-12-14'));
  });
});
