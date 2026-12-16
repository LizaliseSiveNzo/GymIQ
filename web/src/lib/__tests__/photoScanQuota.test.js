import {describe,it,expect} from 'vitest';
import {reservePhotoScan} from '../../../../supabase/functions/_shared/photoScanQuota.js';

describe('photo scan admission',()=>{
 it('never reserves a scan for a free or unresolved account',async()=>{
  for(const value of [false,null,undefined,'true']){
   expect(await reservePhotoScan({},'user',value)).toEqual({status:'membership_required'});
  }
 });
 it('only accepts a confirmed reservation and forwards the authenticated user and membership',async()=>{
  let args;
  const client={rpc:async(name,value)=>{args={name,value};return {data:{status:'reserved',id:'one'},error:null};}};
  expect(await reservePhotoScan(client,'user',true)).toEqual({status:'reserved',id:'one'});
  expect(args).toEqual({name:'reserve_photo_scan',value:{p_user:'user',p_premium:true}});
 });
 it('fails closed on errors, missing confirmation and unexpected results',async()=>{
  for(const result of [{error:{message:'database unavailable'}},{data:null},{data:{status:'reserved'}},{data:{status:'unexpected'}}]){
   expect(await reservePhotoScan({rpc:async()=>result},'user',true)).toEqual({status:'unavailable'});
  }
 });
 it('returns each limit without creating a provider reservation',async()=>{
  for(const status of ['rate_limit','user_limit','app_limit'])expect(await reservePhotoScan({rpc:async()=>({data:{status}})},'user',true)).toEqual({status});
 });
});
