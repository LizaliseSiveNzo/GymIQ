import {describe,it,expect} from 'vitest';
import {createAnalyzer,L} from '../poseMetrics.js';

function squat(knee,ankle){
 const p=Array(33).fill(null);
 for(const [index,xy] of [[L.lHip,[.5,.2]],[L.lKnee,knee],[L.lAnkle,ankle]])p[index]={x:xy[0],y:xy[1],visibility:1};
 return p;
}
describe('movement tracking',()=>{
 it('counts a full bend and return, not a still pose',()=>{
  const tracker=createAnalyzer('Squat');
  const standing=squat([.5,.5],[.5,.8]),bottom=squat([.5,.5],[.8,.5]);
  tracker.push(standing,0);tracker.push(bottom,1);expect(tracker.live().reps).toBe(0);
  tracker.push(standing,2);expect(tracker.live().reps).toBe(1);
 });
 it('does not count a rep across missing or out-of-frame tracking',()=>{
  const tracker=createAnalyzer('Squat');
  tracker.push(squat([.5,.5],[.8,.5]),0);tracker.invalidate();
  tracker.push(squat([.5,.5],[.5,.8]),1);expect(tracker.live().reps).toBe(0);
  expect(tracker.def.primary(squat([.5,.5],[1.1,.5]))).toBeNull();
 });
});
