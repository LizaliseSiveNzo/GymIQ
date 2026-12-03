import {describe, expect, it, vi} from 'vitest';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import Timer, {advanceTimerDrag, parseTime} from '../Timer.jsx';

describe('timer controls',()=>{
  it('lets a phone keyboard enter minutes and seconds without a colon',()=>{
    expect(parseTime('130')).toBe(90000);
    expect(parseTime('01:30')).toBe(90000);
    expect(parseTime('199')).toBeNull();
  });
  it('accumulates small drag movements and crosses the top of the ring smoothly',()=>{
    let raw=0, angle=350, snapped=0;
    for(let i=0;i<12;i++){
      const next=(angle+1)%360, result=advanceTimerDrag(raw,angle,next);
      raw=result.raw;snapped=result.snapped;angle=next;
    }
    expect(snapped).toBe(10000);
  });
  it('makes the time directly editable and labels the mode selector',()=>{
    const html=renderToStaticMarkup(createElement(Timer,{open:true,onClose:vi.fn()}));
    expect(html).toContain('Set time, currently 00:00');
    expect(html).toContain('Choose timer mode');
    expect(html).toContain('TIME REMAINING');
  });
});
