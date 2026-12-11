import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,it,expect,vi} from 'vitest';
import {SessionExerciseInsight} from '../ExerciseInsight.jsx';
describe('workout insight',()=>{
 it('does not mount an exercise guide in the closed dialog even with a cached exercise',()=>{
  vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify({exercises:[{id:'id-1',name:'Squat',cue_text:'Unique exercise instruction'}],muscles:[],equipment:[]})});
  try{const html=renderToStaticMarkup(React.createElement(SessionExerciseInsight,{item:{key:'set-1',exerciseId:'id-1',name:'Squat'}}));expect(html).not.toContain('Unique exercise instruction');expect(html).not.toContain('Finding videos');}finally{vi.unstubAllGlobals()}
 });
});
