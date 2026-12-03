import {describe,expect,it,vi} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {createElement} from 'react';
import LiveCoachView from '../LiveCoachView.jsx';

const props={status:'live',activity:'listening',cameraAvailable:false,cameraEnabled:false,micAvailable:true,muted:false,caption:'Private caption text',transcript:[{speaker:'user',text:'Private conversation'}],cards:[],error:null,timeLeft:70,videoRef:{current:null},presenceRef:{current:null},onMute:vi.fn(),onCamera:vi.fn(),onClose:vi.fn(),onApply:vi.fn()};

describe('Live coach presentation',()=>{
 it('keeps captions and the transcript hidden until requested',()=>{
  const html=renderToStaticMarkup(createElement(LiveCoachView,props));
  expect(html).not.toContain('Private caption text');expect(html).not.toContain('Private conversation');
  expect(html).toContain('Show captions');expect(html).toContain('View transcript');
 });
 it('shows an honest camera-off state and microphone action',()=>{
  const html=renderToStaticMarkup(createElement(LiveCoachView,{...props,muted:true,cameraEnabled:false,micAvailable:true}));
  expect(html).toContain('Camera unavailable');expect(html).toContain('Turn camera on');expect(html).toContain('Unmute microphone');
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
  expect(html).toContain('Chicken bowl');expect(html).toContain('Apply');expect(html).toContain('Discard');
 });
});

