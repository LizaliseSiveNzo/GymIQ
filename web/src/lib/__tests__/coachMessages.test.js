import {describe,expect,it} from 'vitest';
import {coachHistoryMessages} from '../../../../supabase/functions/_shared/coachMessages.js';

describe('chat coach history',()=>{
 it('keeps complete exchanges in chronological order and skips missing replies',()=>{
  const input=[{prompt:'new',reply:'new reply'},{prompt:'missing',reply:null},{prompt:'blank',reply:'  '},{prompt:'old',reply:'old reply'}];
  expect(coachHistoryMessages(input)).toEqual([{role:'user',content:'old'},{role:'assistant',content:'old reply'},{role:'user',content:'new'},{role:'assistant',content:'new reply'}]);
  expect(input[0].prompt).toBe('new');
 });
 it('ignores missing prompts and malformed history',()=>{
  expect(coachHistoryMessages([{prompt:null,reply:'reply'},{prompt:' ',reply:'reply'}])).toEqual([]);
  expect(coachHistoryMessages(null)).toEqual([]);
 });
});
