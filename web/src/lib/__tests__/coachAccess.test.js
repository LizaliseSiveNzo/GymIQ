import {describe,expect,it} from 'vitest';
import {coachAccessAfterFailure} from '../coachAccess.js';

describe('coach access failures',()=>{
 it('distinguishes a connection problem from a permission denial',()=>{
  expect(coachAccessAfterFailure(null,503)).toEqual({enabled:false,unavailable:true});
  expect(coachAccessAfterFailure(null,undefined)).toEqual({enabled:false,unavailable:true});
  expect(coachAccessAfterFailure({enabled:true,configured:true},403)).toEqual({enabled:false});
 });
 it('keeps already confirmed access when the connection is interrupted',()=>{
  const access={enabled:true,configured:true};
  expect(coachAccessAfterFailure(access,503)).toBe(access);
 });
});
