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
