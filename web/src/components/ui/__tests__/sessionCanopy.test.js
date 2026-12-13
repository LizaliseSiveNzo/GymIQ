import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,expect,it} from 'vitest';
import {ExerciseStrip} from '../SessionCanopy.jsx';
import SessionTiming from '../SessionTiming.jsx';

const exercise={key:'arm',name:'Biceps curl',scheme:{sets:3}};
const render=(rows,extra=0)=>renderToStaticMarkup(React.createElement(ExerciseStrip,{
  items:[exercise],selected:exercise,done:{arm:rows},extraRows:{arm:extra},
}));

describe('Canopy session controls',()=>{
  it('uses the same working row numbers as the logger, including queued sets and holes',()=>{
    const html=render([{set_number:1,set_type:'warmup'},{set_number:3,_queued:true},{set_number:3}]);
    expect(html).toContain('Biceps curl, 1 of 3 sets saved');
    expect(html).toContain('<i class=""></i><i class="filled"></i><i class=""></i>');
  });
  it('keeps added rows visible even after the initial target is met',()=>{
    const html=render([1,2,3].map(set_number=>({set_number})),1);
    expect(html).toContain('3 of 4 sets saved');
    expect(html).not.toContain('rail-complete');
    expect(render([],12)).toContain('0/15');
  });
  it('uses the live remaining time over a different exercise default',()=>{
    const timer={subscribe:()=>()=>{},read:()=>({restMs:65500,paused:false})};
    const html=renderToStaticMarkup(React.createElement(SessionTiming,{timer,defaultSeconds:90}));
    expect(html).toContain('Rest timer, Rest 01:06');
    expect(html).toContain('Skip rest');
  });
});
