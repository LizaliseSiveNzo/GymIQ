import {useEffect, useRef, useState} from 'react';
import {createAnalyzer} from '../lib/poseMetrics.js';
import {repTransition} from '../lib/repFeedback.js';

// Pose estimates stay on-device unless requested by the coach; Live's camera
// frames are still shared with the AI while the camera is on.
export default function useLivePose(videoRef, enabled, exercise, onRepEvent) {
  const [view, setView] = useState({status:'off', reps:0});
  const current = useRef({status:'off', reps:0});
  const feedback=useRef(onRepEvent);feedback.current=onRepEvent;
  useEffect(() => {
    let stopped=false, detector=null, interval=null, lastVideoTime=-1, lastUpdate=0;
    const update=value=>{if(!stopped){current.current=value;setView(value);}};
    if(!enabled || !exercise){current.current={status:'off',reps:0};setView(current.current);return;}
    update({status:'loading',reps:0});
    const analyzer=createAnalyzer(exercise);
    (async()=>{
      try {
        const {FilesetResolver,PoseLandmarker}=await import('@mediapipe/tasks-vision');
        const vision=await FilesetResolver.forVisionTasks('/pose-runtime');
        detector=await PoseLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',delegate:'CPU'},runningMode:'VIDEO',numPoses:1});
        if(stopped){detector.close();return;}
        update({status:'waiting',reps:0,exercise});
        const sample=()=>{
          if(stopped)return;
          const startedAt=performance.now();
          const video=videoRef.current;
          if(!video || video.readyState<2 || !video.videoWidth || video.currentTime===lastVideoTime){interval=setTimeout(sample,125);return;}
          lastVideoTime=video.currentTime;
          try {
            const now=performance.now();
            const landmarks=detector.detectForVideo(video,now).landmarks?.[0];
            const frame={width:video.videoWidth,height:video.videoHeight};
            const observable=landmarks && analyzer.def.primary(landmarks,frame)!=null;
            const before=analyzer.live();
            if(observable)analyzer.push(landmarks,now/1000,frame);else analyzer.invalidate();
            const after=analyzer.live(),reps=after.reps;
            const event=observable?repTransition(before,after):null;
            if(event)feedback.current?.(event);
            if(event||now-lastUpdate>=300 || reps!==current.current.reps || (observable?'tracking':'waiting')!==current.current.status){lastUpdate=now;update({status:observable?'tracking':'waiting',reps,phase:after.state,exercise,observedAt:Date.now()});}
          } catch {update({status:'error',reps:0,exercise});detector?.close();detector=null;return;}
          // Leave time for the workout UI and audio on slower phones.
          interval=setTimeout(sample,Math.max(125,(performance.now()-startedAt)*2));
        };
        sample();
      } catch {update({status:'error',reps:0,exercise});}
    })();
    return()=>{stopped=true;if(interval)clearTimeout(interval);detector?.close();current.current={status:'off',reps:0};};
  },[videoRef,enabled,exercise]);
  return {view,current};
}
