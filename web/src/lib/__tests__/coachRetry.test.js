import {describe,it,expect,vi} from 'vitest';
import {resolveCoachRequest} from '../coachRetry.js';
describe('coach retry',()=>{
 const request={id:'stable-id',prompt:'hello'};
 it('recovers a saved reply after the response is lost without another send',async()=>{const send=vi.fn(async()=>{throw Error('network')});const readTurn=vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({status:'done'});expect(await resolveCoachRequest({request,readTurn,send})).toBe('done');expect(send).toHaveBeenCalledOnce();expect(await resolveCoachRequest({request,readTurn:async()=>({status:'done'}),send})).toBe('done');expect(send).toHaveBeenCalledOnce()});
 it('does not send again while a turn is pending',async()=>{const send=vi.fn();expect(await resolveCoachRequest({request,readTurn:async()=>({status:'pending'}),send})).toBe('pending');expect(send).not.toHaveBeenCalled()});
 it('reuses the same id after uncertain results and handles duplicate reservations',async()=>{const send=vi.fn(async()=>({duplicate:true}));expect(await resolveCoachRequest({request,readTurn:async()=>null,send})).toBe('pending');expect(await resolveCoachRequest({request,readTurn:async()=>null,send})).toBe('pending');expect(send.mock.calls.map(x=>x[0].id)).toEqual(['stable-id','stable-id'])});
 it('allows a new attempt only after a recorded failure',async()=>{const send=vi.fn();expect(await resolveCoachRequest({request,readTurn:async()=>({status:'error'}),send})).toBe('failed');expect(send).not.toHaveBeenCalled()});
});
