import {describe,it,expect} from 'vitest';
import {angle,createAnalyzer,L} from '../poseMetrics.js';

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
 it('uses the frame dimensions to measure the same pose in portrait and landscape',()=>{
  const normalise=(p,w,h)=>({x:p[0]/w,y:p[1]/h});
  const pts=[[140,100],[180,180],[240,180]];
  const measure=(w,h)=>angle(...pts.map(p=>normalise(p,w,h)),{width:w,height:h});
  expect(measure(640,360)).toBeCloseTo(measure(360,640),8);
 });
 it.each(['Squat','Push-Up'])('requires a top-bottom-top sequence for %s, including after tracking is lost',exercise=>{
  const make=(bottom)=>{const p=Array(33).fill(null),ids=exercise==='Squat'?[L.lHip,L.lKnee,L.lAnkle]:[L.lShoulder,L.lElbow,L.lWrist];for(const [i,xy] of ids.map((id,j)=>[id,[[.5,.2],[.5,.5],bottom?[.8,.5]:[.5,.8]][j]]))p[i]={x:xy[0],y:xy[1],visibility:1};return p;};
  const tracker=createAnalyzer(exercise),top=make(false),bottom=make(true);
  tracker.push(bottom,0);tracker.push(top,1);expect(tracker.live().reps).toBe(0);
  tracker.push(bottom,2);tracker.push(top,3);expect(tracker.live().reps).toBe(1);
  tracker.push(bottom,4);tracker.invalidate();tracker.push(top,5);expect(tracker.live().reps).toBe(1);
 });
});

