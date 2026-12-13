import {describe,expect,it,vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {createElement} from 'react';
import LiveCoachView, {FloatingLiveCoachView} from '../LiveCoachView.jsx';

const props={status:'live',activity:'listening',cameraAvailable:false,cameraEnabled:false,micAvailable:true,muted:false,caption:'Private caption text',transcript:[{speaker:'user',text:'Private conversation'}],cards:[],error:null,timeLeft:70,videoRef:{current:null},presenceRef:{current:null},onMute:vi.fn(),onCamera:vi.fn(),onClose:vi.fn(),onApply:vi.fn()};

describe('Live coach presentation',()=>{
 it('reacts to the voice state and keeps a muted mic distinct from coach speech',()=>{
   const render=(activity,muted)=>renderToStaticMarkup(createElement(LiveCoachView,{...props,activity,muted}));
   expect(render('hearing',false)).toContain('Hearing you');
   expect(render('speaking',true)).toContain('Speaking');
   expect(render('listening',true)).toContain('Mic muted');
   expect(render('listening',false)).toContain('live-halo');
 });
 it('keeps the artwork out of the workout overlay and camera off until requested',()=>{
   expect(renderToStaticMarkup(createElement(FloatingLiveCoachView,props))).not.toContain('live-halo');
   expect(renderToStaticMarkup(createElement(LiveCoachView,props))).toMatch(/<div hidden="" class="live-self-view/);
 });
 it.each([LiveCoachView, FloatingLiveCoachView])('provides exercise selection, cues and sound in both views', View => {
  const render = poseView => renderToStaticMarkup(createElement(View, {
   ...props, initiallyOpen:true, cameraEnabled:true, cameraAvailable:true, poseExercise:'Shoulder Press', poseView,
  }));
  const html = render({status:'tracking', reps:2, phase:'down'});
  for (const label of ['Squat','Push-up','Sit-up','Biceps curl','Shoulder press','Lateral raise','New set','Stop tracking','Rep sounds','Test sound']) {
   expect(html).toContain(label);
  }
  expect(html).toContain('Return to the start');
  expect(html).toContain('movement-trace');
  expect(render({status:'waiting', reps:2})).toContain('Front view · both hands overhead');
  expect(render({status:'error', reps:2})).toContain('Retry');
  expect(render({status:'tracking', phase:'up', flash:true, reps:3})).toContain('Guide complete');
 });
 it('shows the correct allowance for unlimited and standard accounts',()=>{
  const owner=renderToStaticMarkup(createElement(LiveCoachView,{...props,unlimited:true}));
  expect(owner).toContain('Unlimited Live time');expect(owner).not.toContain('left this month');
  const member=renderToStaticMarkup(createElement(LiveCoachView,props));
  expect(member).toContain('1:10 left this month');
  const floating=renderToStaticMarkup(createElement(FloatingLiveCoachView,{...props,initiallyOpen:true,unlimited:true}));
  expect(floating).toContain('Unlimited Live time');
 });
 it('keeps captions and the transcript hidden until requested',()=>{
  const html=renderToStaticMarkup(createElement(LiveCoachView,props));
  expect(html).not.toContain('Private caption text');expect(html).not.toContain('Private conversation');
  expect(html).toContain('Show captions');expect(html).toContain('View transcript');
 });
 it('shows an honest camera-off state and microphone action',()=>{
  const html=renderToStaticMarkup(createElement(LiveCoachView,{...props,muted:true,cameraEnabled:false,micAvailable:true}));
  expect(html).toContain('Camera off');expect(html).toContain('Turn camera on');expect(html).toContain('Unmute microphone');
 });
 it('offers the correct camera switch while keeping the rear preview unmirrored',()=>{
  const html=renderToStaticMarkup(createElement(LiveCoachView,{...props,cameraAvailable:true,cameraEnabled:true,cameraFacing:'environment'}));
  expect(html).toContain('Switch to front camera');expect(html).not.toContain('has-video is-front');
  const front=renderToStaticMarkup(createElement(LiveCoachView,{...props,cameraAvailable:true,cameraEnabled:true,cameraFacing:'user'}));
  expect(front).toContain('Switch to rear camera');expect(front).toContain('has-video is-front');
 });
 it('shows only supplied coach cards and keeps their actions available',()=>{
  const card={key:'p1',kind:'proposal',title:'Meal ready to save',summary:'Chicken bowl',proposal:{id:'p1',status:'draft'}};
  const html=renderToStaticMarkup(createElement(LiveCoachView,{...props,cards:[card]}));
  expect(html).toContain('Chicken bowl');expect(html).toContain('Confirm change');expect(html).toContain('Discard');
 });
 it('shows exact food and portions before confirmation in both views',()=>{
  const proposal={id:'food',kind:'log_food',status:'draft',payload:{slot:'snack',name:'Apple',items:[{food_id:'171688',grams:200}]}};
  const card={key:'food',kind:'proposal',title:'Meal ready to log',summary:'Apple',proposal};
  for(const [View,extra] of [[LiveCoachView,{}],[FloatingLiveCoachView,{initiallyOpen:true}]]){
   const html=renderToStaticMarkup(createElement(View,{...props,...extra,cards:[card]}));
   expect(html).toContain('200 g');expect(html).toContain('Confirm &amp; log');expect(html).toContain('Discard');
  }
 });
 it('shows the specific workouts before a whole-programme replacement',()=>{
  const proposal={id:'p2',kind:'workout',status:'draft',payload:{generated:{days:[{label:'A',name:'Upper body',exercises:[{exerciseId:'press',name:'Bench Press',sets:3,repMin:8,repMax:12}]}]}}};
  const html=renderToStaticMarkup(createElement(LiveCoachView,{...props,cards:[{key:'p2',kind:'proposal',title:'Programme',summary:'New programme',proposal}]}));
  expect(html).toContain('replaces your entire training programme');expect(html).toContain('Bench Press');expect(html).toContain('Replace programme');
 });
});

describe('floating Live coach during a workout',()=>{
 it('offers opt-in movement tracking only with the camera on',()=>{
  const off=renderToStaticMarkup(createElement(FloatingLiveCoachView,{...props,initiallyOpen:true}));
  expect(off).not.toContain('Movement tracking');
  const on=renderToStaticMarkup(createElement(FloatingLiveCoachView,{...props,initiallyOpen:true,cameraEnabled:true,cameraAvailable:true,poseExercise:'Squat',poseView:{status:'tracking',reps:3}}));
  expect(on).toContain('Movement tracking');expect(on).toContain('3 estimated reps');
 });
 it('shows the current rep count on both camera views, including after ten reps and while waiting',()=>{
  for(const View of [LiveCoachView,FloatingLiveCoachView]){
   for(const [status,reps] of [['tracking',0],['tracking',10],['tracking',11],['waiting',4]]){
    const html=renderToStaticMarkup(createElement(View,{...props,cameraEnabled:true,cameraAvailable:true,poseExercise:'Squat',poseView:{status,reps}}));
    expect(html).toContain(`aria-label="${reps} estimated reps"`);
    expect(html).toContain(`<strong aria-hidden="true">${reps}</strong>`);
   }
  }
 });
 it('is non-modal and keeps the off camera element mounted',()=>{
  const html=renderToStaticMarkup(createElement(FloatingLiveCoachView,props));
  expect(html).toContain('Live coach during workout');
  expect(html).not.toContain('aria-modal');expect(html).not.toContain('role="dialog"');
  expect(html).toContain('<video');expect(html).toMatch(/hidden=""/);
 });
 it('offers microphone, camera and end controls without leaving the workout',()=>{
  const html=renderToStaticMarkup(createElement(FloatingLiveCoachView,{...props,initiallyOpen:true}));
  expect(html).toContain('Mute microphone');expect(html).toContain('Turn camera on');expect(html).toContain('End call');
 });
 it('shows the correct camera switch and preserves review actions',()=>{
  const proposal={id:'p2',kind:'workout',status:'draft',payload:{generated:{days:[{label:'A',name:'Upper body',exercises:[{exerciseId:'press',name:'Bench Press',sets:3,repMin:8,repMax:12}]}]}}};
  const html=renderToStaticMarkup(createElement(FloatingLiveCoachView,{...props,initiallyOpen:true,cameraEnabled:true,cameraAvailable:true,cameraFacing:'environment',cards:[{key:'p2',kind:'proposal',title:'Programme',summary:'New programme',proposal}]}));
  expect(html).toContain('Turn camera off');expect(html).toContain('Switch to front camera');expect(html).toContain('Bench Press');expect(html).toContain('Replace programme');
 });
 it('lets someone turn their camera off while the call is reconnecting',()=>{
  const html=renderToStaticMarkup(createElement(FloatingLiveCoachView,{...props,initiallyOpen:true,cameraEnabled:true,cameraAvailable:true,status:'reconnecting'}));
  const cameraButton=html.match(/<button[^>]*aria-label="Turn camera off"[^>]*>/)?.[0];
  expect(cameraButton).toBeTruthy();expect(cameraButton).not.toContain('disabled');
 });
 it('keeps call actions available while the workout panel is collapsed',()=>{
  const html=renderToStaticMarkup(createElement(FloatingLiveCoachView,{...props,cameraEnabled:true,cameraAvailable:true}));
  expect(html).toContain('aria-label="Live call controls"');
  for(const name of ['Mute microphone','Turn camera off','End call','Switch to rear camera']) {
   expect(html).toContain('aria-label="'+name+'"');
  }
  expect(html).not.toContain('id="floating-live-controls"');
  expect(html).not.toContain('Private conversation');
 });
});

