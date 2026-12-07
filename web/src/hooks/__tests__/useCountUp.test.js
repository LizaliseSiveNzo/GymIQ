import {afterEach,describe,expect,it,vi} from 'vitest';
const h=vi.hoisted(()=>({effects:[],set:vi.fn()}));
vi.mock('react',()=>({useState:value=>[value,h.set],useEffect:fn=>h.effects.push(fn)}));
import useCountUp from '../useCountUp.js';

describe('calorie count animation',()=>{
 afterEach(()=>{vi.unstubAllGlobals();h.effects=[];h.set.mockReset();});
 it('waits for analysis before animating',()=>{
  const raf=vi.fn();vi.stubGlobal('requestAnimationFrame',raf);useCountUp(500,false);h.effects[0]();expect(raf).not.toHaveBeenCalled();
 });
 it('shows the target immediately with reduced motion',()=>{
  vi.stubGlobal('window',{matchMedia:()=>({matches:true})});useCountUp(500);h.effects[0]();expect(h.set).toHaveBeenCalledWith(500);
 });
 it('animates to the target and cancels the frame on cleanup',()=>{
  vi.stubGlobal('window',{matchMedia:()=>({matches:false})});vi.stubGlobal('performance',{now:()=>0});
  const raf=vi.fn(()=>17),cancel=vi.fn();vi.stubGlobal('requestAnimationFrame',raf);vi.stubGlobal('cancelAnimationFrame',cancel);
  useCountUp(500);const cleanup=h.effects[0]();raf.mock.calls[0][0](1100);expect(h.set).toHaveBeenCalledWith(500);cleanup();expect(cancel).toHaveBeenCalledWith(17);
 });
});
