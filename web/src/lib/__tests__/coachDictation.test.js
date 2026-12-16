import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {startCoachDictation} from '../coachVoice.js';

let recognition;
class FakeRecognition {
  constructor(){recognition=this;this.start=vi.fn();this.stop=vi.fn();this.abort=vi.fn();}
}
const result=(text,isFinal)=>Object.assign([{transcript:text}],{isFinal});

describe('coach dictation',()=>{
  beforeEach(()=>vi.useFakeTimers());
  afterEach(()=>vi.useRealTimers());
  it('keeps listening through a pause within the chosen threshold',()=>{
    const onEnd=vi.fn(),onText=vi.fn();
    startCoachDictation({scope:{SpeechRecognition:FakeRecognition},silenceMs:10000,onEnd,onText});
    recognition.onresult({resultIndex:0,results:[result('200 grams',true)]});
    vi.advanceTimersByTime(4000);
    expect(onEnd).not.toHaveBeenCalled();
    recognition.onresult({resultIndex:1,results:[result('200 grams',true),result('minced meat',true)]});
    expect(onText).toHaveBeenLastCalledWith('200 grams minced meat');
    vi.advanceTimersByTime(10000);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
  it('preserves visible interim words if stopped before the browser finalizes them',()=>{
    const onText=vi.fn();
    const dictation=startCoachDictation({scope:{SpeechRecognition:FakeRecognition},onText});
    recognition.onresult({resultIndex:0,results:[result('200 grams',true)]});
    recognition.onresult({resultIndex:1,results:[result('200 grams',true),result('minced meat',false)]});
    dictation.stop();
    expect(onText).toHaveBeenLastCalledWith('200 grams minced meat');
  });
  it('restarts an interrupted recognition without extending the silence deadline forever',()=>{
    const onEnd=vi.fn();
    startCoachDictation({scope:{SpeechRecognition:FakeRecognition},silenceMs:10000,onEnd});
    vi.advanceTimersByTime(5000);
    recognition.onerror({error:'no-speech'});
    recognition.onend();
    expect(recognition.start).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(5000);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});
describe('Android dictation',()=>{
  function setup(){
    const port={postMessage:vi.fn()};
    const onText=vi.fn(),onError=vi.fn(),onEnd=vi.fn();
    const voice=startCoachDictation({scope:{GymIQSpeech:port},onText,onError,onEnd});
    const {id,action}=JSON.parse(port.postMessage.mock.calls[0][0]);
    expect(action).toBe('start');
    const reply=(code,text='',request=id)=>port.onmessage?.({data:JSON.stringify({id:request,code,text})});
    return {port,voice,reply,onText,onEnd,onError};
  }
  it('updates the active input, ignores late replies and returns final speech once',()=>{
    const {reply,onText,onEnd}=setup();
    reply('partial','stale','old');
    reply('partial','first');
    reply('end','first and second');
    reply('end','late');
    expect(onText.mock.calls).toEqual([['first'],['first and second']]);
    expect(onEnd).toHaveBeenCalledOnce();
  });
  it('handles denial without writing to the composer',()=>{
    const {reply,onError,onText,onEnd}=setup();
    reply('denied');
    expect(onError).toHaveBeenCalledWith(expect.stringContaining('Permissions'));
    expect(onText).not.toHaveBeenCalled();
    expect(onEnd).toHaveBeenCalledOnce();
  });
  it('cancels the native listener on close',()=>{
    const {voice,reply,onText,port}=setup();
    voice.abort();reply('end','late');
    expect(onText).not.toHaveBeenCalled();
    expect(JSON.parse(port.postMessage.mock.calls[1][0]).action).toBe('abort');
  });
});
